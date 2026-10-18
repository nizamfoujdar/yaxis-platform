import { Router } from 'express'
import { q } from '../db/pool.js'
import { onLeadCreated } from '../lib/leadIntake.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

// GET /api/resale-listings?micro_market=&max_price_inr= — PUBLIC, published only
router.get('/', async (req, res, next) => {
  try {
    const { micro_market, max_price_inr } = req.query
    const clauses = [`r.status = 'published'`]
    const params = []
    if (micro_market) { params.push(micro_market); clauses.push(`p.micro_market ILIKE $${params.length}`) }
    if (max_price_inr) { params.push(Number(max_price_inr)); clauses.push(`r.asking_price_inr <= $${params.length}`) }
    const { rows } = await q(
      `SELECT r.id, r.asking_price_inr, r.available_from, r.description, r.created_at,
              p.name AS project_name, p.slug AS project_slug, p.micro_market, p.city, p.hero_image,
              un.unit_label
         FROM resale_listings r
         JOIN units un ON un.id = r.unit_id
         JOIN projects p ON p.id = un.project_id
        WHERE ${clauses.join(' AND ')}
        ORDER BY r.created_at DESC LIMIT 200`,
      params
    )
    res.json({ ok: true, listings: rows })
  } catch (e) { next(e) }
})

// GET /api/resale-listings/:id — PUBLIC, published only (detail view)
router.get('/:id', async (req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT r.id, r.asking_price_inr, r.available_from, r.description, r.created_at,
              p.name AS project_name, p.slug AS project_slug, p.micro_market, p.city, p.hero_image,
              un.unit_label
         FROM resale_listings r
         JOIN units un ON un.id = r.unit_id
         JOIN projects p ON p.id = un.project_id
        WHERE r.id = $1 AND r.status = 'published'`,
      [req.params.id]
    )
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Listing not found' })
    res.json({ ok: true, listing: rows[0] })
  } catch (e) { next(e) }
})

// POST /api/resale-listings/:id/enquiries  { full_name, email, phone?, message? } — PUBLIC
router.post('/:id/enquiries', async (req, res, next) => {
  try {
    const listing = await q(`SELECT id FROM resale_listings WHERE id = $1 AND status = 'published'`, [req.params.id])
    if (!listing.rows.length) return res.status(404).json({ ok: false, error: 'Listing not found' })
    const { full_name, email, phone, message, source, referral_code } = req.body || {}
    if (!full_name || !email) return res.status(400).json({ ok: false, error: 'full_name and email are required' })

    const lead = await q(
      `INSERT INTO leads (full_name, email, phone, interest, message, client_type, vertical, source, referral_code)
       VALUES ($1,$2,$3,'resale',$4,'nri','channel_partner',$5,$6) RETURNING id`,
      [full_name, email, phone || null, message || null, source || 'website', referral_code || null]
    )
    await onLeadCreated(lead.rows[0].id)
    const { rows } = await q(
      `INSERT INTO resale_enquiries (listing_id, lead_id, full_name, email, phone, message)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, created_at`,
      [req.params.id, lead.rows[0].id, full_name, email, phone || null, message || null]
    )
    res.status(201).json({ ok: true, enquiry: rows[0] })
  } catch (e) { next(e) }
})

// GET /api/resale-listings-admin?status=  (admin/staff only) — every listing, for moderation
router.get('/admin/all', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { status } = req.query
    const { rows } = await q(
      `SELECT r.*, p.name AS project_name, un.unit_label, u.full_name AS owner_name, u.email AS owner_email
         FROM resale_listings r
         JOIN units un ON un.id = r.unit_id
         JOIN projects p ON p.id = un.project_id
         LEFT JOIN users u ON u.id = un.owner_id
        ${status ? 'WHERE r.status = $1' : ''}
        ORDER BY r.created_at DESC`,
      status ? [status] : []
    )
    res.json({ ok: true, listings: rows })
  } catch (e) { next(e) }
})

// PATCH /api/resale-listings-admin/:id  { status, admin_note? }  (admin/staff only)
router.patch('/admin/:id', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { status, admin_note } = req.body || {}
    if (!['published', 'sold', 'withdrawn', 'rejected'].includes(status)) {
      return res.status(400).json({ ok: false, error: 'invalid status' })
    }
    const { rows } = await q(
      `UPDATE resale_listings SET status = $1, admin_note = COALESCE($2, admin_note), updated_at = now()
       WHERE id = $3 RETURNING *`,
      [status, admin_note || null, req.params.id]
    )
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Listing not found' })
    res.json({ ok: true, listing: rows[0] })
  } catch (e) { next(e) }
})

export default router
