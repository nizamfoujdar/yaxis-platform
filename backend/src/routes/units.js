import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'
import { generateContract, CONTRACT_TEMPLATE_KEYS } from '../lib/contractTemplates.js'

const router = Router()
router.use(requireAuth('admin', 'staff'))

// GET /api/units — every unit with project + owner info, for admin management
router.get('/', async (_req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT un.id, un.unit_label, un.purchase_price_inr, un.purchase_date, un.funding_account_type,
              p.id AS project_id, p.name AS project_name,
              u.id AS owner_id, u.full_name AS owner_name, u.email AS owner_email
         FROM units un
         JOIN projects p ON p.id = un.project_id
         LEFT JOIN users u ON u.id = un.owner_id
        ORDER BY un.purchase_date DESC NULLS LAST`
    )
    res.json({ ok: true, units: rows })
  } catch (e) { next(e) }
})

// POST /api/units  { project_id, unit_label, owner_email, owner_name, purchase_price_inr?, purchase_date? }
// Finds the buyer by email or provisions a passwordless account for them —
// they claim it (set a password) the first time they sign up with that email.
router.post('/', async (req, res, next) => {
  try {
    const { project_id, unit_label, owner_email, owner_name, purchase_price_inr, purchase_date, funding_account_type } = req.body || {}
    if (!project_id || !unit_label || !owner_email || !owner_name) {
      return res.status(400).json({ ok: false, error: 'project_id, unit_label, owner_email and owner_name are required' })
    }
    if (funding_account_type && !['NRE', 'NRO', 'Both'].includes(funding_account_type)) {
      return res.status(400).json({ ok: false, error: 'funding_account_type must be NRE, NRO or Both' })
    }
    const normalizedEmail = owner_email.toLowerCase().trim()

    const existing = await q('SELECT id FROM users WHERE email = $1', [normalizedEmail])
    let ownerId = existing.rows[0]?.id
    if (!ownerId) {
      const created = await q(
        `INSERT INTO users (email, full_name, role) VALUES ($1,$2,'buyer') RETURNING id`,
        [normalizedEmail, owner_name]
      )
      ownerId = created.rows[0].id
    }

    const { rows } = await q(
      `INSERT INTO units (project_id, owner_id, unit_label, purchase_price_inr, purchase_date, funding_account_type)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING id, unit_label, purchase_price_inr, purchase_date, funding_account_type`,
      [project_id, ownerId, unit_label, purchase_price_inr || null, purchase_date || null, funding_account_type || null]
    )
    res.status(201).json({ ok: true, unit: { ...rows[0], owner_id: ownerId, owner_email: normalizedEmail, owner_name } })
  } catch (e) { next(e) }
})

// POST /api/units/:id/contracts  { template_key }
// Generates a merge-field contract draft — see contractTemplates.js. This is
// a starting point for legal review, not a final executable agreement.
router.post('/:id/contracts', async (req, res, next) => {
  try {
    const { template_key } = req.body || {}
    if (!CONTRACT_TEMPLATE_KEYS.includes(template_key)) {
      return res.status(400).json({ ok: false, error: `template_key must be one of ${CONTRACT_TEMPLATE_KEYS.join(', ')}` })
    }
    const unit = await q(
      `SELECT un.unit_label, un.purchase_price_inr,
              p.name AS project_name, p.micro_market, p.city, p.rera_number, p.possession_by,
              d.name AS developer_name,
              u.full_name AS owner_name, u.email AS owner_email, u.country AS owner_country
         FROM units un
         JOIN projects p ON p.id = un.project_id
         LEFT JOIN developers d ON d.id = p.developer_id
         LEFT JOIN users u ON u.id = un.owner_id
        WHERE un.id = $1`,
      [req.params.id]
    )
    if (!unit.rows.length) return res.status(404).json({ ok: false, error: 'Unit not found' })

    const content = generateContract(template_key, unit.rows[0])
    const { rows } = await q(
      `INSERT INTO generated_contracts (unit_id, template_key, content, generated_by)
       VALUES ($1,$2,$3,$4) RETURNING id, template_key, created_at`,
      [req.params.id, template_key, content, req.user.name || req.user.email]
    )
    res.status(201).json({ ok: true, contract: rows[0] })
  } catch (e) { next(e) }
})

// GET /api/units/:id/contracts
router.get('/:id/contracts', async (req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT id, template_key, created_at FROM generated_contracts WHERE unit_id = $1 ORDER BY created_at DESC`,
      [req.params.id]
    )
    res.json({ ok: true, contracts: rows })
  } catch (e) { next(e) }
})

// GET /api/units/:id/contracts/:contractId — view full content
router.get('/:id/contracts/:contractId', async (req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT id, template_key, content, created_at FROM generated_contracts WHERE id = $1 AND unit_id = $2`,
      [req.params.contractId, req.params.id]
    )
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Contract not found' })
    res.json({ ok: true, contract: rows[0] })
  } catch (e) { next(e) }
})

export default router
