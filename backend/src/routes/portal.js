import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'
import { scanAgreement } from '../lib/agreementScanner.js'
import { chargeSubscription } from '../lib/billing.js'
import { ESIGN_CONFIGURED } from '../lib/esign.js'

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

    const [progress, documents, tenancy, healthSub, healthVisits, exitRequests, agreementReviews, signatureRequests, contracts] = await Promise.all([
      q(`SELECT DISTINCT ON (stage) stage, pct, note, media, verified_by, created_at
           FROM progress_updates WHERE unit_id = $1 ORDER BY stage, created_at DESC`, [unit.id]),
      q(`SELECT d.id, d.doc_type, d.file_url, d.verified, d.verified_at, d.status, d.reviewer_note, d.uploaded_at, d.version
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
    })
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

// POST /api/portal/units/:id/documents  { doc_type: 'kyc' | 'poa', file_url }
// The remote submission channel for the KYC/PoA workflow tracker — the buyer
// uploads from wherever they are, it lands as 'submitted', and an admin moves
// it through review from the Client Portal admin tab.
router.post('/units/:id/documents', async (req, res, next) => {
  try {
    const unit = await getOwnedUnit(req.params.id, req.user.sub)
    if (!unit) return res.status(404).json({ ok: false, error: 'Property not found' })
    const { doc_type, file_url } = req.body || {}
    if (!['kyc', 'poa'].includes(doc_type)) {
      return res.status(400).json({ ok: false, error: "doc_type must be 'kyc' or 'poa'" })
    }
    if (!file_url) return res.status(400).json({ ok: false, error: 'file_url is required' })
    const { rows } = await q(
      `INSERT INTO documents (unit_id, project_id, doc_type, file_url, status)
       VALUES ($1,$2,$3,$4,'submitted')
       RETURNING id, doc_type, file_url, verified, verified_at, status, reviewer_note, uploaded_at`,
      [unit.id, unit.project_id, doc_type, file_url]
    )
    res.status(201).json({ ok: true, document: rows[0] })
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
