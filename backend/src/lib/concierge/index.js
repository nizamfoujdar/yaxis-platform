import Anthropic from '@anthropic-ai/sdk'
import { q } from '../../db/pool.js'
import { SYSTEM_PROMPT } from './prompt.js'
import { TOOLS, runTool } from './tools.js'
import { handOffToTeam } from './handoff.js'

// The AI concierge: answers website chat with Claude, grounded in the site's
// guides and the live listings table, and able to save a lead, request a
// tour, or hand the chat to a person.
//
// Log-until-configured, like the mailer and WhatsApp: with no
// ANTHROPIC_API_KEY the concierge is simply off and chat behaves exactly as it
// did before (instant FAQ answers in the widget, then the team).
const MODEL = process.env.CONCIERGE_MODEL || 'claude-opus-5-5'
// Chat replies are short and mostly lookups — low effort keeps them fast and
// cheap. Raise via env if answers start to feel shallow.
const EFFORT = process.env.CONCIERGE_EFFORT || 'low'
// Cost/abuse guard: after this many AI replies in one conversation, it goes to
// the team. A genuine buyer is well served long before this.
const MAX_AI_REPLIES = Number(process.env.CONCIERGE_MAX_REPLIES) || 30
const MAX_TOOL_ROUNDS = 6
const HISTORY_LIMIT = 40

export function conciergeEnabled() {
  return !!process.env.ANTHROPIC_API_KEY && process.env.CONCIERGE_DISABLED !== 'true'
}

let client = null
const getClient = () => (client ??= new Anthropic({ timeout: 60_000, maxRetries: 2 }))

// Stored chat → API messages. Text only: tool calls from earlier turns aren't
// replayed (their outcome is in the AI's own reply and in the state note), so
// history never carries thinking blocks and is append-only by construction.
function toApiMessages(rows) {
  const out = []
  for (const m of rows) {
    if (m.sender === 'visitor') out.push({ role: 'user', content: m.body })
    else if (m.sender === 'staff') out.push({ role: 'assistant', content: `[${m.staff_name || 'Team member'}, Y-AXIS team, replied:] ${m.body}` })
    else out.push({ role: 'assistant', content: m.body })
  }
  while (out.length && out[0].role !== 'user') out.shift()
  return out
}

// Per-turn facts the model needs but that would break prompt caching if they
// lived in the system prompt. Sent as a mid-conversation system message after
// the visitor's latest message.
function conversationState(convo, tours) {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
  const lines = [`Today in India: ${today}.`]
  lines.push(convo.lead_id
    ? `Contact details already saved: ${convo.visitor_name || '—'}, ${convo.visitor_email || '—'}${convo.visitor_phone ? `, ${convo.visitor_phone}` : ''}. Don't ask for them again.`
    : 'No contact details saved yet.')
  if (tours.length) lines.push(`Tours already requested in this chat: ${tours.map((t) => `${t.tour_type === 'video_chat' ? 'video tour' : 'site visit'} of ${t.name}`).join('; ')}.`)
  if (convo.page_path) lines.push(`The visitor is chatting from the page ${convo.page_path}.`)
  return lines.join('\n')
}

const textOf = (content) => content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim()

async function callClaude(messages) {
  // Server-side fallbacks: if a safety classifier declines, the API re-runs
  // the request on Anthropic's recommended fallback model instead of
  // returning a refusal to a visitor mid-chat.
  return getClient().beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: EFFORT },
    system: [{ type: 'text', text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
    tools: TOOLS,
    cache_control: { type: 'ephemeral' },
    messages,
  })
}

async function saveReply(conversationId, body, meta) {
  const { rows } = await q(
    `INSERT INTO chat_messages (conversation_id, sender, body, meta) VALUES ($1, $2, $3, $4)
     RETURNING id, sender, body, staff_name, created_at`,
    [conversationId, meta.sender || 'ai', body, JSON.stringify(meta)])
  return rows[0]
}

