import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()
router.use(requireAuth('admin', 'staff'))

// GET /api/subscriptions — every membership, with buyer context
router.get('/', async (_req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT s.id, s.tier, s.status, s.amount_inr, s.provider, s.started_at, s.renews_at, s.cancelled_at,
              u.full_name AS user_name, u.email AS user_email
         FROM subscriptions s JOIN users u ON u.id = s.user_id
        ORDER BY s.started_at DESC`
    )
    res.json({ ok: true, subscriptions: rows })
  } catch (e) { next(e) }
})

export default router
