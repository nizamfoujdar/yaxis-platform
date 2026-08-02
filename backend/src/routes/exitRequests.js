import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'
import { notifyUnitOwner } from '../lib/notify.js'

const router = Router()
router.use(requireAuth('admin', 'staff'))

const TYPE_LABELS = { resale: 'Resale', repatriation: 'Repatriation' }
const STATUS_LABELS = {
  requested: 'Requested', in_progress: 'In progress', completed: 'Completed', cancelled: 'Cancelled',
}

// GET /api/exit-requests — every request with unit/owner context
router.get('/', async (_req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT e.id, e.request_type, e.status, e.detail, e.target_price_inr, e.admin_note, e.created_at, e.updated_at,
              un.id AS unit_id, un.unit_label, p.name AS project_name,
              u.full_name AS owner_name, u.email AS owner_email
         FROM exit_requests e
         JOIN units un ON un.id = e.unit_id
         JOIN projects p ON p.id = un.project_id
         LEFT JOIN users u ON u.id = un.owner_id
        ORDER BY e.created_at DESC`
    )
    res.json({ ok: true, requests: rows })
  } catch (e) { next(e) }
})

// PATCH /api/exit-requests/:id  { status, admin_note? }
router.patch('/:id', async (req, res, next) => {
  try {
    const { status, admin_note } = req.body || {}
    if (!['requested', 'in_progress', 'completed', 'cancelled'].includes(status)) {
      return res.status(400).json({ ok: false, error: 'invalid status' })
    }
    const { rows } = await q(
      `UPDATE exit_requests SET status = $1, admin_note = $2, updated_at = now()
       WHERE id = $3 RETURNING id, unit_id, request_type, status, detail, target_price_inr, admin_note, created_at, updated_at`,
      [status, admin_note || null, req.params.id]
    )
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Request not found' })
    const reqRow = rows[0]
    await notifyUnitOwner(reqRow.unit_id, {
      subject: `Your ${TYPE_LABELS[reqRow.request_type]} request is now ${STATUS_LABELS[status]}`,
      text: `Hi {{name}},\n\nYour ${TYPE_LABELS[reqRow.request_type].toLowerCase()} request has moved to: ${STATUS_LABELS[status]}.${admin_note ? `\n\nNote from our team: ${admin_note}` : ''}\n\nLog in to your portal for details.\n\n— Y-AXIS`,
    })
    res.json({ ok: true, request: reqRow })
  } catch (e) { next(e) }
})

export default router
