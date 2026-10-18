import { Router } from 'express'
import { q } from '../db/pool.js'
import { onLeadCreated } from '../lib/leadIntake.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

// POST /api/verification-requests  { project_id, full_name, email, phone?, what_to_verify: string[], message? }
// Public — no login required, same as a tour request. Deliberately framed
// as independent of the developer/seller and of any "relative on the
// ground" the buyer might otherwise be relying on.
router.post('/', async (req, res, next) => {
  try {
    const { project_id, full_name, email, phone, what_to_verify, message, source, referral_code } = req.body || {}
    if (!project_id || !full_name || !email) {
      return res.status(400).json({ ok: false, error: 'project_id, full_name and email are required' })
    }
    const proj = await q('SELECT name FROM projects WHERE id = $1', [project_id])
    if (!proj.rows.length) return res.status(404).json({ ok: false, error: 'Project not found' })

    const items = Array.isArray(what_to_verify) ? what_to_verify.filter(Boolean) : []

    const lead = await q(
      `INSERT INTO leads (full_name, email, phone, interest, message, client_type, vertical, source, referral_code)
       VALUES ($1,$2,$3,$4,$5,'nri','channel_partner',$6,$7) RETURNING id`,
      [full_name, email, phone || null, proj.rows[0].name,
       `Independent verification request${items.length ? ` — ${items.join(', ')}` : ''}${message ? `. ${message}` : ''}`,
       source || 'website', referral_code || null]
    )
    await onLeadCreated(lead.rows[0].id)

    const { rows } = await q(
      `INSERT INTO verification_requests (project_id, lead_id, full_name, email, phone, what_to_verify, message)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id, created_at`,
      [project_id, lead.rows[0].id, full_name, email, phone || null, items, message || null]
    )
    res.status(201).json({ ok: true, request: rows[0] })
  } catch (e) { next(e) }
})

// GET /api/verification-requests  (admin/staff only)
router.get('/', requireAuth('admin', 'staff'), async (_req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT v.*, p.name AS project_name, p.slug AS project_slug
         FROM verification_requests v LEFT JOIN projects p ON p.id = v.project_id
        ORDER BY v.created_at DESC LIMIT 200`
    )
    res.json({ ok: true, requests: rows })
  } catch (e) { next(e) }
})

// PATCH /api/verification-requests/:id  { status?, verifier_name?, report_url?, findings?, admin_note? }
router.patch('/:id', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { status, verifier_name, report_url, findings, admin_note } = req.body || {}
    if (status && !['requested', 'assigned', 'in_progress', 'completed', 'cancelled'].includes(status)) {
      return res.status(400).json({ ok: false, error: 'invalid status' })
    }
    const { rows } = await q(
      `UPDATE verification_requests SET
         status = COALESCE($1, status), verifier_name = COALESCE($2, verifier_name),
         report_url = COALESCE($3, report_url), findings = COALESCE($4, findings),
         admin_note = COALESCE($5, admin_note), updated_at = now()
       WHERE id = $6 RETURNING *`,
      [status || null, verifier_name || null, report_url || null, findings || null, admin_note || null, req.params.id]
    )
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Request not found' })
    res.json({ ok: true, request: rows[0] })
  } catch (e) { next(e) }
})

export default router
