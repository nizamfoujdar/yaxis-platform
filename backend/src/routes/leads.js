import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'
import { onLeadCreated, markFirstContact } from '../lib/leadIntake.js'

const router = Router()

// POST /api/leads  { full_name, email, phone?, country?, interest?, message?, source?, referral_code?, session_id?, preferred_language? }
router.post('/', async (req, res, next) => {
  try {
    const { full_name, email, phone, country, interest, message, client_type, vertical, source, referral_code, session_id, preferred_language } = req.body || {}
    if (!full_name || !email) {
      return res.status(400).json({ ok: false, error: 'full_name and email are required' })
    }
    const { rows } = await q(
      `INSERT INTO leads (full_name, email, phone, country, interest, message, client_type, vertical, source, referral_code, session_id, preferred_language)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id, created_at`,
      [full_name, email, phone || null, country || null, interest || null, message || null,
       client_type || 'nri', vertical || 'channel_partner', source || 'website', referral_code || null, session_id || null, preferred_language || null]
    )
    await onLeadCreated(rows[0].id)
    res.status(201).json({ ok: true, lead: rows[0] })
  } catch (e) { next(e) }
})

// GET /api/leads?referral_code=  (admin/staff only)
// Every row carries a transparent, weighted lead score and a duplicate count
// (other leads sharing the same email) — not a black box, and computed live
// rather than stored, so it reflects behaviour up to the moment of the request.
router.get('/', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { referral_code } = req.query
    const base = `
      SELECT l.*, u.full_name AS assigned_to_name,
             COALESCE(ev.views, 0)::int AS view_count,
             COALESCE(ev.saves, 0)::int AS save_count,
             COALESCE(tr.tour_count, 0)::int AS tour_count,
             (COALESCE(dup.n, 1) - 1)::int AS duplicate_count,
             (l.status = 'new' AND l.first_contacted_at IS NULL AND l.response_due_at < now()) AS overdue,
             (
               CASE WHEN l.client_type = 'nri' THEN 15 ELSE 0 END +
               CASE WHEN l.interest = 'concierge' THEN 25 WHEN l.interest = 'developer_portal' THEN 10 ELSE 0 END +
               CASE WHEN l.phone IS NOT NULL AND l.phone <> '' THEN 10 ELSE 0 END +
               CASE WHEN l.referral_code IS NOT NULL THEN 15 ELSE 0 END +
               CASE WHEN length(COALESCE(l.message, '')) > 40 THEN 10 ELSE 0 END +
               LEAST(COALESCE(ev.views, 0) * 2, 10) +
               LEAST(COALESCE(ev.saves, 0) * 8, 16) +
               CASE WHEN COALESCE(tr.tour_count, 0) > 0 THEN 25 ELSE 0 END
             )::int AS score
        FROM leads l
        LEFT JOIN users u ON u.id = l.assigned_to
        LEFT JOIN (
          SELECT session_id,
                 COUNT(*) FILTER (WHERE event_type = 'view') AS views,
                 COUNT(*) FILTER (WHERE event_type = 'save') AS saves
            FROM property_events GROUP BY session_id
        ) ev ON ev.session_id = l.session_id
        LEFT JOIN (
          SELECT email, COUNT(*) AS tour_count FROM tour_requests GROUP BY email
        ) tr ON tr.email = l.email
        LEFT JOIN (
          SELECT email, COUNT(*) AS n FROM leads GROUP BY email
        ) dup ON dup.email = l.email`
    const { rows } = referral_code
      ? await q(`${base} WHERE l.referral_code = $1 ORDER BY l.created_at DESC LIMIT 200`, [referral_code])
      : await q(`${base} ORDER BY l.created_at DESC LIMIT 200`)
    res.json({ ok: true, leads: rows })
  } catch (e) { next(e) }
})

// POST /api/leads/:id/status  { status } (admin/staff only)
router.post('/:id/status', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { status } = req.body || {}
    const valid = ['new', 'contacted', 'qualified', 'closed']
    if (!valid.includes(status)) {
      return res.status(400).json({ ok: false, error: `status must be one of ${valid.join(', ')}` })
    }
    const { rows } = await q(
      'UPDATE leads SET status = $1 WHERE id = $2 RETURNING id', [status, req.params.id])
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Lead not found' })
    await q(
      `INSERT INTO lead_activities (lead_id, type, body, created_by) VALUES ($1,'status_change',$2,$3)`,
      [req.params.id, `Status changed to ${status}`, req.user.name || req.user.email]
    )
    if (status !== 'new') await markFirstContact(req.params.id)
    res.json({ ok: true, status })
  } catch (e) { next(e) }
})

