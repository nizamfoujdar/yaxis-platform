import { randomUUID, createHash } from 'node:crypto'
import { ethers } from 'ethers'
import { withTx, one, many, PropstockError, toBig, canonical } from './db.js'
import { hold, releaseHold, settleHoldPart, acct } from './ledger.js'
import { loadPack, enforce, evaluate, recordDenial } from './compliance.js'
import { append } from './evidence.js'
import { chain, sendOnce, indexClass } from './chain.js'
import { walletOf } from './identity.js'
import { holderFacts } from './issuance.js'
import { unlockedUnits, transferLots } from './bulletin.js'
import { uncross } from './uncross.js'
import { pool } from '../db/pool.js'

// Rail B (GIFT IFSC) matching engine: periodic call auctions with one uniform clearing price
// (architecture §6.3), settled fill by fill as DvP (§6.4).
//
// Lifecycle: ops opens an auction at the class NAV → investors place limit orders through the
// pre-trade gate (buy: cash held in the ledger; sell: units frozen on-chain) → ops uncrosses →
// every fill settles as transferFrozen (seller → buyer) then a partial settlement of the buyer's
// hold → each order is closed and its leftover hold or freeze returned → the auction is settled.
//
// Determinism: every command for a class runs under one advisory lock for that class and
// appends to the class's hash-chained event log (ps_venue.events). Order time priority is the
// event sequence number, never a clock. replayClass() rebuilds every auction from that log
// alone, re-runs each uncross and checks it against what was recorded and what is in the tables.
//
// Settlement is a saga, as on the bulletin board: the chain leg is idempotent by fill id
// (sendOnce), the ledger leg by idempotency key, so settleAuction() can be re-run at any point.
// A fill whose chain leg keeps failing is busted after the pack's attempt limit; its cash and
// units go back to the investors when their orders close.

const GENESIS = '0'.repeat(64)
const sha256 = (s) => createHash('sha256').update(s).digest('hex')
const clean = (v) => JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? x.toString() : x)))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
function uuid(v, what) {
  if (!UUID_RE.test(String(v || ''))) throw new PropstockError(`${what} not found`, 404, 'not_found')
  return v
}

function whole(v, what) {
  const s = typeof v === 'bigint' ? v.toString() : String(v ?? '').trim()
  if (!/^\d+$/.test(s) || BigInt(s) <= 0n) throw new PropstockError(`${what} must be a positive whole number`)
  return BigInt(s)
}

// ---------------------------------------------------------------- event log

async function lockClass(db, classId) {
  await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`ps_venue:${classId}`])
}

export function hashEvent(prevHash, { classId, seq, type, auctionId, payload }) {
  return sha256(prevHash + canonical({ classId, seq, type, auctionId: auctionId || null, payload }))
}

/** Appends one event for the class. The caller must hold the class lock (lockClass). */
async function emit(db, classId, type, auctionId, payload = {}) {
  const last = await one(db, 'SELECT seq, hash FROM ps_venue.events WHERE class_id = $1 ORDER BY seq DESC LIMIT 1', [classId])
  const seq = last ? Number(last.seq) + 1 : 1
  const body = clean(payload)
  const hash = hashEvent(last ? last.hash : GENESIS, { classId, seq, type, auctionId, payload: body })
  await db.query(
    `INSERT INTO ps_venue.events (class_id, seq, type, auction_id, payload, prev_hash, hash) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [classId, seq, type, auctionId || null, JSON.stringify(body), last ? last.hash : GENESIS, hash])
  return seq
}

// ---------------------------------------------------------------- auctions

async function loadClass(db, classId, { lock = false } = {}) {
  const cls = await one(db, `SELECT * FROM ps_origination.security_classes WHERE id = $1${lock ? ' FOR UPDATE' : ''}`, [classId])
  if (!cls || cls.status !== 'deployed') throw new PropstockError('Class not found', 404, 'not_found')
  if (cls.trading_mode !== 'auction') throw new PropstockError('This class does not trade in the auction', 409, 'wrong_venue')
  return cls
}

const activeAuction = (db, classId) => one(db,
  `SELECT * FROM ps_venue.auctions WHERE class_id = $1 AND status IN ('open','uncrossed')`, [classId])

/** Opens the call phase for a class. The reference price is the class NAV, which must be fresh. */
export async function openAuction(classId, { actor, closesAt } = {}) {
  uuid(classId, 'Class')
  return withTx(async (db) => {
    await lockClass(db, classId)
    const cls = await loadClass(db, classId)
    const pack = loadPack(cls.pack_id)
    if (cls.trading_frozen) throw new PropstockError(`Trading is frozen: ${cls.freeze_reason || 'kill switch'}`, 409, 'class_frozen')
    if (!cls.nav_minor) throw new PropstockError('Set the NAV before opening an auction', 409, 'no_nav')
    const maxAge = Number(pack.auction?.navMaxAgeDays ?? 120)
    if (Date.now() - new Date(cls.nav_at).getTime() > maxAge * 86400e3) {
      throw new PropstockError(`NAV is older than ${maxAge} days; record a new valuation first`, 409, 'stale_nav')
    }
    if (await activeAuction(db, classId)) throw new PropstockError('An auction is already open or settling for this class', 409, 'auction_active')
    const next = await one(db, 'SELECT COALESCE(MAX(auction_no),0) + 1 AS n FROM ps_venue.auctions WHERE class_id = $1', [classId])
    const a = await one(db,
      `INSERT INTO ps_venue.auctions (class_id, auction_no, ccy, reference_price_minor, band_pct, pack_version, opened_by, closes_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [classId, next.n, cls.ccy, cls.nav_minor, pack.priceBandPct, pack.version, actor, closesAt || null])
    await emit(db, classId, 'AuctionOpened', a.id, {
      auctionNo: a.auction_no, referencePrice: a.reference_price_minor, bandPct: a.band_pct, packVersion: pack.version,
    })
    await append(db, { actor, action: 'auction.opened', subject: `auction:${a.id}`,
      payload: { classId, auctionNo: a.auction_no, referencePrice: a.reference_price_minor, bandPct: a.band_pct } })
    return a
  })
}

