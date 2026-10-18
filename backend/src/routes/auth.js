import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { createHash, randomBytes } from 'crypto'
import { q } from '../db/pool.js'
import { signToken, requireAuth, signPending2FA, verifyPending2FA, forgetTokenVersion } from '../middleware/auth.js'
import { sendEmail } from '../lib/mailer.js'
import { resetRequestPerIpLimiter, resetRequestPerEmailLimiter, resetSubmitLimiter } from '../middleware/rateLimit.js'
import { newSecret, otpauthUri, qrDataUrl, verifyTotp, generateBackupCodes } from '../lib/totp.js'
import { ssoConfiguredProviders, isProviderConfigured, SSO_PROVIDERS } from '../lib/sso.js'

const router = Router()

async function matchBackupCode(code, hashedCodes) {
  const normalized = String(code || '').trim().toUpperCase()
  for (let i = 0; i < hashedCodes.length; i++) {
    if (await bcrypt.compare(normalized, hashedCodes[i])) return i
  }
  return -1
}

// POST /api/auth/login  { email, password }
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {}
    if (!email || !password) {
      return res.status(400).json({ ok: false, error: 'email and password are required' })
    }
    const { rows } = await q(
      'SELECT id, email, full_name, role, password_hash, totp_enabled, token_version FROM users WHERE email = $1', [email.toLowerCase()])
    const user = rows[0]
    if (!user || !user.password_hash || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ ok: false, error: 'Invalid email or password' })
    }
    if (user.totp_enabled) {
      return res.json({ ok: true, requires2fa: true, pending_token: signPending2FA(user) })
    }
    res.json({ ok: true, token: signToken(user), user: { email: user.email, name: user.full_name, role: user.role } })
  } catch (e) { next(e) }
})

// POST /api/auth/2fa/login  { pending_token, code }  — second step when login() returned requires2fa
router.post('/2fa/login', async (req, res, next) => {
  try {
    const { pending_token, code } = req.body || {}
    if (!pending_token || !code) return res.status(400).json({ ok: false, error: 'pending_token and code are required' })
    let payload
    try { payload = verifyPending2FA(pending_token) } catch { return res.status(401).json({ ok: false, error: 'Session expired — log in again' }) }

    const { rows } = await q(
      'SELECT id, email, full_name, role, totp_secret, totp_backup_codes, token_version FROM users WHERE id = $1', [payload.sub])
    const user = rows[0]
    if (!user) return res.status(401).json({ ok: false, error: 'Account not found' })

    if (await verifyTotp(code, user.totp_secret)) {
      return res.json({ ok: true, token: signToken(user), user: { email: user.email, name: user.full_name, role: user.role } })
    }
    const idx = await matchBackupCode(code, user.totp_backup_codes)
    if (idx === -1) return res.status(401).json({ ok: false, error: 'Invalid code' })
    const remaining = user.totp_backup_codes.filter((_, i) => i !== idx)
    await q('UPDATE users SET totp_backup_codes = $1 WHERE id = $2', [remaining, user.id])
    res.json({ ok: true, token: signToken(user), user: { email: user.email, name: user.full_name, role: user.role }, backupCodeUsed: true })
  } catch (e) { next(e) }
})

// GET /api/auth/2fa/status
router.get('/2fa/status', requireAuth(), async (req, res, next) => {
  try {
    const { rows } = await q('SELECT totp_enabled FROM users WHERE id = $1', [req.user.sub])
    res.json({ ok: true, enabled: !!rows[0]?.totp_enabled })
  } catch (e) { next(e) }
})

// POST /api/auth/2fa/setup — generates (but doesn't yet activate) a new secret + QR code
router.post('/2fa/setup', requireAuth(), async (req, res, next) => {
  try {
    const secret = newSecret()
    await q('UPDATE users SET totp_secret = $1, totp_enabled = false WHERE id = $2', [secret, req.user.sub])
    const otpauth = otpauthUri(req.user.email, secret)
    const qr_data_url = await qrDataUrl(otpauth)
    res.json({ ok: true, secret, otpauth, qr_data_url })
  } catch (e) { next(e) }
})

// POST /api/auth/2fa/confirm  { code } — verifies the first code, activates 2FA, issues backup codes once
router.post('/2fa/confirm', requireAuth(), async (req, res, next) => {
  try {
    const { code } = req.body || {}
    const { rows } = await q('SELECT totp_secret FROM users WHERE id = $1', [req.user.sub])
    const secret = rows[0]?.totp_secret
    if (!secret || !(await verifyTotp(code, secret))) {
      return res.status(400).json({ ok: false, error: 'Invalid code — check your authenticator app and try again' })
    }
    const backupCodes = generateBackupCodes()
    const hashed = await Promise.all(backupCodes.map((c) => bcrypt.hash(c, 10)))
    await q('UPDATE users SET totp_enabled = true, totp_backup_codes = $1 WHERE id = $2', [hashed, req.user.sub])
    res.json({ ok: true, backup_codes: backupCodes })
  } catch (e) { next(e) }
})