// POST /api/leads/:id/assign  { assigned_to }  (admin/staff only)
router.post('/:id/assign', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { assigned_to } = req.body || {}
    const { rows } = await q(
      'UPDATE leads SET assigned_to = $1 WHERE id = $2 RETURNING id, assigned_to',
      [assigned_to || null, req.params.id])
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Lead not found' })
    if (assigned_to) {
      const staff = await q('SELECT full_name FROM users WHERE id = $1', [assigned_to])
      await q(
        `INSERT INTO lead_activities (lead_id, type, body, created_by) VALUES ($1,'assignment',$2,$3)`,
        [req.params.id, `Assigned to ${staff.rows[0]?.full_name || 'a team member'}`, req.user.name || req.user.email]
      )
    }
    res.json({ ok: true, lead: rows[0] })
  } catch (e) { next(e) }
})

// POST /api/leads/auto-assign  (admin/staff only) — round-robins unassigned
// leads across active staff/admin accounts. Simple and predictable rather
// than a rules engine: every unassigned lead gets an owner, evenly spread.
router.post('/auto-assign', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const staff = await q(`SELECT id, full_name FROM users WHERE role IN ('admin', 'staff') ORDER BY full_name`)
    if (!staff.rows.length) return res.status(400).json({ ok: false, error: 'No staff accounts to assign to yet.' })
    const unassigned = await q(`SELECT id FROM leads WHERE assigned_to IS NULL ORDER BY created_at`)
    let i = 0
    for (const lead of unassigned.rows) {
      const owner = staff.rows[i % staff.rows.length]
      await q('UPDATE leads SET assigned_to = $1 WHERE id = $2', [owner.id, lead.id])
      await q(
        `INSERT INTO lead_activities (lead_id, type, body, created_by) VALUES ($1,'assignment',$2,$3)`,
        [lead.id, `Auto-assigned to ${owner.full_name}`, req.user.name || req.user.email]
      )
      i += 1
    }
    res.json({ ok: true, assigned: unassigned.rows.length })
  } catch (e) { next(e) }
})

// GET /api/leads/:id/activities  (admin/staff only)
router.get('/:id/activities', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT id, type, body, created_by, created_at FROM lead_activities
        WHERE lead_id = $1 ORDER BY created_at DESC`,
      [req.params.id])
    res.json({ ok: true, activities: rows })
  } catch (e) { next(e) }
})

// POST /api/leads/:id/activities  { type?, body }  (admin/staff only) — manual note/call log
router.post('/:id/activities', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { type, body } = req.body || {}
    if (!body || !body.trim()) return res.status(400).json({ ok: false, error: 'body is required' })
    const validTypes = ['note', 'call', 'email']
    const finalType = validTypes.includes(type) ? type : 'note'
    const { rows } = await q(
      `INSERT INTO lead_activities (lead_id, type, body, created_by) VALUES ($1,$2,$3,$4)
       RETURNING id, type, body, created_by, created_at`,
      [req.params.id, finalType, body.trim(), req.user.name || req.user.email])
    if (finalType === 'call' || finalType === 'email') await markFirstContact(req.params.id)
    res.status(201).json({ ok: true, activity: rows[0] })
  } catch (e) { next(e) }
})

// GET /api/leads/tasks/upcoming  (admin/staff only) — open tasks due within 7 days or overdue, across all leads
router.get('/tasks/upcoming', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT t.id, t.lead_id, t.title, t.due_date, t.status, l.full_name AS lead_name, u.full_name AS assigned_to_name
         FROM lead_tasks t
         JOIN leads l ON l.id = t.lead_id
         LEFT JOIN users u ON u.id = t.assigned_to
        WHERE t.status = 'open' AND (t.due_date IS NULL OR t.due_date <= CURRENT_DATE + INTERVAL '7 days')
        ORDER BY t.due_date ASC NULLS LAST`)
    res.json({ ok: true, tasks: rows })
  } catch (e) { next(e) }
})

