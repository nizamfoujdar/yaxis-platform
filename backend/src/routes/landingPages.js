import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

function slugify(input) {
  return input.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

// GET /api/landing-pages  (admin/staff only) — every page, for management
router.get('/', requireAuth('admin', 'staff'), async (_req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT id, slug, headline, subheadline, active, view_count, referral_code, created_at
         FROM landing_pages ORDER BY created_at DESC`
    )
    res.json({ ok: true, pages: rows })
  } catch (e) { next(e) }
})

// POST /api/landing-pages  (admin/staff only)
router.post('/', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { slug, headline, subheadline, hero_image_url, body, cta_label, default_interest, referral_code } = req.body || {}
    if (!headline) return res.status(400).json({ ok: false, error: 'headline is required' })
    const finalSlug = (slug && slug.trim()) || slugify(headline)
    if (!finalSlug) return res.status(400).json({ ok: false, error: 'Could not derive a slug from that headline' })
    const { rows } = await q(
      `INSERT INTO landing_pages (slug, headline, subheadline, hero_image_url, body, cta_label, default_interest, referral_code, created_by)
       VALUES ($1,$2,$3,$4,$5,COALESCE($6,'Request a call'),COALESCE($7,'explorer'),$8,$9)
       RETURNING id, slug, headline, subheadline, active, view_count, referral_code, created_at`,
      [finalSlug, headline, subheadline || null, hero_image_url || null, body || null,
       cta_label || null, default_interest || null, referral_code || null, req.user.name || req.user.email]
    )
    res.status(201).json({ ok: true, page: rows[0] })
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ ok: false, error: 'A landing page with this slug already exists — choose another.' })
    next(e)
  }
})

// PUT /api/landing-pages/:id  (admin/staff only)
router.put('/:id', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { headline, subheadline, hero_image_url, body, cta_label, default_interest, referral_code, active } = req.body || {}
    if (!headline) return res.status(400).json({ ok: false, error: 'headline is required' })
    const { rows } = await q(
      `UPDATE landing_pages SET
         headline=$1, subheadline=$2, hero_image_url=$3, body=$4, cta_label=$5,
         default_interest=$6, referral_code=$7, active=$8
       WHERE id=$9 RETURNING id, slug, headline, subheadline, active, view_count, referral_code, created_at`,
      [headline, subheadline || null, hero_image_url || null, body || null,
       cta_label || 'Request a call', default_interest || 'explorer', referral_code || null, active !== false, req.params.id]
    )
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Landing page not found' })
    res.json({ ok: true, page: rows[0] })
  } catch (e) { next(e) }
})

// GET /api/landing-pages/:slug  (public) — increments the view counter
router.get('/:slug', async (req, res, next) => {
  try {
    const { rows } = await q(
      `UPDATE landing_pages SET view_count = view_count + 1
       WHERE slug = $1 AND active = true
       RETURNING id, slug, headline, subheadline, hero_image_url, body, cta_label, default_interest, referral_code`,
      [req.params.slug]
    )
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Not found' })
    res.json({ ok: true, page: rows[0] })
  } catch (e) { next(e) }
})

export default router
