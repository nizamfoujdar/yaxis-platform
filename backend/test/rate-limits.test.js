import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startApp, client, createUser, testEmail } from './helpers.js'

let appCtx, req
before(async () => { appCtx = await startApp(); req = client(appCtx.base) })
after(() => appCtx.close())

describe('rate limits', () => {
  it('locks one account after 8 failed logins, without locking out others', async () => {
    const victim = await createUser()
    const other = await createUser()
    const statuses = []
    for (let i = 0; i < 9; i++) statuses.push((await req('POST', '/api/auth/login', { json: { email: victim.email, password: 'wrong' } })).status)
    assert.deepEqual(statuses, [...Array(8).fill(401), 429])
    const ok = await req('POST', '/api/auth/login', { json: { email: other.email, password: other.password } })
    assert.equal(ok.status, 200, 'a different account from the same IP still signs in')
  })

  it('caps signups at 5 an hour per IP', async () => {
    const statuses = []
    for (let i = 0; i < 6; i++) {
      statuses.push((await req('POST', '/api/auth/signup', { json: { email: testEmail('signup'), password: 'a-long-password', full_name: 'Signup' } })).status)
    }
    assert.deepEqual(statuses, [201, 201, 201, 201, 201, 429])
  })

  it('never limits the health check', async () => {
    const res = await req('GET', '/api/health')
    assert.equal(res.status, 200)
    assert.equal(res.body.db, 'connected')
  })
})
