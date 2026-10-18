import { Router } from 'express'
import { q } from '../db/pool.js'
import { onLeadCreated } from '../lib/leadIntake.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

// POST /api/tours  { project_id, tour_type, preferred_date, preferred_time, full_name, email, phone, role, message }
router.post('/', async (req, res, next) => {
  try {
    const { project_id, tour_type, preferred_date, preferred_time, full_name, email, phone, role, message, source, referral_code } = req.body || {}
    if (!project_id || !full_name || !email) {
      return res.status(400).json({ ok: false, error: 'project_id, full_name and email are required' })
    }
    const proj = await q('SELECT name FROM projects WHERE id = $1', [project_id])
    if (!proj.rows.length) return res.status(404).json({ ok: false, error: 'Project not found' })

    const lead = await q(
      `INSERT INTO leads (full_name, email, phone, interest, message, client_type, vertical, source, referral_code)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [full_name, email, phone || null, proj.rows[0].name,
       `Tour request (${tour_type === 'video_chat' ? 'video call' : 'in person'})${preferred_date ? ` — ${preferred_date} ${preferred_time || ''}`.trim() : ''}${message ? `. ${message}` : ''}`,
       role === 'nri' ? 'nri' : 'domestic', 'channel_partner', source || 'website', referral_code || null]
    )
    await onLeadCreated(lead.rows[0].id)

    const { rows } = await q(
      `INSERT INTO tour_requests (project_id, lead_id, tour_type, preferred_date, preferred_time, full_name, email, phone, role)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id, created_at`,
      [project_id, lead.rows[0].id, tour_type === 'video_chat' ? 'video_chat' : 'in_person',
       preferred_date || null, preferred_time || null, full_name, email, phone || null, role || null]
    )
    res.status(201).json({ ok: true, tour: rows[0] })
  } catch (e) { next(e) }
})

// GET /api/tours  (admin/staff only)
router.get('/', requireAuth('admin', 'staff'), async (_req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT t.*, p.name AS project_name, p.slug AS project_slug
         FROM tour_requests t LEFT JOIN projects p ON p.id = t.project_id
        ORDER BY t.created_at DESC LIMIT 100`)
    res.json({ ok: true, tours: rows })
  } catch (e) { next(e) }
})

export default router