// ---------------------------------------------------------------- pre-trade gate

/**
 * Builds the facts for the pre-trade gate (architecture §6.2) and evaluates them. With
 * record=true the decision is stored (enforce); otherwise it is only checked, for the re-check
 * after the on-chain freeze of a sell order.
 */
async function gate(db, { investorId, classId, side, qty, price }, { record = true } = {}) {
  const cls = await loadClass(db, classId)
  const investor = await one(db, 'SELECT * FROM ps_identity.investors WHERE id = $1', [investorId])
  const wallet = await walletOf(db, investorId)
  const auction = await activeAuction(db, classId)
  const mine = auction ? await many(db,
    `SELECT side, COALESCE(SUM(qty),0) AS qty FROM ps_venue.orders
      WHERE auction_id = $1 AND investor_id = $2 AND status = 'open' GROUP BY side`, [auction.id, investorId]) : []
  const openQty = (s) => toBig(mine.find((m) => m.side === s)?.qty || 0)
  const ctx = {
    investor, cls, auction, side, units: qty, price, referencePrice: toBig(auction?.reference_price_minor || cls.nav_minor || 0),
    hasOppositeOrder: openQty(side === 'buy' ? 'sell' : 'buy') > 0n,
  }
  if (side === 'sell') ctx.unlockedUnits = await unlockedUnits(db, investorId, classId)
  if (side === 'buy') {
    // Open buy orders count toward the post-trade holder caps, as pending subscriptions do.
    const facts = await holderFacts(db, classId, investorId)
    const otherBuyers = auction ? await one(db,
      `SELECT COUNT(DISTINCT investor_id) AS n FROM ps_venue.orders
        WHERE auction_id = $1 AND side = 'buy' AND status = 'open' AND investor_id <> $2`, [auction.id, investorId]) : { n: 0 }
    Object.assign(ctx, {
      holderCount: facts.holderCount + Number(otherBuyers.n),
      currentUnits: facts.currentUnits + openQty('buy'),
      isExistingHolder: facts.isExistingHolder || openQty('buy') > 0n,
    })
  }
  if (record) {
    await enforce(db, 'order', `investor:${investorId}`, ctx, cls.pack_id)
  } else {
    const r = evaluate(loadPack(cls.pack_id), 'order', ctx)
    if (!r.allow) throw new PropstockError(r.reasons.map((x) => x.msg).join('; '), 403, 'compliance_denied', r.reasons)
  }
  if (!wallet?.onchain_registered) throw new PropstockError('Your wallet is not registered yet', 409, 'no_wallet')
  return { cls, auction, wallet }
}

/** Logs a refused order in the class event log (outside the rolled-back business transaction). */
async function logRejection(classId, payload, err) {
  if (!['compliance_denied', 'insufficient_funds'].includes(err?.code)) return
  try {
    await withTx(async (db) => {
      const cls = await one(db, 'SELECT id, trading_mode FROM ps_origination.security_classes WHERE id = $1', [classId])
      if (cls?.trading_mode !== 'auction') return
      await lockClass(db, classId)
      const a = await activeAuction(db, classId)
      await emit(db, classId, 'OrderRejected', a?.id, { ...payload, code: err.code, reasons: err.details || [] })
    })
  } catch { /* the rejection itself already reached the caller */ }
}

// ---------------------------------------------------------------- orders

/**
 * Places a limit order in the class's open auction. Idempotent per investor and key.
 * Buy: qty × limit is held in the investor's cash (the buyer pays the clearing price, which is
 * never above the limit; the difference returns when the order closes).
 * Sell: qty units are frozen on-chain before the order is accepted.
 */
