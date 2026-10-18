import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'
import { prepareDocument, putPrivateDocument } from '../lib/privateStorage.js'
import { documentUpload, issueDocumentLink, DOC_PUBLIC_COLS } from '../lib/documentAccess.js'
import { scanAgreement } from '../lib/agreementScanner.js'
import { chargeSubscription, chargeEscrow, chargeInsurancePremium } from '../lib/billing.js'
import { ESIGN_CONFIGURED } from '../lib/esign.js'
import { generateContract, POA_POWER_KEYS } from '../lib/contractTemplates.js'
import { calcPremiumInr, policyEndDate, POLICY_RATE_BPS } from '../lib/insurance.js'
import { financialYearOf, currentFinancialYear, NRO_REPATRIATION_LIMIT_USD } from '../lib/repatriation.js'

// Buyer self-serve is intentionally limited to templates that don't need staff
// judgment to draft — the sale agreement stays admin-generated (units.js).
const SELF_SERVE_TEMPLATE_KEYS = ['power_of_attorney']

const router = Router()
router.use(requireAuth())

const CONCIERGE_PRICE_INR = 24000

// GET /api/portal/subscription — this buyer's membership status
router.get('/subscription', async (req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT id, tier, status, amount_inr, provider, started_at, renews_at, cancelled_at
         FROM subscriptions WHERE user_id = $1 AND tier = 'concierge'`,
      [req.user.sub]
    )
    res.json({ ok: true, subscription: rows[0] || null })
  } catch (e) { next(e) }
})

// POST /api/portal/subscription — subscribe (or resubscribe) to Concierge
router.post('/subscription', async (req, res, next) => {
  try {
    const charge = await chargeSubscription({ email: req.user.email, tier: 'concierge', amountInr: CONCIERGE_PRICE_INR })
    const { rows } = await q(
      `INSERT INTO subscriptions (user_id, tier, status, amount_inr, provider, started_at, renews_at, cancelled_at)
       VALUES ($1, 'concierge', 'active', $2, $3, now(), now() + interval '1 year', NULL)
       ON CONFLICT (user_id, tier) DO UPDATE SET
         status = 'active', amount_inr = $2, provider = $3, started_at = now(),
         renews_at = now() + interval '1 year', cancelled_at = NULL
       RETURNING id, tier, status, amount_inr, provider, started_at, renews_at, cancelled_at`,
      [req.user.sub, CONCIERGE_PRICE_INR, charge.provider]
    )
    res.status(201).json({ ok: true, subscription: rows[0], charged: charge.charged })
  } catch (e) { next(e) }
})

// DELETE /api/portal/subscription — cancel Concierge membership
router.delete('/subscription', async (req, res, next) => {
  try {
    const { rows } = await q(
      `UPDATE subscriptions SET status = 'cancelled', cancelled_at = now()
       WHERE user_id = $1 AND tier = 'concierge'
       RETURNING id, tier, status, amount_inr, provider, started_at, renews_at, cancelled_at`,
      [req.user.sub]
    )
    res.json({ ok: true, subscription: rows[0] || null })
  } catch (e) { next(e) }
})

async function getOwnedUnit(unitId, ownerId) {
  const { rows } = await q(
    `SELECT un.*, p.name AS project_name, p.slug AS project_slug, p.micro_market, p.hero_image
       FROM units un JOIN projects p ON p.id = un.project_id
      WHERE un.id = $1 AND un.owner_id = $2`,
    [unitId, ownerId]
  )
  return rows[0] || null
}

// GET /api/portal/units — properties owned by the logged-in buyer
router.get('/units', async (req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT un.id, un.unit_label, un.purchase_price_inr, un.purchase_date,
              p.name AS project_name, p.slug AS project_slug, p.micro_market, p.hero_image
         FROM units un JOIN projects p ON p.id = un.project_id
        WHERE un.owner_id = $1
        ORDER BY un.purchase_date DESC NULLS LAST`,
      [req.user.sub]
    )
    res.json({ ok: true, units: rows })
  } catch (e) { next(e) }
})

