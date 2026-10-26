import { createHash } from 'node:crypto'
import { one, many, toBig, withTx, PropstockError } from './db.js'
import { cashOf, trialBalance } from './ledger.js'
import { walletOf } from './identity.js'
import { verifyChain, merkleRoot, append } from './evidence.js'
import { chain, chainConfigured, indexClass, reconcileClass, sendOnce } from './chain.js'
import { unlockedUnits } from './bulletin.js'
import { pool } from '../db/pool.js'

// Read models for the investor portfolio and the ops console, plus ops-wide jobs
// (index + reconcile all classes, anchor the evidence log).

export async function portfolio(db, investorId) {
  const investor = await one(db,
    `SELECT i.*, u.email, u.full_name FROM ps_identity.investors i JOIN users u ON u.id = i.user_id WHERE i.id = $1`, [investorId])
  const wallet = await walletOf(db, investorId)
  const cash = await cashOf(db, investorId)
  const cashByCcy = { INR: cash, USD: await cashOf(db, investorId, 'USD') }
  const holdings = wallet ? await many(db,
    `SELECT sc.id AS class_id, sc.symbol, sc.name, sc.token_address, sc.unit_price_minor, sc.trading_frozen,
            sc.ccy, sc.trading_mode, sc.nav_minor,
            a.name AS asset_name, a.city, h.balance, h.updated_block
       FROM ps_registry.holdings_projection h
       JOIN ps_origination.security_classes sc ON sc.id = h.class_id
       JOIN ps_origination.assets a ON a.id = sc.asset_id
      WHERE h.wallet = $1 AND h.balance > 0 ORDER BY sc.symbol`, [wallet.address.toLowerCase()]) : []
  for (const h of holdings) {
    h.lots = await many(db,
      `SELECT id, qty, original_qty, cost_minor, funding_source, acquired_at, lockup_until, source_type
         FROM ps_registry.lots WHERE investor_id = $1 AND class_id = $2 AND qty > 0 ORDER BY acquired_at`, [investorId, h.class_id])
    h.unlocked = await unlockedUnits(db, investorId, h.class_id)
    h.value_minor = toBig(h.balance) * toBig(h.nav_minor || h.unit_price_minor)
  }
  const subscriptions = await many(db,
    `SELECT s.*, sc.symbol, a.name AS asset_name, o.status AS offering_status
       FROM ps_origination.subscriptions s
       JOIN ps_origination.offerings o ON o.id = s.offering_id
       JOIN ps_origination.security_classes sc ON sc.id = o.class_id
       JOIN ps_origination.assets a ON a.id = sc.asset_id
      WHERE s.investor_id = $1 ORDER BY s.created_at DESC`, [investorId])
  const distributions = await many(db,
    `SELECT e.*, d.period_label, d.paid_at, sc.symbol FROM ps_corpact.entitlements e
       JOIN ps_corpact.distributions d ON d.id = e.distribution_id
       JOIN ps_origination.security_classes sc ON sc.id = d.class_id
      WHERE e.investor_id = $1 ORDER BY d.paid_at DESC`, [investorId])
  const movements = await many(db,
    `SELECT direction, amount, ccy, funding_source, bank_ref, created_at FROM ps_ledger.bank_movements
      WHERE investor_id = $1 ORDER BY created_at DESC LIMIT 20`, [investorId])
  const kyc = await one(db,
    'SELECT id, status, decision_note, created_at, decided_at FROM ps_identity.kyc_cases WHERE investor_id = $1 ORDER BY created_at DESC LIMIT 1', [investorId])
  const orders = await many(db,
    `SELECT o.id, o.side, o.qty, o.limit_price_minor, o.status, o.filled_qty, o.settled_qty, o.created_at,
            sc.symbol, sc.ccy, a.auction_no, a.clearing_price_minor
       FROM ps_venue.orders o JOIN ps_venue.auctions a ON a.id = o.auction_id
       JOIN ps_origination.security_classes sc ON sc.id = o.class_id
      WHERE o.investor_id = $1 ORDER BY o.created_at DESC LIMIT 20`, [investorId])
  return { investor, wallet, cash, cashByCcy, holdings, subscriptions, distributions, movements, orders, kyc }
}

/** On-chain proof for one holding: the token contract's own balanceOf. */
export async function onchainBalance(tokenAddress, wallet) {
  const t = chain().token(tokenAddress)
  const [balance, frozen] = await Promise.all([t.balanceOf(wallet), t.frozenTokens(wallet)])
  return { balance: toBig(balance), frozen: toBig(frozen) }
}

export async function syncAll() {
  const classes = await many(pool, `SELECT * FROM ps_origination.security_classes WHERE status = 'deployed'`)
  const results = []
  for (const cls of classes) {
    const idx = await withTx((db) => indexClass(db, cls))
    const fresh = await one(pool, 'SELECT * FROM ps_origination.security_classes WHERE id = $1', [cls.id])
    const recon = await withTx((db) => reconcileClass(db, fresh))
    results.push({ classId: cls.id, symbol: cls.symbol, indexed: idx.applied, ...recon })
  }
  return results
}

