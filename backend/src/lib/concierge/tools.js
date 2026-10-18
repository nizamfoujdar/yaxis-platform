import { q } from '../../db/pool.js'
import { onLeadCreated } from '../leadIntake.js'
import { sendEmail } from '../mailer.js'
import { handOffToTeam } from './handoff.js'

// What the concierge can actually do. Read tools only see public listing data;
// write tools only ever act on the current conversation's own visitor — the
// conversation id comes from the server, never from the model, so a visitor
// can't talk the AI into touching someone else's lead.
//
// Every schema is strict, so inputs arrive schema-valid; the executors still
// check values the schema can't express (email shape, real dates, real slugs).

export const TOOLS = [
  {
    name: 'search_listings',
    description: 'Search Y-AXIS listings (all are RERA-verified). Call with no filters to see everything. Use this before mentioning any project, price, configuration, yield or possession date.',
    strict: true,
    input_schema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        micro_market: { type: 'string', description: 'Area or micro-market, e.g. "Whitefield", "Sarjapur Road", "Hebbal". Partial names match.' },
        min_budget_inr: { type: 'integer', description: 'Lower budget bound in rupees (₹1 Cr = 10000000).' },
        max_budget_inr: { type: 'integer', description: 'Upper budget bound in rupees (₹1 Cr = 10000000).' },
        configuration: { type: 'string', description: 'Unit configuration, e.g. "2 BHK", "3 BHK", "Plot".' },
        property_type: { type: 'string', enum: ['apartment', 'villa', 'plot'] },
        possession_by_year: { type: 'integer', description: 'Latest acceptable possession (handover) year.' },
        sort: { type: 'string', enum: ['price_asc', 'price_desc', 'yield_desc', 'possession_asc'] },
      },
      required: [],
    },
  },
  {
    name: 'get_listing',
    description: 'Full details of one listing by its slug (from search_listings): price range, configurations, sizes, amenities, nearby places, RERA number, possession, summary.',
    strict: true,
    input_schema: {
      type: 'object',
      additionalProperties: false,
      properties: { slug: { type: 'string' } },
      required: ['slug'],
    },
  },
  {
    name: 'save_contact',
    description: 'Save the visitor\'s contact details so the team can follow up. Only use details the visitor typed in this chat — never guess. Safe to call again to add or correct details.',
    strict: true,
    input_schema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        full_name: { type: 'string' },
        email: { type: 'string' },
        phone: { type: 'string', description: 'With country code if given.' },
        country: { type: 'string', description: 'Country the visitor lives in.' },
        interest: { type: 'string', description: 'Project name or topic they are interested in.' },
        summary: { type: 'string', description: 'One or two sentences for the team: what the visitor wants, budget, timeline, anything useful.' },
      },
      required: ['full_name', 'email', 'summary'],
    },
  },
  {
    name: 'request_tour',
    description: 'Request a site visit (in person) or live video tour of a listing. Requires save_contact first.',
    strict: true,
    input_schema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        listing_slug: { type: 'string' },
        tour_type: { type: 'string', enum: ['in_person', 'video_chat'] },
        preferred_date: { type: 'string', description: 'YYYY-MM-DD, if the visitor gave one.' },
        preferred_time: { type: 'string', description: 'Free text including time zone, e.g. "evenings UK time".' },
      },
      required: ['listing_slug', 'tour_type'],
    },
  },
  {
    name: 'handoff_to_team',
    description: 'Pass this conversation to a human team member, who will reply in this chat (and by email if contact details were saved). The AI stops replying after this.',
    strict: true,
    input_schema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        reason: { type: 'string', description: 'Short reason for the team, e.g. "Existing client asking about payment schedule".' },
      },
      required: ['reason'],
    },
  },
]

const inr = (v) => {
  const n = Number(v)
  if (!n) return null
  return n >= 10_000_000 ? `₹${(n / 10_000_000).toFixed(2).replace(/\.?0+$/, '')} Cr` : `₹${Math.round(n / 100_000)} L`
}
const priceRange = (p) => [inr(p.price_min_inr), inr(p.price_max_inr)].filter(Boolean).join(' – ') || 'on request'
const isoDate = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null)