export async function placeOrder({ investorId, classId, side, qty: rawQty, limitPriceMinor, idempotencyKey }) {
  if (!idempotencyKey) throw new PropstockError('Idempotency-Key header is required')
  uuid(classId, 'Class')
  if (!['buy', 'sell'].includes(side)) throw new PropstockError('Side must be buy or sell')
  const qty = whole(rawQty, 'Quantity')
  const price = whole(limitPriceMinor, 'Limit price')
  const key = `${investorId}:${idempotencyKey}`
  const dup = await one(pool, 'SELECT * FROM ps_venue.orders WHERE idempotency_key = $1', [key])
  if (dup) return { order: dup, duplicate: true }
  const id = randomUUID()
  const intent = { orderId: id, investorId, side, qty, limitPrice: price }

  if (side === 'buy') {
    try {
      const order = await withTx(async (db) => {
        await lockClass(db, classId)
        const { cls, auction, wallet } = await gate(db, { investorId, classId, side, qty, price })
        const holdId = await hold(db, { investorId, amount: qty * price, ccy: cls.ccy, refType: 'order', refId: id, idempotencyKey: `order:${id}` })
        return accept(db, { id, cls, auction, wallet, investorId, side, qty, price, holdId, key })
      })
      return { order, duplicate: false }
    } catch (e) {
      await recordDenial(pool, 'order', `investor:${investorId}`, e, await packOf(classId))
      await logRejection(classId, intent, e)
      throw e
    }
  }

  // Sell: check, freeze on-chain, then re-check and accept under the class lock.
  let cls, wallet
  try {
    ({ cls, wallet } = await withTx(async (db) => {
      await lockClass(db, classId)
      return gate(db, { investorId, classId, side, qty, price })
    }))
  } catch (e) {
    await recordDenial(pool, 'order', `investor:${investorId}`, e, await packOf(classId))
    await logRejection(classId, intent, e)
    throw e
  }
  const token = chain().token(cls.token_address)
  await sendOnce(`order:${id}:freeze`, 'token.freeze', cls.token_address, () => token.freezePartialTokens(wallet.address, qty))
  try {
    const order = await withTx(async (db) => {
      await lockClass(db, classId)
      const g = await gate(db, { investorId, classId, side, qty, price }, { record: false })
      return accept(db, { id, cls: g.cls, auction: g.auction, wallet: g.wallet, investorId, side, qty, price, holdId: null, key })
    })
    return { order, duplicate: false }
  } catch (e) {
    await sendOnce(`order:${id}:unfreeze`, 'token.unfreeze', cls.token_address, () => token.unfreezePartialTokens(wallet.address, qty))
    await logRejection(classId, intent, e)
    throw e
  }
}

async function packOf(classId) {
  const r = await one(pool, 'SELECT pack_id FROM ps_origination.security_classes WHERE id = $1', [classId]).catch(() => null)
  return r?.pack_id || 'ifsc-rail-b'
}