/** Lifts a reconciliation freeze, only once the class reconciles again. */
export async function unfreezeClass(classId, { actor, note }) {
  const cls = await one(pool, 'SELECT * FROM ps_origination.security_classes WHERE id = $1', [classId])
  if (!cls) throw new PropstockError('Class not found', 404, 'not_found')
  await withTx((db) => indexClass(db, cls))
  const recon = await withTx((db) => reconcileClass(db, { ...cls, trading_frozen: true }))
  if (!recon.ok) throw new PropstockError('Class still does not reconcile with the chain', 409, 'recon_break', recon.mismatches)
  return withTx(async (db) => {
    await append(db, { actor, action: 'class.unfrozen', subject: `class:${classId}`, payload: { note: note || null } })
    return one(db, `UPDATE ps_origination.security_classes SET trading_frozen = false, freeze_reason = NULL WHERE id = $1 RETURNING *`, [classId])
  })
}

/** Anchors every evidence record since the last anchor as one Merkle root on-chain. */
export async function anchorEvidence({ actor }) {
  const last = await one(pool, 'SELECT COALESCE(MAX(last_seq), 0) AS s FROM ps_compliance.anchors')
  const rows = await many(pool, 'SELECT seq, hash FROM ps_compliance.evidence WHERE seq > $1 ORDER BY seq', [last.s])
  if (rows.length === 0) throw new PropstockError('No new evidence to anchor', 409, 'nothing_to_anchor')
  const root = merkleRoot(rows.map((r) => r.hash))
  const period = Number(new Date().toISOString().slice(0, 10).replace(/-/g, ''))
  const existing = await one(pool, 'SELECT * FROM ps_compliance.anchors WHERE period = $1', [period])
  if (existing) throw new PropstockError(`Today's anchor (${period}) is already written; the next run anchors tomorrow`, 409, 'already_anchored')
  const out = await sendOnce(`anchor:evidence:${period}`, 'evidence.anchor', 'EvidenceAnchor',
    () => chain().anchor.anchor('evidence', period, '0x' + root, rows.length))
  return withTx(async (db) => {
    await db.query(
      `INSERT INTO ps_compliance.anchors (period, root, first_seq, last_seq, entry_count, tx_hash) VALUES ($1,$2,$3,$4,$5,$6)`,
      [period, root, rows[0].seq, rows[rows.length - 1].seq, rows.length, out.txHash])
    await append(db, { actor, action: 'evidence.anchored', subject: `anchor:${period}`, payload: { root, entries: rows.length, tx: out.txHash } })
    return { period, root, entries: rows.length, txHash: out.txHash }
  })
}

export async function opsOverview(db) {
  const tb = await trialBalance(db)
  const evidence = await verifyChain(db)
  const counts = await one(db, `SELECT
      (SELECT COUNT(*) FROM ps_identity.investors) AS investors,
      (SELECT COUNT(*) FROM ps_identity.kyc_cases WHERE status = 'submitted') AS kyc_pending,
      COALESCE((SELECT balance FROM ps_ledger.accounts WHERE id = 'escrow:bank:INR'), 0) AS escrow,
      COALESCE((SELECT balance FROM ps_ledger.accounts WHERE id = 'tax:tds_payable'), 0) AS tds_payable,
      COALESCE((SELECT balance FROM ps_ledger.accounts WHERE id = 'fees:trading'), 0) AS fees,
      COALESCE((SELECT balance FROM ps_ledger.accounts WHERE id = 'escrow:bank:USD'), 0) AS escrow_usd,
      COALESCE((SELECT balance FROM ps_ledger.accounts WHERE id = 'fees:trading:USD'), 0) AS fees_usd,
      (SELECT COUNT(*) FROM ps_venue.auctions WHERE status IN ('open','uncrossed')) AS auctions_active,
      (SELECT COUNT(*) FROM ps_venue.fills WHERE status = 'busted') AS fills_busted`)
  const recon = await many(db,
    `SELECT DISTINCT ON (r.class_id) r.class_id, r.ok, r.checked, r.mismatches, r.run_at, sc.symbol, sc.trading_frozen, sc.freeze_reason
       FROM ps_registry.recon_runs r JOIN ps_origination.security_classes sc ON sc.id = r.class_id
      ORDER BY r.class_id, r.run_at DESC`)
  const anchors = await many(db, 'SELECT * FROM ps_compliance.anchors ORDER BY period DESC LIMIT 5')
  const decisions = await many(db,
    `SELECT action, subject, decision, reasons, pack_version, created_at FROM ps_compliance.policy_decisions ORDER BY created_at DESC LIMIT 15`)
  return {
    chain: chainConfigured(), ledger: tb, evidence, counts, recon, anchors, decisions,
  }
}

export const sha256Hex = (s) => createHash('sha256').update(s).digest('hex')
