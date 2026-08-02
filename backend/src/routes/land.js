import { Router } from 'express'
import { q } from '../db/pool.js'

const router = Router()

// GET /api/land/teasers — public gated cards only (no landowner identity, no exact location)
router.get('/teasers', async (_req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT id, locality, extent_acres, zoning, expectation
         FROM land_parcels
        WHERE visibility = 'teaser'
        ORDER BY created_at DESC LIMIT 50`)
    res.json({ ok: true, parcels: rows })
  } catch (e) { next(e) }
})

// POST /api/land/intake — landowner submission
router.post('/intake', async (req, res, next) => {
  try {
    const { full_name, email, phone, locality, extent_acres, title_status, expectation, zoning, notes } = req.body || {}
    if (!full_name || !phone || !locality) {
      return res.status(400).json({ ok: false, error: 'full_name, phone and locality are required' })
    }
    const owner = await q(
      `INSERT INTO landowners (full_name, email, phone) VALUES ($1,$2,$3) RETURNING id`,
      [full_name, email || null, phone]
    )
    const parcel = await q(
      `INSERT INTO land_parcels (landowner_id, locality, extent_acres, title_status, expectation, zoning, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id, created_at`,
      [owner.rows[0].id, locality, extent_acres || null, title_status || 'under_verification',
       expectation || 'open', zoning || null, notes || null]
    )
    res.status(201).json({ ok: true, parcel: parcel.rows[0] })
  } catch (e) { next(e) }
})

export default router