async function accept(db, { id, cls, auction, wallet, investorId, side, qty, price, holdId, key }) {
  const seq = await emit(db, cls.id, 'OrderAccepted', auction.id, { orderId: id, investorId, side, qty, limitPrice: price })
  const order = await one(db,
    `INSERT INTO ps_venue.orders (id, auction_id, class_id, investor_id, wallet, side, qty, limit_price_minor, priority_seq, hold_id, idempotency_key)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
    [id, auction.id, cls.id, investorId, wallet.address.toLowerCase(), side, qty.toString(), price.toString(), seq, holdId, key])
  await append(db, { actor: `investor:${investorId}`, action: 'order.accepted', subject: `order:${id}`,
    payload: { auction: auction.id, side, qty, limitPrice: price, seq } })
  return order
}

export async function cancelOrder({ investorId, orderId }) {
  uuid(orderId, 'Order')
  const o0 = await one(pool, 'SELECT class_id FROM ps_venue.orders WHERE id = $1', [orderId])
  if (!o0) throw new PropstockError('Order not found', 404, 'not_found')
  await withTx(async (db) => {
    await lockClass(db, o0.class_id)
    const o = await one(db, 'SELECT * FROM ps_venue.orders WHERE id = $1 FOR UPDATE', [orderId])
    if (o.investor_id !== investorId) throw new PropstockError('Order not found', 404, 'not_found')
    if (o.status !== 'open') throw new PropstockError(`Order is ${o.status}`, 409, 'bad_state')
    await db.query(`UPDATE ps_venue.orders SET status = 'cancelled', closed_at = now() WHERE id = $1`, [orderId])
    await emit(db, o.class_id, 'OrderCancelled', o.auction_id, { orderId })
    await append(db, { actor: `investor:${investorId}`, action: 'order.cancelled', subject: `order:${orderId}` })
  })
  return finalizeOrder(orderId)
}

/**
 * Closes an order whose fills are all final: returns its unused cash hold (buy) or unfreezes
 * its unsold units (sell), and fixes its final status. Safe to call repeatedly.
 */
export async function finalizeOrder(orderId) {
  const o = await one(pool, 'SELECT * FROM ps_venue.orders WHERE id = $1', [orderId])
  if (!o || o.released_at || o.status === 'open') return o
  const pending = await one(pool,
    `SELECT 1 FROM ps_venue.fills WHERE (buy_order_id = $1 OR sell_order_id = $1) AND status = 'pending' LIMIT 1`, [orderId])
  if (pending) return o
  const unsold = toBig(o.qty) - toBig(o.settled_qty)
  if (o.side === 'sell' && unsold > 0n) {
    const cls = await one(pool, 'SELECT token_address FROM ps_origination.security_classes WHERE id = $1', [o.class_id])
    await sendOnce(`order:${orderId}:unfreeze`, 'token.unfreeze', cls.token_address,
      () => chain().token(cls.token_address).unfreezePartialTokens(o.wallet, unsold))
  }
  return withTx(async (db) => {
    await lockClass(db, o.class_id)
    const cur = await one(db, 'SELECT * FROM ps_venue.orders WHERE id = $1 FOR UPDATE', [orderId])
    if (cur.released_at) return cur
    if (cur.hold_id) {
      const h = await one(db, 'SELECT status FROM ps_ledger.holds WHERE id = $1', [cur.hold_id])
      if (h.status === 'active') await releaseHold(db, cur.hold_id, { idempotencyKey: `order:${orderId}:release`, memo: 'Auction order closed' })
    }
    const settled = toBig(cur.settled_qty)
    const status = cur.status !== 'matched' ? cur.status
      : settled === toBig(cur.qty) ? 'filled' : settled > 0n ? 'partially_filled' : 'expired'
    await emit(db, cur.class_id, 'OrderClosed', cur.auction_id, { orderId, status, settledQty: settled })
    return one(db,
      `UPDATE ps_venue.orders SET status = $1, closed_at = COALESCE(closed_at, now()), released_at = now() WHERE id = $2 RETURNING *`,
      [status, orderId])
  })
}

// ---------------------------------------------------------------- uncross

const toEngine = (o) => ({ id: o.id, side: o.side, qty: o.qty, limit: o.limit_price_minor, seq: o.priority_seq, owner: o.investor_id })

/** Ends the call phase, computes the clearing price and fills, then settles them. */
export async function uncrossAuction(auctionId, { actor }) {
  uuid(auctionId, 'Auction')
  const a0 = await one(pool, 'SELECT class_id FROM ps_venue.auctions WHERE id = $1', [auctionId])
  if (!a0) throw new PropstockError('Auction not found', 404, 'not_found')
  await withTx(async (db) => {
    await lockClass(db, a0.class_id)
    const a = await one(db, 'SELECT * FROM ps_venue.auctions WHERE id = $1 FOR UPDATE', [auctionId])
    if (a.status !== 'open') throw new PropstockError(`Auction is ${a.status}`, 409, 'bad_state')
    const cls = await loadClass(db, a.class_id)
    if (cls.trading_frozen) {
      throw new PropstockError(`Trading is frozen (${cls.freeze_reason || 'kill switch'}); cancel the auction or lift the freeze`, 409, 'class_frozen')
    }
    const orders = await many(db,
      `SELECT * FROM ps_venue.orders WHERE auction_id = $1 AND status = 'open' ORDER BY priority_seq FOR UPDATE`, [auctionId])
    const r = uncross(orders.map(toEngine), a.reference_price_minor)
    const feeBps = BigInt(loadPack(cls.pack_id).tradeFeeBps)
    const byId = new Map(orders.map((o) => [o.id, o]))

    const fills = []
    for (const [i, f] of r.fills.entries()) {
      const gross = f.qty * r.price
      const fill = await one(db,
        `INSERT INTO ps_venue.fills (auction_id, class_id, match_no, buy_order_id, sell_order_id, buyer_investor_id, seller_investor_id,
           qty, price_minor, gross_minor, fee_minor)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
        [auctionId, cls.id, i + 1, f.buyOrderId, f.sellOrderId, byId.get(f.buyOrderId).investor_id, byId.get(f.sellOrderId).investor_id,
          f.qty.toString(), r.price.toString(), gross.toString(), ((gross * feeBps) / 10000n).toString()])
      fills.push(fill)
    }
    for (const o of orders) {
      const q = r.allocations.get(o.id) || 0n
      await db.query(
        `UPDATE ps_venue.orders SET status = $1, filled_qty = $2, closed_at = CASE WHEN $1 = 'expired' THEN now() END WHERE id = $3`,
        [q > 0n ? 'matched' : 'expired', q.toString(), o.id])
    }
    await db.query(
      `UPDATE ps_venue.auctions SET status = 'uncrossed', uncrossed_at = now(), clearing_price_minor = $1, volume = $2, imbalance = $3
        WHERE id = $4`, [r.price?.toString() ?? null, r.volume.toString(), r.imbalance.toString(), auctionId])
    const summary = {
      crossed: r.crossed, price: r.price, volume: r.volume, imbalance: r.imbalance, buyVolume: r.buyVolume, sellVolume: r.sellVolume,
      fills: fills.map((f) => ({ fillId: f.id, matchNo: f.match_no, buyOrderId: f.buy_order_id, sellOrderId: f.sell_order_id, qty: f.qty })),
    }
    await emit(db, cls.id, 'AuctionUncrossed', auctionId, summary)
    await append(db, { actor, action: 'auction.uncrossed', subject: `auction:${auctionId}`,
      payload: { ...summary, fills: fills.length, orders: orders.length } })
  })
  return settleAuction(auctionId, { actor })
}

