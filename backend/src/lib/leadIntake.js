import { q } from '../db/pool.js'
import { sendEmail } from './mailer.js'
import { sendWhatsApp } from './whatsapp.js'

// What happens the moment a lead arrives, from any form on the site (main
// enquiry form, tour booking, services, verification, loan marketplace,
// resale). Before this existed a new lead was saved and nothing else: no
// owner, no alert, no reply to the person who enquired — leads sat at 'new'
// for months with no activity logged against them.
//
// Now: assign an owner, set a response deadline, confirm receipt to the
// enquirer, and alert the owner. Assignment runs before the HTTP response
// (it's one query and the owner should exist the instant the lead does);
// the two emails go out in the background so a slow mail server never slows
// the form submit. Nothing here can make lead capture itself fail — a lost
// automation step is logged, a lost lead is not acceptable.
const SLA_HOURS = Number(process.env.LEAD_SLA_HOURS) || 4
const APP_URL = process.env.APP_URL || 'http://localhost:5173'

// Least-loaded, not plain round-robin: round-robin needs remembered state and
// ignores that one person may already be sitting on twice as many open leads.
// Ties go to whoever was assigned a lead least recently.
async function pickOwner() {
  const { rows } = await q(`
    SELECT u.id, u.full_name, u.email, u.phone,
           COUNT(l.id) FILTER (WHERE l.status IN ('new', 'contacted', 'qualified')) AS open_leads,
           MAX(l.created_at) AS last_assigned_at
      FROM users u
      LEFT JOIN leads l ON l.assigned_to = u.id
     WHERE u.role IN ('admin', 'staff')
     GROUP BY u.id
     ORDER BY open_leads ASC, last_assigned_at ASC NULLS FIRST, u.full_name ASC
     LIMIT 1`)
  return rows[0] || null
}

const ist = (d) => new Date(d).toLocaleString('en-IN', {
  timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
})

async function acknowledgeLead(lead, owner) {
  const first = lead.full_name?.split(' ')[0] || 'there'
  const ownerFirst = owner?.full_name?.split(' ')[0]
  // Deliberately softer than the internal SLA: the team deadline is
  // LEAD_SLA_HOURS, but a promise to a customer across time zones shouldn't
  // be a number we can miss on a holiday.
  const res = await sendEmail({
    to: lead.email,
    subject: "We've got your enquiry — Y-AXIS Proptech",
    text: `Hi ${first},

Thanks for getting in touch with Y-AXIS Proptech. Your enquiry has reached us${ownerFirst ? ` and ${ownerFirst} from our team will be your point of contact` : ''}.

We usually reply within a few hours, and always within one working day (India time). If there's anything you'd like to add in the meantime — a budget range, a preferred micro-market, or a good time to call you — just reply to this email.

— Team Y-AXIS Proptech`,
  })
  if (res?.sent) await q('UPDATE leads SET acknowledged_at = now() WHERE id = $1', [lead.id])
}

async function alertOwner(lead, owner) {
  const subject = `New lead: ${lead.full_name}${lead.country ? ` · ${lead.country}` : ''} — respond by ${ist(lead.response_due_at)} IST`
  const text = `A new lead has been assigned to you.

Name:      ${lead.full_name}
Email:     ${lead.email}
Phone:     ${lead.phone || '—'}
Country:   ${lead.country || '—'}
Interest:  ${lead.interest || '—'}
Source:    ${lead.source || 'website'}${lead.preferred_language ? `\nLanguage:  ${lead.preferred_language}` : ''}
${lead.message ? `\nMessage:\n${lead.message}\n` : ''}
Respond by ${ist(lead.response_due_at)} IST. Log your first call or email on the lead so it's marked as contacted:
${APP_URL}/admin`
  await Promise.all([
    sendEmail({ to: owner.email, subject, text }),
    sendWhatsApp({ to: owner.phone, body: `${subject}\n${APP_URL}/admin` }),
  ])
}

export async function onLeadCreated(leadId) {
  let lead, owner
  try {
    owner = await pickOwner()
    const { rows } = await q(
      `UPDATE leads
          SET assigned_to = COALESCE(assigned_to, $2),
              response_due_at = COALESCE(response_due_at, created_at + make_interval(hours => $3::int))
        WHERE id = $1
        RETURNING id, full_name, email, phone, country, interest, message, source, preferred_language, response_due_at, assigned_to`,
      [leadId, owner?.id || null, SLA_HOURS])
    lead = rows[0]
    if (owner && lead?.assigned_to === owner.id) {
      await q(
        `INSERT INTO lead_activities (lead_id, type, body, created_by) VALUES ($1, 'assignment', $2, 'system')`,
        [leadId, `Auto-assigned to ${owner.full_name} (fewest open leads) — respond by ${ist(lead.response_due_at)} IST`])
    }
  } catch (e) {
    console.error(`[leadIntake] could not assign lead ${leadId}:`, e.message)
    return
  }
  if (!lead) return

  // Background — never awaited by the request that created the lead.
  Promise.allSettled([
    acknowledgeLead(lead, owner),
    owner ? alertOwner(lead, owner) : Promise.resolve(),
  ]).then((results) => {
    for (const r of results) if (r.status === 'rejected') console.error(`[leadIntake] notification failed for lead ${leadId}:`, r.reason?.message)
  })
}

// A lead counts as contacted the first time someone logs a call/email against
// it or moves it off 'new'. Only ever set once — this is "time to first
// response", not "last touched".
export async function markFirstContact(leadId) {
  await q('UPDATE leads SET first_contacted_at = now() WHERE id = $1 AND first_contacted_at IS NULL', [leadId])
}
