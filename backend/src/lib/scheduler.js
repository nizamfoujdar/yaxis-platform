import cron from 'node-cron'
import { pool, q } from '../db/pool.js'
import { refreshFxRates } from './fxRates.js'
import { sendLifecycleEmails } from './jobs/lifecycleEmails.js'
import { escalateOverdueLeads } from './jobs/leadSlaSweep.js'

// In-process scheduler for the platform's background work. Before this, the
// nurture sequence and FX refresh depended on cron lines that were documented
// in script comments but never actually set up anywhere — the sequence had
// sent 0 emails, ever, and nothing showed it.
//
// Safe with more than one API instance: each run takes a Postgres advisory
// lock keyed on the job name, so if two servers fire at the same minute only
// one does the work and the other records 'skipped'. Set DISABLE_SCHEDULER=true
// on any instance that shouldn't run jobs at all.
export const JOBS = {
  'lead-sla-sweep': {
    schedule: '*/15 * * * *',
    label: 'Lead response escalation',
    description: 'Escalates leads past their first-response deadline to admins (every 15 min).',
    run: () => escalateOverdueLeads(),
  },
  'fx-refresh': {
    schedule: '5 * * * *',
    label: 'FX rate refresh',
    description: 'Refreshes the currency rates used by the ticker and calculators (hourly).',
    run: async () => `${await refreshFxRates()} currencies updated`,
  },
  'lifecycle-emails': {
    schedule: '0 9 * * *',
    label: 'Nurture email sequence',
    description: 'Sends the day 3 / 7 / 14 / 30 follow-up emails to leads that haven\'t converted (daily, 9:00 IST).',
    run: () => sendLifecycleEmails(),
  },
}
const TIMEZONE = 'Asia/Kolkata'

// Returns the job_runs row. Never throws — a failing job is recorded, not
// allowed to take the API process down with it.
export async function runJob(name, trigger = 'schedule') {
  const job = JOBS[name]
  if (!job) throw new Error(`Unknown job: ${name}`)

  const client = await pool.connect()
  let runId
  try {
    // Session-scoped lock: must be taken and released on the same client.
    const { rows: [{ locked }] } = await client.query('SELECT pg_try_advisory_lock(hashtext($1)) AS locked', [`job:${name}`])
    if (!locked) {
      const { rows } = await q(
        `INSERT INTO job_runs (job, trigger, status, detail, finished_at) VALUES ($1, $2, 'skipped', 'another run was already in progress', now()) RETURNING *`,
        [name, trigger])
      return rows[0]
    }
    try {
      const { rows } = await q(`INSERT INTO job_runs (job, trigger) VALUES ($1, $2) RETURNING id`, [name, trigger])
      runId = rows[0].id
      const detail = await job.run()
      const done = await q(
        `UPDATE job_runs SET status = 'ok', detail = $2, finished_at = now() WHERE id = $1 RETURNING *`,
        [runId, String(detail ?? '').slice(0, 500)])
      console.log(`[scheduler] ${name} ok — ${detail}`)
      return done.rows[0]
    } catch (e) {
      console.error(`[scheduler] ${name} failed:`, e.message)
      if (runId) {
        const failed = await q(
          `UPDATE job_runs SET status = 'error', detail = $2, finished_at = now() WHERE id = $1 RETURNING *`,
          [runId, e.message.slice(0, 500)])
        return failed.rows[0]
      }
      return { job: name, status: 'error', detail: e.message }
    } finally {
      await client.query('SELECT pg_advisory_unlock(hashtext($1))', [`job:${name}`])
    }
  } finally {
    client.release()
  }
}

export function startScheduler() {
  if (process.env.DISABLE_SCHEDULER === 'true') {
    console.log('[scheduler] disabled via DISABLE_SCHEDULER')
    return
  }
  for (const [name, job] of Object.entries(JOBS)) {
    cron.schedule(job.schedule, () => { runJob(name).catch(() => {}) }, { timezone: TIMEZONE, name })
  }
  // A run left 'running' means the process died mid-job (restart, crash).
  // Close those out so the Admin panel doesn't show a job stuck forever.
  q(`UPDATE job_runs SET status = 'error', detail = 'interrupted — server stopped mid-run', finished_at = now()
      WHERE status = 'running' AND started_at < now() - interval '30 minutes'`).catch(() => {})
  console.log(`[scheduler] started — ${Object.keys(JOBS).join(', ')} (${TIMEZONE})`)
}

// Last run of each job, for the Admin panel.
export async function jobStatus() {
  const { rows } = await q(
    `SELECT DISTINCT ON (job) job, trigger, status, detail, started_at, finished_at
       FROM job_runs ORDER BY job, started_at DESC`)
  const last = Object.fromEntries(rows.map((r) => [r.job, r]))
  return Object.entries(JOBS).map(([name, j]) => ({
    name, label: j.label, description: j.description, schedule: j.schedule, timezone: TIMEZONE,
    enabled: process.env.DISABLE_SCHEDULER !== 'true',
    last_run: last[name] || null,
  }))
}