/** Ops kill switch for one call: cancels every open order and returns holds and freezes. */
export async function cancelAuction(auctionId, { actor, reason }) {
  uuid(auctionId, 'Auction')
  const a0 = await one(pool, 'SELECT class_id FROM ps_venue.auctions WHERE id = $1', [auctionId])
  if (!a0) throw new PropstockError('Auction not found', 404, 'not_found')
  const ids = await withTx(async (db) => {
    await lockClass(db, a0.class_id)
    const a = await one(db, 'SELECT * FROM ps_venue.auctions WHERE id = $1 FOR UPDATE', [auctionId])
    if (a.status !== 'open') throw new PropstockError(`Auction is ${a.status}`, 409, 'bad_state')
    const open = await many(db,
      `UPDATE ps_venue.orders SET status = 'cancelled', closed_at = now() WHERE auction_id = $1 AND status = 'open' RETURNING id`, [auctionId])
    for (const o of open) await emit(db, a.class_id, 'OrderCancelled', auctionId, { orderId: o.id, by: 'ops' })
    await db.query(`UPDATE ps_venue.auctions SET status = 'cancelled', settled_at = now() WHERE id = $1`, [auctionId])
    await emit(db, a.class_id, 'AuctionCancelled', auctionId, { reason: reason || null })
    await append(db, { actor, action: 'auction.cancelled', subject: `auction:${auctionId}`, payload: { reason: reason || null, orders: open.length } })
    return open.map((o) => o.id)
  })
  for (const id of ids) await finalizeOrder(id)
  return auctionStatus(pool, auctionId)
}

// ---------------------------------------------------------------- settlement (DvP)

async function completeFill(fillId, txHash) {
  return withTx(async (db) => {
    const f0 = await one(db, 'SELECT class_id FROM ps_venue.fills WHERE id = $1', [fillId])
    await lockClass(db, f0.class_id)
    const f = await one(db, 'SELECT * FROM ps_venue.fills WHERE id = $1 FOR UPDATE', [fillId])
    if (f.status !== 'pending') return f
    const cls = await one(db, 'SELECT * FROM ps_origination.security_classes WHERE id = $1', [f.class_id])
    const buy = await one(db, 'SELECT * FROM ps_venue.orders WHERE id = $1 FOR UPDATE', [f.buy_order_id])
    const gross = toBig(f.gross_minor)
    const fee = toBig(f.fee_minor)
    await settleHoldPart(db, buy.hold_id, {
      kind: 'trade_settlement', refType: 'fill', refId: fillId, idempotencyKey: `fill:${fillId}:settle`,
      memo: `Auction fill ${f.qty} @ ${f.price_minor}`,
      credits: [
        { account: acct.available(f.seller_investor_id, cls.ccy), amount: gross - fee },
        ...(fee > 0n ? [{ account: acct.tradingFees(cls.ccy), amount: fee }] : []),
      ],
    })
    await transferLots(db, { classId: cls.id, ccy: cls.ccy, sellerId: f.seller_investor_id, buyerId: f.buyer_investor_id,
      buyerWallet: buy.wallet, qty: f.qty, costMinor: gross, sourceRef: fillId })
    await db.query('UPDATE ps_venue.orders SET settled_qty = settled_qty + $1 WHERE id = ANY($2)', [f.qty, [f.buy_order_id, f.sell_order_id]])
    await emit(db, cls.id, 'FillSettled', f.auction_id, { fillId, txHash })
    await append(db, { actor: 'settlement', action: 'trade.settled', subject: `fill:${fillId}`,
      payload: { auction: f.auction_id, buyer: f.buyer_investor_id, seller: f.seller_investor_id, qty: f.qty, price: f.price_minor, gross, fee, txHash } })
    return one(db, `UPDATE ps_venue.fills SET status = 'settled', tx_hash = $1, settled_at = now() WHERE id = $2 RETURNING *`, [txHash, fillId])
  })
}

async function failAttempt(fillId, err, maxAttempts) {
  return withTx(async (db) => {
    const f0 = await one(db, 'SELECT class_id FROM ps_venue.fills WHERE id = $1', [fillId])
    await lockClass(db, f0.class_id)
    const f = await one(db,
      `UPDATE ps_venue.fills SET attempts = attempts + 1, last_error = $1 WHERE id = $2 AND status = 'pending' RETURNING *`,
      [err.message, fillId])
    if (!f || f.attempts < maxAttempts) return f
    await db.query(`UPDATE ps_venue.fills SET status = 'busted' WHERE id = $1`, [fillId])
    await emit(db, f.class_id, 'FillBusted', f.auction_id, { fillId, reason: err.message, attempts: f.attempts })
    await append(db, { actor: 'settlement', action: 'trade.busted', subject: `fill:${fillId}`,
      payload: { auction: f.auction_id, reason: err.message, attempts: f.attempts, alert: 'ops' } })
    return { ...f, status: 'busted' }
  })
}

