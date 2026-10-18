import { Router } from 'express'
import multer from 'multer'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'
import { buildCMA } from '../lib/cma.js'
import { uploadProjectImage } from '../lib/storage.js'

const router = Router()
const MEDIA_KINDS = ['hero', 'gallery', 'floor_plan', 'walkthrough', 'brochure']
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 12 * 1024 * 1024 } })
export const PROPERTY_STATUSES = ['active', 'sold_out', 'archived', 'pending_review']

export function slugify(name) {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

export function projectFieldsFromBody(b) {
  return [
    b.micro_market || null, b.city || 'Bengaluru', b.developer_id || null,
    b.rera_number || null, !!b.rera_verified,
    b.price_min_inr || null, b.price_max_inr || null, b.expected_yield || null,
    b.possession_by || null, b.summary || null, b.status || 'active',
    JSON.stringify(b.presentation || {}), b.configs || [], b.area_sqft_min || null,
    b.area_sqft_max || null, b.amenities || [], b.property_type || null,
    b.lat || null, b.lng || null, !!b.featured, JSON.stringify(b.nearby || {}),
  ]
}

const SORTS = {
  newest: 'p.created_at DESC',
  price_asc: 'p.price_min_inr ASC',
  price_desc: 'p.price_max_inr DESC',
  yield_desc: 'p.expected_yield DESC NULLS LAST',
  possession_asc: 'p.possession_by ASC NULLS LAST',
  featured: 'p.featured DESC, p.created_at DESC',
  name_asc: 'p.name ASC',
  name_desc: 'p.name DESC',
}

// GET /api/projects?market=&angle=&config=&propertyType=&developer=&featured=&minPrice=&maxPrice=&minYield=&minArea=&maxArea=&rera=&sort=&status=
// status defaults to 'active' (public listing); pass status=all or a specific status for admin views
router.get('/', async (req, res, next) => {
  try {
    const { market, angle, config, propertyType, developer, featured, minPrice, maxPrice, minYield, minArea, maxArea, rera, sort, status } = req.query
    const base = `SELECT p.id, p.slug, p.name, p.micro_market, p.city, p.rera_number, p.status,
                         p.rera_verified, p.price_min_inr, p.price_max_inr, p.expected_yield,
                         p.possession_by, p.summary, p.presentation, p.configs, p.property_type,
                         p.area_sqft_min, p.area_sqft_max, p.amenities, p.lat, p.lng, p.created_at,
                         p.featured, p.nearby, p.developer_id,
                         (SELECT m.url FROM project_media m WHERE m.project_id = p.id AND m.kind = 'hero'
                           ORDER BY m.sort_order LIMIT 1) AS hero_image_url,
                         (SELECT COALESCE(array_agg(m.url ORDER BY m.sort_order), '{}')
                            FROM project_media m WHERE m.project_id = p.id AND m.kind IN ('hero', 'gallery')) AS gallery_urls,
                         d.name AS developer_name, d.credibility
                    FROM projects p LEFT JOIN developers d ON d.id = p.developer_id`
    const clauses = []
    const params = []

    if (!status || status === 'active') clauses.push(`p.status = 'active'`)
    else if (status !== 'all') { params.push(status); clauses.push(`p.status = $${params.length}`) }

    if (market) { params.push(market); clauses.push(`p.micro_market = $${params.length}`) }
    if (angle) { params.push(angle); clauses.push(`p.presentation->>'angle' = $${params.length}`) }
    if (config) { params.push(config); clauses.push(`$${params.length} = ANY(p.configs)`) }
    if (propertyType) { params.push(propertyType); clauses.push(`p.property_type = $${params.length}`) }
    if (developer) { params.push(developer); clauses.push(`d.name = $${params.length}`) }
    if (featured === 'true') { clauses.push(`p.featured = true`) }
    if (minPrice) { params.push(Number(minPrice)); clauses.push(`p.price_max_inr >= $${params.length}`) }
    if (maxPrice) { params.push(Number(maxPrice)); clauses.push(`p.price_min_inr <= $${params.length}`) }
    if (minYield) { params.push(Number(minYield)); clauses.push(`p.expected_yield >= $${params.length}`) }
    if (minArea) { params.push(Number(minArea)); clauses.push(`p.area_sqft_max >= $${params.length}`) }
    if (maxArea) { params.push(Number(maxArea)); clauses.push(`p.area_sqft_min <= $${params.length}`) }
    if (rera === 'true') { clauses.push(`p.rera_verified = true`) }

    const where = clauses.length ? ` WHERE ${clauses.join(' AND ')}` : ''
    const orderBy = SORTS[sort] || SORTS.newest
    const { rows } = await q(`${base}${where} ORDER BY ${orderBy}`, params)
    res.json({ ok: true, projects: rows })
  } catch (e) { next(e) }
})

// POST /api/projects  (admin/staff only) — create a new property listing
router.post('/', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const b = req.body || {}
    if (!b.name) return res.status(400).json({ ok: false, error: 'name is required' })
    if (b.status && !PROPERTY_STATUSES.includes(b.status)) {
      return res.status(400).json({ ok: false, error: `status must be one of ${PROPERTY_STATUSES.join(', ')}` })
    }
    const slug = (b.slug && b.slug.trim()) || slugify(b.name)
    const { rows } = await q(
      `INSERT INTO projects (
         slug, name, micro_market, city, developer_id, rera_number, rera_verified,
         price_min_inr, price_max_inr, expected_yield, possession_by, summary, status,
         presentation, configs, area_sqft_min, area_sqft_max, amenities, property_type,
         lat, lng, featured, nearby
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
       RETURNING id, slug`,
      [slug, b.name, ...projectFieldsFromBody(b)])
    res.status(201).json({ ok: true, project: rows[0] })
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ ok: false, error: 'A project with this slug already exists — choose another.' })
    next(e)
  }
})

