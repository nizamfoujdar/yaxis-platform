import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

// Whitelisted entities, columns, and filters — request input is only ever used to pick
// from this fixed catalog, never interpolated into SQL directly.
const ENTITIES = {
  leads: {
    table: 'leads',
    order: 'created_at DESC',
    columns: {
      full_name: 'Name', email: 'Email', phone: 'Phone', country: 'Country',
      interest: 'Interest', message: 'Message', source: 'Source', status: 'Status',
      client_type: 'Client type', vertical: 'Vertical', referral_code: 'Referral code',
      created_at: 'Created',
    },
    filters: {
      status: { column: 'status', op: '=' },
      client_type: { column: 'client_type', op: '=' },
      vertical: { column: 'vertical', op: '=' },
      country: { column: 'country', op: '=' },
      date_from: { column: 'created_at', op: '>=' },
      date_to: { column: 'created_at', op: '<=' },
    },
  },
  deals: {
    table: 'jv_deals',
    order: 'created_at DESC',
    columns: {
      deal_type: 'Deal type', stage: 'Stage', sharing_ratio: 'Sharing ratio', notes: 'Notes', created_at: 'Created',
    },
    filters: {
      stage: { column: 'stage', op: '=' },
      deal_type: { column: 'deal_type', op: '=' },
      date_from: { column: 'created_at', op: '>=' },
      date_to: { column: 'created_at', op: '<=' },
    },
  },
  projects: {
    table: 'projects',
    order: 'created_at DESC',
    columns: {
      name: 'Name', micro_market: 'Micro-market', city: 'City', property_type: 'Type',
      status: 'Status', price_min_inr: 'Price min (INR)', price_max_inr: 'Price max (INR)',
      expected_yield: 'Expected yield', rera_verified: 'RERA verified', created_at: 'Created',
    },
    filters: {
      property_type: { column: 'property_type', op: '=' },
      micro_market: { column: 'micro_market', op: '=' },
      status: { column: 'status', op: '=' },
      rera_verified: { column: 'rera_verified', op: '=' },
      date_from: { column: 'created_at', op: '>=' },
      date_to: { column: 'created_at', op: '<=' },
    },
  },
}

// GET /api/reports/fields — entity/column/filter catalog for building the report UI
router.get('/fields', requireAuth('admin', 'staff'), (_req, res) => {
  const fields = Object.fromEntries(Object.entries(ENTITIES).map(([entity, def]) => [
    entity,
    {
      columns: Object.entries(def.columns).map(([key, label]) => ({ key, label })),
      filters: Object.keys(def.filters),
    },
  ]))
  res.json({ ok: true, fields })
})

function buildQuery(entity, filters, columns) {
  const def = ENTITIES[entity]
  if (!def) throw Object.assign(new Error('Unknown entity'), { status: 400 })
  const selectedCols = (columns && columns.length ? columns : Object.keys(def.columns))
    .filter((c) => def.columns[c])
  if (!selectedCols.length) throw Object.assign(new Error('No valid columns selected'), { status: 400 })

  const clauses = []
  const params = []
  for (const [key, value] of Object.entries(filters || {})) {
    const f = def.filters[key]
    if (!f || value === '' || value == null) continue
    params.push(value)
    clauses.push(`${f.column} ${f.op} $${params.length}`)
  }

  const sql = `SELECT ${selectedCols.join(', ')} FROM ${def.table}
    ${clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''}
    ORDER BY ${def.order} LIMIT 500`
  return { sql, params, selectedCols }
}

// POST /api/reports/run  { entity, filters, columns }
router.post('/run', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { entity, filters, columns } = req.body || {}
    const { sql, params, selectedCols } = buildQuery(entity, filters, columns)
    const { rows } = await q(sql, params)
    res.json({ ok: true, columns: selectedCols, rows })
  } catch (e) {
    if (e.status) return res.status(e.status).json({ ok: false, error: e.message })
    next(e)
  }
})

// GET /api/reports/definitions
router.get('/definitions', requireAuth('admin', 'staff'), async (_req, res, next) => {
  try {
    const { rows } = await q('SELECT * FROM report_definitions ORDER BY created_at DESC')
    res.json({ ok: true, definitions: rows })
  } catch (e) { next(e) }
})

// POST /api/reports/definitions  { name, entity, filters, columns }
router.post('/definitions', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { name, entity, filters, columns } = req.body || {}
    if (!name?.trim() || !entity || !columns?.length) {
      return res.status(400).json({ ok: false, error: 'name, entity, and columns are required' })
    }
    if (!ENTITIES[entity]) return res.status(400).json({ ok: false, error: 'Unknown entity' })
    const { rows } = await q(
      `INSERT INTO report_definitions (name, entity, filters, columns, created_by)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [name.trim(), entity, JSON.stringify(filters || {}), columns, req.user.name || req.user.email])
    res.json({ ok: true, definition: rows[0] })
  } catch (e) { next(e) }
})

// DELETE /api/reports/definitions/:id
router.delete('/definitions/:id', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    await q('DELETE FROM report_definitions WHERE id = $1', [req.params.id])
    res.json({ ok: true })
  } catch (e) { next(e) }
})

export default router
