import { Router } from 'express'
import { pool } from '../db/pool.js'
import { requireAuth, signToken } from '../middleware/auth.js'
import { PropstockError, one, many } from '../propstock/db.js'
import * as identity from '../propstock/identity.js'
import * as treasury from '../propstock/treasury.js'
import * as origination from '../propstock/origination.js'
import * as issuance from '../propstock/issuance.js'
import * as corpact from '../propstock/corpact.js'
import * as bulletin from '../propstock/bulletin.js'
import * as views from '../propstock/portfolio.js'
import { recent } from '../propstock/evidence.js'
import { loadPack } from '../propstock/compliance.js'
import { sandboxEnabled } from '../propstock/sandbox.js'
import { chainConfigured } from '../propstock/chain.js'

// Propstock API (Rail C pilot). Investor routes need an investor session; ops routes need
// admin or staff. Amounts travel as strings of paise so no precision is lost in JSON.

const router = Router()

const jsonSafe = (v) => JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? x.toString() : x)))
const ok = (res, data, status = 200) => res.status(status).json({ ok: true, ...jsonSafe(data) })
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next)
const actorOf = (req) => req.user?.email || 'unknown'

const investorOnly = requireAuth('investor')
const opsOnly = requireAuth('admin', 'staff')

async function currentInvestor(req) {
  const inv = await identity.investorForUser(pool, req.user.sub)
  if (!inv) throw new PropstockError('Investor profile not found', 404, 'not_found')
  return inv
}

// ---------------------------------------------------------------- public

router.get('/status', wrap(async (_req, res) => {
  const pack = loadPack()
  ok(res, { sandbox: sandboxEnabled(), chain: chainConfigured(), pack: { id: pack.id, version: pack.version,
    allowedResidency: pack.allowedResidency, lockupDays: pack.lockupDays, rofrSeconds: bulletin.rofrSeconds(),
    tradeFeeBps: pack.tradeFeeBps, requiredKycDocuments: pack.requiredKycDocuments } })
}))

router.get('/offerings', wrap(async (_req, res) => {
  const offerings = await issuance.listOfferings(pool)
  ok(res, { offerings: offerings.filter((o) => o.status !== 'draft') })
}))

router.get('/offerings/:id', wrap(async (req, res) => {
  const offering = (await issuance.listOfferings(pool)).find((o) => o.id === req.params.id && o.status !== 'draft')
  if (!offering) throw new PropstockError('Offering not found', 404, 'not_found')
  ok(res, { offering })
}))

// ---------------------------------------------------------------- investor

router.post('/register', wrap(async (req, res) => {
  const b = req.body || {}
  const { user, investor } = await identity.register({
    email: b.email, password: b.password, fullName: b.full_name, phone: b.phone,
    residency: (b.residency || '').toUpperCase(), femaStatus: b.fema_status,
  })
  ok(res, { token: signToken(user), user: { email: user.email, name: user.full_name, role: user.role }, investor }, 201)
}))

router.get('/me', investorOnly, wrap(async (req, res) => {
  const inv = await currentInvestor(req)
  ok(res, { ...(await views.portfolio(pool, inv.id)), requiredDocuments: identity.requiredDocuments(inv.fema_status) })
}))

router.post('/kyc', investorOnly, wrap(async (req, res) => {
  const inv = await currentInvestor(req)
  ok(res, { kyc: await identity.submitKyc(inv.id, req.body?.documents) }, 201)
}))

router.post('/offerings/:id/subscribe', investorOnly, wrap(async (req, res) => {
  const inv = await currentInvestor(req)
  const r = await issuance.subscribe({ investorId: inv.id, offeringId: req.params.id, units: req.body?.units,
    idempotencyKey: req.get('Idempotency-Key') })
  ok(res, r, r.duplicate ? 200 : 201)
}))

