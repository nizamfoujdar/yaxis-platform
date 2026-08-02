import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'
import { slugify, projectFieldsFromBody } from './projects.js'

const router = Router()
router.use(requireAuth())

async function getMyDeveloper(ownerId) {
  const { rows } = await q(
    `SELECT id, name, rera_id, credibility, track_record FROM developers WHERE owner_user_id = $1`,
    [ownerId]
  )
  return rows[0] || null
}

// GET /api/developer-portal/me — this developer's own profile
router.get('/me', async (req, res, next) => {
  try {
    const dev = await getMyDeveloper(req.user.sub)
    if (!dev) return res.status(404).json({ ok: false, error: 'No developer profile linked to this account' })
    res.json({ ok: true, developer: dev })
  } catch (e) { next(e) }
})

// GET /api/developer-portal/projects — this developer's own listings, any status
router.get('/projects', async (req, res, next) => {
  try {
    const dev = await getMyDeveloper(req.user.sub)
    if (!dev) return res.status(404).json({ ok: false, error: 'No developer profile linked to this account' })
    const { rows } = await q(
      `SELECT id, slug, name, micro_market, city, status, price_min_inr, price_max_inr,
              expected_yield, possession_by, property_type, created_at
         FROM projects WHERE developer_id = $1 ORDER BY created_at DESC`,
      [dev.id]
    )
    res.json({ ok: true, projects: rows })
  } catch (e) { next(e) }
})

// POST /api/developer-portal/projects — submit a new listing for review
// Always lands as 'pending_review' regardless of what's posted — a developer
// can't self-publish straight to the public site.
router.post('/projects', async (req, res, next) => {
  try {
    const dev = await getMyDeveloper(req.user.sub)
    if (!dev) return res.status(404).json({ ok: false, error: 'No developer profile linked to this account' })
    const b = { ...(req.body || {}), developer_id: dev.id, status: 'pending_review' }
    if (!b.name) return res.status(400).json({ ok: false, error: 'name is required' })
    const slug = (b.slug && b.slug.trim()) || slugify(b.name)
    const { rows } = await q(
      `INSERT INTO projects (
         slug, name, micro_market, city, developer_id, rera_number, rera_verified,
         price_min_inr, price_max_inr, expected_yield, possession_by, summary, status,
         presentation, configs, area_sqft_min, area_sqft_max, amenities, property_type,
         lat, lng, featured, nearby
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
       RETURNING id, slug, status`,
      [slug, b.name, ...projectFieldsFromBody(b)]
    )
    res.status(201).json({ ok: true, project: rows[0] })
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ ok: false, error: 'A project with this slug already exists — choose another.' })
    next(e)
  }
})

// PATCH /api/developer-portal/projects/:id — edit own listing
// Edits to an already-approved (active) listing stay active — the approval
// gate is for new submissions, not every subsequent update.
router.patch('/projects/:id', async (req, res, next) => {
  try {
    const dev = await getMyDeveloper(req.user.sub)
    if (!dev) return res.status(404).json({ ok: false, error: 'No developer profile linked to this account' })
    const owns = await q('SELECT id, status FROM projects WHERE id = $1 AND developer_id = $2', [req.params.id, dev.id])
    if (!owns.rows.length) return res.status(404).json({ ok: false, error: 'Listing not found' })

    const b = { ...(req.body || {}), developer_id: dev.id, status: owns.rows[0].status }
    if (!b.name) return res.status(400).json({ ok: false, error: 'name is required' })
    const slug = (b.slug && b.slug.trim()) || slugify(b.name)
    const { rows } = await q(
      `UPDATE projects SET
         slug=$1, name=$2, micro_market=$3, city=$4, developer_id=$5, rera_number=$6, rera_verified=$7,
         price_min_inr=$8, price_max_inr=$9, expected_yield=$10, possession_by=$11, summary=$12, status=$13,
         presentation=$14, configs=$15, area_sqft_min=$16, area_sqft_max=$17, amenities=$18, property_type=$19,
         lat=$20, lng=$21, featured=$22, nearby=$23
       WHERE id=$24 RETURNING id, slug, status`,
      [slug, b.name, ...projectFieldsFromBody(b), req.params.id]
    )
    res.json({ ok: true, project: rows[0] })
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ ok: false, error: 'A project with this slug already exists — choose another.' })
    next(e)
  }
})

// GET /api/developer-portal/leads — leads against this developer's own listings
// (leads.interest stores the project name as free text, same convention tours.js uses)
router.get('/leads', async (req, res, next) => {
  try {
    const dev = await getMyDeveloper(req.user.sub)
    if (!dev) return res.status(404).json({ ok: false, error: 'No developer profile linked to this account' })
    const { rows } = await q(
      `SELECT l.id, l.full_name, l.email, l.phone, l.country, l.interest, l.status, l.created_at
         FROM leads l
        WHERE l.interest IN (SELECT name FROM projects WHERE developer_id = $1)
        ORDER BY l.created_at DESC LIMIT 200`,
      [dev.id]
    )
    res.json({ ok: true, leads: rows })
  } catch (e) { next(e) }
})

export default router