// GET /api/portal/units/:id — one property: progress, documents, active tenancy
router.get('/units/:id', async (req, res, next) => {
  try {
    const unit = await getOwnedUnit(req.params.id, req.user.sub)
    if (!unit) return res.status(404).json({ ok: false, error: 'Property not found' })

    const [progress, documents, tenancy, healthSub, healthVisits, exitRequests, agreementReviews, signatureRequests, contracts, nominees, succession, kycSessions, escrowTransactions, utilityAccounts, utilityBills, societyLiaison, societyVotes, insurancePolicies, myReviews, repatriationTransfers, resaleListing] = await Promise.all([
      q(`SELECT DISTINCT ON (stage) stage, pct, note, media, verified_by, created_at
           FROM progress_updates WHERE unit_id = $1 ORDER BY stage, created_at DESC`, [unit.id]),
      q(`SELECT ${DOC_PUBLIC_COLS}
           FROM documents d
          WHERE d.unit_id = $1
            AND NOT EXISTS (SELECT 1 FROM documents nxt WHERE nxt.previous_version_id = d.id)
          ORDER BY d.uploaded_at DESC`, [unit.id]),
      q(`SELECT id, tenant_name, rent_inr, lease_start, lease_end, status
           FROM tenancies WHERE unit_id = $1 ORDER BY lease_start DESC NULLS LAST LIMIT 1`, [unit.id]),
      q(`SELECT id, status, started_at, cancelled_at FROM property_health_subscriptions WHERE unit_id = $1`, [unit.id]),
      q(`SELECT id, scheduled_date, status, findings, report_url, completed_at, created_at
           FROM health_check_visits WHERE unit_id = $1 ORDER BY scheduled_date DESC NULLS LAST`, [unit.id]),
      q(`SELECT id, request_type, status, detail, target_price_inr, admin_note, created_at, updated_at
           FROM exit_requests WHERE unit_id = $1 ORDER BY created_at DESC`, [unit.id]),
      q(`SELECT id, flags, flag_count, created_at FROM sale_agreement_reviews
           WHERE unit_id = $1 ORDER BY created_at DESC LIMIT 1`, [unit.id]),
      q(`SELECT sr.id, sr.document_id, d.doc_type, sr.status, sr.provider, sr.signed_at, sr.created_at
           FROM signature_requests sr JOIN documents d ON d.id = sr.document_id
          WHERE sr.unit_id = $1 ORDER BY sr.created_at DESC`, [unit.id]),
      q(`SELECT id, template_key, created_at FROM generated_contracts WHERE unit_id = $1 ORDER BY created_at DESC`, [unit.id]),
      q(`SELECT id, full_name, relationship, share_pct, contact_email, contact_phone, note, created_at
           FROM unit_nominees WHERE unit_id = $1 ORDER BY created_at ASC`, [unit.id]),
      q(`SELECT unit_id, will_registered, registration_note, updated_at FROM unit_succession WHERE unit_id = $1`, [unit.id]),
      q(`SELECT id, method, status, preferred_note, scheduled_at, meeting_link, verifier_name, admin_note, created_at
           FROM kyc_sessions WHERE unit_id = $1 ORDER BY created_at DESC`, [unit.id]),
      q(`SELECT id, amount_inr, milestone, status, provider, charged, held_at, released_at, release_note, created_at
           FROM escrow_transactions WHERE unit_id = $1 ORDER BY created_at DESC`, [unit.id]),
      q(`SELECT id, utility_type, provider_name, account_number, autopay_enabled, created_at
           FROM utility_accounts WHERE unit_id = $1 ORDER BY created_at ASC`, [unit.id]),
      q(`SELECT id, utility_account_id, amount_inr, due_date, status, provider, charged, paid_at, created_at
           FROM utility_bills WHERE unit_id = $1 ORDER BY created_at DESC`, [unit.id]),
      q(`SELECT unit_id, status, started_at, cancelled_at FROM society_liaison_subscriptions WHERE unit_id = $1`, [unit.id]),
      q(`SELECT id, agenda_title, agenda_detail, meeting_date, buyer_instruction, buyer_note, status, voted_by, outcome_note, created_at
           FROM society_votes WHERE unit_id = $1 ORDER BY created_at DESC`, [unit.id]),
      q(`SELECT id, policy_type, coverage_inr, premium_inr, status, provider, charged, start_date, end_date, created_at
           FROM insurance_policies WHERE unit_id = $1 ORDER BY created_at DESC`, [unit.id]),
      q(`SELECT id, reviewer_name, reviewer_city, reviewer_country, rating, review_text, status, admin_note, created_at
           FROM buyer_reviews WHERE unit_id = $1 ORDER BY created_at DESC`, [unit.id]),
      q(`SELECT id, amount_usd, transfer_date, financial_year, purpose, note, created_at
           FROM repatriation_transfers WHERE unit_id = $1 ORDER BY transfer_date DESC`, [unit.id]),
      q(`SELECT id, asking_price_inr, reason, available_from, description, status, admin_note, created_at, updated_at
           FROM resale_listings WHERE unit_id = $1 ORDER BY created_at DESC LIMIT 1`, [unit.id]),
    ])

    res.json({
      ok: true,
      unit,
      progress: progress.rows,
      documents: documents.rows,
      tenancy: tenancy.rows[0] || null,
      healthSubscription: healthSub.rows[0] || null,
      healthVisits: healthVisits.rows,
      exitRequests: exitRequests.rows,
      agreementReview: agreementReviews.rows[0] || null,
      signatureRequests: signatureRequests.rows,
      contracts: contracts.rows,
      esignConfigured: ESIGN_CONFIGURED,
      nominees: nominees.rows,
      succession: succession.rows[0] || { unit_id: unit.id, will_registered: false, registration_note: null, updated_at: null },
      poaPowerKeys: POA_POWER_KEYS,
      kycSessions: kycSessions.rows,
      escrowTransactions: escrowTransactions.rows,
      utilityAccounts: utilityAccounts.rows,
      utilityBills: utilityBills.rows,
      societyLiaison: societyLiaison.rows[0] || { unit_id: unit.id, status: 'cancelled', started_at: null, cancelled_at: null },
      societyVotes: societyVotes.rows,
      insurancePolicies: insurancePolicies.rows,
      insuranceRateBps: POLICY_RATE_BPS,
      myReviews: myReviews.rows,
      repatriationTransfers: repatriationTransfers.rows,
      repatriationCurrentFyTotalUsd: repatriationTransfers.rows
        .filter((t) => t.financial_year === currentFinancialYear())
        .reduce((sum, t) => sum + Number(t.amount_usd), 0),
      repatriationLimitUsd: NRO_REPATRIATION_LIMIT_USD,
      repatriationCurrentFy: currentFinancialYear(),
      resaleListing: resaleListing.rows[0] || null,
    })
  } catch (e) { next(e) }
})