// POST /api/auth/2fa/disable  { code } — requires a valid current TOTP or backup code
router.post('/2fa/disable', requireAuth(), async (req, res, next) => {
  try {
    const { code } = req.body || {}
    const { rows } = await q('SELECT totp_secret, totp_backup_codes FROM users WHERE id = $1', [req.user.sub])
    const user = rows[0]
    if (!user?.totp_secret) return res.status(400).json({ ok: false, error: '2FA is not enabled' })
    const validTotp = await verifyTotp(code, user.totp_secret)
    const validBackup = !validTotp && (await matchBackupCode(code, user.totp_backup_codes)) !== -1
    if (!validTotp && !validBackup) return res.status(400).json({ ok: false, error: 'Invalid code' })
    await q(`UPDATE users SET totp_enabled = false, totp_secret = NULL, totp_backup_codes = '{}' WHERE id = $1`, [req.user.sub])
    res.json({ ok: true })
  } catch (e) { next(e) }
})

// ---------- SSO (log-only scaffold — needs real OAuth app credentials to go live) ----------

// GET /api/auth/sso/providers — which providers have real OAuth credentials configured
router.get('/sso/providers', (_req, res) => {
  res.json({ ok: true, providers: ssoConfiguredProviders() })
})

// GET /api/auth/sso/:provider/start
router.get('/sso/:provider/start', (req, res) => {
  const { provider } = req.params
  if (!SSO_PROVIDERS.includes(provider)) return res.status(404).json({ ok: false, error: 'Unknown provider' })
  if (!isProviderConfigured(provider)) {
    return res.status(501).json({
      ok: false,
      error: `${provider} sign-in is not configured — set ${provider.toUpperCase()}_CLIENT_ID/${provider.toUpperCase()}_CLIENT_SECRET. See backend/src/lib/sso.js.`,
    })
  }
  // A real client ID/secret is configured — the authorization-code redirect, callback
  // exchange, and claim-or-create-by-email logic would be implemented here.
  res.status(501).json({ ok: false, error: `${provider} sign-in is configured but the OAuth exchange isn't implemented yet — see lib/sso.js` })
})

// GET /api/auth/me
router.get('/me', requireAuth(), (req, res) => {
  res.json({ ok: true, user: { email: req.user.email, name: req.user.name, role: req.user.role } })
})

// POST /api/auth/signup  { email, password, full_name, phone?, country?, home_currency? }
// If an admin has already provisioned a units row against this email (owner_id
// links to a passwordless user row), this "claims" that account by setting its
// password instead of colliding on the unique email — so assigning a unit to a
// buyer's email before they've signed up still works.
router.post('/signup', async (req, res, next) => {
  try {
    const { email, password, full_name, phone, country, home_currency } = req.body || {}
    if (!email || !password || !full_name) {
      return res.status(400).json({ ok: false, error: 'email, password and full_name are required' })
    }
    if (password.length < 8) {
      return res.status(400).json({ ok: false, error: 'Password must be at least 8 characters' })
    }
    const normalizedEmail = email.toLowerCase().trim()
    const existing = await q('SELECT id, password_hash FROM users WHERE email = $1', [normalizedEmail])
    const passwordHash = await bcrypt.hash(password, 10)

    let user
    if (existing.rows.length && existing.rows[0].password_hash) {
      return res.status(409).json({ ok: false, error: 'An account already exists for this email — log in instead.' })
    } else if (existing.rows.length) {
      const { rows } = await q(
        `UPDATE users SET password_hash = $1, full_name = $2, phone = COALESCE($3, phone),
                country = COALESCE($4, country), home_currency = COALESCE($5, home_currency)
         WHERE id = $6 RETURNING id, email, full_name, role, token_version`,
        [passwordHash, full_name, phone || null, country || null, home_currency || null, existing.rows[0].id]
      )
      user = rows[0]
    } else {
      const { rows } = await q(
        `INSERT INTO users (email, full_name, phone, country, home_currency, role, password_hash)
         VALUES ($1,$2,$3,$4,$5,'buyer',$6) RETURNING id, email, full_name, role, token_version`,
        [normalizedEmail, full_name, phone || null, country || null, home_currency || 'USD', passwordHash]
      )
      user = rows[0]
    }
    res.status(201).json({ ok: true, token: signToken(user), user: { email: user.email, name: user.full_name, role: user.role } })
  } catch (e) { next(e) }
})

// ---------- password reset ----------
//
// Forgot → email a single-use link (30 min) → set a new password. The request
// endpoint answers identically whether or not the email has an account, and
// does the lookup and email after responding, so neither the reply nor its
// timing reveals who is registered. Only a SHA-256 hash of each token is
// stored. A successful reset bumps token_version, signing out every existing
// session; 2FA, if enabled, stays enabled.
const RESET_TTL_MINUTES = 30
const APP_URL = process.env.APP_URL || 'http://localhost:5173'
const hashToken = (t) => createHash('sha256').update(t).digest('hex')

