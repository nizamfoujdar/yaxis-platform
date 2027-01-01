// Shared test helpers: mount the real Express app in-process on a random
// port, make authenticated requests, create throwaway users, and read the
// in-memory email outbox (MAIL_TRANSPORT=memory, set in test/test.env).
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import bcrypt from 'bcryptjs'
import app from '../src/app.js'
import { pool, q } from '../src/db/pool.js'
import { signToken } from '../src/middleware/auth.js'
import { outbox } from '../src/lib/mailer.js'

export { q, pool, outbox }

export async function startApp() {
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = `http://127.0.0.1:${server.address().port}`
  return {
    base,
    async close() {
      await new Promise((resolve) => server.close(resolve))
      // Let work the routes start after responding (emails, alerts) finish
      // before the pool closes under it.
      await new Promise((resolve) => setTimeout(resolve, 300))
      await pool.end()
    },
  }
}

// request(base)('GET', '/api/x', { token, json, form }) → { status, body, headers, res }
export function client(base) {
  return async function request(method, path, { token, json, form, headers = {} } = {}) {
    const init = { method, headers: { ...headers } }
    if (token) init.headers.Authorization = `Bearer ${token}`
    if (json !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(json) }
    if (form) init.body = form
    const res = await fetch(base + path, init)
    const type = res.headers.get('content-type') || ''
    const body = type.includes('application/json') ? await res.json() : await res.arrayBuffer().then((b) => Buffer.from(b))
    return { status: res.status, body, headers: res.headers, res }
  }
}

export const testEmail = (prefix = 'user') => `${prefix}-${randomUUID().slice(0, 8)}@yaxis-test.com`

// Inserts a user directly and returns it with a signed session token.
export async function createUser({ role = 'buyer', email = testEmail(role), password = randomUUID(), full_name = 'Test User' } = {}) {
  const { rows } = await q(
    `INSERT INTO users (email, full_name, role, password_hash) VALUES ($1, $2, $3, $4)
     RETURNING id, email, full_name, role, token_version`,
    [email.toLowerCase(), full_name, role, await bcrypt.hash(password, 4)])
  return { ...rows[0], password, token: signToken(rows[0]) }
}

export async function createUnit(ownerId, label = `TEST-${randomUUID().slice(0, 6)}`) {
  const { rows } = await q(
    `INSERT INTO units (project_id, owner_id, unit_label) VALUES ((SELECT id FROM projects ORDER BY name LIMIT 1), $1, $2) RETURNING id, project_id`,
    [ownerId, label])
  return rows[0]
}

export const emailsTo = (to) => outbox.filter((m) => m.to === to)

// Wait for background work (e.g. emails sent after the response) to land.
export async function waitFor(check, { timeout = 3000, interval = 25 } = {}) {
  const start = Date.now()
  for (;;) {
    const value = await check()
    if (value) return value
    if (Date.now() - start > timeout) throw new Error('waitFor: timed out')
    await new Promise((r) => setTimeout(r, interval))
  }
}
