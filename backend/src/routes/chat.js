import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'
import { conciergeEnabled, replyToVisitor } from '../lib/concierge/index.js'
import { alertTeamOnce } from '../lib/concierge/handoff.js'

const router = Router()
const MAX_MESSAGE = 2000
const MSG_COLS = 'id, sender, body, staff_name, created_at'

// A new conversation starts with the AI concierge when it's configured, and
// with the team otherwise. page_path is where the visitor opened the chat.
async function getOrCreateConversation(session_id, visitor_name, visitor_email, page_path) {
  const existing = await q(
    `SELECT id, mode FROM chat_conversations WHERE session_id = $1 AND status = 'open' ORDER BY created_at DESC LIMIT 1`,
    [session_id]
  )
  if (existing.rows.length) {
    await q(`UPDATE chat_conversations SET visitor_name = COALESCE($1, visitor_name), visitor_email = COALESCE($2, visitor_email),
                    page_path = COALESCE($3, page_path) WHERE id = $4`,
      [visitor_name || null, visitor_email || null, page_path || null, existing.rows[0].id])
    return existing.rows[0]
  }
  const created = await q(
    `INSERT INTO chat_conversations (session_id, visitor_name, visitor_email, page_path, mode) VALUES ($1,$2,$3,$4,$5) RETURNING id, mode`,
    [session_id, visitor_name || null, visitor_email || null, page_path || null, conciergeEnabled() ? 'ai' : 'human']
  )
  return created.rows[0]
}

// GET /api/chat/config  (public) — lets the widget know whether the AI concierge is on
router.get('/config', (_req, res) => res.json({ ok: true, ai: conciergeEnabled() }))

// POST /api/chat/messages  { session_id, body, visitor_name?, visitor_email?, page? }  (public)
// With the concierge on, the AI's reply comes back in the same response.
router.post('/messages', async (req, res, next) => {
  try {
    const { session_id, body, visitor_name, visitor_email, page } = req.body || {}
    if (!session_id || typeof body !== 'string' || !body.trim()) {
      return res.status(400).json({ ok: false, error: 'session_id and body are required' })
    }
    if (body.length > MAX_MESSAGE) return res.status(400).json({ ok: false, error: `Messages are limited to ${MAX_MESSAGE} characters` })
    const pagePath = typeof page === 'string' && page.startsWith('/') ? page.slice(0, 200) : null
    const convo = await getOrCreateConversation(String(session_id).slice(0, 100), visitor_name, visitor_email, pagePath)
    const { rows } = await q(
      `INSERT INTO chat_messages (conversation_id, sender, body) VALUES ($1,'visitor',$2) RETURNING ${MSG_COLS}`,
      [convo.id, body.trim()]
    )

    const replies = []
    if (convo.mode === 'ai' && conciergeEnabled()) {
      const reply = await replyToVisitor(convo.id)
      if (reply) replies.push(reply)
    } else {
      await alertTeamOnce(convo.id)
    }
    const mode = (await q('SELECT mode FROM chat_conversations WHERE id = $1', [convo.id])).rows[0].mode
    res.status(201).json({ ok: true, conversation_id: convo.id, message: rows[0], replies, mode })
  } catch (e) { next(e) }
})

// GET /api/chat/conversations/session/:sessionId  (public) — the visitor's own thread, for polling
router.get('/conversations/session/:sessionId', async (req, res, next) => {
  try {
    const convo = await q(
      `SELECT id, status, mode FROM chat_conversations WHERE session_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [req.params.sessionId]
    )
    if (!convo.rows.length) return res.json({ ok: true, conversation: null, messages: [] })
    const messages = await q(
      `SELECT ${MSG_COLS} FROM chat_messages WHERE conversation_id = $1 ORDER BY created_at ASC`,
      [convo.rows[0].id]
    )
    res.json({ ok: true, conversation: convo.rows[0], messages: messages.rows })
  } catch (e) { next(e) }
})

// GET /api/chat/conversations  (admin/staff only) — open conversations, most recently active first
router.get('/conversations', requireAuth('admin', 'staff'), async (_req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT c.id, c.session_id, c.visitor_name, c.visitor_email, c.visitor_phone, c.status, c.created_at,
              c.mode, c.lead_id, c.page_path, c.handoff_reason, c.handoff_at,
              (SELECT sender FROM chat_messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_sender,
              (SELECT body FROM chat_messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message,
              (SELECT MAX(created_at) FROM chat_messages m WHERE m.conversation_id = c.id) AS last_activity
         FROM chat_conversations c
        WHERE c.status = 'open'
        ORDER BY last_activity DESC NULLS LAST`
    )
    res.json({ ok: true, conversations: rows })
  } catch (e) { next(e) }
})

