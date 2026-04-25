import { Hono } from 'hono'
import { eq, desc } from 'drizzle-orm'
import { db } from '../db'
import { clients, proposals, conversations } from '../db/schema'
import { computeAttentionScore } from '../services/ai'

const router = new Hono()

function newId() {
  return crypto.randomUUID()
}

// GET /clients — list portfolio sorted by attention score
router.get('/', async (c) => {
  const rows = await db
    .select()
    .from(clients)
    .orderBy(desc(clients.attentionScore))

  return c.json(rows)
})

// GET /clients/:id — client detail with proposals and recent conversations
router.get('/:id', async (c) => {
  const id = c.req.param('id')

  const [client] = await db.select().from(clients).where(eq(clients.id, id))
  if (!client) return c.json({ error: 'Client not found' }, 404)

  const clientProposals = await db
    .select()
    .from(proposals)
    .where(eq(proposals.clientId, id))
    .orderBy(desc(proposals.createdAt))

  const recentConversations = await db
    .select()
    .from(conversations)
    .where(eq(conversations.clientId, id))
    .orderBy(desc(conversations.timestamp))
    .limit(20)

  return c.json({ ...client, proposals: clientProposals, conversations: recentConversations })
})

// POST /clients — create client
router.post('/', async (c) => {
  const body = await c.req.json<{
    name: string
    company: string
    phone: string
    cnpj?: string
    email?: string
    tier?: 'A' | 'B' | 'C'
    address?: string
    lat?: number
    lng?: number
    notes?: string
  }>()

  const now = new Date()
  const client = {
    id: newId(),
    name: body.name,
    company: body.company,
    phone: body.phone.replace(/\D/g, ''), // strip non-digits
    cnpj: body.cnpj ?? null,
    email: body.email ?? null,
    status: 'prospect' as const,
    tier: body.tier ?? ('C' as const),
    attentionScore: 0,
    lastContactDate: null,
    address: body.address ?? null,
    lat: body.lat ?? null,
    lng: body.lng ?? null,
    notes: body.notes ?? null,
    createdAt: now,
    updatedAt: now,
  }

  await db.insert(clients).values(client)
  return c.json(client, 201)
})

// PATCH /clients/:id — update client
router.patch('/:id', async (c) => {
  const id = c.req.param('id')
  const body = await c.req.json<Partial<typeof clients.$inferInsert>>()

  await db
    .update(clients)
    .set({ ...body, updatedAt: new Date() })
    .where(eq(clients.id, id))

  const [updated] = await db.select().from(clients).where(eq(clients.id, id))
  if (!updated) return c.json({ error: 'Client not found' }, 404)

  return c.json(updated)
})

// POST /clients/:id/refresh-score — recalculate attention score
router.post('/:id/refresh-score', async (c) => {
  const id = c.req.param('id')

  const [client] = await db.select().from(clients).where(eq(clients.id, id))
  if (!client) return c.json({ error: 'Client not found' }, 404)

  const daysSinceContact = client.lastContactDate
    ? Math.floor((Date.now() - client.lastContactDate.getTime()) / 86_400_000)
    : 30

  // Check for overdue follow-ups
  const now = new Date()
  const pendingProposals = await db
    .select()
    .from(proposals)
    .where(eq(proposals.clientId, id))

  const hasOverdueFollowUp = pendingProposals.some(
    p =>
      p.status === 'sent' &&
      p.followUpDate &&
      p.followUpDate < now
  )

  const attentionScore = computeAttentionScore({
    tier: client.tier,
    daysSinceContact,
    hasOverdueFollowUp,
  })

  await db
    .update(clients)
    .set({ attentionScore, updatedAt: new Date() })
    .where(eq(clients.id, id))

  return c.json({ attentionScore })
})

export default router
