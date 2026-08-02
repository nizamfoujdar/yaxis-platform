import { Router } from 'express'
import { q } from '../db/pool.js'

const router = Router()

// GET /api/saved?session_id=  — shortlisted projects for a browser session
router.get('/', async (req, res, next) => {
  try {
    const { session_id } = req.query
    if (!session_id) return res.json({ ok: true, projects: [] })
    const { rows } = await q(
      `SELECT p.id, p.slug, p.name, p.micro_market, p.rera_verified, p.price_min_inr, p.price_max_inr,
              p.expected_yield, p.presentation, s.created_at AS saved_at
         FROM saved_properties s JOIN projects p ON p.id = s.project_id
        WHERE s.session_id = $1 ORDER BY s.created_at DESC`,
      [session_id])
    res.json({ ok: true, projects: rows })
  } catch (e) { next(e) }
})

// POST /api/saved/:projectId  { session_id }
router.post('/:projectId', async (req, res, next) => {
  try {
    const { session_id } = req.body || {}
    if (!session_id) return res.status(400).json({ ok: false, error: 'session_id is required' })
    await q(
      `INSERT INTO saved_properties (session_id, project_id) VALUES ($1,$2)
       ON CONFLICT (session_id, project_id) DO NOTHING`,
      [session_id, req.params.projectId])
    res.status(201).json({ ok: true })
  } catch (e) { next(e) }
})

// DELETE /api/saved/:projectId  { session_id }
router.delete('/:projectId', async (req, res, next) => {
  try {
    const { session_id } = req.body || {}
    if (!session_id) return res.status(400).json({ ok: false, error: 'session_id is required' })
    await q(
      `DELETE FROM saved_properties WHERE session_id = $1 AND project_id = $2`,
      [session_id, req.params.projectId])
    res.json({ ok: true })
  } catch (e) { next(e) }
})

export default router
