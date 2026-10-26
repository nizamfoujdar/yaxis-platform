import { randomUUID } from 'node:crypto'
import { ethers } from 'ethers'
import { withTx, one, many, PropstockError, toBig } from './db.js'
import { hold, releaseHold, settleHold, acct } from './ledger.js'
import { loadPack, enforce, recordDenial } from './compliance.js'
import { append } from './evidence.js'
import { chain, sendOnce, indexClass } from './chain.js'
import { walletOf } from './identity.js'
import { holderFacts } from './issuance.js'
import { fundingSourceOf } from './treasury.js'
import { pool } from '../db/pool.js'

// Rail C secondary market: a bulletin board with a right-of-first-refusal window, not an
// exchange (architecture §6.1). Listed units are frozen on-chain; a sale settles as DvP:
// buyer cash held → frozen units moved on-chain → cash released to the seller. If the chain
// leg fails, the buyer's cash is released and the listing reopens.

export function rofrSeconds() {
  const override = Number(process.env.PROPSTOCK_ROFR_SECONDS)
  return Number.isFinite(override) && override > 0 ? override : loadPack().rofrDays * 86400
}

/**
 * Units the investor can offer for sale: out of lock-up per the lot ledger, minus units already
 * listed on the board or still frozen behind a Rail B auction sell order.
 */
export async function unlockedUnits(db, investorId, classId) {
  const lots = await one(db,
    `SELECT COALESCE(SUM(qty),0) AS s FROM ps_registry.lots
      WHERE investor_id = $1 AND class_id = $2 AND (lockup_until IS NULL OR lockup_until <= now())`, [investorId, classId])
  const listed = await one(db,
    `SELECT COALESCE(SUM(units),0) AS s FROM ps_corpact.listings
      WHERE seller_investor_id = $1 AND class_id = $2 AND status IN ('rofr','open','settling')`, [investorId, classId])
  const offered = await one(db,
    `SELECT COALESCE(SUM(qty - settled_qty),0) AS s FROM ps_venue.orders
      WHERE investor_id = $1 AND class_id = $2 AND side = 'sell' AND released_at IS NULL`, [investorId, classId])
  return toBig(lots.s) - toBig(listed.s) - toBig(offered.s)
}

/**
 * Moves a sale through the lot ledger: seller lots are consumed oldest unlocked first, and the
 * buyer gets one new lot with no lock-up, tagged with the buyer's funding source.
 */
export async function transferLots(db, { classId, ccy, sellerId, buyerId, buyerWallet, qty, costMinor, sourceRef }) {
  let remaining = toBig(qty)
  const lots = await many(db,
    `SELECT * FROM ps_registry.lots WHERE investor_id = $1 AND class_id = $2 AND qty > 0
       AND (lockup_until IS NULL OR lockup_until <= now()) ORDER BY acquired_at, id FOR UPDATE`, [sellerId, classId])
  for (const lot of lots) {
    if (remaining === 0n) break
    const take = toBig(lot.qty) < remaining ? toBig(lot.qty) : remaining
    await db.query('UPDATE ps_registry.lots SET qty = qty - $1 WHERE id = $2', [take.toString(), lot.id])
    remaining -= take
  }
  if (remaining > 0n) throw new PropstockError('Seller lots do not cover the sale; investigate the lot ledger', 500, 'lot_mismatch')
  await db.query(
    `INSERT INTO ps_registry.lots (investor_id, class_id, wallet, qty, original_qty, cost_minor, funding_source, source_type, source_ref)
     VALUES ($1,$2,$3,$4,$4,$5,$6,'trade',$7)`,
    [buyerId, classId, buyerWallet.toLowerCase(), toBig(qty).toString(), toBig(costMinor).toString(),
      await fundingSourceOf(db, buyerId, ccy), String(sourceRef)])
}

async function refreshStatuses(db) {
  await db.query(`UPDATE ps_corpact.listings SET status = 'open' WHERE status = 'rofr' AND rofr_ends_at <= now()`)
}

