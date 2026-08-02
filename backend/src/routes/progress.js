import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'
import { notifyUnitOwner } from '../lib/notify.js'

const router = Router()

const STAGE_LABELS = { foundation: 'Foundation', structure: 'Structure', mep: 'MEP', finishes: 'Finishes' }

// GET /api/progress/unit/:unitId — latest update per stage
router.get('/unit/:unitId', async (req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT DISTINCT ON (stage) stage, pct, note, media, verified_by, created_at
         FROM progress_updates
        WHERE unit_id = $1
        ORDER BY stage, created_at DESC`, [req.params.unitId])
    res.json({ ok: true, progress: rows })
  } catch (e) { next(e) }
})

// POST /api/progress  (admin/staff only)
router.post('/', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { unit_id, project_id, stage, pct, note, media, verified_by } = req.body || {}
    if (!stage || pct === undefined) {
      return res.status(400).json({ ok: false, error: 'stage and pct are required' })
    }
    const { rows } = await q(
      `INSERT INTO progress_updates (unit_id, project_id, stage, pct, note, media, verified_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id, created_at`,
      [unit_id || null, project_id || null, stage, pct, note || null,
       JSON.stringify(media || []), verified_by || null]
    )
    await notifyUnitOwner(unit_id, {
      subject: `Construction update: ${STAGE_LABELS[stage] || stage} at ${pct}%`,
      text: `Hi {{name}},\n\nYour property has a new construction update — ${STAGE_LABELS[stage] || stage} is now at ${pct}%.${note ? `\n\nNote from the site team: ${note}` : ''}\n\nLog in to your portal to see photos and the full timeline.\n\n— Y-AXIS`,
    })
    res.status(201).json({ ok: true, update: rows[0] })
  } catch (e) { next(e) }
})

export default router