// POST /api/portal/units/:id/contracts  { template_key: 'power_of_attorney', ... }
// Buyer self-serve draft generation — see contractTemplates.js. Restricted to
// SELF_SERVE_TEMPLATE_KEYS; the sale agreement stays admin-generated.
router.post('/units/:id/contracts', async (req, res, next) => {
  try {
    const unit = await getOwnedUnit(req.params.id, req.user.sub)
    if (!unit) return res.status(404).json({ ok: false, error: 'Property not found' })
    const { template_key, attorney_name, attorney_relationship, attorney_address, execution_country, powers } = req.body || {}
    if (!SELF_SERVE_TEMPLATE_KEYS.includes(template_key)) {
      return res.status(400).json({ ok: false, error: `template_key must be one of ${SELF_SERVE_TEMPLATE_KEYS.join(', ')}` })
    }
    if (template_key === 'power_of_attorney' && (!attorney_name || !attorney_relationship || !attorney_address)) {
      return res.status(400).json({ ok: false, error: 'attorney_name, attorney_relationship and attorney_address are required' })
    }

    const full = await q(
      `SELECT un.unit_label, p.name AS project_name, p.micro_market, p.city,
              u.full_name AS owner_name, u.email AS owner_email, u.country AS owner_country
         FROM units un JOIN projects p ON p.id = un.project_id
         LEFT JOIN users u ON u.id = un.owner_id
        WHERE un.id = $1`,
      [unit.id]
    )
    const content = generateContract(template_key, {
      ...full.rows[0],
      attorney_name, attorney_relationship, attorney_address,
      execution_country, powers,
    })
    const { rows } = await q(
      `INSERT INTO generated_contracts (unit_id, template_key, content, generated_by)
       VALUES ($1,$2,$3,$4) RETURNING id, template_key, created_at`,
      [unit.id, template_key, content, req.user.name || req.user.email]
    )
    res.status(201).json({ ok: true, contract: rows[0] })
  } catch (e) { next(e) }
})

// GET /api/portal/units/:id/nominees
router.get('/units/:id/nominees', async (req, res, next) => {
  try {
    const unit = await getOwnedUnit(req.params.id, req.user.sub)
    if (!unit) return res.status(404).json({ ok: false, error: 'Property not found' })
    const { rows } = await q(
      `SELECT id, full_name, relationship, share_pct, contact_email, contact_phone, note, created_at
         FROM unit_nominees WHERE unit_id = $1 ORDER BY created_at ASC`,
      [unit.id]
    )
    res.json({ ok: true, nominees: rows })
  } catch (e) { next(e) }
})

// POST /api/portal/units/:id/nominees  { full_name, relationship, share_pct?, contact_email?, contact_phone?, note? }
router.post('/units/:id/nominees', async (req, res, next) => {
  try {
    const unit = await getOwnedUnit(req.params.id, req.user.sub)
    if (!unit) return res.status(404).json({ ok: false, error: 'Property not found' })
    const { full_name, relationship, share_pct, contact_email, contact_phone, note } = req.body || {}
    if (!full_name || !relationship) {
      return res.status(400).json({ ok: false, error: 'full_name and relationship are required' })
    }
    const { rows } = await q(
      `INSERT INTO unit_nominees (unit_id, full_name, relationship, share_pct, contact_email, contact_phone, note)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING id, full_name, relationship, share_pct, contact_email, contact_phone, note, created_at`,
      [unit.id, full_name, relationship, share_pct || null, contact_email || null, contact_phone || null, note || null]
    )
    res.status(201).json({ ok: true, nominee: rows[0] })
  } catch (e) { next(e) }
})

// DELETE /api/portal/units/:id/nominees/:nomineeId
router.delete('/units/:id/nominees/:nomineeId', async (req, res, next) => {
  try {
    const unit = await getOwnedUnit(req.params.id, req.user.sub)
    if (!unit) return res.status(404).json({ ok: false, error: 'Property not found' })
    await q('DELETE FROM unit_nominees WHERE id = $1 AND unit_id = $2', [req.params.nomineeId, unit.id])
    res.json({ ok: true })
  } catch (e) { next(e) }
})

