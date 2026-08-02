import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()
router.use(requireAuth('admin', 'staff'))

// GET /api/allocations — every pre-launch allocation, with project/partner context
router.get('/', async (_req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT a.id, a.units_allocated, a.units_claimed, a.note, a.created_at,
              p.id AS project_id, p.name AS project_name,
              pt.id AS partner_id, pt.name AS partner_name
         FROM partner_allocations a
         JOIN projects p ON p.id = a.project_id
         JOIN partners pt ON pt.id = a.partner_id
        ORDER BY a.created_at DESC`
    )
    res.json({ ok: true, allocations: rows })
  } catch (e) { next(e) }
})

// POST /api/allocations  { project_id, partner_id, units_allocated, note? }
// Re-posting the same project+partner pair tops up the quota instead of erroring.
router.post('/', async (req, res, next) => {
  try {
    const { project_id, partner_id, units_allocated, note } = req.body || {}
    if (!project_id || !partner_id || !units_allocated) {
      return res.status(400).json({ ok: false, error: 'project_id, partner_id and units_allocated are required' })
    }
    const { rows } = await q(
      `INSERT INTO partner_allocations (project_id, partner_id, units_allocated, note)
       VALUES ($1,$2,$3,$4)
       ON CONFLICT (project_id, partner_id) DO UPDATE SET units_allocated = $3, note = COALESCE($4, partner_allocations.note)
       RETURNING id, project_id, partner_id, units_allocated, units_claimed, note, created_at`,
      [project_id, partner_id, Number(units_allocated), note || null]
    )
    res.status(201).json({ ok: true, allocation: rows[0] })
  } catch (e) { next(e) }
})

// PATCH /api/allocations/:id  { units_claimed }
router.patch('/:id', async (req, res, next) => {
  try {
    const { units_claimed } = req.body || {}
    if (units_claimed === undefined) return res.status(400).json({ ok: false, error: 'units_claimed is required' })
    const { rows } = await q(
      `UPDATE partner_allocations SET units_claimed = $1 WHERE id = $2
       RETURNING id, units_allocated, units_claimed`,
      [Number(units_claimed), req.params.id]
    )
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Allocation not found' })
    res.json({ ok: true, allocation: rows[0] })
  } catch (e) { next(e) }
})

export default router
