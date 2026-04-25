// Evolution API v2 client
// Docs: https://doc.evolution-api.com

const BASE_URL = process.env.EVOLUTION_API_URL || 'http://localhost:8080'
const API_KEY = process.env.EVOLUTION_API_KEY || ''
const INSTANCE = process.env.EVOLUTION_INSTANCE || 'brisk-sales'

async function evFetch(path: string, options: RequestInit = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      apikey: API_KEY,
      ...options.headers,
    },
  })

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`Evolution API error ${res.status}: ${text}`)
  }

  return res.json()
}

export interface EvolutionMessage {
  key: {
    remoteJid: string
    fromMe: boolean
    id: string
  }
  message?: {
    conversation?: string
    extendedTextMessage?: { text: string }
    audioMessage?: { url: string }
  }
  messageTimestamp: number
  pushName?: string
}

// Extract text content from Evolution API message object
export function extractMessageText(message: EvolutionMessage): string | null {
  return (
    message.message?.conversation ||
    message.message?.extendedTextMessage?.text ||
    null
  )
}

// Normalize WhatsApp JID to plain phone number
export function jidToPhone(jid: string): string {
  return jid.replace('@s.whatsapp.net', '').replace('@g.us', '')
}

export async function sendTextMessage(phone: string, text: string) {
  return evFetch(`/message/sendText/${INSTANCE}`, {
    method: 'POST',
    body: JSON.stringify({
      number: phone,
      text,
    }),
  })
}

export async function fetchRecentMessages(phone: string, limit = 20) {
  return evFetch(`/chat/findMessages/${INSTANCE}`, {
    method: 'POST',
    body: JSON.stringify({
      where: { key: { remoteJid: `${phone}@s.whatsapp.net` } },
      limit,
    }),
  })
}

export async function getInstanceStatus() {
  return evFetch(`/instance/connectionState/${INSTANCE}`)
}

// Register webhook URL in Evolution API
export async function registerWebhook(webhookUrl: string) {
  return evFetch(`/webhook/set/${INSTANCE}`, {
    method: 'POST',
    body: JSON.stringify({
      webhook: {
        enabled: true,
        url: webhookUrl,
        webhookByEvents: false,
        webhookBase64: false,
        events: ['MESSAGES_UPSERT', 'CONNECTION_UPDATE'],
      },
    }),
  })
}