// PUT /api/portal/units/:id/succession  { will_registered, registration_note? }
router.put('/units/:id/succession', async (req, res, next) => {
  try {
    const unit = await getOwnedUnit(req.params.id, req.user.sub)
    if (!unit) return res.status(404).json({ ok: false, error: 'Property not found' })
    const { will_registered, registration_note } = req.body || {}
    const { rows } = await q(
      `INSERT INTO unit_succession (unit_id, will_registered, registration_note, updated_at)
       VALUES ($1,$2,$3,now())
       ON CONFLICT (unit_id) DO UPDATE SET will_registered = $2, registration_note = $3, updated_at = now()
       RETURNING unit_id, will_registered, registration_note, updated_at`,
      [unit.id, !!will_registered, registration_note || null]
    )
    res.json({ ok: true, succession: rows[0] })
  } catch (e) { next(e) }
})

const UTILITY_TYPES = ['electricity', 'water', 'rwa_maintenance']

// POST /api/portal/units/:id/utility-accounts  { utility_type, provider_name?, account_number?, autopay_enabled? }
// Registers (or updates) a biller for this unit — one row per utility type.
router.post('/units/:id/utility-accounts', async (req, res, next) => {
  try {
    const unit = await getOwnedUnit(req.params.id, req.user.sub)
    if (!unit) return res.status(404).json({ ok: false, error: 'Property not found' })
    const { utility_type, provider_name, account_number, autopay_enabled } = req.body || {}
    if (!UTILITY_TYPES.includes(utility_type)) {
      return res.status(400).json({ ok: false, error: `utility_type must be one of ${UTILITY_TYPES.join(', ')}` })
    }
    const { rows } = await q(
      `INSERT INTO utility_accounts (unit_id, utility_type, provider_name, account_number, autopay_enabled)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (unit_id, utility_type) DO UPDATE SET
         provider_name = $3, account_number = $4, autopay_enabled = $5
       RETURNING id, utility_type, provider_name, account_number, autopay_enabled, created_at`,
      [unit.id, utility_type, provider_name || null, account_number || null, !!autopay_enabled]
    )
    res.status(201).json({ ok: true, account: rows[0] })
  } catch (e) { next(e) }
})

// PATCH /api/portal/units/:id/utility-accounts/:accountId  { autopay_enabled }
router.patch('/units/:id/utility-accounts/:accountId', async (req, res, next) => {
  try {
    const unit = await getOwnedUnit(req.params.id, req.user.sub)
    if (!unit) return res.status(404).json({ ok: false, error: 'Property not found' })
    const { autopay_enabled } = req.body || {}
    const { rows } = await q(
      `UPDATE utility_accounts SET autopay_enabled = $1 WHERE id = $2 AND unit_id = $3
       RETURNING id, utility_type, provider_name, account_number, autopay_enabled, created_at`,
      [!!autopay_enabled, req.params.accountId, unit.id]
    )
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Utility account not found' })
    res.json({ ok: true, account: rows[0] })
  } catch (e) { next(e) }
})

// POST /api/portal/units/:id/society-liaison — subscribe (or resubscribe)
router.post('/units/:id/society-liaison', async (req, res, next) => {
  try {
    const unit = await getOwnedUnit(req.params.id, req.user.sub)
    if (!unit) return res.status(404).json({ ok: false, error: 'Property not found' })
    const { rows } = await q(
      `INSERT INTO society_liaison_subscriptions (unit_id, status, started_at, cancelled_at)
       VALUES ($1, 'active', now(), NULL)
       ON CONFLICT (unit_id) DO UPDATE SET status = 'active', started_at = now(), cancelled_at = NULL
       RETURNING unit_id, status, started_at, cancelled_at`,
      [unit.id]
    )
    res.status(201).json({ ok: true, liaison: rows[0] })
  } catch (e) { next(e) }
})

// DELETE /api/portal/units/:id/society-liaison — cancel
router.delete('/units/:id/society-liaison', async (req, res, next) => {
  try {
    const unit = await getOwnedUnit(req.params.id, req.user.sub)
    if (!unit) return res.status(404).json({ ok: false, error: 'Property not found' })
    const { rows } = await q(
      `UPDATE society_liaison_subscriptions SET status = 'cancelled', cancelled_at = now()
       WHERE unit_id = $1 RETURNING unit_id, status, started_at, cancelled_at`,
      [unit.id]
    )
    res.json({ ok: true, liaison: rows[0] || null })
  } catch (e) { next(e) }
})

// POST /api/portal/units/:id/society-votes  { agenda_title, agenda_detail?, meeting_date?, buyer_instruction, buyer_note? }
// Buyer states how they want their proxy vote cast — the liaison casts it
// at the meeting and records the outcome (see societyVotes.js).
router.post('/units/:id/society-votes', async (req, res, next) => {
  try {
    const unit = await getOwnedUnit(req.params.id, req.user.sub)
    if (!unit) return res.status(404).json({ ok: false, error: 'Property not found' })
    const { agenda_title, agenda_detail, meeting_date, buyer_instruction, buyer_note } = req.body || {}
    if (!agenda_title || !agenda_title.trim()) return res.status(400).json({ ok: false, error: 'agenda_title is required' })
    if (!['for', 'against', 'abstain'].includes(buyer_instruction)) {
      return res.status(400).json({ ok: false, error: 'buyer_instruction must be for, against or abstain' })
    }
    const { rows } = await q(
      `INSERT INTO society_votes (unit_id, agenda_title, agenda_detail, meeting_date, buyer_instruction, buyer_note)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING id, agenda_title, agenda_detail, meeting_date, buyer_instruction, buyer_note, status, voted_by, outcome_note, created_at`,
      [unit.id, agenda_title.trim(), agenda_detail || null, meeting_date || null, buyer_instruction, buyer_note || null]
    )
    res.status(201).json({ ok: true, vote: rows[0] })
  } catch (e) { next(e) }
})

