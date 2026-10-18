import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'
import { notifyUnitOwner } from '../lib/notify.js'

const router = Router()
router.use(requireAuth('admin', 'staff'))

// GET /api/society-votes/liaison-subscriptions — active liaison subscriptions, for ops visibility
router.get('/liaison-subscriptions', async (_req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT s.unit_id, s.status, s.started_at, un.unit_label, p.name AS project_name,
              u.full_name AS owner_name, u.email AS owner_email
         FROM society_liaison_subscriptions s
         JOIN units un ON un.id = s.unit_id
         JOIN projects p ON p.id = un.project_id
         LEFT JOIN users u ON u.id = un.owner_id
        WHERE s.status = 'active'
        ORDER BY s.started_at DESC`
    )
    res.json({ ok: true, subscriptions: rows })
  } catch (e) { next(e) }
})

// GET /api/society-votes?unit_id= — voting-proxy instructions, optionally scoped to one unit
router.get('/', async (req, res, next) => {
  try {
    const { unit_id } = req.query
    const { rows } = await q(
      `SELECT v.*, un.unit_label, p.name AS project_name, u.full_name AS owner_name, u.email AS owner_email
         FROM society_votes v
         JOIN units un ON un.id = v.unit_id
         JOIN projects p ON p.id = un.project_id
         LEFT JOIN users u ON u.id = un.owner_id
        ${unit_id ? 'WHERE v.unit_id = $1' : ''}
        ORDER BY v.created_at DESC`,
      unit_id ? [unit_id] : []
    )
    res.json({ ok: true, votes: rows })
  } catch (e) { next(e) }
})

// PATCH /api/society-votes/:id  { status: 'voted' | 'cancelled', voted_by?, outcome_note? }
// The liaison records that they cast the buyer's instruction at the meeting.
router.patch('/:id', async (req, res, next) => {
  try {
    const { status, voted_by, outcome_note } = req.body || {}
    if (!['voted', 'cancelled'].includes(status)) {
      return res.status(400).json({ ok: false, error: 'status must be voted or cancelled' })
    }
    const { rows } = await q(
      `UPDATE society_votes SET status = $1, voted_by = COALESCE($2, voted_by), outcome_note = COALESCE($3, outcome_note), updated_at = now()
       WHERE id = $4 RETURNING *`,
      [status, voted_by || null, outcome_note || null, req.params.id]
    )
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Vote not found' })
    const vote = rows[0]
    if (status === 'voted') {
      await notifyUnitOwner(vote.unit_id, {
        subject: `Your proxy vote was cast: ${vote.agenda_title}`,
        text: `Hi {{name}},\n\nYour instruction (${vote.buyer_instruction}) on "${vote.agenda_title}" was cast at the meeting${vote.voted_by ? ` by ${vote.voted_by}` : ''}.${outcome_note ? `\n\nOutcome: ${outcome_note}` : ''}\n\n— Y-AXIS`,
      })
    }
    res.json({ ok: true, vote })
  } catch (e) { next(e) }
})

export default router