export async function createListing({ investorId, classId, units, priceMinor }) {
  const qty = toBig(units)
  const price = toBig(priceMinor)
  const id = randomUUID()
  let cls, wallet
  try {
    await withTx(async (db) => {
      cls = await one(db, 'SELECT * FROM ps_origination.security_classes WHERE id = $1', [classId])
      if (!cls || cls.status !== 'deployed') throw new PropstockError('Class not found', 404, 'not_found')
      const investor = await one(db, 'SELECT * FROM ps_identity.investors WHERE id = $1', [investorId])
      wallet = await walletOf(db, investorId)
      await enforce(db, 'list', `investor:${investorId}`, {
        investor, cls, units: qty, price, referencePrice: toBig(cls.unit_price_minor),
        unlockedUnits: await unlockedUnits(db, investorId, classId),
      }, cls.pack_id)
    })
  } catch (e) {
    await recordDenial(pool, 'list', `investor:${investorId}`, e)
    throw e
  }
  // Freeze first (the listing must never show units the seller could still move), then record.
  const token = chain().token(cls.token_address)
  await sendOnce(`listing:${id}:freeze`, 'token.freeze', cls.token_address, () => token.freezePartialTokens(wallet.address, qty))
  try {
    return await withTx(async (db) => {
      const l = await one(db,
        `INSERT INTO ps_corpact.listings (id, class_id, seller_investor_id, seller_wallet, units, price_minor, rofr_ends_at)
         VALUES ($1,$2,$3,$4,$5,$6, now() + make_interval(secs => $7)) RETURNING *`,
        [id, classId, investorId, wallet.address.toLowerCase(), qty.toString(), price.toString(), rofrSeconds()])
      await append(db, { actor: `investor:${investorId}`, action: 'listing.created', subject: `listing:${id}`,
        payload: { classId, units: qty, price, rofrEndsAt: l.rofr_ends_at } })
      return l
    })
  } catch (e) {
    await sendOnce(`listing:${id}:unfreeze`, 'token.unfreeze', cls.token_address, () => token.unfreezePartialTokens(wallet.address, qty))
    throw e
  }
}

export async function cancelListing({ investorId, listingId }) {
  const l = await withTx(async (db) => {
    const l = await one(db, 'SELECT * FROM ps_corpact.listings WHERE id = $1 FOR UPDATE', [listingId])
    if (!l || l.seller_investor_id !== investorId) throw new PropstockError('Listing not found', 404, 'not_found')
    if (!['rofr', 'open'].includes(l.status)) throw new PropstockError(`Listing is ${l.status}`, 409, 'bad_state')
    await db.query(`UPDATE ps_corpact.listings SET status = 'cancelled' WHERE id = $1`, [listingId])
    await append(db, { actor: `investor:${investorId}`, action: 'listing.cancelled', subject: `listing:${listingId}` })
    return l
  })
  const cls = await one(pool, 'SELECT * FROM ps_origination.security_classes WHERE id = $1', [l.class_id])
  await sendOnce(`listing:${listingId}:unfreeze`, 'token.unfreeze', cls.token_address,
    () => chain().token(cls.token_address).unfreezePartialTokens(l.seller_wallet, l.units))
  return { ...l, status: 'cancelled' }
}

