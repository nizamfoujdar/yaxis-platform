import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'
import { NRO_REPATRIATION_LIMIT_USD } from '../lib/repatriation.js'

const router = Router()
router.use(requireAuth('admin', 'staff'))

// GET /api/repatriation-transfers?unit_id= — ops visibility, so someone can
// help a buyer who's approaching the FY limit before they breach it.
router.get('/', async (req, res, next) => {
  try {
    const { unit_id } = req.query
    const { rows } = await q(
      `SELECT t.*, un.unit_label, p.name AS project_name, u.full_name AS owner_name, u.email AS owner_email
         FROM repatriation_transfers t
         JOIN units un ON un.id = t.unit_id
         JOIN projects p ON p.id = un.project_id
         LEFT JOIN users u ON u.id = un.owner_id
        ${unit_id ? 'WHERE t.unit_id = $1' : ''}
        ORDER BY t.transfer_date DESC`,
      unit_id ? [unit_id] : []
    )
    res.json({ ok: true, transfers: rows, limitUsd: NRO_REPATRIATION_LIMIT_USD })
  } catch (e) { next(e) }
})

export default router
