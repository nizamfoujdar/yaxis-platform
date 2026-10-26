import { one, many, PropstockError, toBig } from './db.js'

// Double-entry ledger (architecture §7.2). Lines are signed: debit positive, credit negative.
// Every entry must sum to zero (checked here and again by a deferred DB trigger), entries are
// idempotent by key, and investor cash can never go negative (DB CHECK constraint).

// Rupee accounts keep their original ids; other currencies add a suffix, so Rail C books are
// unchanged and a USD (Rail B) balance can never be mistaken for an INR one.
const sfx = (ccy) => (ccy && ccy !== 'INR' ? `:${ccy}` : '')

export const acct = {
  escrow: (ccy = 'INR') => `escrow:bank:${ccy}`,
  available: (investorId, ccy) => `investor:${investorId}:cash:available${sfx(ccy)}`,
  held: (investorId, ccy) => `investor:${investorId}:cash:held${sfx(ccy)}`,
  offering: (offeringId) => `offering:${offeringId}:subscriptions`,
  spvPayable: (classId) => `spv:${classId}:payable`,
  distributionPool: (classId) => `spv:${classId}:distribution_pool`,
  tdsPayable: (ccy) => `tax:tds_payable${sfx(ccy)}`,
  tradingFees: (ccy) => `fees:trading${sfx(ccy)}`,
}

// Account type and normal side follow from the id prefix.
function specFor(id) {
  if (id.startsWith('escrow:')) return { type: 'asset', normal: 'debit' }
  if (id.startsWith('fees:')) return { type: 'revenue', normal: 'credit' }
  return { type: 'liability', normal: 'credit' }
}

async function ensureAccounts(db, ids, ccy) {
  for (const id of ids) {
    const s = specFor(id)
    await db.query(
      `INSERT INTO ps_ledger.accounts (id, type, normal_side, ccy) VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING`,
      [id, s.type, s.normal, ccy])
  }
}

/**
 * Posts one balanced journal entry. Returns { entryId, duplicate }.
 * lines: [{ account, amount }] with amount as BigInt-compatible (debit +, credit -).
 * An entry is in one currency; every account it touches must be in that currency.
 */
export async function post(db, { kind, refType, refId, memo, idempotencyKey, lines, ccy = 'INR' }) {
  if (!idempotencyKey) throw new PropstockError('idempotencyKey is required', 500, 'ledger_misuse')
  const existing = await one(db, 'SELECT id FROM ps_ledger.journal_entries WHERE idempotency_key = $1', [idempotencyKey])
  if (existing) return { entryId: existing.id, duplicate: true }

  const merged = new Map()
  for (const l of lines) {
    const a = toBig(l.amount)
    if (a === 0n) continue
    merged.set(l.account, (merged.get(l.account) || 0n) + a)
  }
  for (const [k, v] of merged) if (v === 0n) merged.delete(k)
  const sum = [...merged.values()].reduce((s, v) => s + v, 0n)
  if (merged.size < 2 || sum !== 0n) {
    throw new PropstockError(`unbalanced journal entry (${kind}): sum ${sum}`, 500, 'ledger_unbalanced')
  }

  const ids = [...merged.keys()].sort() // fixed lock order avoids deadlocks
  await ensureAccounts(db, ids, ccy)
  const accounts = await many(db,
    'SELECT id, normal_side, ccy FROM ps_ledger.accounts WHERE id = ANY($1) ORDER BY id FOR UPDATE', [ids])
  const wrongCcy = accounts.find((a) => a.ccy !== ccy)
  if (wrongCcy) throw new PropstockError(`account ${wrongCcy.id} is in ${wrongCcy.ccy}, entry is in ${ccy}`, 500, 'ledger_ccy_mismatch')
  const normal = Object.fromEntries(accounts.map((a) => [a.id, a.normal_side]))

  const entry = await one(db,
    `INSERT INTO ps_ledger.journal_entries (kind, ref_type, ref_id, memo, idempotency_key)
     VALUES ($1,$2,$3,$4,$5) RETURNING id`,
    [kind, refType || null, refId != null ? String(refId) : null, memo || null, idempotencyKey])

  for (const id of ids) {
    const amount = merged.get(id)
    await db.query('INSERT INTO ps_ledger.postings (entry_id, account_id, amount, ccy) VALUES ($1,$2,$3,$4)',
      [entry.id, id, amount.toString(), ccy])
    const delta = normal[id] === 'debit' ? amount : -amount
    try {
      await db.query('UPDATE ps_ledger.accounts SET balance = balance + $1 WHERE id = $2', [delta.toString(), id])
    } catch (e) {
      if (e.constraint === 'balance_non_negative') {
        throw new PropstockError('Insufficient funds', 409, 'insufficient_funds', { account: id })
      }
      throw e
    }
  }
  return { entryId: entry.id, duplicate: false }
}

export async function balanceOf(db, accountId) {
  const r = await one(db, 'SELECT balance FROM ps_ledger.accounts WHERE id = $1', [accountId])
  return r ? toBig(r.balance) : 0n
}

export async function cashOf(db, investorId, ccy = 'INR') {
  return {
    available: await balanceOf(db, acct.available(investorId, ccy)),
    held: await balanceOf(db, acct.held(investorId, ccy)),
  }
}

// ---------------------------------------------------------------- holds

