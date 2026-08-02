import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()
router.use(requireAuth('admin', 'staff'))

// GET /api/tenancies — every tenancy with unit/project context, for admin management
router.get('/', async (_req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT t.id, t.tenant_name, t.rent_inr, t.lease_start, t.lease_end, t.status,
              un.id AS unit_id, un.unit_label, p.name AS project_name
         FROM tenancies t
         JOIN units un ON un.id = t.unit_id
         JOIN projects p ON p.id = un.project_id
        ORDER BY t.lease_start DESC NULLS LAST`
    )
    res.json({ ok: true, tenancies: rows })
  } catch (e) { next(e) }
})

// POST /api/tenancies  { unit_id, tenant_name, rent_inr?, lease_start?, lease_end?, status? }
router.post('/', async (req, res, next) => {
  try {
    const { unit_id, tenant_name, rent_inr, lease_start, lease_end, status } = req.body || {}
    if (!unit_id || !tenant_name) {
      return res.status(400).json({ ok: false, error: 'unit_id and tenant_name are required' })
    }
    const { rows } = await q(
      `INSERT INTO tenancies (unit_id, tenant_name, rent_inr, lease_start, lease_end, status)
       VALUES ($1,$2,$3,$4,$5,COALESCE($6,'active'))
       RETURNING id, tenant_name, rent_inr, lease_start, lease_end, status`,
      [unit_id, tenant_name, rent_inr || null, lease_start || null, lease_end || null, status || null]
    )
    res.status(201).json({ ok: true, tenancy: rows[0] })
  } catch (e) { next(e) }
})

// PATCH /api/tenancies/:id  { tenant_name?, rent_inr?, lease_start?, lease_end?, status? }
router.patch('/:id', async (req, res, next) => {
  try {
    const { tenant_name, rent_inr, lease_start, lease_end, status } = req.body || {}
    const { rows } = await q(
      `UPDATE tenancies SET
         tenant_name = COALESCE($1, tenant_name), rent_inr = COALESCE($2, rent_inr),
         lease_start = COALESCE($3, lease_start), lease_end = COALESCE($4, lease_end),
         status = COALESCE($5, status)
       WHERE id = $6 RETURNING id, tenant_name, rent_inr, lease_start, lease_end, status`,
      [tenant_name || null, rent_inr || null, lease_start || null, lease_end || null, status || null, req.params.id]
    )
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Tenancy not found' })
    res.json({ ok: true, tenancy: rows[0] })
  } catch (e) { next(e) }
})

export default router
