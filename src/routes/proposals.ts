import { Hono } from 'hono'
import { eq, and, lt, isNotNull, desc } from 'drizzle-orm'
import { db } from '../db'
import { proposals, clients } from '../db/schema'
import { sendTextMessage } from '../services/whatsapp'

const router = new Hono()

function newId() {
  return crypto.randomUUID()
}

// GET /proposals — list all proposals (optional ?status= filter)
router.get('/', async (c) => {
  const status = c.req.query('status') as typeof proposals.$inferSelect.status | undefined

  const rows = status
    ? await db.select().from(proposals).where(eq(proposals.status, status)).orderBy(desc(proposals.createdAt))
    : await db.select().from(proposals).orderBy(desc(proposals.createdAt))

  return c.json(rows)
})

// GET /proposals/overdue — proposals with overdue follow-up
router.get('/overdue', async (c) => {
  const now = new Date()

  const rows = await db
    .select({ proposal: proposals, client: clients })
    .from(proposals)
    .innerJoin(clients, eq(proposals.clientId, clients.id))
    .where(
      and(
        eq(proposals.status, 'sent'),
        isNotNull(proposals.followUpDate),
        lt(proposals.followUpDate, now)
      )
    )
    .orderBy(proposals.followUpDate)

  return c.json(rows)
})

// GET /proposals/:id
router.get('/:id', async (c) => {
  const id = c.req.param('id')
  const [row] = await db.select().from(proposals).where(eq(proposals.id, id))
  if (!row) return c.json({ error: 'Proposal not found' }, 404)
  return c.json(row)
})

// POST /proposals — create proposal
router.post('/', async (c) => {
  const body = await c.req.json<{
    clientId: string
    title: string
    value: number
    expectedCloseDate?: string
    followUpDate?: string
    notes?: string
  }>()

  const now = new Date()
  const proposal = {
    id: newId(),
    clientId: body.clientId,
    title: body.title,
    value: body.value,
    status: 'draft' as const,
    sentAt: null,
    expectedCloseDate: body.expectedCloseDate ? new Date(body.expectedCloseDate) : null,
    followUpDate: body.followUpDate ? new Date(body.followUpDate) : null,
    lostReason: null,
    notes: body.notes ?? null,
    createdAt: now,
    updatedAt: now,
  }

  await db.insert(proposals).values(proposal)
  return c.json(proposal, 201)
})

// PATCH /proposals/:id/send — mark as sent and set follow-up
router.patch('/:id/send', async (c) => {
  const id = c.req.param('id')
  const body = await c.req.json<{ followUpDays?: number }>()

  const followUpDays = body.followUpDays ?? 5
  const now = new Date()
  const followUpDate = new Date(now.getTime() + followUpDays * 86_400_000)

  await db
    .update(proposals)
    .set({ status: 'sent', sentAt: now, followUpDate, updatedAt: now })
    .where(eq(proposals.id, id))

  const [updated] = await db.select().from(proposals).where(eq(proposals.id, id))
  if (!updated) return c.json({ error: 'Proposal not found' }, 404)

  return c.json(updated)
})

// PATCH /proposals/:id/status — update status (accepted/lost/in_review)
router.patch('/:id/status', async (c) => {
  const id = c.req.param('id')
  const body = await c.req.json<{
    status: 'in_review' | 'accepted' | 'lost'
    lostReason?: string
  }>()

  await db
    .update(proposals)
    .set({ status: body.status, lostReason: body.lostReason ?? null, updatedAt: new Date() })
    .where(eq(proposals.id, id))

  const [updated] = await db.select().from(proposals).where(eq(proposals.id, id))
  if (!updated) return c.json({ error: 'Proposal not found' }, 404)

  return c.json(updated)
})

// POST /proposals/:id/follow-up — send follow-up WhatsApp message to client
router.post('/:id/follow-up', async (c) => {
  const id = c.req.param('id')

  const [row] = await db
    .select({ proposal: proposals, client: clients })
    .from(proposals)
    .innerJoin(clients, eq(proposals.clientId, clients.id))
    .where(eq(proposals.id, id))

  if (!row) return c.json({ error: 'Proposal not found' }, 404)

  const { proposal, client } = row
  const message =
    `Olá ${client.name}, tudo bem? ` +
    `Passando para verificar se você teve a oportunidade de analisar nossa proposta "${proposal.title}" ` +
    `no valor de R$ ${proposal.value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}. ` +
    `Fico à disposição para esclarecer qualquer dúvida. 😊`

  await sendTextMessage(client.phone, message)

  // Update follow-up date to 5 days from now
  const nextFollowUp = new Date(Date.now() + 5 * 86_400_000)
  await db
    .update(proposals)
    .set({ followUpDate: nextFollowUp, updatedAt: new Date() })
    .where(eq(proposals.id, id))

  return c.json({ sent: true, to: client.phone, message })
})

export default router