// GET /api/chat/conversations/:id  (admin/staff only) — full thread
router.get('/conversations/:id', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const convo = await q(
      `SELECT id, session_id, visitor_name, visitor_email, visitor_phone, status, mode, lead_id, page_path, handoff_reason, handoff_at
         FROM chat_conversations WHERE id = $1`, [req.params.id])
    if (!convo.rows.length) return res.status(404).json({ ok: false, error: 'Conversation not found' })
    const messages = await q(
      `SELECT ${MSG_COLS}, meta FROM chat_messages WHERE conversation_id = $1 ORDER BY created_at ASC`,
      [req.params.id]
    )
    res.json({ ok: true, conversation: convo.rows[0], messages: messages.rows })
  } catch (e) { next(e) }
})

// POST /api/chat/conversations/:id/reply  { body }  (admin/staff only)
// A staff reply is a takeover: the AI stops answering this conversation.
router.post('/conversations/:id/reply', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { body } = req.body || {}
    if (!body || !body.trim()) return res.status(400).json({ ok: false, error: 'body is required' })
    await q(`UPDATE chat_conversations SET mode = 'human', handoff_at = COALESCE(handoff_at, now()),
                    handoff_reason = COALESCE(handoff_reason, 'Staff took over') WHERE id = $1`, [req.params.id])
    const { rows } = await q(
      `INSERT INTO chat_messages (conversation_id, sender, body, staff_name) VALUES ($1,'staff',$2,$3)
       RETURNING id, sender, body, staff_name, created_at`,
      [req.params.id, body.trim(), req.user.name || req.user.email]
    )
    res.status(201).json({ ok: true, message: rows[0] })
  } catch (e) { next(e) }
})

// POST /api/chat/conversations/:id/mode  { mode: 'ai' | 'human' }  (admin/staff only)
// Hand a conversation back to the AI concierge, or take it over without replying yet.
router.post('/conversations/:id/mode', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { mode } = req.body || {}
    if (!['ai', 'human'].includes(mode)) return res.status(400).json({ ok: false, error: "mode must be 'ai' or 'human'" })
    if (mode === 'ai' && !conciergeEnabled()) return res.status(409).json({ ok: false, error: 'The AI concierge is not configured (ANTHROPIC_API_KEY)' })
    const { rows } = await q(
      `UPDATE chat_conversations
          SET mode = $2,
              handoff_reason = CASE WHEN $2 = 'ai' THEN NULL ELSE COALESCE(handoff_reason, 'Staff took over') END,
              handoff_at = CASE WHEN $2 = 'ai' THEN NULL ELSE COALESCE(handoff_at, now()) END,
              staff_alerted_at = CASE WHEN $2 = 'ai' THEN NULL ELSE staff_alerted_at END
        WHERE id = $1 RETURNING id, mode`, [req.params.id, mode])
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Conversation not found' })
    res.json({ ok: true, conversation: rows[0] })
  } catch (e) { next(e) }
})

// POST /api/chat/conversations/:id/close  (admin/staff only)
router.post('/conversations/:id/close', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { rows } = await q(`UPDATE chat_conversations SET status = 'closed' WHERE id = $1 RETURNING id, status`, [req.params.id])
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Conversation not found' })
    res.json({ ok: true, conversation: rows[0] })
  } catch (e) { next(e) }
})

export default router
