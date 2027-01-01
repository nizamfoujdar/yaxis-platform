import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { startApp, client, createUser, testEmail, emailsTo, waitFor, q } from './helpers.js'
import { startMockAnthropic } from './mock-anthropic.js'

const contact = { email: testEmail('chat') }
let appCtx, req, mock, staff

before(async () => {
  mock = await startMockAnthropic(contact)
  // Read lazily by the concierge, so setting them here (after imports) works.
  process.env.ANTHROPIC_API_KEY = 'mock-key'
  process.env.ANTHROPIC_BASE_URL = mock.url
  appCtx = await startApp()
  req = client(appCtx.base)
  staff = await createUser({ role: 'staff' })
})
after(async () => {
  await appCtx.close()
  await mock.close()
})

const chat = (session, body) => req('POST', '/api/chat/messages', { json: { session_id: session, body, page: '/projects/whitefield-worklive-towers' } })
const conversation = async (session) => (await q('SELECT * FROM chat_conversations WHERE session_id = $1', [session])).rows[0]

describe('AI concierge', () => {
  const session = `test-${randomUUID()}`

  it('is switched on when an API key is set', async () => {
    assert.deepEqual((await req('GET', '/api/chat/config')).body, { ok: true, ai: true })
  })

  it('answers in the same request and sends the expected request shape', async () => {
    const res = await chat(session, 'How much can I repatriate a year?')
    assert.equal(res.status, 201)
    assert.equal(res.body.mode, 'ai')
    assert.equal(res.body.replies[0].sender, 'ai')
    assert.match(res.body.replies[0].body, /nri-repatriation/)

    const sent = mock.requests.at(-1)
    assert.equal(sent.body.model, 'claude-opus-5-5')
    assert.equal(sent.body.fallbacks, 'default')
    assert.match(sent.headers['anthropic-beta'], /server-side-fallback-2026-07-01/)
    assert.deepEqual(sent.body.output_config, { effort: 'low' })
    assert.equal(sent.body.system[0].cache_control.type, 'ephemeral', 'system prompt is cacheable')
    assert.ok(sent.body.tools.every((t) => t.strict === true), 'every tool is strict')
    const state = sent.body.messages.at(-1)
    assert.equal(state.role, 'system', 'per-turn state rides in a mid-conversation system message')
    assert.match(state.content, /\/projects\/whitefield-worklive-towers/)
  })

  it('looks listings up through the tool', async () => {
    const res = await chat(session, 'Anything in Whitefield?')
    assert.match(res.body.replies[0].body, /Whitefield Work-Live Towers/)
  })

  it('needs contact details before booking a tour', async () => {
    const res = await chat(session, 'Can I book a tour?')
    assert.match(res.body.replies[0].body, /TOOL_RESULT\(error\).*Contact details are needed/)
  })

  it('saves contact details as a lead and books the tour', async () => {
    await chat(session, 'Sure, my name is Chat Visitor')
    const convo = await conversation(session)
    assert.ok(convo.lead_id)
    const lead = (await q('SELECT source, assigned_to, response_due_at FROM leads WHERE id = $1', [convo.lead_id])).rows[0]
    assert.equal(lead.source, 'ai_concierge')
    assert.ok(lead.assigned_to && lead.response_due_at, 'goes through normal lead intake')

    await chat(session, 'Book that tour please')
    const tours = (await q('SELECT tour_type, preferred_time FROM tour_requests WHERE lead_id = $1', [convo.lead_id])).rows
    assert.deepEqual(tours, [{ tour_type: 'video_chat', preferred_time: 'evenings UK time' }])
  })

  it('hands off to the team, alerts them, and stops answering', async () => {
    const res = await chat(session, 'Actually I want a person')
    assert.equal(res.body.mode, 'human')
    const convo = await conversation(session)
    assert.equal(convo.handoff_reason, 'Visitor asked for a person')
    const owner = (await q('SELECT u.email FROM leads l JOIN users u ON u.id = l.assigned_to WHERE l.id = $1', [convo.lead_id])).rows[0]
    await waitFor(() => emailsTo(owner.email).some((m) => m.subject.startsWith('Chat needs a reply')))

    const after = await chat(session, 'Hello?')
    assert.deepEqual(after.body.replies, [], 'no AI reply once with the team')
  })

  it('attaches a returning email to the existing lead instead of a duplicate', async () => {
    const session2 = `test-${randomUUID()}`
    await chat(session2, 'Hi, my name is Chat Visitor')
    const first = await conversation(session)
    const second = await conversation(session2)
    assert.equal(second.lead_id, first.lead_id)
  })

  it('hands off when the model declines', async () => {
    const s = `test-${randomUUID()}`
    const res = await chat(s, 'please refuse this')
    assert.equal(res.body.mode, 'human')
    assert.equal((await conversation(s)).handoff_reason, 'AI declined to answer')
  })

  it('hands off with an apology when the API fails', async () => {
    const s = `test-${randomUUID()}`
    const res = await chat(s, 'explode')
    assert.equal(res.body.mode, 'human')
    assert.equal(res.body.replies[0].sender, 'bot')
    assert.match((await conversation(s)).handoff_reason, /AI concierge unavailable/)
  })

  it('lets staff take over and hand back', async () => {
    const s = `test-${randomUUID()}`
    await chat(s, 'Hello there')
    const convo = await conversation(s)
    await req('POST', `/api/chat/conversations/${convo.id}/reply`, { token: staff.token, json: { body: 'Hi, this is the team.' } })
    assert.equal((await conversation(s)).mode, 'human', 'a staff reply is a takeover')
    const back = await req('POST', `/api/chat/conversations/${convo.id}/mode`, { token: staff.token, json: { mode: 'ai' } })
    assert.equal(back.status, 200)
    assert.equal((await chat(s, 'More questions')).body.replies[0].sender, 'ai')
    assert.equal((await req('POST', `/api/chat/conversations/${convo.id}/mode`, { json: { mode: 'ai' } })).status, 401)
  })

  it('caps message length', async () => {
    assert.equal((await chat(`test-${randomUUID()}`, 'a'.repeat(2001))).status, 400)
  })
})

describe('chat without an API key', () => {
  it('goes straight to the team and alerts them once', async () => {
    delete process.env.ANTHROPIC_API_KEY
    try {
      const s = `test-${randomUUID()}`
      assert.equal((await req('GET', '/api/chat/config')).body.ai, false)
      const res = await chat(s, 'Is anyone there?')
      assert.equal(res.body.mode, 'human')
      assert.deepEqual(res.body.replies, [])
      const convo = await conversation(s)
      assert.ok(convo.staff_alerted_at)
      const alerted = convo.staff_alerted_at.getTime()
      await chat(s, 'Hello?')
      assert.equal((await conversation(s)).staff_alerted_at.getTime(), alerted, 'not alerted twice')
    } finally {
      process.env.ANTHROPIC_API_KEY = 'mock-key'
    }
  })
})