router.get('/holdings/:classId/proof', investorOnly, wrap(async (req, res) => {
  const inv = await currentInvestor(req)
  const wallet = await identity.walletOf(pool, inv.id)
  const cls = await one(pool, 'SELECT token_address FROM ps_origination.security_classes WHERE id = $1', [req.params.classId])
  if (!wallet || !cls?.token_address) throw new PropstockError('Holding not found', 404, 'not_found')
  ok(res, { wallet: wallet.address, token: cls.token_address, ...(await views.onchainBalance(cls.token_address, wallet.address)) })
}))

router.post('/withdrawals', investorOnly, wrap(async (req, res) => {
  const inv = await currentInvestor(req)
  ok(res, { movement: await treasury.withdraw({ investorId: inv.id, amountMinor: req.body?.amount_minor, actor: req.user.email }) }, 201)
}))

router.get('/listings', requireAuth(), wrap(async (req, res) => {
  const inv = req.user.role === 'investor' ? await identity.investorForUser(pool, req.user.sub) : null
  ok(res, { listings: await bulletin.listListings(pool, { classId: req.query.class_id, viewerId: inv?.id }) })
}))

router.post('/listings', investorOnly, wrap(async (req, res) => {
  const inv = await currentInvestor(req)
  const b = req.body || {}
  ok(res, { listing: await bulletin.createListing({ investorId: inv.id, classId: b.class_id, units: b.units, priceMinor: b.price_minor }) }, 201)
}))

router.post('/listings/:id/cancel', investorOnly, wrap(async (req, res) => {
  const inv = await currentInvestor(req)
  ok(res, { listing: await bulletin.cancelListing({ investorId: inv.id, listingId: req.params.id }) })
}))

router.post('/listings/:id/buy', investorOnly, wrap(async (req, res) => {
  const inv = await currentInvestor(req)
  ok(res, { listing: await bulletin.buyListing({ buyerId: inv.id, listingId: req.params.id, idempotencyKey: req.get('Idempotency-Key') }) })
}))

// ---------------------------------------------------------------- ops

router.get('/ops/overview', opsOnly, wrap(async (_req, res) => ok(res, await views.opsOverview(pool))))

router.get('/ops/kyc', opsOnly, wrap(async (_req, res) => ok(res, { cases: await identity.kycQueue(pool) })))

router.post('/ops/kyc/:id/decision', opsOnly, wrap(async (req, res) => {
  ok(res, await identity.decideKyc(req.params.id, { approve: req.body?.approve === true, reviewer: actorOf(req), note: req.body?.note }))
}))

router.get('/ops/investors', opsOnly, wrap(async (_req, res) => {
  const investors = await many(pool,
    `SELECT i.id, i.residency, i.fema_status, i.kyc_status, u.full_name, u.email, w.address AS wallet,
            COALESCE(a.balance, 0) AS cash_available
       FROM ps_identity.investors i JOIN users u ON u.id = i.user_id
       LEFT JOIN ps_identity.wallets w ON w.investor_id = i.id
       LEFT JOIN ps_ledger.accounts a ON a.id = 'investor:' || i.id || ':cash:available'
      ORDER BY i.created_at DESC`)
  ok(res, { investors })
}))

router.post('/ops/deposits', opsOnly, wrap(async (req, res) => {
  const b = req.body || {}
  ok(res, await treasury.recordDeposit({ investorId: b.investor_id, amountMinor: b.amount_minor, fundingSource: b.funding_source,
    bankRef: b.bank_ref, actor: actorOf(req) }), 201)
}))

router.get('/ops/projects', opsOnly, wrap(async (_req, res) => {
  ok(res, { projects: await many(pool, 'SELECT id, name, city, micro_market, expected_yield FROM projects ORDER BY name') })
}))

router.get('/ops/assets', opsOnly, wrap(async (_req, res) => ok(res, { assets: await origination.listAssets(pool), gates: origination.GATES })))

router.post('/ops/assets', opsOnly, wrap(async (req, res) => {
  const b = req.body || {}
  ok(res, { asset: await origination.createAsset({ projectId: b.project_id, name: b.name, city: b.city, spvName: b.spv_name,
    spvCin: b.spv_cin, assetStage: b.asset_stage, actor: actorOf(req) }) }, 201)
}))

