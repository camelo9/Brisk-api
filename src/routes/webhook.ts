import { Hono } from 'hono'
import { eq, desc } from 'drizzle-orm'
import { db } from '../db'
import { clients, conversations } from '../db/schema'
import { analyzeConversation, computeAttentionScore, type ConversationMessage } from '../services/ai'
import { extractMessageText, jidToPhone, type EvolutionMessage } from '../services/whatsapp'

const router = new Hono()

interface EvolutionWebhookPayload {
  event: string
  instance: string
  data: EvolutionMessage
}

// POST /webhook/whatsapp — Evolution API sends all events here
router.post('/whatsapp', async (c) => {
  const body = await c.req.json<EvolutionWebhookPayload>()

  // Only process incoming/outgoing messages
  if (body.event !== 'MESSAGES_UPSERT') {
    return c.json({ ok: true })
  }

  const msg = body.data
  const text = extractMessageText(msg)

  // Skip messages without text (audio, images, etc. — future feature)
  if (!text) return c.json({ ok: true })

  const phone = jidToPhone(msg.key.remoteJid)
  const messageId = msg.key.id
  const direction = msg.key.fromMe ? 'outbound' : 'inbound'
  const timestamp = new Date(msg.messageTimestamp * 1000)

  // Find client by phone number
  const [client] = await db.select().from(clients).where(eq(clients.phone, phone))

  // Store conversation (skip duplicates via UNIQUE constraint on message_id)
  try {
    await db.insert(conversations).values({
      id: crypto.randomUUID(),
      clientId: client?.id ?? null,
      messageId,
      direction,
      content: text,
      phone,
      timestamp,
      aiInsights: null,
      processed: false,
      createdAt: new Date(),
    })
  } catch {
    // Duplicate message — already processed
    return c.json({ ok: true })
  }

  // Update client last contact date if we know who this is
  if (client) {
    await db
      .update(clients)
      .set({ lastContactDate: timestamp, updatedAt: new Date() })
      .where(eq(clients.id, client.id))

    // Async AI processing — don't block the webhook response
    processClientConversation(client.id, phone)
  }

  return c.json({ ok: true })
})

// GET /webhook/status — health check
router.get('/status', async (c) => {
  return c.json({ status: 'ok', timestamp: new Date().toISOString() })
})

async function processClientConversation(clientId: string, phone: string) {
  const [client] = await db.select().from(clients).where(eq(clients.id, clientId))
  if (!client) return

  // Fetch last 30 messages for context
  const recentMessages = await db
    .select()
    .from(conversations)
    .where(eq(conversations.phone, phone))
    .orderBy(desc(conversations.timestamp))
    .limit(30)

  if (recentMessages.length === 0) return

  const messages: ConversationMessage[] = recentMessages
    .reverse()
    .map(m => ({
      direction: m.direction,
      content: m.content,
      timestamp: m.timestamp,
    }))

  const insights = await analyzeConversation(messages, client.name, client.company)
  if (!insights) return

  // Persist insights on the latest message
  const latestMsg = recentMessages[0]
  await db
    .update(conversations)
    .set({
      aiInsights: JSON.stringify(insights),
      processed: true,
    })
    .where(eq(conversations.id, latestMsg.id))

  // Recompute attention score
  const daysSinceContact = client.lastContactDate
    ? Math.floor((Date.now() - client.lastContactDate.getTime()) / 86_400_000)
    : 30

  const attentionScore = computeAttentionScore({
    tier: client.tier,
    daysSinceContact,
    hasOverdueFollowUp: insights.followUpUrgency === 'high',
    aiScore: insights.attentionScore,
  })

  // Map deal status to client status
  const statusMap: Record<string, typeof client.status> = {
    prospect: 'prospect',
    active: 'active',
    in_negotiation: 'active',
    proposal_sent: 'active',
    won: 'active',
    lost: 'inactive',
  }

  await db
    .update(clients)
    .set({
      attentionScore,
      status: statusMap[insights.dealStatus] ?? client.status,
      updatedAt: new Date(),
    })
    .where(eq(clients.id, clientId))
}

export default router
