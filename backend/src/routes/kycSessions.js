import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'
import { notifyUnitOwner } from '../lib/notify.js'

const router = Router()
router.use(requireAuth('admin', 'staff'))

// GET /api/kyc-sessions?unit_id= — every session, optionally scoped to one unit
router.get('/', async (req, res, next) => {
  try {
    const { unit_id } = req.query
    const { rows } = await q(
      `SELECT k.*, un.unit_label, p.name AS project_name, u.full_name AS owner_name, u.email AS owner_email
         FROM kyc_sessions k
         JOIN units un ON un.id = k.unit_id
         JOIN projects p ON p.id = un.project_id
         LEFT JOIN users u ON u.id = un.owner_id
        ${unit_id ? 'WHERE k.unit_id = $1' : ''}
        ORDER BY k.created_at DESC`,
      unit_id ? [unit_id] : []
    )
    res.json({ ok: true, sessions: rows })
  } catch (e) { next(e) }
})

// PATCH /api/kyc-sessions/:id  { status, scheduled_at?, meeting_link?, verifier_name?, admin_note? }
router.patch('/:id', async (req, res, next) => {
  try {
    const { status, scheduled_at, meeting_link, verifier_name, admin_note } = req.body || {}
    if (!['requested', 'scheduled', 'completed', 'verified', 'rejected'].includes(status)) {
      return res.status(400).json({ ok: false, error: 'invalid status' })
    }
    const { rows } = await q(
      `UPDATE kyc_sessions SET status = $1, scheduled_at = COALESCE($2, scheduled_at),
              meeting_link = COALESCE($3, meeting_link), verifier_name = COALESCE($4, verifier_name),
              admin_note = COALESCE($5, admin_note), updated_at = now()
       WHERE id = $6 RETURNING *`,
      [status, scheduled_at || null, meeting_link || null, verifier_name || null, admin_note || null, req.params.id]
    )
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Session not found' })
    const session = rows[0]

    if (status === 'scheduled') {
      await notifyUnitOwner(session.unit_id, {
        subject: `Your video KYC call is scheduled`,
        text: `Hi {{name}},\n\nYour video KYC session is scheduled for ${session.scheduled_at ? new Date(session.scheduled_at).toLocaleString('en-IN') : 'the time our team confirmed with you'}.${session.meeting_link ? `\n\nJoin here: ${session.meeting_link}` : ''}\n\n— Y-AXIS`,
      })
    } else if (status === 'verified' || status === 'rejected') {
      await notifyUnitOwner(session.unit_id, {
        subject: status === 'verified' ? `Your KYC is verified` : `Your KYC needs another look`,
        text: status === 'verified'
          ? `Hi {{name}},\n\nYour video KYC session is complete and verified — no further action needed on this.\n\n— Y-AXIS`
          : `Hi {{name}},\n\nWe weren't able to verify your KYC from this session.${admin_note ? ` Note from our team: ${admin_note}` : ''} Please request a new session when ready.\n\n— Y-AXIS`,
      })
    }
    res.json({ ok: true, session })
  } catch (e) { next(e) }
})

export default router