// PUT /api/projects/:id  (admin/staff only) — full update of a property listing
router.put('/:id', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const b = req.body || {}
    if (!b.name) return res.status(400).json({ ok: false, error: 'name is required' })
    if (b.status && !PROPERTY_STATUSES.includes(b.status)) {
      return res.status(400).json({ ok: false, error: `status must be one of ${PROPERTY_STATUSES.join(', ')}` })
    }
    const before = await q('SELECT status FROM projects WHERE id = $1', [req.params.id])
    const slug = (b.slug && b.slug.trim()) || slugify(b.name)
    const { rows } = await q(
      `UPDATE projects SET
         slug=$1, name=$2, micro_market=$3, city=$4, developer_id=$5, rera_number=$6, rera_verified=$7,
         price_min_inr=$8, price_max_inr=$9, expected_yield=$10, possession_by=$11, summary=$12, status=$13,
         presentation=$14, configs=$15, area_sqft_min=$16, area_sqft_max=$17, amenities=$18, property_type=$19,
         lat=$20, lng=$21, featured=$22, nearby=$23
       WHERE id=$24 RETURNING id, slug, name, micro_market`,
      [slug, b.name, ...projectFieldsFromBody(b), req.params.id])
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Project not found' })

    // A listing going live for the first time is worth a social post — drafted
    // for review, never sent automatically. See lib/socialPost.js.
    if (before.rows[0]?.status === 'pending_review' && b.status === 'active') {
      const p = rows[0]
      await q(
        `INSERT INTO social_posts (platforms, body, status, source, related_project_id)
         VALUES ($1,$2,'draft','auto',$3)`,
        [['twitter', 'linkedin'],
         `New listing live: ${p.name}${p.micro_market ? ` in ${p.micro_market}` : ''} — RERA-verified, now open for enquiries on Y-AXIS Proptech.`,
         p.id]
      )
    }
    res.json({ ok: true, project: rows[0] })
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ ok: false, error: 'A project with this slug already exists — choose another.' })
    next(e)
  }
})

// GET /api/projects/:slug/similar — same micro-market or investment angle, closest by price
router.get('/:slug/similar', async (req, res, next) => {
  try {
    const cur = await q(
      `SELECT id, micro_market, presentation->>'angle' AS angle, price_min_inr FROM projects WHERE slug = $1`,
      [req.params.slug])
    if (!cur.rows.length) return res.json({ ok: true, projects: [] })
    const { id, micro_market, angle, price_min_inr } = cur.rows[0]
    const { rows } = await q(
      `SELECT p.id, p.slug, p.name, p.micro_market, p.rera_verified, p.price_min_inr, p.price_max_inr,
              p.expected_yield, p.presentation
         FROM projects p
        WHERE p.status = 'active' AND p.id != $1
          AND (p.micro_market = $2 OR p.presentation->>'angle' = $3)
        ORDER BY ABS(p.price_min_inr - $4) ASC
        LIMIT 3`,
      [id, micro_market, angle, price_min_inr])
    res.json({ ok: true, projects: rows })
  } catch (e) { next(e) }
})

