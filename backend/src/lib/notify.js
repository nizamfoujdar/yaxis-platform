import { q } from '../db/pool.js'
import { sendEmail } from './mailer.js'
import { sendWhatsApp } from './whatsapp.js'

// Notifies a unit's owner by email and — if a phone number is on file — also
// by WhatsApp, used when admin posts a progress update, a document, or moves
// a KYC/health-check/exit-request forward, so the buyer hears about it
// without having to remember to check the portal.
export async function notifyUnitOwner(unitId, { subject, text }) {
  if (!unitId) return
  const { rows } = await q(
    `SELECT u.email, u.full_name, u.phone FROM units un JOIN users u ON u.id = un.owner_id WHERE un.id = $1`,
    [unitId]
  )
  const owner = rows[0]
  if (!owner) return
  const personalized = text.replace(/\{\{name\}\}/g, owner.full_name?.split(' ')[0] || 'there')
  await Promise.all([
    sendEmail({ to: owner.email, subject, text: personalized }),
    sendWhatsApp({ to: owner.phone, body: `${subject}\n\n${personalized}` }),
  ])
}
