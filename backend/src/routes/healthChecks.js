import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'
import { notifyUnitOwner } from '../lib/notify.js'

const router = Router()
router.use(requireAuth('admin', 'staff'))

// GET /api/health-checks/subscriptions — active subscriptions with unit/owner context
router.get('/subscriptions', async (_req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT s.id, s.status, s.started_at, un.id AS unit_id, un.unit_label,
              p.name AS project_name, u.full_name AS owner_name, u.email AS owner_email
         FROM property_health_subscriptions s
         JOIN units un ON un.id = s.unit_id
         JOIN projects p ON p.id = un.project_id
         LEFT JOIN users u ON u.id = un.owner_id
        WHERE s.status = 'active'
        ORDER BY s.started_at DESC`
    )
    res.json({ ok: true, subscriptions: rows })
  } catch (e) { next(e) }
})

// GET /api/health-checks/visits?unit_id= — visit history (optionally scoped to one unit)
router.get('/visits', async (req, res, next) => {
  try {
    const { unit_id } = req.query
    const { rows } = await q(
      `SELECT v.id, v.unit_id, v.scheduled_date, v.status, v.findings, v.report_url, v.completed_at, v.created_at,
              un.unit_label, p.name AS project_name
         FROM health_check_visits v
         JOIN units un ON un.id = v.unit_id
         JOIN projects p ON p.id = un.project_id
        ${unit_id ? 'WHERE v.unit_id = $1' : ''}
        ORDER BY v.scheduled_date DESC NULLS LAST`,
      unit_id ? [unit_id] : []
    )
    res.json({ ok: true, visits: rows })
  } catch (e) { next(e) }
})

// POST /api/health-checks/visits  { unit_id, scheduled_date }
router.post('/visits', async (req, res, next) => {
  try {
    const { unit_id, scheduled_date } = req.body || {}
    if (!unit_id || !scheduled_date) {
      return res.status(400).json({ ok: false, error: 'unit_id and scheduled_date are required' })
    }
    const { rows } = await q(
      `INSERT INTO health_check_visits (unit_id, scheduled_date) VALUES ($1,$2)
       RETURNING id, unit_id, scheduled_date, status, findings, report_url, completed_at, created_at`,
      [unit_id, scheduled_date]
    )
    await notifyUnitOwner(unit_id, {
      subject: `Your annual property health check is scheduled`,
      text: `Hi {{name}},\n\nWe've scheduled your annual physical health check for ${scheduled_date}. Our team will visit, inspect the property and send you a report afterward.\n\n— Y-AXIS`,
    })
    res.status(201).json({ ok: true, visit: rows[0] })
  } catch (e) { next(e) }
})

// PATCH /api/health-checks/visits/:id  { status, findings?, report_url? }
router.patch('/visits/:id', async (req, res, next) => {
  try {
    const { status, findings, report_url } = req.body || {}
    if (!['scheduled', 'completed', 'cancelled'].includes(status)) {
      return res.status(400).json({ ok: false, error: 'status must be scheduled, completed or cancelled' })
    }
    const { rows } = await q(
      `UPDATE health_check_visits SET status = $1, findings = $2, report_url = $3,
              completed_at = CASE WHEN $1 = 'completed' THEN now() ELSE completed_at END
       WHERE id = $4 RETURNING id, unit_id, scheduled_date, status, findings, report_url, completed_at`,
      [status, findings || null, report_url || null, req.params.id]
    )
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Visit not found' })
    const visit = rows[0]
    if (status === 'completed') {
      await notifyUnitOwner(visit.unit_id, {
        subject: `Your property health-check report is ready`,
        text: `Hi {{name}},\n\nYour annual physical health check is complete.${findings ? `\n\nFindings: ${findings}` : ''}${report_url ? `\n\nFull report: ${report_url}` : ''}\n\nLog in to your portal for the full record.\n\n— Y-AXIS`,
      })
    }
    res.json({ ok: true, visit })
  } catch (e) { next(e) }
})

export default router