async function searchListings(input) {
  const where = [`status = 'active'`]
  const params = []
  const add = (sql, v) => { params.push(v); where.push(sql.replaceAll('?', `$${params.length}`)) }
  if (input.micro_market) add('(micro_market ILIKE ? OR city ILIKE ?)', `%${input.micro_market}%`)
  if (input.max_budget_inr) add('price_min_inr <= ?', input.max_budget_inr)
  if (input.min_budget_inr) add('COALESCE(price_max_inr, price_min_inr) >= ?', input.min_budget_inr)
  if (input.configuration) add(`EXISTS (SELECT 1 FROM unnest(configs) c WHERE c ILIKE ?)`, `%${input.configuration.replace(/\s+/g, '%')}%`)
  if (input.property_type) add('property_type = ?', input.property_type)
  if (input.possession_by_year) add('EXTRACT(YEAR FROM possession_by) <= ?', input.possession_by_year)
  const order = {
    price_asc: 'price_min_inr ASC NULLS LAST',
    price_desc: 'price_min_inr DESC NULLS LAST',
    yield_desc: 'expected_yield DESC NULLS LAST',
    possession_asc: 'possession_by ASC NULLS LAST',
  }[input.sort] || 'featured DESC, price_min_inr ASC NULLS LAST'
  const { rows } = await q(
    `SELECT slug, name, micro_market, city, property_type, configs, price_min_inr, price_max_inr,
            expected_yield, possession_by, rera_number, rera_verified
       FROM projects WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT 8`, params)
  return {
    count: rows.length,
    listings: rows.map((p) => ({
      name: p.name, slug: p.slug, page: `/projects/${p.slug}`,
      location: [p.micro_market, p.city].filter(Boolean).join(', '),
      type: p.property_type, configurations: p.configs, price: priceRange(p),
      expected_yield: p.expected_yield ? `${Number(p.expected_yield)}% a year (developer-stated)` : null,
      possession_by: isoDate(p.possession_by),
      rera_number: p.rera_number, rera_verified_by_yaxis: p.rera_verified,
    })),
  }
}

