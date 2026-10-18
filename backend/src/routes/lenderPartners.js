import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()
router.use(requireAuth('admin', 'staff'))

// GET /api/lender-partners — every partner, active or not (admin management view)
router.get('/', async (_req, res, next) => {
  try {
    const { rows } = await q(`SELECT * FROM lender_partners ORDER BY bank_name`)
    res.json({ ok: true, lenders: rows })
  } catch (e) { next(e) }
})

// POST /api/lender-partners  { bank_name, countries_served, max_ltv_pct, nre_emi_debit?, nro_emi_debit?, min_loan_inr?, max_loan_inr?, notes? }
router.post('/', async (req, res, next) => {
  try {
    const { bank_name, countries_served, max_ltv_pct, nre_emi_debit, nro_emi_debit, min_loan_inr, max_loan_inr, notes } = req.body || {}
    if (!bank_name || !max_ltv_pct) return res.status(400).json({ ok: false, error: 'bank_name and max_ltv_pct are required' })
    const { rows } = await q(
      `INSERT INTO lender_partners (bank_name, countries_served, max_ltv_pct, nre_emi_debit, nro_emi_debit, min_loan_inr, max_loan_inr, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [bank_name, Array.isArray(countries_served) ? countries_served : [], Number(max_ltv_pct),
       nre_emi_debit !== false, !!nro_emi_debit, min_loan_inr || null, max_loan_inr || null, notes || null]
    )
    res.status(201).json({ ok: true, lender: rows[0] })
  } catch (e) { next(e) }
})

// PATCH /api/lender-partners/:id  { active? , bank_name?, countries_served?, max_ltv_pct?, nre_emi_debit?, nro_emi_debit?, min_loan_inr?, max_loan_inr?, notes? }
router.patch('/:id', async (req, res, next) => {
  try {
    const { active, bank_name, countries_served, max_ltv_pct, nre_emi_debit, nro_emi_debit, min_loan_inr, max_loan_inr, notes } = req.body || {}
    const { rows } = await q(
      `UPDATE lender_partners SET
         active = COALESCE($1, active), bank_name = COALESCE($2, bank_name),
         countries_served = COALESCE($3, countries_served), max_ltv_pct = COALESCE($4, max_ltv_pct),
         nre_emi_debit = COALESCE($5, nre_emi_debit), nro_emi_debit = COALESCE($6, nro_emi_debit),
         min_loan_inr = COALESCE($7, min_loan_inr), max_loan_inr = COALESCE($8, max_loan_inr), notes = COALESCE($9, notes)
       WHERE id = $10 RETURNING *`,
      [active, bank_name || null, Array.isArray(countries_served) ? countries_served : null, max_ltv_pct || null,
       nre_emi_debit, nro_emi_debit, min_loan_inr || null, max_loan_inr || null, notes || null, req.params.id]
    )
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Lender not found' })
    res.json({ ok: true, lender: rows[0] })
  } catch (e) { next(e) }
})

export default router
