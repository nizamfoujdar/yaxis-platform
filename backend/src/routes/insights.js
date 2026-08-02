import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

// GET /api/insights  (admin/staff only) — per-project buyer-behaviour funnel, last 30 days
router.get('/', requireAuth('admin', 'staff'), async (_req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT p.id, p.slug, p.name, p.micro_market,
              COALESCE(v.n, 0)::int  AS views,
              COALESCE(sv.n, 0)::int AS saves,
              COALESCE(c.n, 0)::int  AS contact_clicks
         FROM projects p
         LEFT JOIN (
           SELECT project_id, COUNT(*) n FROM property_events
            WHERE event_type = 'view' AND created_at >= now() - interval '30 days'
            GROUP BY project_id
         ) v ON v.project_id = p.id
         LEFT JOIN (
           SELECT project_id, COUNT(*) n FROM saved_properties GROUP BY project_id
         ) sv ON sv.project_id = p.id
         LEFT JOIN (
           SELECT project_id, COUNT(*) n FROM property_events
            WHERE event_type = 'contact_click' AND created_at >= now() - interval '30 days'
            GROUP BY project_id
         ) c ON c.project_id = p.id
        WHERE p.status = 'active'
        ORDER BY views DESC, saves DESC`)

    const totals = await q(
      `SELECT event_type, COUNT(*)::int AS n FROM property_events
        WHERE created_at >= now() - interval '30 days'
        GROUP BY event_type`)

    res.json({ ok: true, projects: rows, totals: totals.rows })
  } catch (e) { next(e) }
})

// GET /api/insights/funnel — session-level browsing → lead → qualified funnel, last 30 days (admin/staff only)
router.get('/funnel', requireAuth('admin', 'staff'), async (_req, res, next) => {
  try {
    const { rows } = await q(`
      WITH viewed AS (
        SELECT DISTINCT session_id FROM property_events
         WHERE event_type = 'view' AND created_at >= now() - interval '30 days'
      ),
      engaged AS (
        SELECT DISTINCT session_id FROM property_events
         WHERE event_type IN ('save', 'compare_add') AND created_at >= now() - interval '30 days'
      ),
      contacted AS (
        SELECT DISTINCT session_id FROM property_events
         WHERE event_type = 'contact_click' AND created_at >= now() - interval '30 days'
      ),
      became_lead AS (
        SELECT DISTINCT session_id FROM leads
         WHERE session_id IS NOT NULL AND session_id != '' AND created_at >= now() - interval '30 days'
      ),
      qualified AS (
        SELECT DISTINCT session_id FROM leads
         WHERE session_id IS NOT NULL AND status IN ('qualified', 'closed') AND created_at >= now() - interval '30 days'
      )
      SELECT
        (SELECT count(*) FROM viewed)::int AS viewed,
        (SELECT count(*) FROM viewed v JOIN engaged e USING (session_id))::int AS engaged,
        (SELECT count(*) FROM viewed v JOIN contacted c USING (session_id))::int AS contacted,
        (SELECT count(*) FROM viewed v JOIN became_lead l USING (session_id))::int AS became_lead,
        (SELECT count(*) FROM viewed v JOIN qualified q USING (session_id))::int AS qualified
    `)
    const r = rows[0]
    const stages = [
      { key: 'viewed', label: 'Viewed a property', count: r.viewed },
      { key: 'engaged', label: 'Saved or compared', count: r.engaged },
      { key: 'contacted', label: 'Clicked contact / tour CTA', count: r.contacted },
      { key: 'became_lead', label: 'Became a lead', count: r.became_lead },
      { key: 'qualified', label: 'Qualified or closed', count: r.qualified },
    ]
    res.json({ ok: true, window_days: 30, stages })
  } catch (e) { next(e) }
})

export default router