async function getListing({ slug }) {
  const { rows } = await q(
    `SELECT p.*, d.name AS developer_name
       FROM projects p LEFT JOIN developers d ON d.id = p.developer_id
      WHERE p.slug = $1 AND p.status = 'active'`, [slug])
  if (!rows.length) return { error: `No active listing with slug "${slug}". Use search_listings to find the right one.` }
  const p = rows[0]
  return {
    name: p.name, slug: p.slug, page: `/projects/${p.slug}`, developer: p.developer_name || null,
    location: [p.micro_market, p.city].filter(Boolean).join(', '),
    type: p.property_type, configurations: p.configs, price: priceRange(p),
    size_sqft: p.area_sqft_min ? `${p.area_sqft_min}${p.area_sqft_max && p.area_sqft_max !== p.area_sqft_min ? `–${p.area_sqft_max}` : ''}` : null,
    expected_yield: p.expected_yield ? `${Number(p.expected_yield)}% a year (developer-stated)` : null,
    possession_by: isoDate(p.possession_by),
    rera_number: p.rera_number, rera_verified_by_yaxis: p.rera_verified,
    amenities: p.amenities, nearby: p.nearby, summary: p.summary,
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const clean = (s, max = 200) => (typeof s === 'string' && s.trim() ? s.trim().slice(0, max) : null)

async function saveContact(input, ctx) {
  const full_name = clean(input.full_name, 120)
  const email = clean(input.email, 200)?.toLowerCase()
  if (!full_name) return { error: 'A name is required.' }
  if (!email || !EMAIL_RE.test(email)) return { error: `"${input.email}" doesn't look like a valid email address. Ask the visitor to check it.` }
  const phone = clean(input.phone, 40)
  const country = clean(input.country, 80)
  const interest = clean(input.interest, 160)
  const summary = clean(input.summary, 1000) || 'Enquiry via AI chat'

  const convo = (await q('SELECT lead_id, page_path FROM chat_conversations WHERE id = $1', [ctx.conversationId])).rows[0]
  let leadId = convo?.lead_id || null
  let created = false

  // Same person enquiring again (another chat, or a form last week): attach to
  // their open lead rather than creating a duplicate for the team to merge.
  if (!leadId) {
    const existing = await q(
      `SELECT id FROM leads WHERE lower(email) = $1 AND status IN ('new', 'contacted', 'qualified')
        ORDER BY created_at DESC LIMIT 1`, [email])
    leadId = existing.rows[0]?.id || null
  }

  if (leadId) {
    await q(
      `UPDATE leads SET full_name = $2, email = $3, phone = COALESCE($4, phone), country = COALESCE($5, country),
                        interest = COALESCE(interest, $6)
        WHERE id = $1`, [leadId, full_name, email, phone, country, interest])
    await q(`INSERT INTO lead_activities (lead_id, type, body, created_by) VALUES ($1, 'note', $2, 'ai_concierge')`,
      [leadId, `Via AI chat: ${summary}`])
  } else {
    const { rows } = await q(
      `INSERT INTO leads (full_name, email, phone, country, interest, message, source, session_id, client_type)
       VALUES ($1,$2,$3,$4,$5,$6,'ai_concierge',$7,'nri') RETURNING id`,
      [full_name, email, phone, country, interest, `${summary}${convo?.page_path ? ` (chatting from ${convo.page_path})` : ''}`, ctx.sessionId])
    leadId = rows[0].id
    created = true
    await onLeadCreated(leadId)
  }

  await q(
    `UPDATE chat_conversations SET lead_id = $2, visitor_name = $3, visitor_email = $4, visitor_phone = COALESCE($5, visitor_phone)
      WHERE id = $1`, [ctx.conversationId, leadId, full_name, email, phone])
  ctx.actions.push({ tool: 'save_contact', lead_id: leadId, created })
  return {
    ok: true,
    saved: { full_name, email, phone, country },
    note: created
      ? 'Saved. A team member has been assigned and the visitor will get a confirmation email shortly.'
      : 'Saved and added to the visitor\'s existing enquiry with the team.',
  }
}

async function requestTour(input, ctx) {
  const convo = (await q('SELECT lead_id FROM chat_conversations WHERE id = $1', [ctx.conversationId])).rows[0]
  if (!convo?.lead_id) return { error: 'Contact details are needed first — ask for the visitor\'s name and email and call save_contact.' }
  const proj = (await q(`SELECT id, name FROM projects WHERE slug = $1 AND status = 'active'`, [input.listing_slug])).rows[0]
  if (!proj) return { error: `No active listing with slug "${input.listing_slug}".` }

  let date = null
  if (input.preferred_date) {
    const d = new Date(`${input.preferred_date}T00:00:00Z`)
    const today = new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) + 'T00:00:00Z')
    if (Number.isNaN(d.getTime()) || !/^\d{4}-\d{2}-\d{2}$/.test(input.preferred_date)) return { error: 'preferred_date must be YYYY-MM-DD.' }
    if (d < today) return { error: 'That date is in the past (India time). Ask for a future date.' }
    if (d - today > 180 * 864e5) return { error: 'Tours can be requested up to six months ahead.' }
    date = input.preferred_date
  }
  const time = clean(input.preferred_time, 80)
  const lead = (await q(
    `SELECT l.full_name, l.email, l.phone, u.email AS owner_email, u.full_name AS owner_name
       FROM leads l LEFT JOIN users u ON u.id = l.assigned_to WHERE l.id = $1`, [convo.lead_id])).rows[0]

  const { rows } = await q(
    `INSERT INTO tour_requests (project_id, lead_id, tour_type, preferred_date, preferred_time, full_name, email, phone, role)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'nri') RETURNING id`,
    [proj.id, convo.lead_id, input.tour_type, date, time, lead.full_name, lead.email, lead.phone])
  const kind = input.tour_type === 'video_chat' ? 'video tour' : 'site visit'
  const when = [date, time].filter(Boolean).join(', ') || 'no preferred time given'
  await q(`INSERT INTO lead_activities (lead_id, type, body, created_by) VALUES ($1, 'note', $2, 'ai_concierge')`,
    [convo.lead_id, `Tour requested via AI chat: ${kind} of ${proj.name} — ${when}`])

  if (lead.owner_email) {
    sendEmail({
      to: lead.owner_email,
      subject: `Tour requested: ${lead.full_name} — ${proj.name} (${kind})`,
      text: `${lead.full_name} asked for a ${kind} of ${proj.name} through the AI chat.\n\nPreferred: ${when}\nEmail: ${lead.email}\nPhone: ${lead.phone || '—'}\n\nConfirm a slot with them and log it on the lead: ${process.env.APP_URL || 'http://localhost:5173'}/admin`,
    }).catch((e) => console.error('[concierge] tour alert failed:', e.message))
  }
  ctx.actions.push({ tool: 'request_tour', tour_id: rows[0].id, project: proj.name })
  return { ok: true, note: `Requested a ${kind} of ${proj.name} (${when}). The team will confirm a slot by email — it is not confirmed yet.` }
}

async function handoff(input, ctx) {
  await handOffToTeam(ctx.conversationId, clean(input.reason, 300) || 'Visitor needs a person')
  ctx.actions.push({ tool: 'handoff_to_team', reason: input.reason })
  ctx.handedOff = true
  return { ok: true, note: 'The team has been alerted and will reply in this chat. Do not call any more tools; tell the visitor a person will pick this up.' }
}

const EXECUTORS = {
  search_listings: searchListings,
  get_listing: getListing,
  save_contact: saveContact,
  request_tour: requestTour,
  handoff_to_team: handoff,
}

// Never throws: a failed tool goes back to the model as an error result so it
// can recover (apologise, ask again, or hand off) instead of the chat dying.
export async function runTool(name, input, ctx) {
  const fn = EXECUTORS[name]
  if (!fn) return { content: `Unknown tool ${name}`, isError: true }
  try {
    const result = await fn(input || {}, ctx)
    return { content: JSON.stringify(result), isError: !!result?.error }
  } catch (e) {
    console.error(`[concierge] tool ${name} failed:`, e.message)
    return { content: JSON.stringify({ error: 'That action failed on our side. Apologise briefly and offer to pass this to the team.' }), isError: true }
  }
}
