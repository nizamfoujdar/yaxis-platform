// Retention lifecycle sender — run once daily (e.g. via cron: `0 9 * * * cd /path/to/backend && node scripts/send-lifecycle-emails.js`).
//
// For each step in EMAIL_SEQUENCE, finds leads created exactly `delayDays` ago
// that haven't converted (no tour booked, not qualified/closed) and haven't
// already received that step, sends it, and logs it to email_sends so it's
// never sent twice.
//
// Safe to run before SMTP is configured — see src/lib/mailer.js; it sends
// through a free Ethereal test inbox (with a preview URL) until
// SMTP_HOST/SMTP_USER/SMTP_PASS are set. Also sends via WhatsApp when the
// lead has a phone number on file — see src/lib/whatsapp.js, log-only until
// WHATSAPP_PROVIDER/WHATSAPP_API_KEY/WHATSAPP_FROM are set.
//
// Usage: node scripts/send-lifecycle-emails.js [--dry-run]

import 'dotenv/config'
import { pool } from '../src/db/pool.js'
import { sendEmail } from '../src/lib/mailer.js'
import { sendWhatsApp } from '../src/lib/whatsapp.js'
import { EMAIL_SEQUENCE } from '../src/lib/emailSequence.js'

const dryRun = process.argv.includes('--dry-run')

async function qualifyingLeads(delayDays, step) {
  const { rows } = await pool.query(
    `SELECT l.id, l.full_name, l.email, l.phone
       FROM leads l
      WHERE l.created_at::date = (CURRENT_DATE - $1::int)
        AND l.status NOT IN ('qualified', 'closed')
        AND NOT EXISTS (SELECT 1 FROM tour_requests t WHERE t.lead_id = l.id OR t.email = l.email)
        AND NOT EXISTS (SELECT 1 FROM email_sends es WHERE es.lead_id = l.id AND es.sequence_step = $2)`,
    [delayDays, step]
  )
  return rows
}

async function main() {
  let totalSent = 0
  for (const step of EMAIL_SEQUENCE) {
    const leads = await qualifyingLeads(step.delayDays, step.step)
    if (!leads.length) continue
    console.log(`[${step.step}] ${leads.length} lead(s) qualify (day ${step.delayDays})`)
    for (const lead of leads) {
      if (dryRun) {
        console.log(`  [dry-run] would send "${step.subject}" to ${lead.email}`)
        continue
      }
      const text = step.text(lead)
      await Promise.all([
        sendEmail({ to: lead.email, subject: step.subject, text }),
        sendWhatsApp({ to: lead.phone, body: `${step.subject}\n\n${text}` }),
      ])
      await pool.query(
        `INSERT INTO email_sends (lead_id, sequence_step) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [lead.id, step.step]
      )
      totalSent += 1
    }
  }
  console.log(dryRun ? 'Dry run complete.' : `Done — ${totalSent} email(s) sent.`)
  await pool.end()
}

main().catch((e) => { console.error(e); process.exit(1) })
