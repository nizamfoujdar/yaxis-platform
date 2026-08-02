import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

async function getOrCreateConversation(session_id, visitor_name, visitor_email) {
  const existing = await q(
    `SELECT id FROM chat_conversations WHERE session_id = $1 AND status = 'open' ORDER BY created_at DESC LIMIT 1`,
    [session_id]
  )
  if (existing.rows.length) {
    if (visitor_name || visitor_email) {
      await q('UPDATE chat_conversations SET visitor_name = COALESCE($1, visitor_name), visitor_email = COALESCE($2, visitor_email) WHERE id = $3',
        [visitor_name || null, visitor_email || null, existing.rows[0].id])
    }
    return existing.rows[0].id
  }
  const created = await q(
    `INSERT INTO chat_conversations (session_id, visitor_name, visitor_email) VALUES ($1,$2,$3) RETURNING id`,
    [session_id, visitor_name || null, visitor_email || null]
  )
  return created.rows[0].id
}

// POST /api/chat/messages  { session_id, body, visitor_name?, visitor_email? }  (public)
router.post('/messages', async (req, res, next) => {
  try {
    const { session_id, body, visitor_name, visitor_email } = req.body || {}
    if (!session_id || !body || !body.trim()) {
      return res.status(400).json({ ok: false, error: 'session_id and body are required' })
    }
    const conversationId = await getOrCreateConversation(session_id, visitor_name, visitor_email)
    const { rows } = await q(
      `INSERT INTO chat_messages (conversation_id, sender, body) VALUES ($1,'visitor',$2)
       RETURNING id, sender, body, staff_name, created_at`,
      [conversationId, body.trim()]
    )
    res.status(201).json({ ok: true, conversation_id: conversationId, message: rows[0] })
  } catch (e) { next(e) }
})

// GET /api/chat/conversations/session/:sessionId  (public) — the visitor's own thread, for polling
router.get('/conversations/session/:sessionId', async (req, res, next) => {
  try {
    const convo = await q(
      `SELECT id, status FROM chat_conversations WHERE session_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [req.params.sessionId]
    )
    if (!convo.rows.length) return res.json({ ok: true, conversation: null, messages: [] })
    const messages = await q(
      `SELECT id, sender, body, staff_name, created_at FROM chat_messages WHERE conversation_id = $1 ORDER BY created_at ASC`,
      [convo.rows[0].id]
    )
    res.json({ ok: true, conversation: convo.rows[0], messages: messages.rows })
  } catch (e) { next(e) }
})

// GET /api/chat/conversations  (admin/staff only) — open conversations, most recently active first
router.get('/conversations', requireAuth('admin', 'staff'), async (_req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT c.id, c.session_id, c.visitor_name, c.visitor_email, c.status, c.created_at,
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
    const convo = await q('SELECT id, session_id, visitor_name, visitor_email, status FROM chat_conversations WHERE id = $1', [req.params.id])
    if (!convo.rows.length) return res.status(404).json({ ok: false, error: 'Conversation not found' })
    const messages = await q(
      `SELECT id, sender, body, staff_name, created_at FROM chat_messages WHERE conversation_id = $1 ORDER BY created_at ASC`,
      [req.params.id]
    )
    res.json({ ok: true, conversation: convo.rows[0], messages: messages.rows })
  } catch (e) { next(e) }
})

// POST /api/chat/conversations/:id/reply  { body }  (admin/staff only)
router.post('/conversations/:id/reply', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { body } = req.body || {}
    if (!body || !body.trim()) return res.status(400).json({ ok: false, error: 'body is required' })
    const { rows } = await q(
      `INSERT INTO chat_messages (conversation_id, sender, body, staff_name) VALUES ($1,'staff',$2,$3)
       RETURNING id, sender, body, staff_name, created_at`,
      [req.params.id, body.trim(), req.user.name || req.user.email]
    )
    res.status(201).json({ ok: true, message: rows[0] })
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
