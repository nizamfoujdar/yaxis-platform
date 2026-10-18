import { q } from '../../db/pool.js'
import { sendEmail } from '../mailer.js'
import { sendWhatsApp } from '../whatsapp.js'

// Getting a person into a chat. Used by the concierge's handoff tool, by the
// AI's error path, and by plain human-mode chats (no API key configured) —
// before this, a visitor could type into the chat and nobody was ever told.
const APP_URL = process.env.APP_URL || 'http://localhost:5173'

async function recipientsFor(convo) {
  // The lead's owner if the chat already produced a lead; otherwise the whole
  // admin/staff team, since nobody owns an anonymous visitor yet.
  if (convo.lead_id) {
    const { rows } = await q(
      `SELECT u.full_name, u.email, u.phone FROM leads l JOIN users u ON u.id = l.assigned_to WHERE l.id = $1`,
      [convo.lead_id])
    if (rows.length) return rows
  }
  const { rows } = await q(`SELECT full_name, email, phone FROM users WHERE role IN ('admin', 'staff')`)
  return rows
}

async function sendAlert(convo, reason) {
  const { rows: msgs } = await q(
    `SELECT sender, body, staff_name FROM chat_messages WHERE conversation_id = $1 ORDER BY created_at DESC LIMIT 12`,
    [convo.id])
  const transcript = msgs.reverse().map((m) => {
    const who = m.sender === 'visitor' ? 'Visitor' : m.sender === 'ai' ? 'AI concierge' : m.sender === 'staff' ? (m.staff_name || 'Staff') : 'Bot'
    return `${who}: ${m.body}`
  }).join('\n\n')
  const visitor = convo.visitor_name || convo.visitor_email || 'A website visitor'
  const subject = `Chat needs a reply: ${visitor}${reason ? ` — ${reason.slice(0, 80)}` : ''}`
  const text = `${visitor} is waiting in the website chat.${reason ? `\n\nReason: ${reason}` : ''}
${convo.visitor_email ? `\nEmail: ${convo.visitor_email}` : ''}${convo.visitor_phone ? `\nPhone: ${convo.visitor_phone}` : ''}${convo.page_path ? `\nPage: ${convo.page_path}` : ''}

Recent messages:

${transcript}

Reply from the Live chat inbox: ${APP_URL}/admin`

  const people = await recipientsFor(convo)
  const seen = new Set()
  await Promise.all(people.filter((p) => p.email && !seen.has(p.email) && seen.add(p.email)).map((p) => Promise.all([
    sendEmail({ to: p.email, subject, text }),
    sendWhatsApp({ to: p.phone, body: `${subject}\n${APP_URL}/admin` }),
  ])))
}

function inBackground(promise, conversationId) {
  promise.catch((e) => console.error(`[chat] team alert failed for conversation ${conversationId}:`, e.message))
}

// Switch an AI conversation to the team and alert them. Returns false if it
// was already with the team (nothing to do).
export async function handOffToTeam(conversationId, reason) {
  const { rows } = await q(
    `UPDATE chat_conversations
        SET mode = 'human', handoff_reason = $2, handoff_at = now(), staff_alerted_at = now()
      WHERE id = $1 AND mode = 'ai'
      RETURNING id, lead_id, visitor_name, visitor_email, visitor_phone, page_path`,
    [conversationId, reason])
  if (!rows.length) return false
  inBackground(sendAlert(rows[0], reason), conversationId)
  return true
}

// A human-mode conversation got a visitor message. Alert once per
// conversation — the claim is atomic so two quick messages send one email.
export async function alertTeamOnce(conversationId) {
  const { rows } = await q(
    `UPDATE chat_conversations SET staff_alerted_at = now()
      WHERE id = $1 AND staff_alerted_at IS NULL
      RETURNING id, lead_id, visitor_name, visitor_email, visitor_phone, page_path, handoff_reason`,
    [conversationId])
  if (rows.length) inBackground(sendAlert(rows[0], rows[0].handoff_reason || 'New chat'), conversationId)
}
