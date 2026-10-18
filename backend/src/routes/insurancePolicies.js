import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()
router.use(requireAuth('admin', 'staff'))

// GET /api/insurance-policies?unit_id= — bound policies, optionally scoped to one unit
router.get('/', async (req, res, next) => {
  try {
    const { unit_id } = req.query
    const { rows } = await q(
      `SELECT i.*, un.unit_label, p.name AS project_name, u.full_name AS owner_name, u.email AS owner_email
         FROM insurance_policies i
         JOIN units un ON un.id = i.unit_id
         JOIN projects p ON p.id = un.project_id
         LEFT JOIN users u ON u.id = un.owner_id
        ${unit_id ? 'WHERE i.unit_id = $1' : ''}
        ORDER BY i.created_at DESC`,
      unit_id ? [unit_id] : []
    )
    res.json({ ok: true, policies: rows })
  } catch (e) { next(e) }
})

// PATCH /api/insurance-policies/:id  { status: 'cancelled' }
router.patch('/:id', async (req, res, next) => {
  try {
    const { status } = req.body || {}
    if (status !== 'cancelled') return res.status(400).json({ ok: false, error: 'status must be cancelled' })
    const { rows } = await q(
      `UPDATE insurance_policies SET status = 'cancelled' WHERE id = $1 RETURNING *`,
      [req.params.id]
    )
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Policy not found' })
    res.json({ ok: true, policy: rows[0] })
  } catch (e) { next(e) }
})

export default router
