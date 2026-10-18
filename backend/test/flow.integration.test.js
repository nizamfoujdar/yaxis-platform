// End-to-end Rail C flow against a real local EVM (Hardhat node on port 8546) and the test
// database: onboarding → KYC → deposits → stage gates → token deployment → offering →
// pro-rata allocation → mint → distribution with TDS → ROFR listing → DvP trade →
// reconciliation break and recovery → evidence chain and anchor.

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ethers } from 'ethers'
import { resetPropstock, pool } from './helpers.js'

const CONTRACTS = new URL('../../contracts/', import.meta.url).pathname
const RPC = 'http://127.0.0.1:8546'
const OPS = 'ops@yaxis.test'
const sha = (s) => ethers.sha256(ethers.toUtf8Bytes(s)).slice(2)
const RUPEE = 100n // paise

let node
let m // service modules, imported after env is set

async function waitForRpc(url, tries = 80) {
  const p = new ethers.JsonRpcProvider(url)
  for (let i = 0; i < tries; i++) {
    try { await p.getBlockNumber(); p.destroy(); return } catch { await new Promise((r) => setTimeout(r, 250)) }
  }
  throw new Error('hardhat node did not start')
}

before(async () => {
  node = spawn('npx', ['hardhat', 'node', '--port', '8546'], { cwd: CONTRACTS, stdio: 'ignore' })
  await waitForRpc(RPC)
  const deployments = join(mkdtempSync(join(tmpdir(), 'propstock-')), 'deployments.json')
  execFileSync('npx', ['hardhat', 'run', 'scripts/deploy.js', '--network', 'localhost'], {
    cwd: CONTRACTS, env: { ...process.env, PROPSTOCK_RPC_URL: RPC, PROPSTOCK_DEPLOYMENTS_OUT: deployments }, stdio: 'ignore',
  })
  Object.assign(process.env, {
    PROPSTOCK_SANDBOX: 'true',
    PROPSTOCK_RPC_URL: RPC,
    PROPSTOCK_DEPLOYMENTS: deployments,
    PROPSTOCK_ADMIN_KEY: '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80',
    PROPSTOCK_AGENT_KEY: '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d',
    PROPSTOCK_WALLET_MNEMONIC: 'test test test test test test test test test test test junk',
    PROPSTOCK_ROFR_SECONDS: '2',
  })
  await resetPropstock()
  m = {
    identity: await import('../src/propstock/identity.js'),
    treasury: await import('../src/propstock/treasury.js'),
    origination: await import('../src/propstock/origination.js'),
    issuance: await import('../src/propstock/issuance.js'),
    corpact: await import('../src/propstock/corpact.js'),
    bulletin: await import('../src/propstock/bulletin.js'),
    views: await import('../src/propstock/portfolio.js'),
    ledger: await import('../src/propstock/ledger.js'),
    evidence: await import('../src/propstock/evidence.js'),
    chain: await import('../src/propstock/chain.js'),
  }
})

after(async () => {
  try { m?.chain.chain().provider.destroy() } catch { /* not started */ }
  node?.kill()
  await pool.end()
})

const DOCS = {
  resident: ['pan', 'aadhaar_offline_xml_or_digilocker', 'address_proof', 'bank_proof'],
  nri: ['pan', 'passport', 'overseas_address_proof', 'visa_or_residence_permit', 'nre_nro_bank_proof'],
}

async function onboard(name, residency, fema, depositRupees, source) {
  const { investor } = await m.identity.register({
    email: `${name}@investor.test`, password: 'correct horse battery', fullName: name, residency, femaStatus: fema })
  const kc = await m.identity.submitKyc(investor.id, DOCS[fema].map((type) => ({ type, sha256: sha(`${name}:${type}`) })))
  const { wallet } = await m.identity.decideKyc(kc.id, { approve: true, reviewer: OPS })
  if (depositRupees) {
    await m.treasury.recordDeposit({ investorId: investor.id, amountMinor: BigInt(depositRupees) * RUPEE,
      fundingSource: source, bankRef: `UTR-${name}`, actor: OPS })
  }
  return { id: investor.id, wallet: wallet.address }
}

