import { q } from '../../db/pool.js'
import { sendEmail } from '../mailer.js'
import { sendWhatsApp } from '../whatsapp.js'
import { EMAIL_SEQUENCE } from '../emailSequence.js'

// How many days late a step may still go out. The old script matched leads
// created *exactly* N days ago, so a single missed daily run skipped that
// day's leads forever. A window tolerates a few days of downtime, while still
// never sending a "around day three" email to a lead that's months old — the
// windows (3–6, 7–10, 14–17, 30–33) don't overlap, so a lead can only ever be
// in one step's window at a time.
const CATCH_UP_DAYS = 3

async function qualifyingLeads(delayDays, step) {
  const { rows } = await q(
    `SELECT l.id, l.full_name, l.email, l.phone
       FROM leads l
      WHERE l.created_at::date BETWEEN (CURRENT_DATE - ($1::int + $3::int)) AND (CURRENT_DATE - $1::int)
        AND l.status NOT IN ('qualified', 'closed')
        AND NOT EXISTS (SELECT 1 FROM tour_requests t WHERE t.lead_id = l.id OR t.email = l.email)
        AND NOT EXISTS (SELECT 1 FROM email_sends es WHERE es.lead_id = l.id AND es.sequence_step = $2)`,
    [delayDays, step, CATCH_UP_DAYS]
  )
  return rows
}

// Returns a one-line summary for job_runs.detail.
export async function sendLifecycleEmails({ dryRun = false, log = console.log } = {}) {
  let sent = 0
  const perStep = []
  for (const step of EMAIL_SEQUENCE) {
    const leads = await qualifyingLeads(step.delayDays, step.step)
    if (!leads.length) continue
    perStep.push(`${step.step}: ${leads.length}`)
    for (const lead of leads) {
      if (dryRun) { log(`  [dry-run] would send "${step.subject}" to ${lead.email}`); continue }
      // Claim the step first; the unique index on (lead_id, sequence_step)
      // means a concurrent run can't also claim it and double-send.
      const claim = await q(
        `INSERT INTO email_sends (lead_id, sequence_step) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING id`,
        [lead.id, step.step])
      if (!claim.rows.length) continue
      const text = step.text(lead)
      await Promise.all([
        sendEmail({ to: lead.email, subject: step.subject, text }),
        sendWhatsApp({ to: lead.phone, body: `${step.subject}\n\n${text}` }),
      ])
      sent += 1
    }
  }
  const summary = perStep.length ? perStep.join(', ') : 'no leads due'
  return dryRun ? `dry run — ${summary}` : `${sent} sent (${summary})`
}
