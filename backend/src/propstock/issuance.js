import { withTx, one, many, PropstockError, toBig } from './db.js'
import { hold, releaseHold, settleHold, acct, post } from './ledger.js'
import { enforce, recordDenial } from './compliance.js'
import { append } from './evidence.js'
import { chain, sendOnce, indexClass } from './chain.js'
import { walletOf } from './identity.js'
import { fundingSourceOf } from './treasury.js'
import { pool } from '../db/pool.js'

// Primary issuance (methodology Phase 5): offering → subscriptions (cash held) → close →
// allocate → mint with lock-ups → lots. Closing is a resumable saga: if a mint fails, calling
// close again continues where it stopped, because every chain call is idempotent by reference.

export async function createOffering(classId, { unitsOffered, minUnits = 1, maxUnitsPerInvestor, allocationRule = 'pro_rata', closesAt, actor }) {
  return withTx(async (db) => {
    const cls = await one(db, 'SELECT * FROM ps_origination.security_classes WHERE id = $1', [classId])
    if (!cls) throw new PropstockError('Class not found', 404, 'not_found')
    const offered = toBig(unitsOffered)
    const minted = await one(db,
      `SELECT COALESCE(SUM(o.units_offered),0) AS s FROM ps_origination.offerings o WHERE o.class_id = $1 AND o.status <> 'cancelled'`, [classId])
    if (offered <= 0n || offered + toBig(minted.s) > toBig(cls.total_units)) {
      throw new PropstockError(`Units offered must be between 1 and the ${toBig(cls.total_units) - toBig(minted.s)} units not yet offered`)
    }
    const maxPer = toBig(maxUnitsPerInvestor || cls.max_units_per_holder)
    const o = await one(db,
      `INSERT INTO ps_origination.offerings (class_id, units_offered, unit_price_minor, min_units, max_units_per_investor, allocation_rule, closes_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [classId, offered.toString(), cls.unit_price_minor, toBig(minUnits).toString(), maxPer.toString(), allocationRule, closesAt || null])
    await append(db, { actor, action: 'offering.created', subject: `offering:${o.id}`, payload: { classId, unitsOffered: offered, allocationRule } })
    return o
  })
}

export async function openOffering(offeringId, { actor }) {
  return withTx(async (db) => {
    const o = await one(db,
      `SELECT o.*, a.gate_level, sc.status AS class_status FROM ps_origination.offerings o
         JOIN ps_origination.security_classes sc ON sc.id = o.class_id
         JOIN ps_origination.assets a ON a.id = sc.asset_id WHERE o.id = $1 FOR UPDATE OF o`, [offeringId])
    if (!o) throw new PropstockError('Offering not found', 404, 'not_found')
    if (o.status !== 'draft') throw new PropstockError(`Offering is ${o.status}`, 409, 'bad_state')
    if (o.class_status !== 'deployed' || o.gate_level < 4) throw new PropstockError('Go-live (gate 4) must be approved first', 409, 'gate_order')
    await append(db, { actor, action: 'offering.opened', subject: `offering:${offeringId}` })
    return one(db, `UPDATE ps_origination.offerings SET status = 'open', opens_at = now() WHERE id = $1 RETURNING *`, [offeringId])
  })
}

/** Current holder count and this investor's position, from the chain projection. */
export async function holderFacts(db, classId, investorId) {
  const holders = await one(db,
    `SELECT COUNT(DISTINCT w.investor_id) AS n FROM ps_registry.holdings_projection h
       JOIN ps_identity.wallets w ON lower(w.address) = h.wallet WHERE h.class_id = $1 AND h.balance > 0`, [classId])
  const mine = await one(db,
    `SELECT COALESCE(SUM(h.balance),0) AS units FROM ps_registry.holdings_projection h
       JOIN ps_identity.wallets w ON lower(w.address) = h.wallet WHERE h.class_id = $1 AND w.investor_id = $2`, [classId, investorId])
  return { holderCount: Number(holders.n), currentUnits: toBig(mine.units), isExistingHolder: toBig(mine.units) > 0n }
}

export async function subscribe({ investorId, offeringId, units, idempotencyKey }) {
  if (!idempotencyKey) throw new PropstockError('Idempotency-Key header is required')
  const qty = toBig(units)
  try {
    return await withTx(async (db) => {
      const dup = await one(db, 'SELECT * FROM ps_origination.subscriptions WHERE idempotency_key = $1', [idempotencyKey])
      if (dup) return { subscription: dup, duplicate: true }
      const offering = await one(db, 'SELECT * FROM ps_origination.offerings WHERE id = $1 FOR UPDATE', [offeringId])
      if (!offering) throw new PropstockError('Offering not found', 404, 'not_found')
      const cls = await one(db, 'SELECT * FROM ps_origination.security_classes WHERE id = $1', [offering.class_id])
      const investor = await one(db, 'SELECT * FROM ps_identity.investors WHERE id = $1', [investorId])
      const facts = await holderFacts(db, cls.id, investorId)
      const pending = await one(db,
        `SELECT COALESCE(SUM(units_requested),0) AS mine,
                (SELECT COUNT(DISTINCT investor_id) FROM ps_origination.subscriptions
                  WHERE offering_id = $1 AND status = 'pending' AND investor_id <> $2) AS others
           FROM ps_origination.subscriptions WHERE offering_id = $1 AND investor_id = $2 AND status = 'pending'`,
        [offeringId, investorId])
      // Pending subscribers count toward the holder cap, so the offering cannot oversubscribe it.
      const ctx = {
        investor, cls, offering, units: qty, alreadyRequested: toBig(pending.mine),
        holderCount: facts.holderCount + Number(pending.others),
        currentUnits: facts.currentUnits + toBig(pending.mine),
        isExistingHolder: facts.isExistingHolder || toBig(pending.mine) > 0n,
      }
      await enforce(db, 'subscribe', `investor:${investorId}`, ctx, cls.pack_id)
      const amount = qty * toBig(offering.unit_price_minor)
      const sub = await one(db,
        `INSERT INTO ps_origination.subscriptions (offering_id, investor_id, units_requested, amount_minor, idempotency_key)
         VALUES ($1,$2,$3,$4,$5) RETURNING *`, [offeringId, investorId, qty.toString(), amount.toString(), idempotencyKey])
      const holdId = await hold(db, { investorId, amount, ccy: cls.ccy, refType: 'subscription', refId: sub.id, idempotencyKey: `sub:${sub.id}` })
      await db.query('UPDATE ps_origination.subscriptions SET hold_id = $1 WHERE id = $2', [holdId, sub.id])
      await append(db, { actor: `investor:${investorId}`, action: 'subscription.received', subject: `offering:${offeringId}`,
        payload: { subscription: sub.id, units: qty, amount } })
      return { subscription: { ...sub, hold_id: holdId }, duplicate: false }
    })
  } catch (e) {
    await recordDenial(pool, 'subscribe', `investor:${investorId}`, e, await packOfOffering(offeringId))
    throw e
  }
}

async function packOfOffering(offeringId) {
  const r = await one(pool,
    `SELECT sc.pack_id FROM ps_origination.offerings o JOIN ps_origination.security_classes sc ON sc.id = o.class_id WHERE o.id = $1`,
    [offeringId]).catch(() => null)
  return r?.pack_id || 'india-rail-c'
}

/** Splits units across subscriptions. Pro-rata rounds down, then hands leftovers out first-come. */
export function allocate(subs, unitsOffered, rule) {
  const offered = toBig(unitsOffered)
  const total = subs.reduce((s, x) => s + toBig(x.units_requested), 0n)
  const out = new Map(subs.map((s) => [s.id, 0n]))
  if (total <= offered) {
    for (const s of subs) out.set(s.id, toBig(s.units_requested))
    return out
  }
  let left = offered
  if (rule === 'pro_rata') {
    for (const s of subs) {
      const a = (toBig(s.units_requested) * offered) / total
      out.set(s.id, a)
      left -= a
    }
  }
  for (const s of subs) { // fcfs, or pro-rata remainder
    if (left === 0n) break
    const room = toBig(s.units_requested) - out.get(s.id)
    const add = room < left ? room : left
    out.set(s.id, out.get(s.id) + add)
    left -= add
  }
  return out
}

export async function closeOffering(offeringId, { actor }) {
  // Step 1: allocate and move cash (one transaction). Skipped on resume.
  const o = await withTx(async (db) => {
    const offering = await one(db, 'SELECT * FROM ps_origination.offerings WHERE id = $1 FOR UPDATE', [offeringId])
    if (!offering) throw new PropstockError('Offering not found', 404, 'not_found')
    if (offering.status === 'closed') return offering // resume minting
    if (offering.status !== 'open') throw new PropstockError(`Offering is ${offering.status}`, 409, 'bad_state')
    const subs = await many(db,
      `SELECT * FROM ps_origination.subscriptions WHERE offering_id = $1 AND status = 'pending' ORDER BY created_at, id FOR UPDATE`, [offeringId])
    const alloc = allocate(subs, offering.units_offered, offering.allocation_rule)
    for (const s of subs) {
      const units = alloc.get(s.id)
      const amount = units * toBig(offering.unit_price_minor)
      if (units === 0n) {
        await releaseHold(db, s.hold_id, { idempotencyKey: `sub:${s.id}:refund`, memo: 'Not allocated' })
        await db.query(`UPDATE ps_origination.subscriptions SET status = 'refunded' WHERE id = $1`, [s.id])
      } else {
        await settleHold(db, s.hold_id, {
          kind: 'allocation', refType: 'subscription', refId: s.id, idempotencyKey: `sub:${s.id}:allocate`,
          memo: `Allotment of ${units} units`, credits: [{ account: acct.spvPayable(offering.class_id), amount }],
        })
        await db.query(`UPDATE ps_origination.subscriptions SET status = 'allocated', units_allocated = $1 WHERE id = $2`, [units.toString(), s.id])
      }
    }
    await append(db, { actor, action: 'offering.allocated', subject: `offering:${offeringId}`,
      payload: { rule: offering.allocation_rule, allocations: Object.fromEntries([...alloc].map(([k, v]) => [k, v.toString()])) } })
    return one(db, `UPDATE ps_origination.offerings SET status = 'closed', closed_at = now() WHERE id = $1 RETURNING *`, [offeringId])
  })

  // Step 2: mint and lock each allocation on-chain (idempotent per subscription).
  const cls = await one(pool, 'SELECT * FROM ps_origination.security_classes WHERE id = $1', [o.class_id])
  const subs = await many(pool,
    `SELECT s.*, i.fema_status FROM ps_origination.subscriptions s JOIN ps_identity.investors i ON i.id = s.investor_id
      WHERE s.offering_id = $1 AND s.status = 'allocated' ORDER BY s.created_at, s.id`, [offeringId])
  const c = chain()
  const token = c.token(cls.token_address)
  const lockUp = c.lockUp(cls.modules.lockUp)
  const lockUntil = Math.floor(Date.now() / 1000) + Number(cls.lockup_days) * 86400
  for (const s of subs) {
    const wallet = await walletOf(pool, s.investor_id)
    if (!wallet?.onchain_registered) throw new PropstockError(`Investor ${s.investor_id} has no registered wallet`, 409, 'no_wallet')
    await sendOnce(`mint:${s.id}`, 'token.mint', cls.token_address, () => token.mint(wallet.address, s.units_allocated))
    if (Number(cls.lockup_days) > 0) {
      await sendOnce(`lock:${s.id}`, 'lockup.add', cls.modules.lockUp, () => lockUp.addLock(wallet.address, s.units_allocated, lockUntil))
    }
  }

  // Step 3: record lots, mark allotted, refresh the projection.
  return withTx(async (db) => {
    for (const s of subs) {
      const exists = await one(db, `SELECT 1 FROM ps_registry.lots WHERE source_type = 'allocation' AND source_ref = $1`, [s.id])
      if (exists) continue
      const wallet = await walletOf(db, s.investor_id)
      await db.query(
        `INSERT INTO ps_registry.lots (investor_id, class_id, wallet, qty, original_qty, cost_minor, funding_source, lockup_until, source_type, source_ref)
         VALUES ($1,$2,$3,$4,$4,$5,$6, now() + make_interval(days => $7), 'allocation', $8)`,
        [s.investor_id, cls.id, wallet.address.toLowerCase(), s.units_allocated, toBig(s.units_allocated) * toBig(o.unit_price_minor),
          await fundingSourceOf(db, s.investor_id, cls.ccy), Number(cls.lockup_days), s.id])
    }
    await indexClass(db, cls)
    await append(db, { actor, action: 'offering.minted', subject: `offering:${offeringId}`, payload: { subscriptions: subs.length } })
    await db.query(
      `INSERT INTO ps_origination.gates (asset_id, gate, approved_by, note)
       VALUES ($1, 5, $2, 'Allotment approved at offering close') ON CONFLICT (asset_id, gate) DO NOTHING`, [cls.asset_id, actor])
    await db.query('UPDATE ps_origination.assets SET gate_level = GREATEST(gate_level, 5) WHERE id = $1', [cls.asset_id])
    return one(db, `UPDATE ps_origination.offerings SET status = 'allocated' WHERE id = $1 RETURNING *`, [offeringId])
  })
}

/** Pays allotment money out of escrow to the SPV's own bank account. */
export async function releaseToSpv(classId, { amountMinor, actor, bankRef }) {
  const amount = toBig(amountMinor)
  if (amount <= 0n) throw new PropstockError('Amount must be positive')
  return withTx(async (db) => {
    const cls = await one(db, 'SELECT ccy FROM ps_origination.security_classes WHERE id = $1', [classId])
    if (!cls) throw new PropstockError('Class not found', 404, 'not_found')
    await post(db, {
      kind: 'spv_release', refType: 'class', refId: classId, idempotencyKey: `spv-release:${bankRef}`, ccy: cls.ccy,
      lines: [{ account: acct.spvPayable(classId), amount }, { account: acct.escrow(cls.ccy), amount: -amount }],
    })
    await append(db, { actor, action: 'treasury.spv_release', subject: `class:${classId}`, payload: { amount, bankRef } })
    return { ok: true }
  })
}

export async function listOfferings(db, { status } = {}) {
  return many(db,
    `SELECT o.*, sc.symbol, sc.name AS class_name, sc.ccy, sc.trading_mode, sc.token_address, sc.lockup_days, sc.document_hash, sc.total_units,
            a.name AS asset_name, a.city, a.asset_stage, a.spv_name, p.expected_yield, p.hero_image, p.micro_market,
            (SELECT COALESCE(SUM(units_requested),0) FROM ps_origination.subscriptions s WHERE s.offering_id = o.id AND s.status <> 'cancelled') AS units_requested,
            (SELECT COUNT(DISTINCT investor_id) FROM ps_origination.subscriptions s WHERE s.offering_id = o.id AND s.status <> 'cancelled') AS subscribers
       FROM ps_origination.offerings o
       JOIN ps_origination.security_classes sc ON sc.id = o.class_id
       JOIN ps_origination.assets a ON a.id = sc.asset_id
       LEFT JOIN projects p ON p.id = a.project_id
      WHERE ($1::text IS NULL OR o.status = $1)
      ORDER BY o.created_at DESC`, [status || null])
}
