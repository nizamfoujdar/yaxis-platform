import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startApp, client, createUser, testEmail, emailsTo, q, pool } from './helpers.js'
import { runJob } from '../src/lib/scheduler.js'

let appCtx, req, admin, staff
before(async () => {
  appCtx = await startApp()
  req = client(appCtx.base)
  admin = await createUser({ role: 'admin' })
  staff = await createUser({ role: 'staff' })
})
after(() => appCtx.close())

const insertLead = async (extra = {}) => {
  const email = testEmail('job-lead')
  const cols = { full_name: 'Job Lead', email, ...extra }
  const keys = Object.keys(cols)
  const { rows } = await q(
    `INSERT INTO leads (${keys.join(', ')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id, email`,
    Object.values(cols))
  return rows[0]
}

describe('nurture emails (lifecycle-emails)', () => {
  it('sends the day-3 email once, even when run twice', async () => {
    const lead = await insertLead({ created_at: new Date(Date.now() - 4 * 864e5) })
    const run1 = await runJob('lifecycle-emails', 'manual')
    assert.equal(run1.status, 'ok')
    const run2 = await runJob('lifecycle-emails', 'manual')
    assert.equal(run2.status, 'ok')
    const sends = (await q('SELECT sequence_step FROM email_sends WHERE lead_id = $1', [lead.id])).rows
    assert.deepEqual(sends, [{ sequence_step: 'day3_nudge' }])
    assert.equal(emailsTo(lead.email).length, 1)
  })

  it('catches up a lead whose day was missed (within 3 days)', async () => {
    const lead = await insertLead({ created_at: new Date(Date.now() - 6 * 864e5) })
    await runJob('lifecycle-emails', 'manual')
    assert.equal((await q('SELECT count(*)::int n FROM email_sends WHERE lead_id = $1', [lead.id])).rows[0].n, 1)
  })

  it('skips leads that already toured or are closed', async () => {
    const closed = await insertLead({ created_at: new Date(Date.now() - 4 * 864e5), status: 'closed' })
    await runJob('lifecycle-emails', 'manual')
    assert.equal(emailsTo(closed.email).length, 0)
  })
})

describe('response escalation (lead-sla-sweep)', () => {
  it('escalates an overdue lead once, to its owner and the admins', async () => {
    const lead = await insertLead({ assigned_to: staff.id, response_due_at: new Date(Date.now() - 3600e3) })
    const run = await runJob('lead-sla-sweep', 'manual')
    assert.equal(run.status, 'ok')
    assert.ok((await q('SELECT escalated_at FROM leads WHERE id = $1', [lead.id])).rows[0].escalated_at)
    assert.ok(emailsTo(staff.email).length >= 1, 'owner reminded')
    assert.ok(emailsTo(admin.email).length >= 1, 'admins get the digest')

    const before = emailsTo(staff.email).length + emailsTo(admin.email).length
    await runJob('lead-sla-sweep', 'manual')
    assert.equal(emailsTo(staff.email).length + emailsTo(admin.email).length, before, 'not escalated again')
  })

  it('leaves contacted leads alone', async () => {
    const lead = await insertLead({ assigned_to: staff.id, response_due_at: new Date(Date.now() - 3600e3), first_contacted_at: new Date() })
    await runJob('lead-sla-sweep', 'manual')
    assert.equal((await q('SELECT escalated_at FROM leads WHERE id = $1', [lead.id])).rows[0].escalated_at, null)
  })
})

describe('job locking and the admin endpoints', () => {
  it('records "skipped" while another instance holds the job', async () => {
    const other = await pool.connect()
    try {
      await other.query(`SELECT pg_advisory_lock(hashtext('job:lifecycle-emails'))`)
      assert.equal((await runJob('lifecycle-emails', 'manual')).status, 'skipped')
    } finally {
      await other.query(`SELECT pg_advisory_unlock(hashtext('job:lifecycle-emails'))`)
      other.release()
    }
    assert.equal((await runJob('lifecycle-emails', 'manual')).status, 'ok')
  })

  it('lists and runs jobs for admins only', async () => {
    assert.equal((await req('GET', '/api/jobs')).status, 401)
    assert.equal((await req('GET', '/api/jobs', { token: staff.token })).status, 403)
    const list = await req('GET', '/api/jobs', { token: admin.token })
    assert.equal(list.status, 200)
    const names = (list.body.jobs || []).map((j) => j.name)
    assert.ok(names.includes('lead-sla-sweep') && names.includes('lifecycle-emails'), names.join(','))
    const run = await req('POST', '/api/jobs/lead-sla-sweep/run', { token: admin.token })
    assert.equal(run.status, 200)
  })
})
