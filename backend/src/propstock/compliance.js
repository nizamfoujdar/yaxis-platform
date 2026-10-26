import { readFileSync } from 'node:fs'
import { one, PropstockError, toBig } from './db.js'

// Policy-as-configuration compliance engine (methodology §9). Rules come from a versioned
// jurisdiction pack; every decision is stored with the pack version and the facts it used.

const packs = new Map()

export function loadPack(id = 'india-rail-c') {
  if (!packs.has(id)) {
    const url = new URL(`./packs/${id}.json`, import.meta.url)
    packs.set(id, JSON.parse(readFileSync(url, 'utf8')))
  }
  return packs.get(id)
}

export const PACK_IDS = ['india-rail-c', 'ifsc-rail-b']

/** The pack that governs a rail. Classes store their pack id; this picks it at design time. */
export function packForRail(rail) {
  return loadPack(rail === 'B_IFSC' ? 'ifsc-rail-b' : 'india-rail-c')
}

/** The pack whose cash rail settles in this currency (deposits and withdrawals). */
export function packForCcy(ccy = 'INR') {
  const pack = PACK_IDS.map((id) => loadPack(id)).find((p) => (p.ccy || 'INR') === ccy)
  if (!pack) throw new PropstockError(`No cash rail is configured for ${ccy}`)
  return pack
}

const deny = (reasons, code, msg) => reasons.push({ code, msg })

function checkInvestor(pack, inv, reasons, now) {
  if (!inv) { deny(reasons, 'no_investor', 'Investor profile not found'); return }
  if (inv.kyc_status !== 'approved') deny(reasons, 'kyc_not_approved', 'KYC is not approved')
  else if (!inv.kyc_expires_at || new Date(inv.kyc_expires_at) < now) deny(reasons, 'kyc_expired', 'KYC has expired; re-verification needed')
  if (!pack.allowedResidency.includes(inv.residency)) deny(reasons, 'residency_blocked', `Residents of ${inv.residency} cannot invest in this offering`)
  if (!pack.allowedFemaStatus.includes(inv.fema_status)) deny(reasons, 'fema_blocked', `FEMA status ${inv.fema_status} is not eligible`)
  if (!pack.allowedCategories.includes(inv.category)) deny(reasons, 'category_blocked', `Investor category ${inv.category} is not eligible`)
}

function checkBand(pack, ctx, reasons) {
  const band = BigInt(pack.priceBandPct)
  const ref = toBig(ctx.referencePrice)
  const p = toBig(ctx.price)
  if (p * 100n < ref * (100n - band) || p * 100n > ref * (100n + band)) {
    deny(reasons, 'price_band', `Price must be within ±${pack.priceBandPct}% of the reference price`)
  }
}

function checkHolderCaps(pack, cls, ctx, reasons) {
  const after = toBig(ctx.currentUnits || 0) + toBig(ctx.units)
  if (after > toBig(cls.max_units_per_holder)) {
    deny(reasons, 'max_balance', `Holding would exceed ${cls.max_units_per_holder} units per investor`)
  }
  if (!ctx.isExistingHolder) {
    const cap = Math.min(pack.maxHolders, Number(cls.max_holders))
    if (Number(ctx.holderCount) + 1 > cap) deny(reasons, 'max_holders', `Offering is limited to ${cap} holders`)
  }
}

/**
 * Pure rule evaluation. Returns { allow, reasons[] }.
 * actions: onboard | subscribe | list | buy | withdraw | order (Rail B auction pre-trade gate)
 */