// Where this person signs in. Developer and partner accounts are ordinary
// users linked to a developers / partners row, not separate roles.
async function signInPathFor(user) {
  if (user.role === 'admin' || user.role === 'staff') return '/admin'
  const { rows } = await q(
    `SELECT EXISTS (SELECT 1 FROM developers WHERE owner_user_id = $1) AS developer,
            EXISTS (SELECT 1 FROM partners WHERE owner_user_id = $1) AS partner`, [user.id])
  return rows[0].developer ? '/developer-portal' : rows[0].partner ? '/partner-portal' : '/portal'
}

// bcrypt only uses the first 72 bytes; refuse longer rather than silently truncate.
function passwordProblem(password) {
  if (typeof password !== 'string' || password.length < 8) return 'Password must be at least 8 characters'
  if (Buffer.byteLength(password, 'utf8') > 72) return 'Password is too long (72 bytes maximum)'
  return null
}

const ist = (d) => new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

async function issueResetLink(email, ip) {
  const { rows } = await q('SELECT id, email, full_name FROM users WHERE email = $1', [email])
  const user = rows[0]
  if (!user) return
  const token = randomBytes(32).toString('base64url')
  // One live link at a time: requesting again retires the previous one.
  await q('UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL', [user.id])
  await q(
    `INSERT INTO password_reset_tokens (user_id, token_hash, requested_ip, expires_at)
     VALUES ($1, $2, $3, now() + make_interval(mins => $4))`,
    [user.id, hashToken(token), ip || null, RESET_TTL_MINUTES])
  // In the fragment, not the query: browsers never send it to a server, so it
  // stays out of access logs and Referer headers.
  const link = `${APP_URL}/reset-password#token=${token}`
  await sendEmail({
    to: user.email,
    subject: 'Reset your Y-AXIS password',
    text: `Hi ${user.full_name?.split(' ')[0] || 'there'},

Someone (hopefully you) asked to reset the password for your Y-AXIS account. Use this link within ${RESET_TTL_MINUTES} minutes:

${link}

It works once. If you didn't ask for this, ignore this email — your password stays the same.

— Team Y-AXIS Proptech`,
  })
}

// POST /api/auth/password/forgot  { email }
router.post('/password/forgot', resetRequestPerIpLimiter, resetRequestPerEmailLimiter, (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ ok: false, error: 'Enter a valid email address' })
  res.json({ ok: true, message: `If an account exists for ${email}, we've sent a link to reset the password. It expires in ${RESET_TTL_MINUTES} minutes.` })
  issueResetLink(email, req.ip).catch((e) => console.error('[auth] password reset email failed:', e.message))
})

async function findLiveToken(token) {
  if (typeof token !== 'string' || token.length < 20) return null
  const { rows } = await q(
    `SELECT id FROM password_reset_tokens WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()`, [hashToken(token)])
  return rows[0] || null
}

const DEAD_LINK = 'This reset link has expired or was already used. Request a new one.'

// POST /api/auth/password/reset/check  { token } — lets the page say "expired" before the user types
router.post('/password/reset/check', resetSubmitLimiter, async (req, res, next) => {
  try {
    const live = await findLiveToken(req.body?.token)
    res.json(live ? { ok: true, valid: true } : { ok: true, valid: false, error: DEAD_LINK })
  } catch (e) { next(e) }
})

// POST /api/auth/password/reset  { token, password }
router.post('/password/reset', resetSubmitLimiter, async (req, res, next) => {
  try {
    const { token, password } = req.body || {}
    const problem = passwordProblem(password)
    if (problem) return res.status(400).json({ ok: false, error: problem })
    const passwordHash = await bcrypt.hash(password, 10)
    // Claim the token atomically so two concurrent submits can't both use it.
    const claimed = await q(
      `UPDATE password_reset_tokens SET used_at = now()
        WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
        RETURNING user_id`, [hashToken(String(token || ''))])
    if (!claimed.rows.length) return res.status(400).json({ ok: false, error: DEAD_LINK })
    const { rows } = await q(
      `UPDATE users SET password_hash = $2, token_version = token_version + 1
        WHERE id = $1 RETURNING id, email, full_name, role`, [claimed.rows[0].user_id, passwordHash])
    const user = rows[0]
    await q('UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL', [user.id])
    forgetTokenVersion(user.id)

    sendEmail({
      to: user.email,
      subject: 'Your Y-AXIS password was changed',
      text: `Hi ${user.full_name?.split(' ')[0] || 'there'},

The password for your Y-AXIS account was changed on ${ist(new Date())} IST, and every device that was signed in has been signed out.

If this wasn't you, reply to this email straight away so we can secure your account.

— Team Y-AXIS Proptech`,
    }).catch((e) => console.error('[auth] password-changed email failed:', e.message))

    res.json({ ok: true, sign_in: await signInPathFor(user) })
  } catch (e) { next(e) }
})

export default router
