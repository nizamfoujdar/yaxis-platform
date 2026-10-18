import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import { JOBS, runJob, jobStatus } from '../lib/scheduler.js'

const router = Router()

// GET /api/jobs  (admin only) — every scheduled job with its last run
router.get('/', requireAuth('admin'), async (_req, res, next) => {
  try {
    res.json({ ok: true, jobs: await jobStatus() })
  } catch (e) { next(e) }
})

// POST /api/jobs/:name/run  (admin only) — run a job now, outside its schedule
router.post('/:name/run', requireAuth('admin'), async (req, res, next) => {
  try {
    if (!JOBS[req.params.name]) return res.status(404).json({ ok: false, error: 'Unknown job' })
    const run = await runJob(req.params.name, 'manual')
    res.json({ ok: run.status !== 'error', run, error: run.status === 'error' ? run.detail : undefined })
  } catch (e) { next(e) }
})

export default router
