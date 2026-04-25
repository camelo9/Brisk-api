import { Hono } from 'hono'
import { logger } from 'hono/logger'
import { cors } from 'hono/cors'
import { initDb } from './db'
import clientsRouter from './routes/clients'
import proposalsRouter from './routes/proposals'
import visitsRouter from './routes/visits'
import webhookRouter from './routes/webhook'

const app = new Hono()

app.use('*', logger())
app.use('*', cors())

// Health check
app.get('/', (c) =>
  c.json({
    name: 'Brisk Sales API',
    version: '0.1.0',
    status: 'ok',
    endpoints: {
      clients: '/clients',
      proposals: '/proposals',
      visits: '/visits',
      webhook: '/webhook/whatsapp',
    },
  })
)

app.route('/clients', clientsRouter)
app.route('/proposals', proposalsRouter)
app.route('/visits', visitsRouter)
app.route('/webhook', webhookRouter)

// Initialize SQLite tables and start server
initDb()

const port = Number(process.env.PORT) || 3000
console.log(`Brisk Sales API running on port ${port}`)

export default {
  port,
  fetch: app.fetch,
}