/** Runs one fill's DvP saga: chain leg (idempotent by fill id), then the cash leg. */
export async function settleFill(fillId, { maxAttempts } = {}) {
  let f = await one(pool, 'SELECT * FROM ps_venue.fills WHERE id = $1', [fillId])
  if (!f) throw new PropstockError('Fill not found', 404, 'not_found')
  const cls = await one(pool, 'SELECT * FROM ps_origination.security_classes WHERE id = $1', [f.class_id])
  const max = maxAttempts ?? Number(loadPack(cls.pack_id).auction?.settlementMaxAttempts ?? 3)
  const [buy, sell] = await Promise.all([
    one(pool, 'SELECT wallet FROM ps_venue.orders WHERE id = $1', [f.buy_order_id]),
    one(pool, 'SELECT wallet FROM ps_venue.orders WHERE id = $1', [f.sell_order_id]),
  ])
  while (f.status === 'pending') {
    try {
      const out = await sendOnce(`fill:${fillId}`, 'token.transferFrozen', cls.token_address,
        () => chain().token(cls.token_address).transferFrozen(sell.wallet, buy.wallet, f.qty, ethers.id(`fill:${fillId}`)))
      return completeFill(fillId, out.txHash)
    } catch (e) {
      if (!['chain_tx_failed', 'chain_unavailable'].includes(e.code)) throw e
      f = await failAttempt(fillId, e, max)
      if (f.status === 'pending') await sleep(150 * f.attempts)
    }
  }
  return f
}

/** Settles every pending fill, closes every finished order, then the auction. Re-runnable. */
export async function settleAuction(auctionId, { actor = 'settlement' } = {}) {
  uuid(auctionId, 'Auction')
  const a = await one(pool, 'SELECT * FROM ps_venue.auctions WHERE id = $1', [auctionId])
  if (!a) throw new PropstockError('Auction not found', 404, 'not_found')
  if (a.status === 'open') throw new PropstockError('Uncross the auction before settling it', 409, 'bad_state')
  const pending = await many(pool, `SELECT id FROM ps_venue.fills WHERE auction_id = $1 AND status = 'pending' ORDER BY match_no`, [auctionId])
  for (const f of pending) await settleFill(f.id)
  const orders = await many(pool,
    `SELECT id FROM ps_venue.orders WHERE auction_id = $1 AND released_at IS NULL AND status <> 'open' ORDER BY priority_seq`, [auctionId])
  for (const o of orders) await finalizeOrder(o.id)

  const cls = await one(pool, 'SELECT * FROM ps_origination.security_classes WHERE id = $1', [a.class_id])
  await withTx((db) => indexClass(db, cls))
  await withTx(async (db) => {
    await lockClass(db, a.class_id)
    const cur = await one(db, 'SELECT * FROM ps_venue.auctions WHERE id = $1 FOR UPDATE', [auctionId])
    if (cur.status !== 'uncrossed') return
    const left = await one(db,
      `SELECT (SELECT COUNT(*) FROM ps_venue.fills WHERE auction_id = $1 AND status = 'pending') AS fills,
              (SELECT COUNT(*) FROM ps_venue.orders WHERE auction_id = $1 AND released_at IS NULL) AS orders`, [auctionId])
    if (Number(left.fills) > 0 || Number(left.orders) > 0) return
    const totals = await one(db,
      `SELECT COUNT(*) FILTER (WHERE status = 'settled') AS settled, COUNT(*) FILTER (WHERE status = 'busted') AS busted,
              COALESCE(SUM(qty) FILTER (WHERE status = 'settled'),0) AS qty
         FROM ps_venue.fills WHERE auction_id = $1`, [auctionId])
    await db.query(`UPDATE ps_venue.auctions SET status = 'settled', settled_at = now() WHERE id = $1`, [auctionId])
    await emit(db, a.class_id, 'AuctionSettled', auctionId, { settledFills: Number(totals.settled), bustedFills: Number(totals.busted), qty: totals.qty })
    await append(db, { actor, action: 'auction.settled', subject: `auction:${auctionId}`,
      payload: { settledFills: Number(totals.settled), bustedFills: Number(totals.busted), qty: totals.qty } })
  })
  return auctionStatus(pool, auctionId)
}

// ---------------------------------------------------------------- replay

/**
 * Rebuilds the class's venue state from its event log alone and checks it three ways: the hash
 * chain is intact, every recorded uncross is what the algorithm gives for the replayed book,
 * and the replayed auctions, orders and fills match the tables.
 */