// POST /api/portal/units/:id/insurance  { policy_type, coverage_inr }
// Binds a policy at a transparent, disclosed rate — see insurance.js. This
// is an illustrative model, not a real insurer's quote.
router.post('/units/:id/insurance', async (req, res, next) => {
  try {
    const unit = await getOwnedUnit(req.params.id, req.user.sub)
    if (!unit) return res.status(404).json({ ok: false, error: 'Property not found' })
    const { policy_type, coverage_inr } = req.body || {}
    if (!['title', 'property', 'bundled'].includes(policy_type)) {
      return res.status(400).json({ ok: false, error: 'policy_type must be title, property or bundled' })
    }
    const coverage = Number(coverage_inr)
    if (!coverage || coverage <= 0) return res.status(400).json({ ok: false, error: 'coverage_inr must be a positive number' })

    const premium = calcPremiumInr(policy_type, coverage)
    const charge = await chargeInsurancePremium({ email: req.user.email, amountInr: premium, policyType: policy_type })
    const { rows } = await q(
      `INSERT INTO insurance_policies (unit_id, policy_type, coverage_inr, premium_inr, provider, charged, start_date, end_date)
       VALUES ($1,$2,$3,$4,$5,$6,CURRENT_DATE,$7)
       RETURNING id, policy_type, coverage_inr, premium_inr, status, provider, charged, start_date, end_date, created_at`,
      [unit.id, policy_type, Math.round(coverage), premium, charge.provider, charge.charged, policyEndDate()]
    )
    res.status(201).json({ ok: true, policy: rows[0] })
  } catch (e) { next(e) }
})

// POST /api/portal/units/:id/reviews  { rating, review_text, reviewer_city, reviewer_name? }
// A verified-buyer review — starts 'pending' until admin moderates it into
// public view (reviews.js). reviewer_city is the whole point: it's what
// lets another NRI find a review from someone in their own city.
router.post('/units/:id/reviews', async (req, res, next) => {
  try {
    const unit = await getOwnedUnit(req.params.id, req.user.sub)
    if (!unit) return res.status(404).json({ ok: false, error: 'Property not found' })
    const { rating, review_text, reviewer_city, reviewer_name } = req.body || {}
    const ratingNum = Number(rating)
    if (!ratingNum || ratingNum < 1 || ratingNum > 5) return res.status(400).json({ ok: false, error: 'rating must be 1-5' })
    if (!review_text || !review_text.trim()) return res.status(400).json({ ok: false, error: 'review_text is required' })
    if (!reviewer_city || !reviewer_city.trim()) return res.status(400).json({ ok: false, error: 'reviewer_city is required' })

    const buyer = await q('SELECT country FROM users WHERE id = $1', [req.user.sub])
    const { rows } = await q(
      `INSERT INTO buyer_reviews (unit_id, project_id, reviewer_name, reviewer_city, reviewer_country, rating, review_text)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING id, reviewer_name, reviewer_city, reviewer_country, rating, review_text, status, created_at`,
      [unit.id, unit.project_id, (reviewer_name || req.user.name || 'A Y-AXIS buyer').trim(), reviewer_city.trim(),
       buyer.rows[0]?.country || null, Math.round(ratingNum), review_text.trim()]
    )
    res.status(201).json({ ok: true, review: rows[0] })
  } catch (e) { next(e) }
})

// PATCH /api/portal/units/:id/funding-account  { funding_account_type }
// Which account funded the purchase — matters later for repatriation, so we
// let the buyer confirm/correct it themselves if ops didn't capture it at closing.
router.patch('/units/:id/funding-account', async (req, res, next) => {
  try {
    const unit = await getOwnedUnit(req.params.id, req.user.sub)
    if (!unit) return res.status(404).json({ ok: false, error: 'Property not found' })
    const { funding_account_type } = req.body || {}
    if (!['NRE', 'NRO', 'Both'].includes(funding_account_type)) {
      return res.status(400).json({ ok: false, error: 'funding_account_type must be NRE, NRO or Both' })
    }
    const { rows } = await q(
      `UPDATE units SET funding_account_type = $1 WHERE id = $2 RETURNING id, funding_account_type`,
      [funding_account_type, unit.id]
    )
    res.json({ ok: true, unit: rows[0] })
  } catch (e) { next(e) }
})

