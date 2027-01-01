import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startApp, client, createUser, testEmail, emailsTo, waitFor, q } from './helpers.js'

let appCtx, req, staff
before(async () => {
  appCtx = await startApp()
  req = client(appCtx.base)
  staff = await createUser({ role: 'staff', full_name: 'Lead Owner' })
})
after(() => appCtx.close())

const openLoads = async () => (await q(`
  SELECT u.id, COUNT(l.id) FILTER (WHERE l.status IN ('new', 'contacted', 'qualified'))::int AS open
    FROM users u LEFT JOIN leads l ON l.assigned_to = u.id
   WHERE u.role IN ('admin', 'staff') GROUP BY u.id`)).rows

describe('lead intake', () => {
  it('assigns the least-loaded team member, sets a deadline and emails both sides', async () => {
    const loads = await openLoads()
    const least = Math.min(...loads.map((r) => r.open))
    const candidates = loads.filter((r) => r.open === least).map((r) => r.id)

    const email = testEmail('lead')
    const res = await req('POST', '/api/leads', { json: { full_name: 'Priya Test', email, country: 'United Kingdom', interest: 'Whitefield' } })
    assert.equal(res.status, 201)

    const lead = (await q(`SELECT assigned_to, created_at, response_due_at, source FROM leads WHERE id = $1`, [res.body.lead.id])).rows[0]
    assert.ok(candidates.includes(lead.assigned_to), 'went to someone with the fewest open leads')
    assert.equal(lead.response_due_at - lead.created_at, 4 * 3600 * 1000, 'LEAD_SLA_HOURS after creation')
    const activity = (await q(`SELECT type, created_by FROM lead_activities WHERE lead_id = $1`, [res.body.lead.id])).rows
    assert.deepEqual(activity, [{ type: 'assignment', created_by: 'system' }])

    await waitFor(() => emailsTo(email).some((m) => m.subject.startsWith("We've got your enquiry")))
    const owner = (await q('SELECT email FROM users WHERE id = $1', [lead.assigned_to])).rows[0]
    await waitFor(() => emailsTo(owner.email).some((m) => m.subject.startsWith('New lead: Priya Test')))
    await waitFor(async () => (await q('SELECT acknowledged_at FROM leads WHERE id = $1', [res.body.lead.id])).rows[0].acknowledged_at)
  })

  it('needs a name and an email', async () => {
    assert.equal((await req('POST', '/api/leads', { json: { email: testEmail() } })).status, 400)
  })

  it('records first contact once, on a call or a status change', async () => {
    const { body } = await req('POST', '/api/leads', { json: { full_name: 'First Contact', email: testEmail('lead') } })
    const id = body.lead.id
    const first = async () => (await q('SELECT first_contacted_at FROM leads WHERE id = $1', [id])).rows[0].first_contacted_at
    assert.equal(await first(), null)

    await req('POST', `/api/leads/${id}/activities`, { token: staff.token, json: { type: 'note', body: 'internal note' } })
    assert.equal(await first(), null, 'a note is not contact')

    await req('POST', `/api/leads/${id}/activities`, { token: staff.token, json: { type: 'call', body: 'called, left voicemail' } })
    const stamped = await first()
    assert.ok(stamped)

    await req('POST', `/api/leads/${id}/status`, { token: staff.token, json: { status: 'contacted' } })
    assert.equal((await first()).getTime(), stamped.getTime(), 'only ever set once')
  })

  it('flags overdue leads in the staff list', async () => {
    const { body } = await req('POST', '/api/leads', { json: { full_name: 'Overdue Lead', email: testEmail('lead') } })
    await q(`UPDATE leads SET response_due_at = now() - interval '1 hour' WHERE id = $1`, [body.lead.id])
    const list = await req('GET', '/api/leads', { token: staff.token })
    const row = (list.body.leads || []).find((l) => l.id === body.lead.id)
    assert.equal(row?.overdue, true)
  })

  it('is admin/staff only to list', async () => {
    const buyer = await createUser()
    assert.equal((await req('GET', '/api/leads')).status, 401)
    assert.equal((await req('GET', '/api/leads', { token: buyer.token })).status, 403)
  })

  // Last on purpose: public forms share one bucket of 10 per 15 minutes per IP.
  it('rate-limits public forms', async () => {
    const statuses = []
    for (let i = 0; i < 12; i++) {
      statuses.push((await req('POST', '/api/leads', { json: { full_name: 'Spam', email: testEmail('spam') } })).status)
    }
    assert.equal(statuses.at(-1), 429)
    assert.ok(statuses.filter((s) => s === 429).length >= 1)
  })
})