export async function replayClass(db, classId) {
  uuid(classId, 'Class')
  const events = await many(db, 'SELECT * FROM ps_venue.events WHERE class_id = $1 ORDER BY seq', [classId])
  const mismatches = []
  const bad = (where, msg) => mismatches.push({ where, msg })
  let prev = GENESIS
  for (const e of events) {
    const expect = hashEvent(prev, { classId, seq: Number(e.seq), type: e.type, auctionId: e.auction_id, payload: e.payload })
    if (e.prev_hash !== prev || e.hash !== expect) { bad(`event:${e.seq}`, 'hash chain broken'); break }
    prev = e.hash
  }

  const auctions = new Map()
  const orders = new Map()
  const fills = new Map()
  for (const e of events) {
    const p = e.payload
    const a = auctions.get(e.auction_id)
    switch (e.type) {
      case 'AuctionOpened':
        auctions.set(e.auction_id, { id: e.auction_id, status: 'open', ref: BigInt(p.referencePrice), price: null, volume: 0n })
        break
      case 'OrderAccepted':
        if (a?.status !== 'open') bad(`event:${e.seq}`, 'order accepted outside an open auction')
        orders.set(p.orderId, { id: p.orderId, auctionId: e.auction_id, side: p.side, qty: BigInt(p.qty), limit: BigInt(p.limitPrice),
          seq: Number(e.seq), owner: p.investorId, status: 'open', filled: 0n, settled: 0n })
        break
      case 'OrderCancelled':
        if (orders.get(p.orderId)?.status !== 'open') bad(`event:${e.seq}`, 'cancel of an order that is not open')
        else orders.get(p.orderId).status = 'cancelled'
        break
      case 'AuctionUncrossed': {
        const book = [...orders.values()].filter((o) => o.auctionId === e.auction_id && o.status === 'open')
        const r = uncross(book.map((o) => ({ id: o.id, side: o.side, qty: o.qty, limit: o.limit, seq: o.seq, owner: o.owner })), a.ref)
        const want = r.fills.map((f) => `${f.buyOrderId}/${f.sellOrderId}/${f.qty}`).join(',')
        const got = (p.fills || []).map((f) => `${f.buyOrderId}/${f.sellOrderId}/${f.qty}`).join(',')
        if (String(r.price) !== String(p.price) || String(r.volume) !== String(p.volume) || want !== got) {
          bad(`auction:${e.auction_id}`, `replayed uncross ${r.price}/${r.volume} differs from recorded ${p.price}/${p.volume}`)
        }
        for (const o of book) {
          o.filled = r.allocations.get(o.id) || 0n
          o.status = o.filled > 0n ? 'matched' : 'expired'
        }
        for (const f of p.fills || []) fills.set(f.fillId, { qty: BigInt(f.qty), buy: f.buyOrderId, sell: f.sellOrderId, status: 'pending' })
        Object.assign(a, { status: 'uncrossed', price: p.price == null ? null : BigInt(p.price), volume: BigInt(p.volume) })
        break
      }
      case 'FillSettled': {
        const f = fills.get(p.fillId)
        f.status = 'settled'
        orders.get(f.buy).settled += f.qty
        orders.get(f.sell).settled += f.qty
        break
      }
      case 'FillBusted':
        fills.get(p.fillId).status = 'busted'
        break
      case 'OrderClosed': {
        const o = orders.get(p.orderId)
        const status = o.status !== 'matched' ? o.status : o.settled === o.qty ? 'filled' : o.settled > 0n ? 'partially_filled' : 'expired'
        if (status !== p.status) bad(`order:${p.orderId}`, `replayed close status ${status} differs from recorded ${p.status}`)
        Object.assign(o, { status, closed: true })
        break
      }
      case 'AuctionSettled': a.status = 'settled'; break
      case 'AuctionCancelled': a.status = 'cancelled'; break
      default: break // OrderRejected changes no state
    }
  }

  // Compare the rebuilt state with the tables.
  for (const row of await many(db, 'SELECT * FROM ps_venue.auctions WHERE class_id = $1', [classId])) {
    const a = auctions.get(row.id)
    if (!a) { bad(`auction:${row.id}`, 'missing from the event log'); continue }
    if (a.status !== row.status) bad(`auction:${row.id}`, `status ${row.status} in table, ${a.status} in replay`)
    if (String(a.price ?? '') !== String(row.clearing_price_minor ?? '')) bad(`auction:${row.id}`, 'clearing price differs')
  }
  for (const row of await many(db, 'SELECT * FROM ps_venue.orders WHERE class_id = $1', [classId])) {
    const o = orders.get(row.id)
    if (!o) { bad(`order:${row.id}`, 'missing from the event log'); continue }
    if (o.status !== row.status || o.filled !== toBig(row.filled_qty) || o.settled !== toBig(row.settled_qty)) {
      bad(`order:${row.id}`, `table ${row.status} ${row.filled_qty}/${row.settled_qty}, replay ${o.status} ${o.filled}/${o.settled}`)
    }
  }
  for (const row of await many(db, 'SELECT * FROM ps_venue.fills WHERE class_id = $1', [classId])) {
    const f = fills.get(row.id)
    if (!f || f.status !== row.status || f.qty !== toBig(row.qty)) bad(`fill:${row.id}`, 'differs from the event log')
  }
  return { ok: mismatches.length === 0, events: events.length, head: prev, auctions: auctions.size, orders: orders.size, fills: fills.size, mismatches }
}

// ---------------------------------------------------------------- read models

export async function auctionStatus(db, auctionId) {
  uuid(auctionId, 'Auction')
  const a = await one(db, 'SELECT * FROM ps_venue.auctions WHERE id = $1', [auctionId])
  if (!a) throw new PropstockError('Auction not found', 404, 'not_found')
  const fills = await many(db, 'SELECT * FROM ps_venue.fills WHERE auction_id = $1 ORDER BY match_no', [auctionId])
  const counts = await one(db,
    `SELECT COUNT(*) FILTER (WHERE side = 'buy') AS buys, COUNT(*) FILTER (WHERE side = 'sell') AS sells,
            COUNT(*) FILTER (WHERE status = 'open') AS open FROM ps_venue.orders WHERE auction_id = $1`, [auctionId])
  return { auction: a, fills, orderCounts: counts }
}

