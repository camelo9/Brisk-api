import { Hono } from 'hono'
import { eq, desc } from 'drizzle-orm'
import { db } from '../db'
import { visits, clients } from '../db/schema'
import { analyzeVisitTranscription } from '../services/ai'

const router = new Hono()

function newId() {
  return crypto.randomUUID()
}

// GET /visits — list visits (optional ?clientId= filter)
router.get('/', async (c) => {
  const clientId = c.req.query('clientId')

  const rows = clientId
    ? await db.select().from(visits).where(eq(visits.clientId, clientId)).orderBy(desc(visits.createdAt))
    : await db.select().from(visits).orderBy(desc(visits.createdAt))

  return c.json(rows)
})

// GET /visits/:id
router.get('/:id', async (c) => {
  const [visit] = await db.select().from(visits).where(eq(visits.id, c.req.param('id')))
  if (!visit) return c.json({ error: 'Visit not found' }, 404)
  return c.json(visit)
})

// POST /visits — schedule or register a visit
router.post('/', async (c) => {
  const body = await c.req.json<{
    clientId: string
    scheduledAt?: string
    checkInLat?: number
    checkInLng?: number
  }>()

  const now = new Date()
  const visit = {
    id: newId(),
    clientId: body.clientId,
    scheduledAt: body.scheduledAt ? new Date(body.scheduledAt) : null,
    completedAt: null,
    checkInLat: body.checkInLat ?? null,
    checkInLng: body.checkInLng ?? null,
    transcription: null,
    aiSummary: null,
    topicsDiscussed: null,
    commitmentsMade: null,
    nextAction: null,
    nextActionDate: null,
    createdAt: now,
  }

  await db.insert(visits).values(visit)
  return c.json(visit, 201)
})

// POST /visits/:id/checkin — salesperson arrives at client
router.post('/:id/checkin', async (c) => {
  const id = c.req.param('id')
  const body = await c.req.json<{ lat?: number; lng?: number }>()

  await db
    .update(visits)
    .set({
      checkInLat: body.lat ?? null,
      checkInLng: body.lng ?? null,
      completedAt: new Date(),
    })
    .where(eq(visits.id, id))

  // Update client's last contact date
  const [visit] = await db.select().from(visits).where(eq(visits.id, id))
  if (visit) {
    await db
      .update(clients)
      .set({ lastContactDate: new Date(), updatedAt: new Date() })
      .where(eq(clients.id, visit.clientId))
  }

  return c.json({ checkedIn: true })
})

// POST /visits/:id/transcription — salesperson submits voice note text
// The mobile app sends Whisper transcription (or typed text)
router.post('/:id/transcription', async (c) => {
  const id = c.req.param('id')
  const body = await c.req.json<{ transcription: string }>()

  // Store raw transcription immediately
  await db
    .update(visits)
    .set({ transcription: body.transcription })
    .where(eq(visits.id, id))

  // Process with AI in the background (fire & forget)
  processVisitTranscription(id, body.transcription)

  return c.json({ received: true, processing: true })
})

// GET /visits/:id/summary — get AI summary (may still be processing)
router.get('/:id/summary', async (c) => {
  const [visit] = await db.select().from(visits).where(eq(visits.id, c.req.param('id')))
  if (!visit) return c.json({ error: 'Visit not found' }, 404)

  if (!visit.aiSummary) {
    return c.json({ ready: false, message: 'Ainda processando...' })
  }

  return c.json({
    ready: true,
    summary: visit.aiSummary,
    topics: visit.topicsDiscussed ? JSON.parse(visit.topicsDiscussed) : [],
    commitments: visit.commitmentsMade ? JSON.parse(visit.commitmentsMade) : [],
    nextAction: visit.nextAction,
    nextActionDate: visit.nextActionDate,
  })
})

async function processVisitTranscription(visitId: string, transcription: string) {
  const insights = await analyzeVisitTranscription(transcription)
  if (!insights) return

  await db
    .update(visits)
    .set({
      aiSummary: insights.summary,
      topicsDiscussed: JSON.stringify(insights.topics),
      commitmentsMade: JSON.stringify(insights.commitments),
      nextAction: insights.nextAction,
      nextActionDate: insights.nextActionDate ? new Date(insights.nextActionDate) : null,
    })
    .where(eq(visits.id, visitId))
}

export default router