// Generate and store the concierge's reply to the conversation's latest
// visitor message. Never throws: on any failure the chat is handed to the team
// and the visitor is told so, rather than left with a spinner.
export async function replyToVisitor(conversationId) {
  const convo = (await q(
    `SELECT id, session_id, mode, lead_id, visitor_name, visitor_email, visitor_phone, page_path
       FROM chat_conversations WHERE id = $1`, [conversationId])).rows[0]
  if (!convo || convo.mode !== 'ai') return null

  const ctx = { conversationId, sessionId: convo.session_id, actions: [], handedOff: false }
  const usage = { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }
  let servedBy = MODEL
  try {
    const aiCount = (await q(`SELECT count(*)::int AS n FROM chat_messages WHERE conversation_id = $1 AND sender = 'ai'`, [conversationId])).rows[0].n
    if (aiCount >= MAX_AI_REPLIES) {
      await handOffToTeam(conversationId, `Long conversation (${aiCount} AI replies) — needs a person`)
      return saveReply(conversationId, 'I\'ve passed our conversation to a member of the team so they can take it from here — they\'ll reply in this chat.', { sender: 'bot', reason: 'reply_cap' })
    }

    const history = (await q(
      `SELECT sender, body, staff_name FROM (
         SELECT sender, body, staff_name, created_at FROM chat_messages
          WHERE conversation_id = $1 AND sender IN ('visitor', 'ai', 'staff')
          ORDER BY created_at DESC LIMIT $2) t ORDER BY created_at ASC`, [conversationId, HISTORY_LIMIT])).rows
    const tours = (await q(
      `SELECT t.tour_type, p.name FROM tour_requests t JOIN projects p ON p.id = t.project_id
        WHERE t.lead_id = $1 AND t.created_at > now() - interval '30 days'`, [convo.lead_id])).rows
    const messages = toApiMessages(history)
    if (!messages.length) return null
    messages.push({ role: 'system', content: conversationState(convo, convo.lead_id ? tours : []) })

    let response
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      response = await callClaude(messages)
      servedBy = response.model || servedBy
      for (const k of Object.keys(usage)) usage[k] += response.usage?.[k] || 0

      if (response.stop_reason === 'refusal') break
      if (response.stop_reason === 'pause_turn') { messages.push({ role: 'assistant', content: response.content }); continue }
      if (response.stop_reason !== 'tool_use') break

      // Append the whole assistant turn unchanged (thinking blocks included),
      // then every tool result in a single user message.
      messages.push({ role: 'assistant', content: response.content })
      const results = []
      for (const block of response.content.filter((b) => b.type === 'tool_use')) {
        const r = await runTool(block.name, block.input, ctx)
        results.push({ type: 'tool_result', tool_use_id: block.id, content: r.content, is_error: r.isError })
      }
      messages.push({ role: 'user', content: results })
    }

    let body = response ? textOf(response.content) : ''
    if (response?.stop_reason === 'refusal' || !body) {
      if (!ctx.handedOff) await handOffToTeam(conversationId, response?.stop_reason === 'refusal' ? 'AI declined to answer' : 'AI had no answer')
      body ||= 'Let me get a member of the team to help with that — they\'ll reply here shortly.'
    }
    return await saveReply(conversationId, body.slice(0, 4000), {
      model: servedBy, stop_reason: response?.stop_reason, actions: ctx.actions, usage,
    })
  } catch (e) {
    const kind = e instanceof Anthropic.RateLimitError ? 'rate limited'
      : e instanceof Anthropic.AuthenticationError ? 'invalid API key'
      : e instanceof Anthropic.APIError ? `API error ${e.status}`
      : e.message
    console.error(`[concierge] reply failed for conversation ${conversationId}: ${kind}`)
    await handOffToTeam(conversationId, `AI concierge unavailable (${kind})`).catch(() => {})
    return saveReply(conversationId, 'Sorry — I couldn\'t answer just now, so I\'ve passed your message to the team. Someone will reply here shortly.', { sender: 'bot', error: kind, actions: ctx.actions })
      .catch(() => null)
  }
}
