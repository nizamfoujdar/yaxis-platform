import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

// GET /api/audit-log?actor=&method=&path=&limit=  (admin only)
router.get('/', requireAuth('admin'), async (req, res, next) => {
  try {
    const { actor, method, path } = req.query
    const clauses = []
    const params = []
    if (actor) { params.push(`%${actor}%`); clauses.push(`actor_email ILIKE $${params.length}`) }
    if (method) { params.push(method); clauses.push(`method = $${params.length}`) }
    if (path) { params.push(`%${path}%`); clauses.push(`path ILIKE $${params.length}`) }
    const limit = Math.min(Number(req.query.limit) || 100, 500)
    const { rows } = await q(
      `SELECT id, actor_email, actor_name, actor_role, method, path, status_code, meta, created_at
         FROM audit_log
         ${clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''}
        ORDER BY created_at DESC LIMIT ${limit}`,
      params)
    res.json({ ok: true, entries: rows })
  } catch (e) { next(e) }
})

export default router
