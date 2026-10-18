import { one, many, PropstockError, toBig } from './db.js'

// Double-entry ledger (architecture §7.2). Lines are signed: debit positive, credit negative.
// Every entry must sum to zero (checked here and again by a deferred DB trigger), entries are
// idempotent by key, and investor cash can never go negative (DB CHECK constraint).

export const acct = {
  escrow: () => 'escrow:bank:INR',
  available: (investorId) => `investor:${investorId}:cash:available`,
  held: (investorId) => `investor:${investorId}:cash:held`,
  offering: (offeringId) => `offering:${offeringId}:subscriptions`,
  spvPayable: (classId) => `spv:${classId}:payable`,
  distributionPool: (classId) => `spv:${classId}:distribution_pool`,
  tdsPayable: () => 'tax:tds_payable',
  tradingFees: () => 'fees:trading',
}

// Account type and normal side follow from the id prefix.
function specFor(id) {
  if (id.startsWith('escrow:')) return { type: 'asset', normal: 'debit' }
  if (id.startsWith('fees:')) return { type: 'revenue', normal: 'credit' }
  return { type: 'liability', normal: 'credit' }
}

async function ensureAccounts(db, ids) {
  for (const id of ids) {
    const s = specFor(id)
    await db.query(
      `INSERT INTO ps_ledger.accounts (id, type, normal_side) VALUES ($1,$2,$3) ON CONFLICT (id) DO NOTHING`,
      [id, s.type, s.normal])
  }
}

/**
 * Posts one balanced journal entry. Returns { entryId, duplicate }.
 * lines: [{ account, amount }] with amount as BigInt-compatible (debit +, credit -).
 */
export async function post(db, { kind, refType, refId, memo, idempotencyKey, lines }) {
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
  await ensureAccounts(db, ids)
  const accounts = await many(db,
    'SELECT id, normal_side FROM ps_ledger.accounts WHERE id = ANY($1) ORDER BY id FOR UPDATE', [ids])
  const normal = Object.fromEntries(accounts.map((a) => [a.id, a.normal_side]))

  const entry = await one(db,
    `INSERT INTO ps_ledger.journal_entries (kind, ref_type, ref_id, memo, idempotency_key)
     VALUES ($1,$2,$3,$4,$5) RETURNING id`,
    [kind, refType || null, refId != null ? String(refId) : null, memo || null, idempotencyKey])

  for (const id of ids) {
    const amount = merged.get(id)
    await db.query('INSERT INTO ps_ledger.postings (entry_id, account_id, amount) VALUES ($1,$2,$3)',
      [entry.id, id, amount.toString()])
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

export async function cashOf(db, investorId) {
  return {
    available: await balanceOf(db, acct.available(investorId)),
    held: await balanceOf(db, acct.held(investorId)),
  }
}

// ---------------------------------------------------------------- holds

/** Moves cash from available to held and records the hold. */
export async function hold(db, { investorId, amount, refType, refId, idempotencyKey }) {
  const amt = toBig(amount)
  if (amt <= 0n) throw new PropstockError('hold amount must be positive')
  const h = await one(db,
    `INSERT INTO ps_ledger.holds (investor_id, amount, ref_type, ref_id) VALUES ($1,$2,$3,$4) RETURNING id`,
    [investorId, amt.toString(), refType, String(refId)])
  await post(db, {
    kind: 'hold', refType: 'hold', refId: h.id, idempotencyKey: `${idempotencyKey}:hold`,
    lines: [
      { account: acct.available(investorId), amount: amt },   // debit reduces the liability
      { account: acct.held(investorId), amount: -amt },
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

/** Returns the whole hold to available cash. */
export async function releaseHold(db, holdId, { idempotencyKey, memo } = {}) {
  const h = await lockHold(db, holdId)
  await post(db, {
    kind: 'hold_release', refType: 'hold', refId: holdId, memo, idempotencyKey: idempotencyKey || `hold:${holdId}:release`,
    lines: [
      { account: acct.held(h.investor_id), amount: toBig(h.amount) },
      { account: acct.available(h.investor_id), amount: -toBig(h.amount) },
    ],
  })
  await db.query(`UPDATE ps_ledger.holds SET status = 'released', closed_at = now() WHERE id = $1`, [holdId])
}

/**
 * Settles part or all of a hold to the given credit accounts; any remainder goes back to
 * the investor's available cash in the same entry.
 * credits: [{ account, amount }] with positive amounts.
 */
export async function settleHold(db, holdId, { credits, kind, refType, refId, idempotencyKey, memo }) {
  const h = await lockHold(db, holdId)
  const total = toBig(h.amount)
  const used = credits.reduce((s, c) => s + toBig(c.amount), 0n)
  if (used > total) throw new PropstockError('settlement exceeds hold', 500, 'ledger_misuse')
  const lines = [{ account: acct.held(h.investor_id), amount: total }]
  for (const c of credits) lines.push({ account: c.account, amount: -toBig(c.amount) })
  if (total - used > 0n) lines.push({ account: acct.available(h.investor_id), amount: -(total - used) })
  await post(db, { kind, refType, refId, memo, idempotencyKey, lines })
  await db.query(`UPDATE ps_ledger.holds SET status = 'settled', closed_at = now() WHERE id = $1`, [holdId])
}

/** Trial balance: Σ debits − Σ credits over all postings must be zero. */
export async function trialBalance(db) {
  const r = await one(db, 'SELECT COALESCE(SUM(amount),0) AS s, COUNT(*) AS n FROM ps_ledger.postings')
  const liabilities = await one(db,
    `SELECT COALESCE(SUM(balance),0) AS s FROM ps_ledger.accounts WHERE type IN ('liability','revenue','equity')`)
  const assets = await one(db, `SELECT COALESCE(SUM(balance),0) AS s FROM ps_ledger.accounts WHERE type IN ('asset','expense')`)
  return {
    postingsSum: toBig(r.s), postings: Number(r.n),
    assets: toBig(assets.s), liabilitiesAndRevenue: toBig(liabilities.s),
    balanced: toBig(r.s) === 0n && toBig(assets.s) === toBig(liabilities.s),
  }
}
