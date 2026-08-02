import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()
router.use(requireAuth('admin', 'staff'))

// GET /api/commissions — every commission with partner/unit context
router.get('/', async (_req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT c.id, c.sale_price_inr, c.commission_rate_pct, c.commission_amount_inr, c.status, c.note, c.created_at, c.paid_at,
              pt.id AS partner_id, pt.name AS partner_name,
              un.id AS unit_id, un.unit_label, p.name AS project_name
         FROM commissions c
         JOIN partners pt ON pt.id = c.partner_id
         JOIN units un ON un.id = c.unit_id
         JOIN projects p ON p.id = un.project_id
        ORDER BY c.created_at DESC`
    )
    res.json({ ok: true, commissions: rows })
  } catch (e) { next(e) }
})

// POST /api/commissions  { partner_id, unit_id, sale_price_inr, commission_rate_pct, note? }
router.post('/', async (req, res, next) => {
  try {
    const { partner_id, unit_id, sale_price_inr, commission_rate_pct, note } = req.body || {}
    if (!partner_id || !unit_id || !sale_price_inr || commission_rate_pct == null) {
      return res.status(400).json({ ok: false, error: 'partner_id, unit_id, sale_price_inr and commission_rate_pct are required' })
    }
    const amount = Math.round(Number(sale_price_inr) * (Number(commission_rate_pct) / 100))
    const { rows } = await q(
      `INSERT INTO commissions (partner_id, unit_id, sale_price_inr, commission_rate_pct, commission_amount_inr, note)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING id, sale_price_inr, commission_rate_pct, commission_amount_inr, status, note, created_at, paid_at`,
      [partner_id, unit_id, sale_price_inr, commission_rate_pct, amount, note || null]
    )
    res.status(201).json({ ok: true, commission: rows[0] })
  } catch (e) { next(e) }
})

// PATCH /api/commissions/:id  { status }
router.patch('/:id', async (req, res, next) => {
  try {
    const { status } = req.body || {}
    if (!['pending', 'approved', 'paid'].includes(status)) {
      return res.status(400).json({ ok: false, error: 'status must be pending, approved or paid' })
    }
    const { rows } = await q(
      `UPDATE commissions SET status = $1, paid_at = CASE WHEN $1 = 'paid' THEN now() ELSE paid_at END
       WHERE id = $2 RETURNING id, status, paid_at`,
      [status, req.params.id]
    )
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Commission not found' })
    res.json({ ok: true, commission: rows[0] })
  } catch (e) { next(e) }
})

export default router
