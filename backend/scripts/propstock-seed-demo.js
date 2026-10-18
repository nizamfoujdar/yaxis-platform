// Seeds one live demo offering so the investor pages have something to show:
// an asset built from an existing project, taken through gates 0–4, its token suite deployed
// on the local chain, and an open offering. Safe to re-run: it stops if the demo class exists.
//
//   node scripts/propstock-seed-demo.js
import 'dotenv/config'
import { pool } from '../src/db/pool.js'
import * as origination from '../src/propstock/origination.js'
import * as issuance from '../src/propstock/issuance.js'

const OPS = 'seed@propstock.local'
const SYMBOL = 'YAX-DEMO-A'

async function main() {
  const existing = await pool.query('SELECT id FROM ps_origination.security_classes WHERE symbol = $1', [SYMBOL])
  if (existing.rows.length) {
    console.log(`Demo class ${SYMBOL} already exists; nothing to do.`)
    return
  }
  const project = (await pool.query(
    `SELECT id, name, city, micro_market FROM projects ORDER BY expected_yield DESC NULLS LAST LIMIT 1`)).rows[0]
  const asset = await origination.createAsset({
    projectId: project?.id, name: project ? `${project.name} (income units)` : 'Demo income asset',
    city: project?.city || 'Bengaluru', spvName: 'YAX Demo Income SPV Pvt Ltd', assetStage: 'completed_leased', actor: OPS,
  })
  await origination.approveGate(asset.id, { gate: 0, actor: OPS, note: 'Demo seed' })
  const items = await pool.query('SELECT id FROM ps_origination.dd_items WHERE asset_id = $1', [asset.id])
  for (const r of items.rows) {
    await origination.updateDdItem(r.id, { status: 'done', evidenceText: `demo evidence ${r.id}`, actor: OPS })
  }
  await origination.approveGate(asset.id, { gate: 1, actor: OPS, note: 'Demo seed' })
  await origination.approveGate(asset.id, { gate: 2, actor: OPS, note: 'Demo seed' })
  const cls = await origination.createClass(asset.id, {
    symbol: SYMBOL, name: `${asset.name} Class A`, totalUnits: 2000, unitPriceMinor: 2_500_000n, // ₹25,000 per unit
    maxUnitsPerHolder: 400, lockupDays: 365,
    offerDocument: `Demo private placement memorandum for ${asset.name}. Not a real offer.`, actor: OPS,
  })
  await origination.approveGate(asset.id, { gate: 3, actor: OPS, note: 'Demo seed' })
  const deployed = await origination.deployClass(cls.id, { actor: OPS })
  await origination.approveGate(asset.id, { gate: 4, actor: OPS, note: 'Demo seed' })
  const offering = await issuance.createOffering(cls.id, { unitsOffered: 1200, minUnits: 4, maxUnitsPerInvestor: 400, actor: OPS })
  await issuance.openOffering(offering.id, { actor: OPS })
  console.log(`Seeded ${SYMBOL}: token ${deployed.token_address}, offering ${offering.id} open`)
}

main()
  .catch((e) => { console.error(e.message); process.exitCode = 1 })
  .finally(() => pool.end())