const state = {}

test('investors onboard, pass KYC and get registered custodial wallets', async () => {
  state.asha = await onboard('asha', 'IN', 'resident', 5_000_000, 'resident')
  state.bilal = await onboard('bilal', 'AE', 'nri', 5_000_000, 'nre')
  state.chen = await onboard('chen', 'SG', 'nri', 2_000_000, 'nre')
  const c = m.chain.chain()
  assert.equal(await c.registry.isVerified(state.asha.wallet), true)
  assert.equal(Number(await c.registry.countryOf(state.bilal.wallet)), 784)
  const cash = await m.ledger.cashOf(pool, state.asha.id)
  assert.equal(cash.available, 5_000_000n * RUPEE)
})

test('a deposit from a disallowed funding source is refused', async () => {
  await assert.rejects(m.treasury.recordDeposit({ investorId: state.bilal.id, amountMinor: 100n, fundingSource: 'resident', bankRef: 'UTR-x', actor: OPS }),
    /not allowed for nri/)
})

test('the asset passes the stage gates and its token suite deploys', async () => {
  const asset = await m.origination.createAsset({ name: 'Whitefield Tech Park, Tower B', city: 'Bengaluru',
    spvName: 'YAX Whitefield SPV Pvt Ltd', assetStage: 'completed_leased', actor: OPS })
  await assert.rejects(m.origination.approveGate(asset.id, { gate: 1, actor: OPS }), /gate 0 first/)
  await m.origination.approveGate(asset.id, { gate: 0, actor: OPS })
  await assert.rejects(m.origination.approveGate(asset.id, { gate: 1, actor: OPS }), /still open/)
  const items = await pool.query('SELECT id FROM ps_origination.dd_items WHERE asset_id = $1', [asset.id])
  for (const r of items.rows) await m.origination.updateDdItem(r.id, { status: 'done', evidenceText: `report ${r.id}`, actor: OPS })
  await m.origination.approveGate(asset.id, { gate: 1, actor: OPS })
  await m.origination.approveGate(asset.id, { gate: 2, actor: OPS })
  const cls = await m.origination.createClass(asset.id, { symbol: 'YAX-WFD-B', name: 'Whitefield Tower B Class A',
    totalUnits: 1000, unitPriceMinor: 10_000n * RUPEE, maxUnitsPerHolder: 500, lockupDays: 1,
    offerDocument: 'Private placement memorandum v1', actor: OPS })
  await m.origination.approveGate(asset.id, { gate: 3, actor: OPS })
  const deployed = await m.origination.deployClass(cls.id, { actor: OPS })
  assert.equal(deployed.status, 'deployed')
  await m.origination.approveGate(asset.id, { gate: 4, actor: OPS })
  const token = m.chain.chain().token(deployed.token_address)
  assert.equal(await token.documentHash(), cls.document_hash)
  state.asset = asset
  state.cls = deployed
})