// POST /api/portal/units/:id/repatriation-transfers  { amount_usd, transfer_date, purpose?, note? }
// Self-reported — there's no bank integration, so this is a running-total
// tool against the FEMA NRO limit (see repatriation.js), not a record of
// what a bank has actually cleared.
router.post('/units/:id/repatriation-transfers', async (req, res, next) => {
  try {
    const unit = await getOwnedUnit(req.params.id, req.user.sub)
    if (!unit) return res.status(404).json({ ok: false, error: 'Property not found' })
    const { amount_usd, transfer_date, purpose, note } = req.body || {}
    const amount = Number(amount_usd)
    if (!amount || amount <= 0) return res.status(400).json({ ok: false, error: 'amount_usd must be a positive number' })
    if (!transfer_date) return res.status(400).json({ ok: false, error: 'transfer_date is required' })

    const { rows } = await q(
      `INSERT INTO repatriation_transfers (unit_id, amount_usd, transfer_date, financial_year, purpose, note)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING id, amount_usd, transfer_date, financial_year, purpose, note, created_at`,
      [unit.id, amount, transfer_date, financialYearOf(transfer_date), purpose || null, note || null]
    )
    res.status(201).json({ ok: true, transfer: rows[0] })
  } catch (e) { next(e) }
})

// POST /api/portal/units/:id/resale-listing  { asking_price_inr, reason?, available_from?, description }
// Creates (or, if the last one is still pending/published, replaces) a
// resale listing for this unit — starts 'pending' until ops moderates it
// into public view. Editing a published listing sends it back to pending.
router.post('/units/:id/resale-listing', async (req, res, next) => {
  try {
    const unit = await getOwnedUnit(req.params.id, req.user.sub)
    if (!unit) return res.status(404).json({ ok: false, error: 'Property not found' })
    const { asking_price_inr, reason, available_from, description } = req.body || {}
    const price = Number(asking_price_inr)
    if (!price || price <= 0) return res.status(400).json({ ok: false, error: 'asking_price_inr must be a positive number' })
    if (!description || !description.trim()) return res.status(400).json({ ok: false, error: 'description is required' })

    const existing = await q(
      `SELECT id, status FROM resale_listings WHERE unit_id = $1 ORDER BY created_at DESC LIMIT 1`, [unit.id]
    )
    let row
    if (existing.rows.length && ['pending', 'published'].includes(existing.rows[0].status)) {
      const updated = await q(
        `UPDATE resale_listings SET asking_price_inr = $1, reason = $2, available_from = $3, description = $4,
                status = 'pending', updated_at = now()
         WHERE id = $5
         RETURNING id, asking_price_inr, reason, available_from, description, status, admin_note, created_at, updated_at`,
        [Math.round(price), reason || null, available_from || null, description.trim(), existing.rows[0].id]
      )
      row = updated.rows[0]
    } else {
      const created = await q(
        `INSERT INTO resale_listings (unit_id, asking_price_inr, reason, available_from, description)
         VALUES ($1,$2,$3,$4,$5)
         RETURNING id, asking_price_inr, reason, available_from, description, status, admin_note, created_at, updated_at`,
        [unit.id, Math.round(price), reason || null, available_from || null, description.trim()]
      )
      row = created.rows[0]
    }
    res.status(201).json({ ok: true, listing: row })
  } catch (e) { next(e) }
})

// DELETE /api/portal/units/:id/resale-listing — withdraw the current listing
router.delete('/units/:id/resale-listing', async (req, res, next) => {
  try {
    const unit = await getOwnedUnit(req.params.id, req.user.sub)
    if (!unit) return res.status(404).json({ ok: false, error: 'Property not found' })
    const { rows } = await q(
      `UPDATE resale_listings SET status = 'withdrawn', updated_at = now()
       WHERE unit_id = $1 AND status IN ('pending', 'published')
       RETURNING id, status`,
      [unit.id]
    )
    res.json({ ok: true, listing: rows[0] || null })
  } catch (e) { next(e) }
})

// POST /api/portal/units/:id/kyc-sessions  { method?, preferred_note? }
// Buyer requests a video (or, once wired, biometric) KYC call instead of
// needing to visit a physical KYC center — admin schedules it from here.
router.post('/units/:id/kyc-sessions', async (req, res, next) => {
  try {
    const unit = await getOwnedUnit(req.params.id, req.user.sub)
    if (!unit) return res.status(404).json({ ok: false, error: 'Property not found' })
    const { method, preferred_note } = req.body || {}
    const { rows } = await q(
      `INSERT INTO kyc_sessions (unit_id, method, preferred_note)
       VALUES ($1,$2,$3)
       RETURNING id, method, status, preferred_note, scheduled_at, meeting_link, verifier_name, admin_note, created_at`,
      [unit.id, method === 'biometric' ? 'biometric' : 'video', preferred_note || null]
    )
    res.status(201).json({ ok: true, session: rows[0] })
  } catch (e) { next(e) }
})