export async function buyListing({ buyerId, listingId, idempotencyKey }) {
  if (!idempotencyKey) throw new PropstockError('Idempotency-Key header is required')
  let listing, cls, buyerWallet, holdId, gross, fee, priorStatus
  // Leg 1: checks and buyer cash hold.
  try {
    await withTx(async (db) => {
      await refreshStatuses(db)
      listing = await one(db, 'SELECT * FROM ps_corpact.listings WHERE id = $1 FOR UPDATE', [listingId])
      if (!listing) throw new PropstockError('Listing not found', 404, 'not_found')
      cls = await one(db, 'SELECT * FROM ps_origination.security_classes WHERE id = $1', [listing.class_id])
      const investor = await one(db, 'SELECT * FROM ps_identity.investors WHERE id = $1', [buyerId])
      buyerWallet = await walletOf(db, buyerId)
      const facts = await holderFacts(db, cls.id, buyerId)
      await enforce(db, 'buy', `investor:${buyerId}`, {
        investor, cls, listing, units: toBig(listing.units), isSeller: listing.seller_investor_id === buyerId, ...facts,
      }, cls.pack_id)
      if (!buyerWallet?.onchain_registered) throw new PropstockError('Your wallet is not registered yet', 409, 'no_wallet')
      gross = toBig(listing.units) * toBig(listing.price_minor)
      fee = (gross * BigInt(loadPack(cls.pack_id).tradeFeeBps)) / 10000n
      holdId = await hold(db, { investorId: buyerId, amount: gross, ccy: cls.ccy, refType: 'listing', refId: listingId, idempotencyKey: `buy:${idempotencyKey}` })
      priorStatus = listing.status
      await db.query(`UPDATE ps_corpact.listings SET status = 'settling', buyer_investor_id = $1 WHERE id = $2`, [buyerId, listingId])
    })
  } catch (e) {
    await recordDenial(pool, 'buy', `investor:${buyerId}`, e)
    throw e
  }

  // Leg 2: move the frozen units on-chain.
  try {
    await sendOnce(`trade:${listingId}`, 'token.transferFrozen', cls.token_address,
      () => chain().token(cls.token_address).transferFrozen(listing.seller_wallet, buyerWallet.address, listing.units, ethers.id(`trade:${listingId}`)))
  } catch (e) {
    await withTx(async (db) => {
      await releaseHold(db, holdId, { idempotencyKey: `buy:${idempotencyKey}:release`, memo: 'Settlement failed' })
      await db.query(`UPDATE ps_corpact.listings SET status = $1, buyer_investor_id = NULL, failure_reason = $2 WHERE id = $3`,
        [priorStatus, e.message, listingId])
      await append(db, { actor: 'settlement', action: 'trade.busted', subject: `listing:${listingId}`, payload: { reason: e.message } })
    })
    throw e
  }

  // Leg 3: release cash to the seller, move lots, record evidence.
  return withTx(async (db) => {
    await settleHold(db, holdId, {
      kind: 'trade_settlement', refType: 'listing', refId: listingId, idempotencyKey: `trade:${listingId}:settle`,
      credits: [
        { account: acct.available(listing.seller_investor_id, cls.ccy), amount: gross - fee },
        ...(fee > 0n ? [{ account: acct.tradingFees(cls.ccy), amount: fee }] : []),
      ],
    })
    await transferLots(db, { classId: cls.id, ccy: cls.ccy, sellerId: listing.seller_investor_id, buyerId,
      buyerWallet: buyerWallet.address, qty: listing.units, costMinor: gross, sourceRef: listingId })
    await indexClass(db, cls)
    await append(db, { actor: 'settlement', action: 'trade.settled', subject: `listing:${listingId}`,
      payload: { buyer: buyerId, seller: listing.seller_investor_id, units: listing.units, gross, fee } })
    return one(db, `UPDATE ps_corpact.listings SET status = 'filled', filled_at = now() WHERE id = $1 RETURNING *`, [listingId])
  })
}

export async function listListings(db, { classId, viewerId } = {}) {
  await refreshStatuses(db)
  return many(db,
    `SELECT l.*, sc.symbol, sc.name AS class_name, a.name AS asset_name,
            (l.seller_investor_id = $2) AS is_mine
       FROM ps_corpact.listings l
       JOIN ps_origination.security_classes sc ON sc.id = l.class_id
       JOIN ps_origination.assets a ON a.id = sc.asset_id
      WHERE ($1::uuid IS NULL OR l.class_id = $1) AND (l.status IN ('rofr','open','settling') OR l.seller_investor_id = $2 OR l.buyer_investor_id = $2)
      ORDER BY l.created_at DESC`, [classId || null, viewerId || null])
}
