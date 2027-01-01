// A scripted stand-in for POST /v1/messages, so the concierge tests exercise
// the real Anthropic SDK, tool loop and database writes without calling the
// API. Every request is recorded for assertions on its shape. The reply is
// chosen by keyword in the visitor's latest message; after a tool result it
// echoes that result back as the assistant's text.
import http from 'node:http'
import { once } from 'node:events'

const msg = (content, stop_reason) => ({
  id: `msg_mock_${Math.random().toString(36).slice(2)}`, type: 'message', role: 'assistant', model: 'claude-opus-5-5',
  content, stop_reason, stop_sequence: null,
  usage: { input_tokens: 1000, output_tokens: 50, cache_read_input_tokens: 800, cache_creation_input_tokens: 0 },
})
const tool = (name, input) => msg([{ type: 'tool_use', id: `toolu_${Math.random().toString(36).slice(2)}`, name, input }], 'tool_use')
const text = (t) => msg([{ type: 'text', text: t }], 'end_turn')

export function scriptedReply(body, contact) {
  const lastUser = [...body.messages].reverse().find((m) => m.role === 'user')
  if (Array.isArray(lastUser.content) && lastUser.content[0]?.type === 'tool_result') {
    const r = lastUser.content[0]
    return text(`TOOL_RESULT(${r.is_error ? 'error' : 'ok'}): ${r.content}`)
  }
  const said = String(lastUser.content).toLowerCase()
  if (said.includes('whitefield')) return tool('search_listings', { micro_market: 'Whitefield' })
  if (said.includes('my name is')) return tool('save_contact', { full_name: 'Chat Visitor', email: contact.email, phone: '+44 7700 900123', country: 'United Kingdom', summary: 'Wants a 2 BHK in Whitefield.' })
  if (said.includes('tour')) return tool('request_tour', { listing_slug: 'whitefield-worklive-towers', tour_type: 'video_chat', preferred_time: 'evenings UK time' })
  if (said.includes('person')) return tool('handoff_to_team', { reason: 'Visitor asked for a person' })
  if (said.includes('refuse')) return msg([], 'refusal')
  if (said.includes('explode')) return null
  return text('See /guides/nri-repatriation for the FEMA limits.')
}

export async function startMockAnthropic(contact) {
  const requests = []
  const server = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => { raw += c })
    req.on('end', () => {
      const body = JSON.parse(raw || '{}')
      requests.push({ url: req.url, headers: req.headers, body })
      const out = scriptedReply(body, contact)
      if (!out) {
        res.writeHead(500, { 'content-type': 'application/json' })
        return res.end(JSON.stringify({ type: 'error', error: { type: 'api_error', message: 'mock failure' } }))
      }
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify(out))
    })
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return { url: `http://127.0.0.1:${server.address().port}`, requests, close: () => new Promise((r) => server.close(r)) }
}