/** Moves cash from available to held and records the hold. */
export async function hold(db, { investorId, amount, ccy = 'INR', refType, refId, idempotencyKey }) {
  const amt = toBig(amount)
  if (amt <= 0n) throw new PropstockError('hold amount must be positive')
  const h = await one(db,
    `INSERT INTO ps_ledger.holds (investor_id, amount, ccy, ref_type, ref_id) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
    [investorId, amt.toString(), ccy, refType, String(refId)])
  await post(db, {
    kind: 'hold', refType: 'hold', refId: h.id, idempotencyKey: `${idempotencyKey}:hold`, ccy,
    lines: [
      { account: acct.available(investorId, ccy), amount: amt },   // debit reduces the liability
      { account: acct.held(investorId, ccy), amount: -amt },
    ],
  })
  return h.id
}

async function lockHold(db, holdId) {
  const h = await one(db, 'SELECT * FROM ps_ledger.holds WHERE id = $1 FOR UPDATE', [holdId])
  if (!h) throw new PropstockError('hold not found', 404, 'not_found')
  if (h.status !== 'active') throw new PropstockError(`hold is ${h.status}`, 409, 'hold_closed')
  return h
}

const remainingOf = (h) => toBig(h.amount) - toBig(h.settled_amount || 0)

/** Returns whatever is left of the hold to available cash and closes it. */
export async function releaseHold(db, holdId, { idempotencyKey, memo } = {}) {
  const h = await lockHold(db, holdId)
  const left = remainingOf(h)
  if (left > 0n) {
    await post(db, {
      kind: 'hold_release', refType: 'hold', refId: holdId, memo, ccy: h.ccy,
      idempotencyKey: idempotencyKey || `hold:${holdId}:release`,
      lines: [
        { account: acct.held(h.investor_id, h.ccy), amount: left },
        { account: acct.available(h.investor_id, h.ccy), amount: -left },
      ],
    })
  }
  const status = toBig(h.settled_amount || 0) > 0n ? 'settled' : 'released'
  await db.query(`UPDATE ps_ledger.holds SET status = $1, closed_at = now() WHERE id = $2`, [status, holdId])
}

/**
 * Settles part or all of a hold to the given credit accounts; any remainder goes back to
 * the investor's available cash in the same entry.
 * credits: [{ account, amount }] with positive amounts.
 */
export async function settleHold(db, holdId, { credits, kind, refType, refId, idempotencyKey, memo }) {
  const h = await lockHold(db, holdId)
  const total = remainingOf(h)
  const used = credits.reduce((s, c) => s + toBig(c.amount), 0n)
  if (used > total) throw new PropstockError('settlement exceeds hold', 500, 'ledger_misuse')
  const lines = [{ account: acct.held(h.investor_id, h.ccy), amount: total }]
  for (const c of credits) lines.push({ account: c.account, amount: -toBig(c.amount) })
  if (total - used > 0n) lines.push({ account: acct.available(h.investor_id, h.ccy), amount: -(total - used) })
  await post(db, { kind, refType, refId, memo, idempotencyKey, lines, ccy: h.ccy })
  await db.query(
    `UPDATE ps_ledger.holds SET status = 'settled', settled_amount = settled_amount + $1, closed_at = now() WHERE id = $2`,
    [used.toString(), holdId])
}

/**
 * Settles part of a hold and keeps it open for later fills; close it with releaseHold.
 * Idempotent by key: a repeated call posts nothing and does not count the amount twice.
 */
export async function settleHoldPart(db, holdId, { credits, kind, refType, refId, idempotencyKey, memo }) {
  const h = await lockHold(db, holdId)
  const used = credits.reduce((s, c) => s + toBig(c.amount), 0n)
  if (used <= 0n || used > remainingOf(h)) throw new PropstockError('partial settlement exceeds hold', 500, 'ledger_misuse')
  const lines = [{ account: acct.held(h.investor_id, h.ccy), amount: used }]
  for (const c of credits) lines.push({ account: c.account, amount: -toBig(c.amount) })
  const r = await post(db, { kind, refType, refId, memo, idempotencyKey, lines, ccy: h.ccy })
  if (!r.duplicate) {
    await db.query('UPDATE ps_ledger.holds SET settled_amount = settled_amount + $1 WHERE id = $2', [used.toString(), holdId])
  }
  return r
}

/** Trial balance per currency: postings sum to zero and assets equal liabilities + revenue. */
export async function trialBalance(db) {
  const rows = await many(db,
    `SELECT ccy,
            COALESCE(SUM(balance) FILTER (WHERE type IN ('asset','expense')),0) AS assets,
            COALESCE(SUM(balance) FILTER (WHERE type IN ('liability','revenue','equity')),0) AS liabilities
       FROM ps_ledger.accounts GROUP BY ccy ORDER BY ccy`)
  const posted = await many(db, 'SELECT ccy, COALESCE(SUM(amount),0) AS s, COUNT(*) AS n FROM ps_ledger.postings GROUP BY ccy')
  const byCcy = {}
  for (const r of rows) byCcy[r.ccy] = { assets: toBig(r.assets), liabilitiesAndRevenue: toBig(r.liabilities), postingsSum: 0n, postings: 0 }
  for (const p of posted) {
    byCcy[p.ccy] ||= { assets: 0n, liabilitiesAndRevenue: 0n }
    Object.assign(byCcy[p.ccy], { postingsSum: toBig(p.s), postings: Number(p.n) })
  }
  for (const v of Object.values(byCcy)) v.balanced = v.postingsSum === 0n && v.assets === v.liabilitiesAndRevenue
  const inr = byCcy.INR || { assets: 0n, liabilitiesAndRevenue: 0n, postingsSum: 0n, postings: 0 }
  return {
    postingsSum: inr.postingsSum, postings: Object.values(byCcy).reduce((s, v) => s + v.postings, 0),
    assets: inr.assets, liabilitiesAndRevenue: inr.liabilitiesAndRevenue, byCcy,
    balanced: Object.values(byCcy).every((v) => v.balanced),
  }
}