test('an oversubscribed offering allocates pro-rata, mints, and refunds the rest', async () => {
  const o = await m.issuance.createOffering(state.cls.id, { unitsOffered: 600, minUnits: 10, maxUnitsPerInvestor: 400, actor: OPS })
  await m.issuance.openOffering(o.id, { actor: OPS })
  await m.issuance.subscribe({ investorId: state.asha.id, offeringId: o.id, units: 400, idempotencyKey: 'asha-1' })
  const again = await m.issuance.subscribe({ investorId: state.asha.id, offeringId: o.id, units: 400, idempotencyKey: 'asha-1' })
  assert.equal(again.duplicate, true)
  await m.issuance.subscribe({ investorId: state.bilal.id, offeringId: o.id, units: 400, idempotencyKey: 'bilal-1' })
  await assert.rejects(m.issuance.subscribe({ investorId: state.chen.id, offeringId: o.id, units: 5, idempotencyKey: 'chen-1' }),
    /Minimum subscription/)
  assert.equal((await m.ledger.cashOf(pool, state.asha.id)).held, 4_000_000n * RUPEE)

  const closed = await m.issuance.closeOffering(o.id, { actor: OPS })
  assert.equal(closed.status, 'allocated')
  const token = m.chain.chain().token(state.cls.token_address)
  assert.equal(await token.balanceOf(state.asha.wallet), 300n)
  assert.equal(await token.balanceOf(state.bilal.wallet), 300n)
  const cash = await m.ledger.cashOf(pool, state.asha.id)
  assert.deepEqual(cash, { available: 2_000_000n * RUPEE, held: 0n }) // 5,000,000 − 300 × 10,000
  const proj = await pool.query('SELECT SUM(balance) AS s FROM ps_registry.holdings_projection WHERE class_id = $1', [state.cls.id])
  assert.equal(proj.rows[0].s, '600')
})

test('direct transfers to unverified wallets are rejected on-chain', async () => {
  const c = m.chain.chain()
  const idx = (await pool.query('SELECT hd_index FROM ps_identity.wallets WHERE address = $1', [state.asha.wallet])).rows[0].hd_index
  const ashaKey = ethers.HDNodeWallet.fromPhrase(process.env.PROPSTOCK_WALLET_MNEMONIC, undefined, `m/44'/60'/1'/0/${idx}`).connect(c.provider)
  await (await c.admin.sendTransaction({ to: ashaKey.address, value: ethers.parseEther('1') })).wait()
  const token = c.token(state.cls.token_address, ashaKey)
  const reverts = async (p, name) => {
    try { await p; assert.fail('expected a revert') } catch (e) { assert.match(m.chain.decodeError(e), new RegExp(name)) }
  }
  await reverts(token.transfer(ethers.Wallet.createRandom().address, 1), 'ReceiverNotVerified')
  // Lock-up also holds on-chain: units bought in the offering cannot move for now.
  await reverts(token.transfer(state.bilal.wallet, 1), 'TransferNotCompliant')
})

test('a distribution pays net of TDS by residency and the books balance', async () => {
  const d = await m.corpact.createDistribution(state.cls.id, { periodLabel: '2026-Q3', grossMinor: 60_000n * RUPEE, actor: OPS })
  const paid = await m.corpact.payDistribution(d.id, { actor: OPS })
  assert.equal(paid.status, 'paid')
  const ents = (await pool.query('SELECT investor_id, gross_minor, tds_minor, net_minor FROM ps_corpact.entitlements WHERE distribution_id = $1', [d.id])).rows
  const byId = Object.fromEntries(ents.map((e) => [e.investor_id, e]))
  assert.equal(byId[state.asha.id].tds_minor, String(3_000n * RUPEE))   // resident 10%
  assert.equal(byId[state.bilal.id].tds_minor, String(6_000n * RUPEE))  // NRI 20%
  assert.equal(byId[state.bilal.id].net_minor, String(24_000n * RUPEE))
  assert.equal((await m.ledger.trialBalance(pool)).balanced, true)
})

test('listing is refused during lock-up, then allowed once the lot unlocks', async () => {
  await assert.rejects(m.bulletin.createListing({ investorId: state.asha.id, classId: state.cls.id, units: 100, priceMinor: 10_000n * RUPEE }),
    /lock-up/)
  // Simulate the lock-up period ending (the lot ledger governs resale on the bulletin board).
  await pool.query(`UPDATE ps_registry.lots SET lockup_until = now() - interval '1 second' WHERE investor_id = $1`, [state.asha.id])
  await assert.rejects(m.bulletin.createListing({ investorId: state.asha.id, classId: state.cls.id, units: 100, priceMinor: 20_000n * RUPEE }),
    /within ±15%/)
  state.listing = await m.bulletin.createListing({ investorId: state.asha.id, classId: state.cls.id, units: 100, priceMinor: 10_500n * RUPEE })
  assert.equal(state.listing.status, 'rofr')
  const token = m.chain.chain().token(state.cls.token_address)
  assert.equal(await token.frozenTokens(state.asha.wallet), 100n)
})

