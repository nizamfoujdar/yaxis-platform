import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()
router.use(requireAuth('admin'))

// GET /api/staff — every staff/admin user, for lead-assignment dropdowns
router.get('/', async (_req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT id, email, full_name, role, created_at FROM users
        WHERE role IN ('admin', 'staff') ORDER BY full_name`
    )
    res.json({ ok: true, staff: rows })
  } catch (e) { next(e) }
})

// POST /api/staff  { email, full_name }
// Same claim-on-signup pattern as developers/partners — provisions a
// passwordless role='staff' account the team member claims via /api/auth/signup.
router.post('/', async (req, res, next) => {
  try {
    const { email, full_name } = req.body || {}
    if (!email || !full_name) return res.status(400).json({ ok: false, error: 'email and full_name are required' })
    const normalizedEmail = email.toLowerCase().trim()
    const existing = await q('SELECT id, role FROM users WHERE email = $1', [normalizedEmail])
    if (existing.rows.length) {
      return res.status(409).json({ ok: false, error: 'A user with this email already exists.' })
    }
    const { rows } = await q(
      `INSERT INTO users (email, full_name, role) VALUES ($1,$2,'staff') RETURNING id, email, full_name, role, created_at`,
      [normalizedEmail, full_name]
    )
    res.status(201).json({ ok: true, staff: rows[0] })
  } catch (e) { next(e) }
})

export default router
