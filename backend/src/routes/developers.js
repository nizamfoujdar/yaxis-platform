import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

// GET /api/developers
router.get('/', async (_req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT d.id, d.name, d.rera_id, d.credibility, d.owner_user_id, u.email AS owner_email, u.full_name AS owner_name
         FROM developers d LEFT JOIN users u ON u.id = d.owner_user_id
        ORDER BY d.name`)
    res.json({ ok: true, developers: rows })
  } catch (e) { next(e) }
})

// POST /api/developers  { name, rera_id?, credibility?, owner_email?, owner_name? }  (admin/staff only)
// owner_email links (or provisions a passwordless account for) the developer's own login —
// same claim-on-signup pattern as units→buyers.
router.post('/', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { name, rera_id, credibility, owner_email, owner_name } = req.body || {}
    if (!name) return res.status(400).json({ ok: false, error: 'name is required' })

    let ownerId = null
    if (owner_email) {
      const normalizedEmail = owner_email.toLowerCase().trim()
      const existing = await q('SELECT id FROM users WHERE email = $1', [normalizedEmail])
      ownerId = existing.rows[0]?.id
      if (!ownerId) {
        const created = await q(
          `INSERT INTO users (email, full_name, role) VALUES ($1,$2,'developer_partner') RETURNING id`,
          [normalizedEmail, owner_name || name])
        ownerId = created.rows[0].id
      }
    }

    const { rows } = await q(
      `INSERT INTO developers (name, rera_id, credibility, owner_user_id) VALUES ($1,$2,$3,$4)
       RETURNING id, name, rera_id, credibility, owner_user_id`,
      [name, rera_id || null, credibility || null, ownerId])
    res.status(201).json({ ok: true, developer: { ...rows[0], owner_email: owner_email || null, owner_name: owner_name || null } })
  } catch (e) { next(e) }
})

export default router
