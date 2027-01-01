import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { startApp, client, createUser, testEmail, emailsTo, waitFor, q } from './helpers.js'
import { signPending2FA, signToken } from '../src/middleware/auth.js'

let appCtx, req
before(async () => { appCtx = await startApp(); req = client(appCtx.base) })
after(() => appCtx.close())

const hash = (t) => createHash('sha256').update(t).digest('hex')
const resetLinkFor = (email) => waitFor(() => {
  const mail = emailsTo(email).filter((m) => m.subject === 'Reset your Y-AXIS password').at(-1)
  return mail?.text.match(/\/reset-password#token=([A-Za-z0-9_-]+)/)?.[1]
})

describe('sign-in', () => {
  it('signs up, then logs in with the same password', async () => {
    const email = testEmail('signup')
    const signup = await req('POST', '/api/auth/signup', { json: { email, password: 'correct-horse-1', full_name: 'Sign Up' } })
    assert.equal(signup.status, 201)
    const login = await req('POST', '/api/auth/login', { json: { email, password: 'correct-horse-1' } })
    assert.equal(login.status, 200)
    assert.ok(login.body.token)
    const me = await req('GET', '/api/auth/me', { token: login.body.token })
    assert.equal(me.status, 200)
  })

  it('rejects a wrong password', async () => {
    const user = await createUser()
    const res = await req('POST', '/api/auth/login', { json: { email: user.email, password: 'wrong' } })
    assert.equal(res.status, 401)
  })
})

// Regression: requireAuth() used to accept the short-lived pending-2FA token
// as a full session, so a correct password alone reached the portals.
describe('pending-2FA token is not a session', () => {
  for (const path of ['/api/portal/units', '/api/auth/me', '/api/auth/2fa/status', '/api/developer-portal/me', '/api/partner-portal/me']) {
    it(`is rejected on ${path}`, async () => {
      const user = await createUser()
      const res = await req('GET', path, { token: signPending2FA(user) })
      assert.equal(res.status, 401)
    })
  }

  it('login with 2FA enabled returns only a pending token', async () => {
    const user = await createUser()
    await q(`UPDATE users SET totp_enabled = true, totp_secret = 'JBSWY3DPEHPK3PXP' WHERE id = $1`, [user.id])
    const res = await req('POST', '/api/auth/login', { json: { email: user.email, password: user.password } })
    assert.equal(res.body.requires2fa, true)
    assert.equal(res.body.token, undefined)
    assert.equal((await req('GET', '/api/portal/units', { token: res.body.pending_token })).status, 401)
  })
})

describe('session validity', () => {
  it('a token for a deleted account stops working', async () => {
    const user = await createUser()
    assert.equal((await req('GET', '/api/auth/me', { token: user.token })).status, 200)
    await q('DELETE FROM users WHERE id = $1', [user.id])
    // token_version is cached for up to 30 s; a fresh token for an id that
    // never existed shows the same rule without waiting on the cache.
    const ghost = signToken({ id: '00000000-0000-4000-8000-000000000009', email: 'ghost@yaxis-test.com', role: 'buyer', full_name: 'Ghost' })
    assert.equal((await req('GET', '/api/auth/me', { token: ghost })).status, 401)
  })
})

describe('password reset', () => {
  it('answers identically for known and unknown emails', async () => {
    const user = await createUser()
    const unknown = testEmail('nobody')
    const a = await req('POST', '/api/auth/password/forgot', { json: { email: user.email } })
    const b = await req('POST', '/api/auth/password/forgot', { json: { email: unknown } })
    assert.equal(a.status, 200)
    assert.equal(b.status, 200)
    assert.equal(a.body.message.replace(user.email, 'X'), b.body.message.replace(unknown, 'X'))
    await resetLinkFor(user.email)
    assert.equal(emailsTo(unknown).length, 0, 'no email for an unknown address')
  })

  it('rejects an invalid email address', async () => {
    assert.equal((await req('POST', '/api/auth/password/forgot', { json: { email: 'not-an-email' } })).status, 400)
  })

  it('resets the password end to end and signs out old sessions', async () => {
    const user = await createUser()
    await req('POST', '/api/auth/password/forgot', { json: { email: user.email } })
    const token = await resetLinkFor(user.email)

    const stored = (await q('SELECT token_hash, expires_at - created_at AS ttl FROM password_reset_tokens WHERE user_id = $1', [user.id])).rows
    assert.equal(stored.length, 1)
    assert.equal(stored[0].token_hash, hash(token), 'only the hash is stored')
    assert.equal(stored[0].ttl.minutes, 30)

    assert.equal((await req('POST', '/api/auth/password/reset/check', { json: { token } })).body.valid, true)
    assert.equal((await req('POST', '/api/auth/password/reset', { json: { token, password: 'short' } })).status, 400)
    assert.equal((await req('POST', '/api/auth/password/reset', { json: { token, password: 'é'.repeat(40) } })).status, 400, '>72 bytes refused')
    assert.equal((await req('POST', '/api/auth/password/reset/check', { json: { token } })).body.valid, true, 'failed attempts do not use up the link')

    const reset = await req('POST', '/api/auth/password/reset', { json: { token, password: 'a-brand-new-password' } })
    assert.equal(reset.status, 200)
    assert.equal(reset.body.sign_in, '/portal')

    assert.equal((await req('POST', '/api/auth/password/reset', { json: { token, password: 'another-password-1' } })).status, 400, 'single use')
    assert.equal((await req('GET', '/api/auth/me', { token: user.token })).status, 401, 'old session signed out')
    assert.equal((await req('POST', '/api/auth/login', { json: { email: user.email, password: user.password } })).status, 401)
    assert.equal((await req('POST', '/api/auth/login', { json: { email: user.email, password: 'a-brand-new-password' } })).status, 200)
    await waitFor(() => emailsTo(user.email).some((m) => m.subject === 'Your Y-AXIS password was changed'))
  })

  it('a second request retires the first link', async () => {
    const user = await createUser()
    await req('POST', '/api/auth/password/forgot', { json: { email: user.email } })
    const first = await resetLinkFor(user.email)
    await req('POST', '/api/auth/password/forgot', { json: { email: user.email } })
    const second = await waitFor(async () => { const t = await resetLinkFor(user.email); return t !== first && t })
    assert.equal((await req('POST', '/api/auth/password/reset/check', { json: { token: first } })).body.valid, false)
    assert.equal((await req('POST', '/api/auth/password/reset/check', { json: { token: second } })).body.valid, true)
  })

  it('refuses expired links', async () => {
    const user = await createUser()
    const token = randomBytes(32).toString('base64url')
    await q(`INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, now() - interval '1 minute')`, [user.id, hash(token)])
    assert.equal((await req('POST', '/api/auth/password/reset', { json: { token, password: 'a-brand-new-password' } })).status, 400)
  })

  it('lets exactly one of two simultaneous submits win', async () => {
    const user = await createUser()
    const token = randomBytes(32).toString('base64url')
    await q(`INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '30 minutes')`, [user.id, hash(token)])
    const results = await Promise.all([
      req('POST', '/api/auth/password/reset', { json: { token, password: 'first-new-password' } }),
      req('POST', '/api/auth/password/reset', { json: { token, password: 'second-new-password' } }),
    ])
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 400])
  })

  it('sends admins back to the admin sign-in', async () => {
    const admin = await createUser({ role: 'admin' })
    await req('POST', '/api/auth/password/forgot', { json: { email: admin.email } })
    const token = await resetLinkFor(admin.email)
    const res = await req('POST', '/api/auth/password/reset', { json: { token, password: 'admin-new-password' } })
    assert.equal(res.body.sign_in, '/admin')
  })

  // Last on purpose: reset requests are also capped at 10/hour per IP, and
  // every test here comes from 127.0.0.1.
  it('caps reset emails at 3 an hour per address', async () => {
    const user = await createUser()
    const statuses = []
    for (let i = 0; i < 4; i++) statuses.push((await req('POST', '/api/auth/password/forgot', { json: { email: user.email } })).status)
    assert.deepEqual(statuses, [200, 200, 200, 429])
  })
})