router.patch('/ops/dd/:id', opsOnly, wrap(async (req, res) => {
  ok(res, { item: await origination.updateDdItem(req.params.id, { status: req.body?.status, evidenceText: req.body?.evidence, actor: actorOf(req) }) })
}))

router.post('/ops/assets/:id/gates', opsOnly, wrap(async (req, res) => {
  ok(res, { asset: await origination.approveGate(req.params.id, { gate: req.body?.gate, note: req.body?.note, actor: actorOf(req) }) })
}))

router.post('/ops/assets/:id/classes', opsOnly, wrap(async (req, res) => {
  const b = req.body || {}
  ok(res, { class: await origination.createClass(req.params.id, { symbol: b.symbol, name: b.name, totalUnits: b.total_units,
    unitPriceMinor: b.unit_price_minor, maxUnitsPerHolder: b.max_units_per_holder, lockupDays: b.lockup_days,
    offerDocument: b.offer_document, legalTermsVersion: b.legal_terms_version, actor: actorOf(req) }) }, 201)
}))

router.post('/ops/classes/:id/deploy', opsOnly, wrap(async (req, res) => {
  ok(res, { class: await origination.deployClass(req.params.id, { actor: actorOf(req) }) })
}))

router.post('/ops/classes/:id/unfreeze', opsOnly, wrap(async (req, res) => {
  ok(res, { class: await views.unfreezeClass(req.params.id, { actor: actorOf(req), note: req.body?.note }) })
}))

router.post('/ops/classes/:id/release-to-spv', opsOnly, wrap(async (req, res) => {
  ok(res, await issuance.releaseToSpv(req.params.id, { amountMinor: req.body?.amount_minor, bankRef: req.body?.bank_ref, actor: actorOf(req) }))
}))

router.get('/ops/offerings', opsOnly, wrap(async (_req, res) => ok(res, { offerings: await issuance.listOfferings(pool) })))

router.post('/ops/classes/:id/offerings', opsOnly, wrap(async (req, res) => {
  const b = req.body || {}
  ok(res, { offering: await issuance.createOffering(req.params.id, { unitsOffered: b.units_offered, minUnits: b.min_units,
    maxUnitsPerInvestor: b.max_units_per_investor, allocationRule: b.allocation_rule, closesAt: b.closes_at, actor: actorOf(req) }) }, 201)
}))

router.post('/ops/offerings/:id/open', opsOnly, wrap(async (req, res) => {
  ok(res, { offering: await issuance.openOffering(req.params.id, { actor: actorOf(req) }) })
}))

router.post('/ops/offerings/:id/close', opsOnly, wrap(async (req, res) => {
  ok(res, { offering: await issuance.closeOffering(req.params.id, { actor: actorOf(req) }) })
}))

router.get('/ops/distributions', opsOnly, wrap(async (_req, res) => ok(res, { distributions: await corpact.listDistributions(pool) })))

router.post('/ops/classes/:id/distributions', opsOnly, wrap(async (req, res) => {
  const b = req.body || {}
  ok(res, { distribution: await corpact.createDistribution(req.params.id, { periodLabel: b.period_label, grossMinor: b.gross_minor,
    bankRef: b.bank_ref, actor: actorOf(req) }) }, 201)
}))

router.post('/ops/distributions/:id/pay', opsOnly, wrap(async (req, res) => {
  ok(res, { distribution: await corpact.payDistribution(req.params.id, { actor: actorOf(req) }) })
}))

router.post('/ops/sync', opsOnly, wrap(async (_req, res) => ok(res, { results: await views.syncAll() })))

router.post('/ops/anchor', opsOnly, wrap(async (req, res) => ok(res, await views.anchorEvidence({ actor: actorOf(req) }))))

router.get('/ops/evidence', opsOnly, wrap(async (_req, res) => ok(res, { evidence: await recent(pool, 100) })))

// Propstock errors carry their own status and machine-readable code.
router.use((err, _req, res, next) => {
  if (!(err instanceof PropstockError)) return next(err)
  res.status(err.status).json({ ok: false, error: err.message, code: err.code, details: err.details })
})

export default router