/** Indicative uncross for an open auction: what would happen if the call ended now. */
export async function indicative(db, auction) {
  const orders = await many(db, `SELECT * FROM ps_venue.orders WHERE auction_id = $1 AND status = 'open' ORDER BY priority_seq`, [auction.id])
  const r = uncross(orders.map(toEngine), auction.reference_price_minor)
  return { price: r.price, volume: r.volume, imbalance: r.imbalance, surplusSide: r.surplusSide,
    buyOrders: orders.filter((o) => o.side === 'buy').length, sellOrders: orders.filter((o) => o.side === 'sell').length }
}

/** Public market view of one class: current auction, indicative price and the last result. */
export async function classMarket(db, classId, { viewerId } = {}) {
  uuid(classId, 'Class')
  const cls = await one(db,
    `SELECT sc.id, sc.symbol, sc.name, sc.ccy, sc.nav_minor, sc.nav_at, sc.pack_id, sc.trading_frozen, sc.freeze_reason, sc.total_units,
            sc.token_address, a.name AS asset_name, a.city
       FROM ps_origination.security_classes sc JOIN ps_origination.assets a ON a.id = sc.asset_id
      WHERE sc.id = $1 AND sc.trading_mode = 'auction' AND sc.status = 'deployed'`, [classId])
  if (!cls) throw new PropstockError('Class not found', 404, 'not_found')
  const pack = loadPack(cls.pack_id)
  const current = await one(db,
    `SELECT * FROM ps_venue.auctions WHERE class_id = $1 AND status IN ('open','uncrossed') ORDER BY auction_no DESC LIMIT 1`, [classId])
  const last = await one(db,
    `SELECT * FROM ps_venue.auctions WHERE class_id = $1 AND status = 'settled' ORDER BY auction_no DESC LIMIT 1`, [classId])
  const history = await many(db,
    `SELECT id, auction_no, status, clearing_price_minor, volume, imbalance, opened_at, uncrossed_at, settled_at
       FROM ps_venue.auctions WHERE class_id = $1 ORDER BY auction_no DESC LIMIT 10`, [classId])
  const myOrders = viewerId ? await many(db,
    `SELECT o.*, a.auction_no, a.clearing_price_minor FROM ps_venue.orders o JOIN ps_venue.auctions a ON a.id = o.auction_id
      WHERE o.class_id = $1 AND o.investor_id = $2 ORDER BY o.created_at DESC LIMIT 50`, [classId, viewerId]) : []
  return {
    class: cls,
    rules: { bandPct: pack.priceBandPct, tradeFeeBps: pack.tradeFeeBps, minOrderUnits: pack.auction?.minOrderUnits ?? 1 },
    current: current ? { ...current, indicative: current.status === 'open' ? await indicative(db, current) : null } : null,
    last, history, myOrders,
  }
}

export async function listAuctionClasses(db) {
  return many(db,
    `SELECT sc.id, sc.symbol, sc.name, sc.ccy, sc.nav_minor, sc.trading_frozen, a.name AS asset_name, a.city,
            cur.id AS auction_id, cur.status AS auction_status, cur.auction_no, cur.closes_at,
            (SELECT clearing_price_minor FROM ps_venue.auctions l WHERE l.class_id = sc.id AND l.status = 'settled'
              ORDER BY auction_no DESC LIMIT 1) AS last_price
       FROM ps_origination.security_classes sc
       JOIN ps_origination.assets a ON a.id = sc.asset_id
       LEFT JOIN ps_venue.auctions cur ON cur.class_id = sc.id AND cur.status IN ('open','uncrossed')
      WHERE sc.trading_mode = 'auction' AND sc.status = 'deployed'
      ORDER BY sc.symbol`)
}

export async function ordersOf(db, investorId) {
  return many(db,
    `SELECT o.*, sc.symbol, sc.ccy, a.auction_no, a.status AS auction_status, a.clearing_price_minor
       FROM ps_venue.orders o
       JOIN ps_venue.auctions a ON a.id = o.auction_id
       JOIN ps_origination.security_classes sc ON sc.id = o.class_id
      WHERE o.investor_id = $1 ORDER BY o.created_at DESC LIMIT 100`, [investorId])
}

export async function listAuctions(db, { classId } = {}) {
  return many(db,
    `SELECT a.*, sc.symbol,
            (SELECT COUNT(*) FROM ps_venue.orders o WHERE o.auction_id = a.id) AS orders,
            (SELECT COUNT(*) FROM ps_venue.fills f WHERE f.auction_id = a.id) AS fills,
            (SELECT COUNT(*) FROM ps_venue.fills f WHERE f.auction_id = a.id AND f.status = 'busted') AS busted
       FROM ps_venue.auctions a JOIN ps_origination.security_classes sc ON sc.id = a.class_id
      WHERE ($1::uuid IS NULL OR a.class_id = $1) ORDER BY a.opened_at DESC LIMIT 50`, [classId || null])
}