// GET /api/leads/:id/tasks  (admin/staff only)
router.get('/:id/tasks', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT t.id, t.title, t.due_date, t.status, t.created_at, t.completed_at, u.full_name AS assigned_to_name
         FROM lead_tasks t LEFT JOIN users u ON u.id = t.assigned_to
        WHERE t.lead_id = $1 ORDER BY t.due_date ASC NULLS LAST`,
      [req.params.id])
    res.json({ ok: true, tasks: rows })
  } catch (e) { next(e) }
})

// POST /api/leads/:id/tasks  { title, due_date?, assigned_to? }  (admin/staff only)
router.post('/:id/tasks', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { title, due_date, assigned_to } = req.body || {}
    if (!title || !title.trim()) return res.status(400).json({ ok: false, error: 'title is required' })
    const { rows } = await q(
      `INSERT INTO lead_tasks (lead_id, title, due_date, assigned_to) VALUES ($1,$2,$3,$4)
       RETURNING id, title, due_date, status, created_at, completed_at`,
      [req.params.id, title.trim(), due_date || null, assigned_to || null])
    res.status(201).json({ ok: true, task: rows[0] })
  } catch (e) { next(e) }
})

// PATCH /api/leads/:id/tasks/:taskId  { status }  (admin/staff only)
router.patch('/:id/tasks/:taskId', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { status } = req.body || {}
    if (!['open', 'done'].includes(status)) return res.status(400).json({ ok: false, error: 'status must be open or done' })
    const { rows } = await q(
      `UPDATE lead_tasks SET status = $1, completed_at = CASE WHEN $1 = 'done' THEN now() ELSE NULL END
       WHERE id = $2 AND lead_id = $3 RETURNING id, title, due_date, status, completed_at`,
      [status, req.params.taskId, req.params.id])
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Task not found' })
    res.json({ ok: true, task: rows[0] })
  } catch (e) { next(e) }
})

// GET /api/leads/:id/offers — the full negotiation trail, oldest first
router.get('/:id/offers', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT o.id, o.round, o.party, o.price_inr, o.status, o.note, o.created_by, o.created_at,
              p.name AS project_name
         FROM offers o LEFT JOIN projects p ON p.id = o.project_id
        WHERE o.lead_id = $1 ORDER BY o.round ASC`,
      [req.params.id])
    res.json({ ok: true, offers: rows })
  } catch (e) { next(e) }
})

// POST /api/leads/:id/offers  { project_id?, party, price_inr, note? }
// Each call adds the next round to the trail — a running history, not an
// editable single record, so nothing overwrites what was actually proposed.
router.post('/:id/offers', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { project_id, party, price_inr, note } = req.body || {}
    if (!['buyer', 'seller'].includes(party) || !price_inr) {
      return res.status(400).json({ ok: false, error: "party must be 'buyer' or 'seller', and price_inr is required" })
    }
    const prevRound = await q('SELECT COALESCE(MAX(round), 0) AS n FROM offers WHERE lead_id = $1', [req.params.id])
    // a new offer supersedes the previous round as the active one
    await q(`UPDATE offers SET status = 'countered' WHERE lead_id = $1 AND status = 'proposed'`, [req.params.id])
    const { rows } = await q(
      `INSERT INTO offers (lead_id, project_id, round, party, price_inr, note, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING id, round, party, price_inr, status, note, created_by, created_at`,
      [req.params.id, project_id || null, prevRound.rows[0].n + 1, party, price_inr, note || null, req.user.name || req.user.email]
    )
    await q(
      `INSERT INTO lead_activities (lead_id, type, body, created_by) VALUES ($1,'note',$2,$3)`,
      [req.params.id, `New offer — round ${rows[0].round}: ₹${Number(price_inr).toLocaleString('en-IN')} (${party})`, req.user.name || req.user.email]
    )
    res.status(201).json({ ok: true, offer: rows[0] })
  } catch (e) { next(e) }
})

// PATCH /api/leads/:id/offers/:offerId  { status }  (accept/reject/withdraw the latest round)
router.patch('/:id/offers/:offerId', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { status } = req.body || {}
    if (!['accepted', 'rejected', 'withdrawn'].includes(status)) {
      return res.status(400).json({ ok: false, error: 'status must be accepted, rejected or withdrawn' })
    }
    const { rows } = await q(
      `UPDATE offers SET status = $1 WHERE id = $2 AND lead_id = $3
       RETURNING id, round, party, price_inr, status`,
      [status, req.params.offerId, req.params.id])
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Offer not found' })
    await q(
      `INSERT INTO lead_activities (lead_id, type, body, created_by) VALUES ($1,'note',$2,$3)`,
      [req.params.id, `Offer round ${rows[0].round} (₹${Number(rows[0].price_inr).toLocaleString('en-IN')}) marked ${status}`, req.user.name || req.user.email]
    )
    res.json({ ok: true, offer: rows[0] })
  } catch (e) { next(e) }
})

export default router