// POST /api/portal/units/:id/escrow  { amount_inr, milestone }
// Places token money into escrow rather than paying a seller/developer
// directly — held until an admin confirms the named milestone and releases
// it. Charging runs through the same log-until-configured scaffold as
// membership billing (see billing.js) — no real gateway is wired in yet.
router.post('/units/:id/escrow', async (req, res, next) => {
  try {
    const unit = await getOwnedUnit(req.params.id, req.user.sub)
    if (!unit) return res.status(404).json({ ok: false, error: 'Property not found' })
    const { amount_inr, milestone } = req.body || {}
    const amount = Number(amount_inr)
    if (!amount || amount <= 0) return res.status(400).json({ ok: false, error: 'amount_inr must be a positive number' })
    if (!milestone || !milestone.trim()) return res.status(400).json({ ok: false, error: 'milestone is required — what should this release be conditional on?' })

    const charge = await chargeEscrow({ email: req.user.email, amountInr: amount, milestone: milestone.trim() })
    const { rows } = await q(
      `INSERT INTO escrow_transactions (unit_id, amount_inr, milestone, provider, charged)
       VALUES ($1,$2,$3,$4,$5)
       RETURNING id, amount_inr, milestone, status, provider, charged, held_at, released_at, release_note, created_at`,
      [unit.id, Math.round(amount), milestone.trim(), charge.provider, charge.charged]
    )
    res.status(201).json({ ok: true, transaction: rows[0] })
  } catch (e) { next(e) }
})

// GET /api/portal/units/:id/maintenance
router.get('/units/:id/maintenance', async (req, res, next) => {
  try {
    const unit = await getOwnedUnit(req.params.id, req.user.sub)
    if (!unit) return res.status(404).json({ ok: false, error: 'Property not found' })
    const { rows } = await q(
      `SELECT id, title, detail, status, created_at, resolved_at
         FROM maintenance_requests WHERE unit_id = $1 ORDER BY created_at DESC`,
      [unit.id]
    )
    res.json({ ok: true, requests: rows })
  } catch (e) { next(e) }
})

// POST /api/portal/units/:id/maintenance  { title, detail? }
router.post('/units/:id/maintenance', async (req, res, next) => {
  try {
    const unit = await getOwnedUnit(req.params.id, req.user.sub)
    if (!unit) return res.status(404).json({ ok: false, error: 'Property not found' })
    const { title, detail } = req.body || {}
    if (!title) return res.status(400).json({ ok: false, error: 'title is required' })
    const { rows } = await q(
      `INSERT INTO maintenance_requests (unit_id, title, detail) VALUES ($1,$2,$3)
       RETURNING id, title, detail, status, created_at, resolved_at`,
      [unit.id, title, detail || null]
    )
    res.status(201).json({ ok: true, request: rows[0] })
  } catch (e) { next(e) }
})

// POST /api/portal/units/:id/documents  multipart: file + doc_type ('kyc' | 'poa')
// The remote submission channel for the KYC/PoA workflow tracker — the buyer
// uploads from wherever they are into private storage, it lands as
// 'submitted', and an admin moves it through review from the Client Portal
// admin tab. Links to files hosted elsewhere are no longer accepted.
router.post('/units/:id/documents', documentUpload, async (req, res, next) => {
  try {
    const unit = await getOwnedUnit(req.params.id, req.user.sub)
    if (!unit) return res.status(404).json({ ok: false, error: 'Property not found' })
    const { doc_type } = req.body || {}
    if (!['kyc', 'poa'].includes(doc_type)) {
      return res.status(400).json({ ok: false, error: "doc_type must be 'kyc' or 'poa'" })
    }
    if (!req.file) return res.status(400).json({ ok: false, error: 'Choose a file to upload' })
    let prepared
    try { prepared = await prepareDocument({ buffer: req.file.buffer, originalName: req.file.originalname }) }
    catch (e) { return res.status(400).json({ ok: false, error: e.message }) }
    const key = await putPrivateDocument({ prepared, unitId: unit.id })
    const { rows } = await q(
      `INSERT INTO documents (unit_id, project_id, doc_type, status, storage_key, file_name, mime_type, size_bytes, sha256, uploaded_by)
       VALUES ($1,$2,$3,'submitted',$4,$5,$6,$7,$8,$9)
       RETURNING id, doc_type, file_url, verified, verified_at, status, reviewer_note, uploaded_at, version,
                 file_name, mime_type, size_bytes, true AS has_file`,
      [unit.id, unit.project_id, doc_type, key, prepared.fileName, prepared.mimeType, prepared.sizeBytes, prepared.sha256, req.user.sub]
    )
    res.status(201).json({ ok: true, document: rows[0] })
  } catch (e) { next(e) }
})

