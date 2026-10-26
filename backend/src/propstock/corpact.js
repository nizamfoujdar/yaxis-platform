import { withTx, one, many, PropstockError, toBig } from './db.js'
import { post, acct } from './ledger.js'
import { loadPack } from './compliance.js'
import { append } from './evidence.js'
import { indexClass, reconcileClass } from './chain.js'
import { requireSandbox } from './sandbox.js'
import { pool } from '../db/pool.js'

// Corporate actions: rent distributions with a record-date snapshot and TDS by residency
// (methodology Phase 6). The snapshot comes from the chain projection, refreshed and
// reconciled immediately before entitlements are calculated.

/** Splits a gross amount pro-rata by units, rounding down; returns rows plus the undistributed dust. */
export function computeEntitlements(holders, grossMinor, tdsBpsByFema) {
  const gross = toBig(grossMinor)
  const totalUnits = holders.reduce((s, h) => s + toBig(h.units), 0n)
  if (totalUnits === 0n) throw new PropstockError('No holders at the record date', 409, 'no_holders')
  let distributed = 0n
  const rows = holders.map((h) => {
    const g = (gross * toBig(h.units)) / totalUnits
    const bps = BigInt(tdsBpsByFema[h.fema_status] ?? tdsBpsByFema.nri)
    const tds = (g * bps) / 10000n
    distributed += g
    return { ...h, gross: g, tdsBps: Number(bps), tds, net: g - tds }
  })
  return { rows, distributed, dust: gross - distributed, totalUnits }
}

/** Records rent received from the SPV into the distribution pool and drafts the distribution. */
export async function createDistribution(classId, { periodLabel, grossMinor, bankRef, actor }) {
  requireSandbox('Escrow bank')
  const gross = toBig(grossMinor)
  if (gross <= 0n) throw new PropstockError('Gross amount must be positive')
  if (!periodLabel?.trim()) throw new PropstockError('Period label is required, e.g. 2026-Q3')
  return withTx(async (db) => {
    const cls = await one(db, 'SELECT * FROM ps_origination.security_classes WHERE id = $1', [classId])
    if (!cls || cls.status !== 'deployed') throw new PropstockError('Class not found or not deployed', 404, 'not_found')
    const d = await one(db,
      `INSERT INTO ps_corpact.distributions (class_id, period_label, gross_minor) VALUES ($1,$2,$3) RETURNING *`,
      [classId, periodLabel.trim(), gross.toString()])
    await post(db, {
      kind: 'rent_received', refType: 'distribution', refId: d.id, idempotencyKey: `dist:${d.id}:fund`, ccy: cls.ccy,
      memo: `Rent from SPV for ${periodLabel} (${bankRef || 'sandbox'})`,
      lines: [{ account: acct.escrow(cls.ccy), amount: gross }, { account: acct.distributionPool(classId), amount: -gross }],
    })
    await append(db, { actor, action: 'distribution.created', subject: `class:${classId}`, payload: { distribution: d.id, periodLabel, gross } })
    return d
  })
}

export async function payDistribution(distributionId, { actor }) {
  const draft = await one(pool, 'SELECT * FROM ps_corpact.distributions WHERE id = $1', [distributionId])
  if (!draft) throw new PropstockError('Distribution not found', 404, 'not_found')
  if (draft.status !== 'draft') throw new PropstockError(`Distribution is ${draft.status}`, 409, 'bad_state')
  const cls = await one(pool, 'SELECT * FROM ps_origination.security_classes WHERE id = $1', [draft.class_id])
  const pack = loadPack(cls.pack_id)

  // Record date: refresh the projection to the chain head and prove it matches before paying.
  await withTx((db) => indexClass(db, cls))
  const recon = await withTx((db) => reconcileClass(db, cls))
  if (!recon.ok) throw new PropstockError('Holdings do not reconcile with the chain; trading is frozen and the distribution is on hold', 409, 'recon_break', recon.mismatches)

  return withTx(async (db) => {
    const d = await one(db, 'SELECT * FROM ps_corpact.distributions WHERE id = $1 FOR UPDATE', [distributionId])
    if (d.status !== 'draft') throw new PropstockError(`Distribution is ${d.status}`, 409, 'bad_state')
    const cursor = await one(db, 'SELECT last_block FROM ps_registry.indexer_cursor WHERE class_id = $1', [cls.id])
    const holders = await many(db,
      `SELECT w.investor_id, i.fema_status, i.residency, SUM(h.balance) AS units
         FROM ps_registry.holdings_projection h
         JOIN ps_identity.wallets w ON lower(w.address) = h.wallet
         JOIN ps_identity.investors i ON i.id = w.investor_id
        WHERE h.class_id = $1 AND h.balance > 0
        GROUP BY w.investor_id, i.fema_status, i.residency ORDER BY w.investor_id`, [cls.id])
    const { rows, distributed, dust } = computeEntitlements(holders, d.gross_minor, pack.tdsBpsByFema)

    const lines = [{ account: acct.distributionPool(cls.id), amount: distributed }]
    let tdsTotal = 0n
    for (const r of rows) {
      await db.query(
        `INSERT INTO ps_corpact.entitlements (distribution_id, investor_id, units, gross_minor, tds_rate_bps, tds_minor, net_minor, residency)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [d.id, r.investor_id, r.units, r.gross.toString(), r.tdsBps, r.tds.toString(), r.net.toString(), r.residency])
      if (r.net > 0n) lines.push({ account: acct.available(r.investor_id, cls.ccy), amount: -r.net })
      tdsTotal += r.tds
    }
    if (tdsTotal > 0n) lines.push({ account: acct.tdsPayable(cls.ccy), amount: -tdsTotal })
    await post(db, { kind: 'distribution', refType: 'distribution', refId: d.id, idempotencyKey: `dist:${d.id}:pay`, ccy: cls.ccy,
      memo: `Distribution ${d.period_label}`, lines })
    await append(db, { actor, action: 'distribution.paid', subject: `class:${cls.id}`,
      payload: { distribution: d.id, recordBlock: cursor.last_block, holders: rows.length, distributed, tds: tdsTotal, dust } })
    return one(db,
      `UPDATE ps_corpact.distributions SET status = 'paid', paid_at = now(), approved_by = $1, record_block = $2 WHERE id = $3 RETURNING *`,
      [actor, cursor.last_block, d.id])
  })
}

export async function listDistributions(db, classId) {
  return many(db,
    `SELECT d.*, sc.symbol,
            (SELECT COALESCE(SUM(tds_minor),0) FROM ps_corpact.entitlements e WHERE e.distribution_id = d.id) AS tds_minor,
            (SELECT COUNT(*) FROM ps_corpact.entitlements e WHERE e.distribution_id = d.id) AS holders
       FROM ps_corpact.distributions d JOIN ps_origination.security_classes sc ON sc.id = d.class_id
      WHERE ($1::uuid IS NULL OR d.class_id = $1) ORDER BY d.created_at DESC`, [classId || null])
}
