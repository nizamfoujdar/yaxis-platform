import { pool } from '../src/db/pool.js'

// Tests run against a disposable database (default yaxis_propstock_test) with all migrations
// applied. resetPropstock() empties the Propstock schemas between test files.
if (!/test/.test(process.env.DATABASE_URL || '')) {
  throw new Error('Refusing to run: DATABASE_URL must point at a test database')
}

export async function resetPropstock() {
  await pool.query(`
    ALTER TABLE ps_ledger.postings DISABLE TRIGGER postings_append_only;
    ALTER TABLE ps_ledger.journal_entries DISABLE TRIGGER journal_append_only;
    ALTER TABLE ps_compliance.evidence DISABLE TRIGGER evidence_append_only;
    ALTER TABLE ps_venue.events DISABLE TRIGGER venue_events_append_only;
    TRUNCATE ps_venue.events, ps_venue.fills, ps_venue.orders, ps_venue.auctions, ps_corpact.entitlements, ps_corpact.distributions, ps_corpact.listings,
      ps_registry.recon_runs, ps_registry.transfer_events, ps_registry.indexer_cursor, ps_registry.holdings_projection,
      ps_registry.chain_txs, ps_registry.lots, ps_origination.subscriptions, ps_origination.offerings,
      ps_origination.security_classes, ps_origination.gates, ps_origination.dd_items, ps_origination.assets,
      ps_ledger.bank_movements, ps_ledger.holds, ps_ledger.postings, ps_ledger.journal_entries, ps_ledger.accounts,
      ps_compliance.policy_decisions, ps_compliance.evidence, ps_compliance.anchors,
      ps_identity.wallets, ps_identity.kyc_cases, ps_identity.investors CASCADE;
    ALTER TABLE ps_ledger.postings ENABLE TRIGGER postings_append_only;
    ALTER TABLE ps_ledger.journal_entries ENABLE TRIGGER journal_append_only;
    ALTER TABLE ps_compliance.evidence ENABLE TRIGGER evidence_append_only;
    ALTER TABLE ps_venue.events ENABLE TRIGGER venue_events_append_only;
    DELETE FROM users WHERE role = 'investor';
  `)
}

let n = 0
export async function makeInvestor({ residency = 'IN', fema = 'resident', kyc = 'approved', category = 'retail' } = {}) {
  n += 1
  const email = `inv${Date.now()}${n}@test.local`
  const u = await pool.query(
    `INSERT INTO users (email, full_name, role) VALUES ($1,$2,'investor') RETURNING id`, [email, `Investor ${n}`])
  const r = await pool.query(
    `INSERT INTO ps_identity.investors (user_id, residency, fema_status, kyc_status, kyc_expires_at, category)
     VALUES ($1,$2,$3,$4, now() + interval '365 days', $5) RETURNING *`, [u.rows[0].id, residency, fema, kyc, category])
  return r.rows[0]
}

export { pool }
