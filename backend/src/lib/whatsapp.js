// WhatsApp send integration point. There's no free zero-signup sandbox for
// WhatsApp the way Ethereal covers email, so until real credentials are set
// (Twilio, Meta Cloud API, or Gupshup — pick one and set WHATSAPP_PROVIDER
// plus its credentials below), sendWhatsApp() logs instead of sending. The
// call sites don't change when a real provider is wired in.
const { WHATSAPP_PROVIDER, WHATSAPP_API_KEY, WHATSAPP_FROM } = process.env
const configured = !!(WHATSAPP_PROVIDER && WHATSAPP_API_KEY && WHATSAPP_FROM)

export async function sendWhatsApp({ to, body }) {
  if (!to) return { ok: true, sent: false, reason: 'no phone number on file' }
  if (!configured) {
    console.log(`[whatsapp] not configured — would send to ${to}: ${body}`)
    return { ok: true, sent: false, mode: 'log' }
  }
  // Real provider call goes here once WHATSAPP_PROVIDER/WHATSAPP_API_KEY/
  // WHATSAPP_FROM are set — e.g. Twilio's messages.create({ from: `whatsapp:${WHATSAPP_FROM}`,
  // to: `whatsapp:${to}`, body }) or a Meta Cloud API / Gupshup REST call.
  // Not implemented: no live credentials yet to build and test against.
  throw new Error('A WhatsApp provider is configured but not yet implemented — see whatsapp.js')
}
