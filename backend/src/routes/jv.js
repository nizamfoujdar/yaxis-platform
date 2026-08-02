import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

// GET /api/jv/mandates — active developer requirements (anonymised)
router.get('/mandates', async (_req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT m.id, m.requirement, m.min_acres, m.localities, m.deal_type
         FROM developer_mandates m WHERE m.active ORDER BY m.created_at DESC LIMIT 50`)
    res.json({ ok: true, mandates: rows })
  } catch (e) { next(e) }
})

// GET /api/jv/deals — pipeline (admin/staff only)
router.get('/deals', requireAuth('admin', 'staff'), async (_req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT j.*, p.locality, p.extent_acres, d.name AS developer_name
         FROM jv_deals j
         LEFT JOIN land_parcels p ON p.id = j.parcel_id
         LEFT JOIN developers d ON d.id = j.developer_id
        ORDER BY j.created_at DESC`)
    res.json({ ok: true, deals: rows })
  } catch (e) { next(e) }
})

// POST /api/jv/deals/:id/stage  { to_stage, note } (admin/staff only)
router.post('/deals/:id/stage', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { to_stage, note } = req.body || {}
    const valid = ['sourcing', 'title_dd', 'feasibility', 'term_sheet', 'agreement']
    if (!valid.includes(to_stage)) {
      return res.status(400).json({ ok: false, error: `to_stage must be one of ${valid.join(', ')}` })
    }
    const cur = await q('SELECT stage FROM jv_deals WHERE id = $1', [req.params.id])
    if (!cur.rows.length) return res.status(404).json({ ok: false, error: 'Deal not found' })
    await q('UPDATE jv_deals SET stage = $1 WHERE id = $2', [to_stage, req.params.id])
    await q(
      `INSERT INTO deal_stage_events (deal_id, from_stage, to_stage, note) VALUES ($1,$2,$3,$4)`,
      [req.params.id, cur.rows[0].stage, to_stage, note || null]
    )
    res.json({ ok: true, stage: to_stage })
  } catch (e) { next(e) }
})

export default router
