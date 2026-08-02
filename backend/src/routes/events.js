import { Router } from 'express'
import { q } from '../db/pool.js'

const router = Router()

const EVENT_TYPES = ['view', 'save', 'unsave', 'compare_add', 'compare_remove', 'contact_click', 'filter_applied']

// POST /api/events  { session_id, event_type, project_id?, meta? }
router.post('/', async (req, res, next) => {
  try {
    const { session_id, event_type, project_id, meta } = req.body || {}
    if (!session_id || !EVENT_TYPES.includes(event_type)) {
      return res.status(400).json({ ok: false, error: `event_type must be one of ${EVENT_TYPES.join(', ')}` })
    }
    await q(
      `INSERT INTO property_events (project_id, session_id, event_type, meta) VALUES ($1,$2,$3,$4)`,
      [project_id || null, session_id, event_type, meta ? JSON.stringify(meta) : '{}'])
    res.status(201).json({ ok: true })
  } catch (e) { next(e) }
})

export default router
