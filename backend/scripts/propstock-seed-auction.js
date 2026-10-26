// Seeds a Rail B (GIFT IFSC) demo so the auction pages have something to show: a completed
// asset on the IFSC rail taken through gates 0–4, a USD auction class deployed on the local
// chain, three accredited non-resident investors funded in USD and allotted units, and an open
// auction with a few resting orders.
//
//   node scripts/propstock-seed-auction.js            # seed and leave the auction open
//   node scripts/propstock-seed-auction.js --run      # also uncross and settle it, then print the result
//
// Needs PROPSTOCK_SANDBOX=true, the chain and contracts from propstock-dev-setup.sh, and
// migration 020. Safe to re-run: it stops if the demo class exists (with --run it then runs
// whatever auction is open).
import 'dotenv/config'
import { createHash, randomUUID, randomBytes } from 'node:crypto'
import { pool } from '../src/db/pool.js'
import * as identity from '../src/propstock/identity.js'
import * as treasury from '../src/propstock/treasury.js'
import * as origination from '../src/propstock/origination.js'
import * as issuance from '../src/propstock/issuance.js'
import * as auction from '../src/propstock/auction.js'
import { cashOf } from '../src/propstock/ledger.js'

const OPS = 'seed@propstock.local'
const SYMBOL = 'YAX-IFSC-DEMO'
const USD = 100n
const sha = (s) => createHash('sha256').update(s).digest('hex')
const DOCS = {
  foreign: ['passport', 'overseas_address_proof', 'tax_residency_certificate', 'bank_proof', 'accreditation_certificate'],
  nri: ['pan', 'passport', 'overseas_address_proof', 'visa_or_residence_permit', 'nre_nro_bank_proof', 'accreditation_certificate'],
}
const INVESTORS = [
  { key: 'maya', name: 'Maya Kapoor (demo)', residency: 'US', fema: 'foreign', usd: 300_000 },
  { key: 'omar', name: 'Omar Siddiqui (demo)', residency: 'AE', fema: 'nri', usd: 250_000 },
  { key: 'lena', name: 'Lena Fischer (demo)', residency: 'GB', fema: 'nri', usd: 200_000 },
]
// Dev-only logins; set PROPSTOCK_DEMO_INVESTOR_PASSWORD to choose one, otherwise one is generated and printed once.
const DEMO_PASSWORD = process.env.PROPSTOCK_DEMO_INVESTOR_PASSWORD || randomBytes(12).toString('base64url')

async function investor(spec) {
  const email = `${spec.key}.ifsc@demo.propstock.local`
  const existing = await pool.query(
    `SELECT i.id FROM ps_identity.investors i JOIN users u ON u.id = i.user_id WHERE u.email = $1`, [email])
  if (existing.rows[0]) return existing.rows[0].id
  const { investor: inv } = await identity.register({ email, password: DEMO_PASSWORD, fullName: spec.name,
    residency: spec.residency, femaStatus: spec.fema, category: 'accredited' })
  const kc = await identity.submitKyc(inv.id, DOCS[spec.fema].map((type) => ({ type, sha256: sha(`${email}:${type}`) })))
  await identity.decideKyc(kc.id, { approve: true, reviewer: OPS, note: 'Demo seed' })
  await treasury.recordDeposit({ investorId: inv.id, amountMinor: BigInt(spec.usd) * USD, ccy: 'USD', fundingSource: 'foreign_remit',
    bankRef: `SWIFT-DEMO-${spec.key}-${randomUUID().slice(0, 8)}`, actor: OPS })
  return inv.id
}

