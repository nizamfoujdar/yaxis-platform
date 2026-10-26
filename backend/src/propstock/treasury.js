import { randomUUID } from 'node:crypto'
import { withTx, one, PropstockError, toBig } from './db.js'
import { post, acct } from './ledger.js'
import { packForCcy, enforce } from './compliance.js'
import { append } from './evidence.js'
import { requireSandbox } from './sandbox.js'

// Treasury: investor pay-ins and withdrawals through the escrow bank (architecture §7.1).
// In this pilot the bank is simulated: ops records a deposit with the bank's reference, as
// the virtual-account webhook would in production. Rupees settle through the onshore escrow
// (Rail C); US dollars through the IFSC Banking Unit escrow (Rail B). Each currency has its
// own escrow and investor cash accounts.

const CCYS = ['INR', 'USD']
function checkCcy(ccy) {
  if (!CCYS.includes(ccy)) throw new PropstockError(`Currency must be one of ${CCYS.join(', ')}`)
  return ccy
}

export async function recordDeposit({ investorId, amountMinor, fundingSource, bankRef, actor, ccy = 'INR' }) {
  requireSandbox('Escrow bank')
  const amount = toBig(amountMinor)
  if (amount <= 0n) throw new PropstockError('Deposit amount must be positive')
  if (!bankRef?.trim()) throw new PropstockError('Bank reference is required')
  checkCcy(ccy)
  return withTx(async (db) => {
    const inv = await one(db, 'SELECT * FROM ps_identity.investors WHERE id = $1', [investorId])
    if (!inv) throw new PropstockError('Investor not found', 404, 'not_found')
    const allowed = packForCcy(ccy).fundingSourceByFema[inv.fema_status] || []
    if (!allowed.includes(fundingSource)) {
      throw new PropstockError(`Funding source ${fundingSource} is not allowed for ${inv.fema_status} investors in ${ccy} (allowed: ${allowed.join(', ') || 'none'})`)
    }
    const prior = await one(db, 'SELECT * FROM ps_ledger.bank_movements WHERE bank_ref = $1', [bankRef])
    if (prior) {
      if (prior.investor_id !== investorId || toBig(prior.amount) !== amount || prior.ccy !== ccy) {
        throw new PropstockError('This bank reference was already used for a different deposit', 409, 'bank_ref_conflict')
      }
      return { movement: prior, duplicate: true }
    }
    const { entryId } = await post(db, {
      kind: 'deposit', refType: 'bank', refId: bankRef, idempotencyKey: `deposit:${bankRef}`, ccy,
      memo: `Pay-in via ${fundingSource.toUpperCase()}`,
      lines: [{ account: acct.escrow(ccy), amount }, { account: acct.available(investorId, ccy), amount: -amount }],
    })
    const movement = await one(db,
      `INSERT INTO ps_ledger.bank_movements (investor_id, direction, amount, ccy, funding_source, bank_ref, provider, entry_id)
       VALUES ($1,'in',$2,$3,$4,$5,'simulated',$6) RETURNING *`,
      [investorId, amount.toString(), ccy, fundingSource, bankRef, entryId])
    await append(db, { actor, action: 'treasury.deposit', subject: `investor:${investorId}`,
      payload: { amount, ccy, fundingSource, bankRef } })
    return { movement, duplicate: false }
  })
}

export async function withdraw({ investorId, amountMinor, actor, ccy = 'INR' }) {
  requireSandbox('Escrow bank')
  const amount = toBig(amountMinor)
  if (amount <= 0n) throw new PropstockError('Withdrawal amount must be positive')
  checkCcy(ccy)
  return withTx(async (db) => {
    const inv = await one(db, 'SELECT * FROM ps_identity.investors WHERE id = $1', [investorId])
    await enforce(db, 'withdraw', `investor:${investorId}`, { investor: inv })
    const src = await fundingSourceOf(db, investorId, ccy)
    const bankRef = `WD-${randomUUID()}`
    const { entryId } = await post(db, {
      kind: 'withdrawal', refType: 'bank', refId: bankRef, idempotencyKey: `withdraw:${bankRef}`, ccy,
      lines: [{ account: acct.available(investorId, ccy), amount }, { account: acct.escrow(ccy), amount: -amount }],
    })
    const movement = await one(db,
      `INSERT INTO ps_ledger.bank_movements (investor_id, direction, amount, ccy, funding_source, bank_ref, provider, entry_id)
       VALUES ($1,'out',$2,$3,$4,$5,'simulated',$6) RETURNING *`,
      [investorId, amount.toString(), ccy, src, bankRef, entryId])
    await append(db, { actor, action: 'treasury.withdrawal', subject: `investor:${investorId}`, payload: { amount, ccy, bankRef } })
    return movement
  })
}

/**
 * Funding source used to tag new lots (FEMA repatriability). Pilot simplification: the source
 * of the investor's most recent deposit in that currency. Production tracks it per rupee
 * (or dollar) through sub-accounts.
 */
export async function fundingSourceOf(db, investorId, ccy = 'INR') {
  const r = await one(db,
    `SELECT funding_source FROM ps_ledger.bank_movements WHERE investor_id = $1 AND direction = 'in' AND ccy = $2
      ORDER BY created_at DESC LIMIT 1`, [investorId, ccy])
  if (r) return r.funding_source
  if (ccy !== 'INR') return 'foreign_remit'
  const inv = await one(db, 'SELECT fema_status FROM ps_identity.investors WHERE id = $1', [investorId])
  return inv?.fema_status === 'resident' ? 'resident' : 'nre'
}
