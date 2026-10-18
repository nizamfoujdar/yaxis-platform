import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

// GET /api/reviews/published?city=&project_id= — PUBLIC, published only.
// city is matched case-insensitively so "dubai" and "Dubai" both work from a filter chip.
router.get('/published', async (req, res, next) => {
  try {
    const { city, project_id } = req.query
    const clauses = [`r.status = 'published'`]
    const params = []
    if (city) { params.push(city); clauses.push(`r.reviewer_city ILIKE $${params.length}`) }
    if (project_id) { params.push(project_id); clauses.push(`r.project_id = $${params.length}`) }
    const { rows } = await q(
      `SELECT r.id, r.reviewer_name, r.reviewer_city, r.reviewer_country, r.rating, r.review_text, r.created_at,
              p.name AS project_name, p.slug AS project_slug, p.micro_market
         FROM buyer_reviews r JOIN projects p ON p.id = r.project_id
        WHERE ${clauses.join(' AND ')}
        ORDER BY r.created_at DESC LIMIT 200`,
      params
    )
    res.json({ ok: true, reviews: rows })
  } catch (e) { next(e) }
})

// GET /api/reviews/published/cities — distinct cities with a published review, for filter chips
router.get('/published/cities', async (_req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT reviewer_city AS city, count(*)::int AS n
         FROM buyer_reviews WHERE status = 'published'
        GROUP BY reviewer_city ORDER BY n DESC, city ASC`
    )
    res.json({ ok: true, cities: rows })
  } catch (e) { next(e) }
})

// GET /api/reviews?status=&project_id=  (admin/staff only) — every review, for moderation
router.get('/', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { status, project_id } = req.query
    const clauses = []
    const params = []
    if (status) { params.push(status); clauses.push(`r.status = $${params.length}`) }
    if (project_id) { params.push(project_id); clauses.push(`r.project_id = $${params.length}`) }
    const { rows } = await q(
      `SELECT r.*, p.name AS project_name, un.unit_label
         FROM buyer_reviews r
         JOIN projects p ON p.id = r.project_id
         JOIN units un ON un.id = r.unit_id
        ${clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''}
        ORDER BY r.created_at DESC`,
      params
    )
    res.json({ ok: true, reviews: rows })
  } catch (e) { next(e) }
})

// PATCH /api/reviews/:id  { status: 'published' | 'rejected', admin_note? }
router.patch('/:id', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { status, admin_note } = req.body || {}
    if (!['published', 'rejected'].includes(status)) {
      return res.status(400).json({ ok: false, error: 'status must be published or rejected' })
    }
    const { rows } = await q(
      `UPDATE buyer_reviews SET status = $1, admin_note = COALESCE($2, admin_note) WHERE id = $3 RETURNING *`,
      [status, admin_note || null, req.params.id]
    )
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Review not found' })
    res.json({ ok: true, review: rows[0] })
  } catch (e) { next(e) }
})

export default router
