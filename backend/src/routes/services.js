import { Router } from 'express'
import { q } from '../db/pool.js'
import { onLeadCreated } from '../lib/leadIntake.js'

const router = Router()

// GET /api/services?audience=nri|resident
router.get('/', async (req, res, next) => {
  try {
    const { audience } = req.query
    const sql = audience
      ? `SELECT * FROM services WHERE active AND (audience = 'both' OR audience = $1) ORDER BY sort_order`
      : `SELECT * FROM services WHERE active ORDER BY sort_order`
    const { rows } = await q(sql, audience ? [audience] : [])
    res.json({ ok: true, services: rows })
  } catch (e) { next(e) }
})

// POST /api/services/request  { service_slug, full_name, email, phone?, country?, client_type?, detail? }
router.post('/request', async (req, res, next) => {
  try {
    const { service_slug, full_name, email, phone, country, client_type, detail } = req.body || {}
    if (!service_slug || !full_name || !email) {
      return res.status(400).json({ ok: false, error: 'service_slug, full_name and email are required' })
    }
    const svc = await q('SELECT id, name FROM services WHERE slug = $1', [service_slug])
    if (!svc.rows.length) return res.status(404).json({ ok: false, error: 'Unknown service' })

    const lead = await q(
      `INSERT INTO leads (full_name, email, phone, country, interest, message, client_type, vertical)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'services') RETURNING id`,
      [full_name, email, phone || null, country || null, service_slug, detail || null, client_type || 'resident']
    )
    await onLeadCreated(lead.rows[0].id)
    const sr = await q(
      `INSERT INTO service_requests (service_id, lead_id, detail)
       VALUES ($1,$2,$3) RETURNING id, created_at`,
      [svc.rows[0].id, lead.rows[0].id, detail || null]
    )
    res.status(201).json({ ok: true, request: sr.rows[0], service: svc.rows[0].name })
  } catch (e) { next(e) }
})

export default router