// GET /api/projects/:slug/cma — comparative market analysis vs similar listings (admin/staff only)
router.get('/:slug/cma', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const isUuid = /^[0-9a-f-]{36}$/i.test(req.params.slug)
    const cur = await q(
      `SELECT id, slug, name, micro_market, city, property_type, price_min_inr, price_max_inr,
              area_sqft_min, area_sqft_max, expected_yield, rera_verified
         FROM projects WHERE ${isUuid ? 'id' : 'slug'} = $1`, [req.params.slug])
    if (!cur.rows.length) return res.status(404).json({ ok: false, error: 'Not found' })
    const subject = cur.rows[0]

    let comps = await q(
      `SELECT id, slug, name, micro_market, price_min_inr, price_max_inr, area_sqft_min, area_sqft_max,
              expected_yield, rera_verified
         FROM projects
        WHERE id != $1 AND property_type = $2 AND micro_market = $3 AND status IN ('active', 'pending_review')`,
      [subject.id, subject.property_type, subject.micro_market])

    let fallback = null
    if (comps.rows.length < 2) {
      const wider = await q(
        `SELECT id, slug, name, micro_market, price_min_inr, price_max_inr, area_sqft_min, area_sqft_max,
                expected_yield, rera_verified
           FROM projects
          WHERE id != $1 AND property_type = $2 AND status IN ('active', 'pending_review')`,
        [subject.id, subject.property_type])
      if (wider.rows.length > comps.rows.length) { comps = wider; fallback = 'city_wide' }
    }

    res.json({ ok: true, subject, fallback, ...buildCMA(subject, comps.rows) })
  } catch (e) { next(e) }
})

// GET /api/projects/:slug  (slug or uuid)
router.get('/:slug', async (req, res, next) => {
  try {
    const isUuid = /^[0-9a-f-]{36}$/i.test(req.params.slug)
    const { rows } = await q(
      `SELECT p.*, d.name AS developer_name, d.credibility, d.track_record
         FROM projects p LEFT JOIN developers d ON d.id = p.developer_id
        WHERE ${isUuid ? 'p.id' : 'p.slug'} = $1`, [req.params.slug])
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Not found' })
    const media = await q(
      `SELECT id, kind, url, caption, sort_order FROM project_media WHERE project_id = $1 ORDER BY sort_order`,
      [rows[0].id])
    res.json({ ok: true, project: rows[0], media: media.rows })
  } catch (e) { next(e) }
})

// POST /api/projects/:id/media  { kind, url, caption?, sort_order? }  (admin/staff only)
router.post('/:id/media', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { kind, url, caption, sort_order } = req.body || {}
    if (!url || !MEDIA_KINDS.includes(kind)) {
      return res.status(400).json({ ok: false, error: `url is required and kind must be one of ${MEDIA_KINDS.join(', ')}` })
    }
    const { rows } = await q(
      `INSERT INTO project_media (project_id, kind, url, caption, sort_order)
       VALUES ($1,$2,$3,$4,$5) RETURNING id, kind, url, caption, sort_order`,
      [req.params.id, kind, url, caption || null, sort_order || 0])
    res.status(201).json({ ok: true, media: rows[0] })
  } catch (e) { next(e) }
})

// POST /api/projects/:id/media/upload  multipart/form-data: file, kind, caption?, sort_order?  (admin/staff only)
// Same shape as POST /:id/media above, but takes the file itself instead of a
// pre-hosted URL — see lib/storage.js for where it ends up.
router.post('/:id/media/upload', requireAuth('admin', 'staff'), upload.single('file'), async (req, res, next) => {
  try {
    const { kind, caption, sort_order } = req.body || {}
    if (!req.file) return res.status(400).json({ ok: false, error: 'No file was uploaded' })
    if (!MEDIA_KINDS.includes(kind)) {
      return res.status(400).json({ ok: false, error: `kind must be one of ${MEDIA_KINDS.join(', ')}` })
    }
    const { url } = await uploadProjectImage({
      buffer: req.file.buffer, mimetype: req.file.mimetype, projectId: req.params.id, kind,
    })
    const { rows } = await q(
      `INSERT INTO project_media (project_id, kind, url, caption, sort_order)
       VALUES ($1,$2,$3,$4,$5) RETURNING id, kind, url, caption, sort_order`,
      [req.params.id, kind, url, caption || null, sort_order || 0])
    res.status(201).json({ ok: true, media: rows[0] })
  } catch (e) { next(e) }
})

// DELETE /api/projects/:id/media/:mediaId  (admin/staff only)
router.delete('/:id/media/:mediaId', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    await q('DELETE FROM project_media WHERE id = $1 AND project_id = $2', [req.params.mediaId, req.params.id])
    res.json({ ok: true })
  } catch (e) { next(e) }
})

export default router
