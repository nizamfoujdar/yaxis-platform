import { Router } from 'express'
import { q } from '../db/pool.js'
import { onLeadCreated } from '../lib/leadIntake.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

// Transparent, rule-based match score — same philosophy as the goal-matched
// shortlist advisor. No AI, no lender API: this is a lead-routing tool, not
// loan origination, and every match comes with plain-English reasons.
function scoreLender(lender, input) {
  let score = 0
  const reasons = []

  const ltvNeeded = (input.desiredLoanInr / input.propertyValueInr) * 100
  if (ltvNeeded <= Number(lender.max_ltv_pct)) {
    score += 40
    reasons.push(`Offers up to ${lender.max_ltv_pct}% LTV — covers the ${ltvNeeded.toFixed(0)}% you're asking for`)
  } else {
    return { score: 0, reasons: [] }
  }

  // Country service area is a hard eligibility filter, not a preference —
  // a lender that only serves the UK/UAE genuinely cannot lend to a buyer
  // in the US, so this isn't scored, it's excluded. A lender with no
  // countries_served listed is treated as serving everywhere.
  if (input.country && lender.countries_served.length > 0) {
    if (!lender.countries_served.some((c) => c.toLowerCase() === input.country.toLowerCase())) {
      return { score: 0, reasons: [] }
    }
    score += 30
    reasons.push(`Actively lends to NRIs in ${input.country}`)
  }

  if (lender.nre_emi_debit) { score += 10; reasons.push('EMI debit from an NRE account') }
  if (lender.nro_emi_debit) { score += 5; reasons.push('EMI debit from an NRO account also available') }

  if (lender.min_loan_inr && input.desiredLoanInr < Number(lender.min_loan_inr)) return { score: 0, reasons: [] }
  if (lender.max_loan_inr && input.desiredLoanInr > Number(lender.max_loan_inr)) return { score: 0, reasons: [] }

  return { score, reasons }
}

// POST /api/loan-marketplace/match  { property_value_inr, desired_loan_inr, country? } — PUBLIC
router.post('/match', async (req, res, next) => {
  try {
    const { property_value_inr, desired_loan_inr, country } = req.body || {}
    const propertyValueInr = Number(property_value_inr), desiredLoanInr = Number(desired_loan_inr)
    if (!propertyValueInr || !desiredLoanInr) {
      return res.status(400).json({ ok: false, error: 'property_value_inr and desired_loan_inr are required' })
    }
    const { rows } = await q(`SELECT * FROM lender_partners WHERE active = true`)
    const matched = rows
      .map((l) => ({ lender: l, ...scoreLender(l, { propertyValueInr, desiredLoanInr, country }) }))
      .filter((m) => m.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((m) => ({
        id: m.lender.id, bank_name: m.lender.bank_name, max_ltv_pct: m.lender.max_ltv_pct,
        nre_emi_debit: m.lender.nre_emi_debit, nro_emi_debit: m.lender.nro_emi_debit, match_reasons: m.reasons,
      }))
    res.json({ ok: true, lenders: matched })
  } catch (e) { next(e) }
})

// POST /api/loan-marketplace/inquiries  { full_name, email, phone?, country?, property_value_inr, desired_loan_inr, matched_lenders? } — PUBLIC
router.post('/inquiries', async (req, res, next) => {
  try {
    const { full_name, email, phone, country, property_value_inr, desired_loan_inr, matched_lenders, source, referral_code } = req.body || {}
    if (!full_name || !email || !property_value_inr || !desired_loan_inr) {
      return res.status(400).json({ ok: false, error: 'full_name, email, property_value_inr and desired_loan_inr are required' })
    }
    const lead = await q(
      `INSERT INTO leads (full_name, email, phone, country, interest, message, client_type, vertical, source, referral_code)
       VALUES ($1,$2,$3,$4,'home_loan',$5,'nri','channel_partner',$6,$7) RETURNING id`,
      [full_name, email, phone || null, country || null,
       `Home loan inquiry — ₹${Number(desired_loan_inr).toLocaleString('en-IN')} against a ₹${Number(property_value_inr).toLocaleString('en-IN')} property.${matched_lenders?.length ? ` Matched: ${matched_lenders.join(', ')}` : ''}`,
       source || 'website', referral_code || null]
    )
    await onLeadCreated(lead.rows[0].id)
    const { rows } = await q(
      `INSERT INTO loan_inquiries (lead_id, full_name, email, phone, country, property_value_inr, desired_loan_inr, matched_lenders)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id, created_at`,
      [lead.rows[0].id, full_name, email, phone || null, country || null,
       Math.round(Number(property_value_inr)), Math.round(Number(desired_loan_inr)), Array.isArray(matched_lenders) ? matched_lenders : []]
    )
    res.status(201).json({ ok: true, inquiry: rows[0] })
  } catch (e) { next(e) }
})

// GET /api/loan-marketplace/inquiries  (admin/staff only)
router.get('/inquiries', requireAuth('admin', 'staff'), async (_req, res, next) => {
  try {
    const { rows } = await q(`SELECT * FROM loan_inquiries ORDER BY created_at DESC LIMIT 200`)
    res.json({ ok: true, inquiries: rows })
  } catch (e) { next(e) }
})

// PATCH /api/loan-marketplace/inquiries/:id  { status }  (admin/staff only)
router.patch('/inquiries/:id', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { status } = req.body || {}
    if (!['new', 'contacted', 'closed'].includes(status)) return res.status(400).json({ ok: false, error: 'invalid status' })
    const { rows } = await q(`UPDATE loan_inquiries SET status = $1 WHERE id = $2 RETURNING *`, [status, req.params.id])
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Inquiry not found' })
    res.json({ ok: true, inquiry: rows[0] })
  } catch (e) { next(e) }
})

export default router