async function seed() {
  const ids = {}
  for (const spec of INVESTORS) ids[spec.key] = await investor(spec)

  const asset = await origination.createAsset({ name: 'GIFT City Tower Two (income units)', city: 'Gandhinagar',
    spvName: 'YAX IFSC Tower Two Ltd', assetStage: 'completed_leased', rail: 'B_IFSC', actor: OPS })
  await origination.approveGate(asset.id, { gate: 0, actor: OPS, note: 'Demo seed' })
  const items = await pool.query('SELECT id FROM ps_origination.dd_items WHERE asset_id = $1', [asset.id])
  for (const r of items.rows) await origination.updateDdItem(r.id, { status: 'done', evidenceText: `demo evidence ${r.id}`, actor: OPS })
  await origination.approveGate(asset.id, { gate: 1, actor: OPS, note: 'Demo seed' })
  await origination.approveGate(asset.id, { gate: 2, actor: OPS, note: 'Demo seed' })
  const cls = await origination.createClass(asset.id, { symbol: SYMBOL, name: 'GIFT City Tower Two Units', totalUnits: 2000,
    unitPriceMinor: 1_000n * USD, maxUnitsPerHolder: 800, offerDocument: 'Demo IFSC placement document. Not a real offer.', actor: OPS })
  await origination.approveGate(asset.id, { gate: 3, actor: OPS, note: 'Demo seed' })
  const deployed = await origination.deployClass(cls.id, { actor: OPS })
  await origination.approveGate(asset.id, { gate: 4, actor: OPS, note: 'Demo seed' })

  // Primary issuance so there are holders to sell.
  const o = await issuance.createOffering(cls.id, { unitsOffered: 400, maxUnitsPerInvestor: 400, actor: OPS })
  await issuance.openOffering(o.id, { actor: OPS })
  await issuance.subscribe({ investorId: ids.maya, offeringId: o.id, units: 250, idempotencyKey: `demo-sub-maya-${o.id}` })
  await issuance.subscribe({ investorId: ids.omar, offeringId: o.id, units: 150, idempotencyKey: `demo-sub-omar-${o.id}` })
  await issuance.closeOffering(o.id, { actor: OPS })

  await origination.setNav(cls.id, { navMinor: 1_040n * USD, actor: OPS, note: 'Demo valuation' })
  const a = await auction.openAuction(cls.id, { actor: OPS })
  const place = (who, side, qty, dollars) => auction.placeOrder({ investorId: ids[who], classId: cls.id, side, qty,
    limitPriceMinor: BigInt(dollars) * USD, idempotencyKey: `demo-${a.id}-${who}-${side}` })
  await place('maya', 'sell', 60, 1_020)
  await place('omar', 'sell', 50, 1_060)
  await place('lena', 'buy', 90, 1_070)
  console.log(`Seeded ${SYMBOL}: token ${deployed.token_address}; auction #${a.auction_no} open with 3 orders.`)
  console.log(`Demo investors (password ${DEMO_PASSWORD}): ${INVESTORS.map((s) => `${s.key}.ifsc@demo.propstock.local`).join(', ')}`)
  return cls.id
}

async function main() {
  const existing = (await pool.query('SELECT id FROM ps_origination.security_classes WHERE symbol = $1', [SYMBOL])).rows[0]
  const classId = existing ? existing.id : await seed()
  if (existing) console.log(`Demo class ${SYMBOL} already exists.`)
  if (!process.argv.includes('--run')) return

  const open = (await pool.query(`SELECT id FROM ps_venue.auctions WHERE class_id = $1 AND status = 'open'`, [classId])).rows[0]
  if (!open) { console.log('No open auction to run. Open one from the ops console (Auctions tab).'); return }
  const res = await auction.uncrossAuction(open.id, { actor: OPS })
  const px = res.auction.clearing_price_minor
  console.log(`Auction #${res.auction.auction_no} ${res.auction.status}: ${res.auction.volume} units at ${px ? `$${(Number(px) / 100).toFixed(2)}` : 'no cross'}`)
  for (const f of res.fills) console.log(`  fill ${f.match_no}: ${f.qty} units, ${f.status}${f.tx_hash ? ` (tx ${f.tx_hash.slice(0, 12)}…)` : ''}`)
  const rows = (await pool.query(
    `SELECT u.email, i.id FROM ps_identity.investors i JOIN users u ON u.id = i.user_id WHERE u.email LIKE '%.ifsc@demo.propstock.local' ORDER BY u.email`)).rows
  for (const r of rows) {
    const c = await cashOf(pool, r.id, 'USD')
    console.log(`  ${r.email}: $${(Number(c.available) / 100).toFixed(2)} available, $${(Number(c.held) / 100).toFixed(2)} held`)
  }
  const replay = await auction.replayClass(pool, classId)
  console.log(`Event log replay: ${replay.ok ? 'OK' : 'MISMATCH'} (${replay.events} events)`)
}

main()
  .catch((e) => { console.error(e.message); process.exitCode = 1 })
  .finally(() => pool.end())