export function evaluate(pack, action, ctx, now = new Date()) {
  const reasons = []
  const { investor, cls } = ctx

  if (action !== 'withdraw') checkInvestor(pack, investor, reasons, now)

  if (['subscribe', 'list', 'buy', 'order'].includes(action) && cls?.trading_frozen) {
    deny(reasons, 'class_frozen', `Trading is frozen: ${cls.freeze_reason || 'reconciliation break'}`)
  }
  if (['list', 'buy'].includes(action) && cls && (cls.trading_mode || 'bulletin') !== 'bulletin') {
    deny(reasons, 'wrong_venue', 'This class trades in the periodic auction, not on the resale board')
  }

  if (action === 'subscribe') {
    if (toBig(ctx.units) < toBig(Math.max(pack.minTicketUnits, Number(ctx.offering.min_units)))) {
      deny(reasons, 'below_min_ticket', `Minimum subscription is ${ctx.offering.min_units} units`)
    }
    if (toBig(ctx.units) + toBig(ctx.alreadyRequested || 0) > toBig(ctx.offering.max_units_per_investor)) {
      deny(reasons, 'above_max_ticket', `Maximum per investor is ${ctx.offering.max_units_per_investor} units`)
    }
    if (ctx.offering.status !== 'open') deny(reasons, 'offering_not_open', 'Offering is not open')
    checkHolderCaps(pack, cls, ctx, reasons)
  }

  if (action === 'list') {
    if (toBig(ctx.units) > toBig(ctx.unlockedUnits)) {
      deny(reasons, 'locked', `Only ${ctx.unlockedUnits} units are out of lock-up and not already listed`)
    }
    checkBand(pack, ctx, reasons)
  }

  // Rail B pre-trade gate (architecture §6.2). Cash sufficiency is enforced by the ledger
  // hold itself; token sufficiency by the on-chain freeze. These are the rule checks.
  if (action === 'order') {
    if (cls && cls.trading_mode !== 'auction') deny(reasons, 'wrong_venue', 'This class does not trade in the auction')
    if (!ctx.auction || ctx.auction.status !== 'open') deny(reasons, 'auction_closed', 'No auction is open for orders on this class')
    if (!['buy', 'sell'].includes(ctx.side)) deny(reasons, 'bad_side', 'Side must be buy or sell')
    const minQty = BigInt(pack.auction?.minOrderUnits ?? 1)
    if (toBig(ctx.units) < minQty) deny(reasons, 'below_min_qty', `Minimum order is ${minQty} unit(s)`)
    if (toBig(ctx.price) <= 0n) deny(reasons, 'bad_price', 'Limit price must be positive')
    else checkBand({ priceBandPct: ctx.auction?.band_pct ?? pack.priceBandPct }, ctx, reasons)
    if (ctx.hasOppositeOrder) {
      deny(reasons, 'self_trade', `You already have a ${ctx.side === 'buy' ? 'sell' : 'buy'} order in this auction; cancel it first`)
    }
    if (ctx.side === 'sell' && toBig(ctx.units) > toBig(ctx.unlockedUnits)) {
      deny(reasons, 'locked', `Only ${ctx.unlockedUnits} units are free to sell (out of lock-up, not already offered)`)
    }
    if (ctx.side === 'buy') checkHolderCaps(pack, cls, ctx, reasons)
  }

  if (action === 'buy') {
    if (ctx.isSeller) deny(reasons, 'self_trade', 'You cannot buy your own listing')
    if (ctx.listing.status === 'rofr' && !ctx.isExistingHolder) {
      deny(reasons, 'rofr_window', 'Only existing holders can buy during the right-of-first-refusal window')
    }
    if (!['rofr', 'open'].includes(ctx.listing.status)) deny(reasons, 'listing_closed', 'Listing is no longer available')
    checkHolderCaps(pack, cls, ctx, reasons)
  }

  if (action === 'withdraw') {
    if (ctx.investor?.kyc_status !== 'approved') deny(reasons, 'kyc_not_approved', 'KYC is not approved')
  }

  return { allow: reasons.length === 0, reasons }
}

function slimContext(ctx) {
  const s = {}
  for (const [k, v] of Object.entries(ctx)) {
    if (k === 'investor' && v) s.investor = { id: v.id, residency: v.residency, fema: v.fema_status, kyc: v.kyc_status }
    else if (k === 'cls' && v) s.cls = { id: v.id, symbol: v.symbol, frozen: v.trading_frozen }
    else if (k === 'offering' && v) s.offering = { id: v.id, status: v.status }
    else if (k === 'listing' && v) s.listing = { id: v.id, status: v.status }
    else if (k === 'auction' && v) s.auction = { id: v.id, status: v.status, ref: v.reference_price_minor }
    else if (typeof v !== 'object' || v === null) s[k] = typeof v === 'bigint' ? v.toString() : v
  }
  return s
}

/** Evaluates, persists the decision, and throws a 403 PropstockError when denied. */
export async function enforce(db, action, subject, ctx, packId = 'india-rail-c') {
  const pack = loadPack(packId)
  const result = evaluate(pack, action, ctx)
  await one(db,
    `INSERT INTO ps_compliance.policy_decisions (action, subject, decision, reasons, pack_id, pack_version, context)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [action, subject, result.allow ? 'allow' : 'deny', JSON.stringify(result.reasons), pack.id, pack.version,
      JSON.stringify(slimContext(ctx))])
  if (!result.allow) {
    throw new PropstockError(result.reasons.map((r) => r.msg).join('; '), 403, 'compliance_denied', result.reasons)
  }
  return result
}

/** Records a denied decision outside the business transaction (which is about to roll back). */
export async function recordDenial(db, action, subject, err, packId = 'india-rail-c') {
  if (err?.code !== 'compliance_denied') return
  const pack = loadPack(packId)
  await db.query(
    `INSERT INTO ps_compliance.policy_decisions (action, subject, decision, reasons, pack_id, pack_version)
     VALUES ($1,$2,'deny',$3,$4,$5)`,
    [action, subject, JSON.stringify(err.details || []), pack.id, pack.version])
}
