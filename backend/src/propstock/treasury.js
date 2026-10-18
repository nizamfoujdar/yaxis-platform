import { randomUUID } from 'node:crypto'
import { withTx, one, PropstockError, toBig } from './db.js'
import { post, acct } from './ledger.js'
import { loadPack, enforce } from './compliance.js'
import { append } from './evidence.js'
import { requireSandbox } from './sandbox.js'

// Treasury: investor pay-ins and withdrawals through the escrow bank (architecture §7.1).
// In this pilot the bank is simulated: ops records a deposit with the bank's reference, as
// the virtual-account webhook would in production.

export async function recordDeposit({ investorId, amountMinor, fundingSource, bankRef, actor }) {
  requireSandbox('Escrow bank')
  const amount = toBig(amountMinor)
  if (amount <= 0n) throw new PropstockError('Deposit amount must be positive')
  if (!bankRef?.trim()) throw new PropstockError('Bank reference is required')
  return withTx(async (db) => {
    const inv = await one(db, 'SELECT * FROM ps_identity.investors WHERE id = $1', [investorId])
    if (!inv) throw new PropstockError('Investor not found', 404, 'not_found')
    const allowed = loadPack().fundingSourceByFema[inv.fema_status] || []
    if (!allowed.includes(fundingSource)) {
      throw new PropstockError(`Funding source ${fundingSource} is not allowed for ${inv.fema_status} investors (allowed: ${allowed.join(', ')})`)
    }
    const prior = await one(db, 'SELECT * FROM ps_ledger.bank_movements WHERE bank_ref = $1', [bankRef])
    if (prior) {
      if (prior.investor_id !== investorId || toBig(prior.amount) !== amount) {
        throw new PropstockError('This bank reference was already used for a different deposit', 409, 'bank_ref_conflict')
      }
      return { movement: prior, duplicate: true }
    }
    const { entryId } = await post(db, {
      kind: 'deposit', refType: 'bank', refId: bankRef, idempotencyKey: `deposit:${bankRef}`,
      memo: `Pay-in via ${fundingSource.toUpperCase()}`,
      lines: [{ account: acct.escrow(), amount }, { account: acct.available(investorId), amount: -amount }],
    })
    const movement = await one(db,
      `INSERT INTO ps_ledger.bank_movements (investor_id, direction, amount, funding_source, bank_ref, provider, entry_id)
       VALUES ($1,'in',$2,$3,$4,'simulated',$5) RETURNING *`,
      [investorId, amount.toString(), fundingSource, bankRef, entryId])
    await append(db, { actor, action: 'treasury.deposit', subject: `investor:${investorId}`,
      payload: { amount, fundingSource, bankRef } })
    return { movement, duplicate: false }
  })
}

export async function withdraw({ investorId, amountMinor, actor }) {
  requireSandbox('Escrow bank')
  const amount = toBig(amountMinor)
  if (amount <= 0n) throw new PropstockError('Withdrawal amount must be positive')
  return withTx(async (db) => {
    const inv = await one(db, 'SELECT * FROM ps_identity.investors WHERE id = $1', [investorId])
    await enforce(db, 'withdraw', `investor:${investorId}`, { investor: inv })
    const src = await fundingSourceOf(db, investorId)
    const bankRef = `WD-${randomUUID()}`
    const { entryId } = await post(db, {
      kind: 'withdrawal', refType: 'bank', refId: bankRef, idempotencyKey: `withdraw:${bankRef}`,
      lines: [{ account: acct.available(investorId), amount }, { account: acct.escrow(), amount: -amount }],
    })
    const movement = await one(db,
      `INSERT INTO ps_ledger.bank_movements (investor_id, direction, amount, funding_source, bank_ref, provider, entry_id)
       VALUES ($1,'out',$2,$3,$4,'simulated',$5) RETURNING *`,
      [investorId, amount.toString(), src, bankRef, entryId])
    await append(db, { actor, action: 'treasury.withdrawal', subject: `investor:${investorId}`, payload: { amount, bankRef } })
    return movement
  })
}

/**
 * Funding source used to tag new lots (FEMA repatriability). Pilot simplification: the source
 * of the investor's most recent deposit. Production tracks it per rupee through sub-accounts.
 */
export async function fundingSourceOf(db, investorId) {
  const r = await one(db,
    `SELECT funding_source FROM ps_ledger.bank_movements WHERE investor_id = $1 AND direction = 'in'
      ORDER BY created_at DESC LIMIT 1`, [investorId])
  if (r) return r.funding_source
  const inv = await one(db, 'SELECT fema_status FROM ps_identity.investors WHERE id = $1', [investorId])
  return inv?.fema_status === 'resident' ? 'resident' : 'nre'
}
