import Anthropic from '@anthropic-ai/sdk'

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

// Cached system prompt — reused across all conversation analyses
const SYSTEM_PROMPT = `Você é um assistente especializado em análise de vendas para o mercado brasileiro.
Analisa conversas de WhatsApp entre vendedores e clientes B2B e extrai informações estruturadas.
Responda SEMPRE com JSON válido, sem markdown, sem texto adicional.`

export interface ConversationMessage {
  direction: 'inbound' | 'outbound'
  content: string
  timestamp: Date
}

export interface ConversationInsights {
  dealStatus: 'prospect' | 'active' | 'in_negotiation' | 'proposal_sent' | 'won' | 'lost'
  sentiment: 'positive' | 'neutral' | 'negative'
  topics: string[]
  commitments: Array<{ description: string; dueDate?: string; responsible: 'salesperson' | 'client' }>
  nextAction: string
  nextActionDate?: string
  followUpUrgency: 'high' | 'medium' | 'low'
  attentionScore: number
  summary: string
}

export interface VisitInsights {
  topics: string[]
  commitments: Array<{ description: string; dueDate?: string }>
  nextAction: string
  nextActionDate?: string
  summary: string
  sentiment: 'positive' | 'neutral' | 'negative'
}

export async function analyzeConversation(
  messages: ConversationMessage[],
  clientName: string,
  clientCompany: string
): Promise<ConversationInsights | null> {
  const transcript = messages
    .map(m => `[${m.direction === 'inbound' ? 'Cliente' : 'Vendedor'}]: ${m.content}`)
    .join('\n')

  try {
    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      system: [
        {
          type: 'text',
          text: SYSTEM_PROMPT,
          // Cache system prompt across frequent calls
          cache_control: { type: 'ephemeral' },
        },
      ],
      messages: [
        {
          role: 'user',
          content: `Analise a conversa de WhatsApp com o cliente ${clientName} (${clientCompany}):

${transcript}

Retorne um JSON com exatamente estes campos:
{
  "dealStatus": "prospect|active|in_negotiation|proposal_sent|won|lost",
  "sentiment": "positive|neutral|negative",
  "topics": ["array de tópicos discutidos"],
  "commitments": [{"description": "texto", "dueDate": "YYYY-MM-DD ou null", "responsible": "salesperson|client"}],
  "nextAction": "próxima ação clara para o vendedor",
  "nextActionDate": "YYYY-MM-DD ou null",
  "followUpUrgency": "high|medium|low",
  "attentionScore": 0-100,
  "summary": "resumo em 1-2 frases"
}`,
        },
      ],
    })

    const text = response.content[0].type === 'text' ? response.content[0].text : ''
    return JSON.parse(text) as ConversationInsights
  } catch {
    return null
  }
}

export async function analyzeVisitTranscription(transcription: string): Promise<VisitInsights | null> {
  try {
    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      system: [
        {
          type: 'text',
          text: SYSTEM_PROMPT,
          cache_control: { type: 'ephemeral' },
        },
      ],
      messages: [
        {
          role: 'user',
          content: `O vendedor gravou o seguinte relato após uma visita ao cliente:

"${transcription}"

Extraia as informações e retorne um JSON com exatamente estes campos:
{
  "topics": ["tópicos discutidos na visita"],
  "commitments": [{"description": "compromisso assumido", "dueDate": "YYYY-MM-DD ou null"}],
  "nextAction": "próxima ação para o vendedor",
  "nextActionDate": "YYYY-MM-DD ou null",
  "summary": "resumo estruturado da visita em 2-3 frases",
  "sentiment": "positive|neutral|negative"
}`,
        },
      ],
    })

    const text = response.content[0].type === 'text' ? response.content[0].text : ''
    return JSON.parse(text) as VisitInsights
  } catch {
    return null
  }
}

export function computeAttentionScore(params: {
  tier: 'A' | 'B' | 'C'
  daysSinceContact: number
  hasOverdueFollowUp: boolean
  aiScore?: number
}): number {
  const { tier, daysSinceContact, hasOverdueFollowUp, aiScore } = params

  // Base from days without contact (0–40 pts)
  const contactScore = Math.min(daysSinceContact * 1.5, 40)

  // Overdue follow-up (0 or 25 pts)
  const followUpScore = hasOverdueFollowUp ? 25 : 0

  // AI-detected urgency (0–25 pts)
  const aiContribution = aiScore ? aiScore * 0.25 : 0

  const raw = contactScore + followUpScore + aiContribution

  // Tier multiplier: A clients always prioritized
  const multiplier = tier === 'A' ? 1.5 : tier === 'B' ? 1.2 : 1.0

  return Math.min(Math.round(raw * multiplier), 100)
}
