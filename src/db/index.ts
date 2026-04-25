import { drizzle } from 'drizzle-orm/bun-sqlite'
import { Database } from 'bun:sqlite'
import * as schema from './schema'

const sqlite = new Database(process.env.DB_PATH || './sales.db')
sqlite.exec('PRAGMA journal_mode = WAL;')
sqlite.exec('PRAGMA foreign_keys = ON;')

export const db = drizzle(sqlite, { schema })

// Create tables on startup (idempotent)
export function initDb() {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS clients (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      company TEXT NOT NULL,
      cnpj TEXT,
      phone TEXT NOT NULL UNIQUE,
      email TEXT,
      status TEXT NOT NULL DEFAULT 'prospect',
      tier TEXT NOT NULL DEFAULT 'C',
      attention_score REAL NOT NULL DEFAULT 0,
      last_contact_date INTEGER,
      address TEXT,
      lat REAL,
      lng REAL,
      notes TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS proposals (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES clients(id),
      title TEXT NOT NULL,
      value REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      sent_at INTEGER,
      expected_close_date INTEGER,
      follow_up_date INTEGER,
      lost_reason TEXT,
      notes TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS visits (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES clients(id),
      scheduled_at INTEGER,
      completed_at INTEGER,
      check_in_lat REAL,
      check_in_lng REAL,
      transcription TEXT,
      ai_summary TEXT,
      topics_discussed TEXT,
      commitments_made TEXT,
      next_action TEXT,
      next_action_date INTEGER,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      client_id TEXT REFERENCES clients(id),
      message_id TEXT NOT NULL UNIQUE,
      direction TEXT NOT NULL,
      content TEXT NOT NULL,
      phone TEXT NOT NULL,
      timestamp INTEGER NOT NULL,
      ai_insights TEXT,
      processed INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );
  `)
}
