import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core'

export const clients = sqliteTable('clients', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  company: text('company').notNull(),
  cnpj: text('cnpj'),
  // phone with country code, no symbols: 5511999999999
  phone: text('phone').notNull().unique(),
  email: text('email'),
  status: text('status', { enum: ['prospect', 'active', 'inactive'] }).default('prospect').notNull(),
  tier: text('tier', { enum: ['A', 'B', 'C'] }).default('C').notNull(),
  // 0–100: higher = needs attention sooner
  attentionScore: real('attention_score').default(0).notNull(),
  lastContactDate: integer('last_contact_date', { mode: 'timestamp' }),
  address: text('address'),
  lat: real('lat'),
  lng: real('lng'),
  notes: text('notes'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
})

export const proposals = sqliteTable('proposals', {
  id: text('id').primaryKey(),
  clientId: text('client_id').notNull().references(() => clients.id),
  title: text('title').notNull(),
  value: real('value').notNull(),
  status: text('status', {
    enum: ['draft', 'sent', 'in_review', 'accepted', 'lost'],
  }).default('draft').notNull(),
  sentAt: integer('sent_at', { mode: 'timestamp' }),
  expectedCloseDate: integer('expected_close_date', { mode: 'timestamp' }),
  followUpDate: integer('follow_up_date', { mode: 'timestamp' }),
  lostReason: text('lost_reason'),
  notes: text('notes'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
})

export const visits = sqliteTable('visits', {
  id: text('id').primaryKey(),
  clientId: text('client_id').notNull().references(() => clients.id),
  scheduledAt: integer('scheduled_at', { mode: 'timestamp' }),
  completedAt: integer('completed_at', { mode: 'timestamp' }),
  checkInLat: real('check_in_lat'),
  checkInLng: real('check_in_lng'),
  // raw transcript from Whisper or typed by salesperson
  transcription: text('transcription'),
  // AI-generated structured summary
  aiSummary: text('ai_summary'),
  // JSON arrays stored as text
  topicsDiscussed: text('topics_discussed'),
  commitmentsMade: text('commitments_made'),
  nextAction: text('next_action'),
  nextActionDate: integer('next_action_date', { mode: 'timestamp' }),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
})

export const conversations = sqliteTable('conversations', {
  id: text('id').primaryKey(),
  clientId: text('client_id').references(() => clients.id),
  // original Evolution API message id (deduplication)
  messageId: text('message_id').notNull().unique(),
  direction: text('direction', { enum: ['inbound', 'outbound'] }).notNull(),
  content: text('content').notNull(),
  // raw phone number from Evolution API
  phone: text('phone').notNull(),
  timestamp: integer('timestamp', { mode: 'timestamp' }).notNull(),
  // JSON with AI insights after processing
  aiInsights: text('ai_insights'),
  processed: integer('processed', { mode: 'boolean' }).default(false).notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
})
