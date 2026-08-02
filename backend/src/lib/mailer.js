import nodemailer from 'nodemailer'

// Real SMTP creds (from env) are used when present — production path.
// Until they're set, sendEmail() sends through a lazily-created Ethereal test
// account instead: nodemailer's own throwaway inbox service, created fresh
// per process with no signup and no real delivery, so the lifecycle sequence
// is demoable end-to-end (with a clickable preview link per email) before any
// real ESP is wired up. If even that fails (e.g. no network), it falls back
// to logging so a failure is always visible, never silent.
const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM } = process.env
const configured = !!(SMTP_HOST && SMTP_USER && SMTP_PASS)

let testTransporterPromise = null

function getTestTransporter() {
  if (!testTransporterPromise) {
    testTransporterPromise = nodemailer.createTestAccount().then((account) => {
      console.log(`[mailer] no SMTP configured — using a throwaway Ethereal test inbox (${account.user})`)
      return nodemailer.createTransport({
        host: account.smtp.host,
        port: account.smtp.port,
        secure: account.smtp.secure,
        auth: { user: account.user, pass: account.pass },
      })
    })
  }
  return testTransporterPromise
}

export async function sendEmail({ to, subject, text, html }) {
  if (configured) {
    const transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT || 587),
      secure: Number(SMTP_PORT) === 465,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    })
    await transporter.sendMail({ from: MAIL_FROM || SMTP_USER, to, subject, text, html: html || undefined })
    return { ok: true, sent: true, mode: 'smtp' }
  }

  try {
    const transporter = await getTestTransporter()
    const info = await transporter.sendMail({ from: 'Y-AXIS Proptech <no-reply@yaxisproptech.test>', to, subject, text, html: html || undefined })
    const previewUrl = nodemailer.getTestMessageUrl(info)
    console.log(`[mailer] sent "${subject}" to ${to} — preview: ${previewUrl}`)
    return { ok: true, sent: true, mode: 'ethereal', previewUrl }
  } catch (e) {
    console.log(`[mailer] could not reach Ethereal (${e.message}) — would send "${subject}" to ${to}`)
    return { ok: true, sent: false, mode: 'log' }
  }
}
