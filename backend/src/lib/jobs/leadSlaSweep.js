import { q } from '../../db/pool.js'
import { sendEmail } from '../mailer.js'

const APP_URL = process.env.APP_URL || 'http://localhost:5173'

const ist = (d) => new Date(d).toLocaleString('en-IN', {
  timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
})

// Every 15 minutes: any lead that's still 'new', has had no call/email
// logged, and is past its response deadline gets escalated — one digest to
// each admin and one reminder to each lead owner, never one email per lead.
// escalated_at is stamped so the same lead is never escalated twice.
export async function escalateOverdueLeads() {
  const { rows: overdue } = await q(
    `UPDATE leads l
        SET escalated_at = now()
      WHERE l.status = 'new'
        AND l.first_contacted_at IS NULL
        AND l.escalated_at IS NULL
        AND l.response_due_at < now()
      RETURNING l.id, l.full_name, l.email, l.country, l.response_due_at, l.assigned_to`)
  if (!overdue.length) return 'no newly overdue leads'

  const { rows: people } = await q(
    `SELECT id, full_name, email, role FROM users WHERE role IN ('admin', 'staff')`)
  const byId = Object.fromEntries(people.map((p) => [p.id, p]))
  const line = (l) => `• ${l.full_name}${l.country ? ` (${l.country})` : ''} — was due ${ist(l.response_due_at)} IST — owner: ${byId[l.assigned_to]?.full_name || 'UNASSIGNED'}`

  // Group by recipient email so someone who is both an admin and an owner
  // gets a single message.
  const outbox = new Map()
  const add = (to, subject, text) => { if (to && !outbox.has(to)) outbox.set(to, { subject, text }) }

  const unassigned = overdue.filter((l) => !l.assigned_to).length
  const adminText = `${overdue.length} lead${overdue.length === 1 ? '' : 's'} passed the first-response deadline without a call or email logged:

${overdue.map(line).join('\n')}
${unassigned ? `\n${unassigned} of these have no owner — assign them in Team & routing.\n` : ''}
Review: ${APP_URL}/admin`
  for (const p of people.filter((x) => x.role === 'admin')) {
    add(p.email, `Escalation: ${overdue.length} lead${overdue.length === 1 ? '' : 's'} overdue for first reply`, adminText)
  }
  for (const ownerId of new Set(overdue.map((l) => l.assigned_to).filter(Boolean))) {
    const owner = byId[ownerId]
    const mine = overdue.filter((l) => l.assigned_to === ownerId)
    add(owner?.email, `Reminder: ${mine.length} of your leads ${mine.length === 1 ? 'is' : 'are'} overdue`,
      `These leads are past their response deadline and have been escalated to admin:\n\n${mine.map(line).join('\n')}\n\nLog a call or email once you've reached them: ${APP_URL}/admin`)
  }

  try {
    await Promise.all([...outbox].map(([to, m]) => sendEmail({ to, ...m })))
  } catch (e) {
    // Un-stamp so the next sweep retries, rather than silently dropping the
    // escalation because the mail server hiccupped once.
    await q('UPDATE leads SET escalated_at = NULL WHERE id = ANY($1::uuid[])', [overdue.map((l) => l.id)])
    throw e
  }
  return `${overdue.length} escalated, ${outbox.size} email${outbox.size === 1 ? '' : 's'} sent`
}