// GET /api/portal/documents/:id/link — a short-lived link to open one of the
// signed-in owner's documents (logged). Someone else's document is a 404.
router.get('/documents/:id/link', async (req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT d.id, d.file_url, d.storage_key, d.file_name, d.mime_type
         FROM documents d JOIN units un ON un.id = d.unit_id
        WHERE d.id = $1 AND un.owner_id = $2`, [req.params.id, req.user.sub])
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Document not found' })
    res.json({ ok: true, ...(await issueDocumentLink(rows[0], req)) })
  } catch (e) { next(e) }
})

// POST /api/portal/units/:id/health-subscription — subscribe (or resubscribe)
router.post('/units/:id/health-subscription', async (req, res, next) => {
  try {
    const unit = await getOwnedUnit(req.params.id, req.user.sub)
    if (!unit) return res.status(404).json({ ok: false, error: 'Property not found' })
    const { rows } = await q(
      `INSERT INTO property_health_subscriptions (unit_id, status, started_at, cancelled_at)
       VALUES ($1, 'active', now(), NULL)
       ON CONFLICT (unit_id) DO UPDATE SET status = 'active', started_at = now(), cancelled_at = NULL
       RETURNING id, status, started_at, cancelled_at`,
      [unit.id]
    )
    res.status(201).json({ ok: true, subscription: rows[0] })
  } catch (e) { next(e) }
})

// DELETE /api/portal/units/:id/health-subscription — cancel
router.delete('/units/:id/health-subscription', async (req, res, next) => {
  try {
    const unit = await getOwnedUnit(req.params.id, req.user.sub)
    if (!unit) return res.status(404).json({ ok: false, error: 'Property not found' })
    const { rows } = await q(
      `UPDATE property_health_subscriptions SET status = 'cancelled', cancelled_at = now()
       WHERE unit_id = $1 RETURNING id, status, started_at, cancelled_at`,
      [unit.id]
    )
    res.json({ ok: true, subscription: rows[0] || null })
  } catch (e) { next(e) }
})

// POST /api/portal/units/:id/exit-requests  { request_type: 'resale' | 'repatriation', detail?, target_price_inr? }
router.post('/units/:id/exit-requests', async (req, res, next) => {
  try {
    const unit = await getOwnedUnit(req.params.id, req.user.sub)
    if (!unit) return res.status(404).json({ ok: false, error: 'Property not found' })
    const { request_type, detail, target_price_inr } = req.body || {}
    if (!['resale', 'repatriation'].includes(request_type)) {
      return res.status(400).json({ ok: false, error: "request_type must be 'resale' or 'repatriation'" })
    }
    const { rows } = await q(
      `INSERT INTO exit_requests (unit_id, request_type, detail, target_price_inr)
       VALUES ($1,$2,$3,$4)
       RETURNING id, request_type, status, detail, target_price_inr, admin_note, created_at, updated_at`,
      [unit.id, request_type, detail || null, target_price_inr || null]
    )
    res.status(201).json({ ok: true, request: rows[0] })
  } catch (e) { next(e) }
})

// POST /api/portal/units/:id/agreement-review  { text }
// Rule-based keyword/clause screen — not legal advice, not machine learning.
// Only a short excerpt of the submitted text is persisted; the full text is
// scanned in memory and discarded.
router.post('/units/:id/agreement-review', async (req, res, next) => {
  try {
    const unit = await getOwnedUnit(req.params.id, req.user.sub)
    if (!unit) return res.status(404).json({ ok: false, error: 'Property not found' })
    const { text } = req.body || {}
    if (!text || text.trim().length < 50) {
      return res.status(400).json({ ok: false, error: 'Paste at least a few paragraphs of the agreement text to scan.' })
    }
    const flags = scanAgreement(text)
    const { rows } = await q(
      `INSERT INTO sale_agreement_reviews (unit_id, text_excerpt, flags, flag_count)
       VALUES ($1,$2,$3,$4) RETURNING id, flags, flag_count, created_at`,
      [unit.id, text.trim().slice(0, 300), JSON.stringify(flags), flags.length]
    )
    res.status(201).json({ ok: true, review: rows[0] })
  } catch (e) { next(e) }
})

// POST /api/portal/signature-requests/:id/sign
// Records the buyer's name/email/timestamp as their signature. Not legally
// binding — see lib/esign.js — until a real e-signature provider is wired in.
router.post('/signature-requests/:id/sign', async (req, res, next) => {
  try {
    const check = await q(
      `SELECT sr.id FROM signature_requests sr
         JOIN units un ON un.id = sr.unit_id
        WHERE sr.id = $1 AND un.owner_id = $2`,
      [req.params.id, req.user.sub]
    )
    if (!check.rows.length) return res.status(404).json({ ok: false, error: 'Signature request not found' })
    const { rows } = await q(
      `UPDATE signature_requests SET status = 'signed', signed_at = now() WHERE id = $1
       RETURNING id, status, provider, signed_at`,
      [req.params.id]
    )
    res.json({ ok: true, request: rows[0], esignConfigured: ESIGN_CONFIGURED })
  } catch (e) { next(e) }
})

// GET /api/portal/units/:id/contracts/:contractId — view a generated contract's content
router.get('/units/:id/contracts/:contractId', async (req, res, next) => {
  try {
    const unit = await getOwnedUnit(req.params.id, req.user.sub)
    if (!unit) return res.status(404).json({ ok: false, error: 'Property not found' })
    const { rows } = await q(
      `SELECT id, template_key, content, created_at FROM generated_contracts WHERE id = $1 AND unit_id = $2`,
      [req.params.contractId, unit.id]
    )
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Contract not found' })
    res.json({ ok: true, contract: rows[0] })
  } catch (e) { next(e) }
})

// GET /api/portal/tours — this buyer's past tour requests, matched by email
router.get('/tours', async (req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT t.id, t.tour_type, t.preferred_date, t.preferred_time, t.status, t.created_at,
              p.name AS project_name, p.slug AS project_slug
         FROM tour_requests t LEFT JOIN projects p ON p.id = t.project_id
        WHERE t.email = $1 ORDER BY t.created_at DESC`,
      [req.user.email]
    )
    res.json({ ok: true, tours: rows })
  } catch (e) { next(e) }
})

export default router