test('the ROFR window blocks outsiders, then the sale settles as DvP', async () => {
  await assert.rejects(m.bulletin.buyListing({ buyerId: state.chen.id, listingId: state.listing.id, idempotencyKey: 'chen-buy-1' }),
    /right-of-first-refusal/)
  await new Promise((r) => setTimeout(r, 2500))
  const before = await m.ledger.cashOf(pool, state.asha.id)
  const filled = await m.bulletin.buyListing({ buyerId: state.chen.id, listingId: state.listing.id, idempotencyKey: 'chen-buy-2' })
  assert.equal(filled.status, 'filled')
  const token = m.chain.chain().token(state.cls.token_address)
  assert.equal(await token.balanceOf(state.chen.wallet), 100n)
  assert.equal(await token.balanceOf(state.asha.wallet), 200n)
  assert.equal(await token.frozenTokens(state.asha.wallet), 0n)
  const gross = 100n * 10_500n * RUPEE
  const fee = (gross * 50n) / 10000n
  const after = await m.ledger.cashOf(pool, state.asha.id)
  assert.equal(after.available - before.available, gross - fee)
  assert.equal((await m.ledger.cashOf(pool, state.chen.id)).available, 2_000_000n * RUPEE - gross)
  assert.equal((await m.ledger.trialBalance(pool)).balanced, true)
})

test('a reconciliation break freezes trading until it is fixed', async () => {
  let results = await m.views.syncAll()
  assert.equal(results[0].ok, true)
  const w = state.bilal.wallet.toLowerCase()
  await pool.query('UPDATE ps_registry.holdings_projection SET balance = balance + 1 WHERE class_id = $1 AND wallet = $2', [state.cls.id, w])
  results = await m.views.syncAll()
  assert.equal(results[0].ok, false)
  const cls = (await pool.query('SELECT trading_frozen FROM ps_origination.security_classes WHERE id = $1', [state.cls.id])).rows[0]
  assert.equal(cls.trading_frozen, true)
  await pool.query(`UPDATE ps_registry.lots SET lockup_until = now() - interval '1 second' WHERE investor_id = $1`, [state.bilal.id])
  await assert.rejects(m.bulletin.createListing({ investorId: state.bilal.id, classId: state.cls.id, units: 10, priceMinor: 10_000n * RUPEE }),
    /frozen/)
  await assert.rejects(m.views.unfreezeClass(state.cls.id, { actor: OPS }), /still does not reconcile/)
  await pool.query('UPDATE ps_registry.holdings_projection SET balance = balance - 1 WHERE class_id = $1 AND wallet = $2', [state.cls.id, w])
  const unfrozen = await m.views.unfreezeClass(state.cls.id, { actor: OPS })
  assert.equal(unfrozen.trading_frozen, false)
})

test('the evidence chain verifies and is anchored on-chain', async () => {
  const v = await m.evidence.verifyChain(pool)
  assert.equal(v.ok, true)
  assert.ok(v.checked > 20)
  const a = await m.views.anchorEvidence({ actor: OPS })
  const onchain = await m.chain.chain().anchor.anchorOf('evidence', a.period)
  assert.equal(onchain.root, '0x' + a.root)
  const decisions = await pool.query(`SELECT COUNT(*) AS n FROM ps_compliance.policy_decisions WHERE decision = 'deny'`)
  assert.ok(Number(decisions.rows[0].n) >= 4)
})
