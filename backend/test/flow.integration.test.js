// End-to-end Rail C flow against a real local EVM (Hardhat node on port 8546) and the test
// database: onboarding → KYC → deposits → stage gates → token deployment → offering →
// pro-rata allocation → mint → distribution with TDS → ROFR listing → DvP trade →
// reconciliation break and recovery → Rail B (IFSC) USD class, call auctions, DvP fills, a
// busted settlement, kill switch and event-log replay → evidence chain and anchor.

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ethers } from 'ethers'
import { resetPropstock, pool } from './helpers.js'

const CONTRACTS = new URL('../../contracts/', import.meta.url).pathname
const PORT = process.env.PROPSTOCK_TEST_RPC_PORT || '8546'
const RPC = `http://127.0.0.1:${PORT}`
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
  node = spawn('npx', ['hardhat', 'node', '--port', PORT], { cwd: CONTRACTS, stdio: 'ignore' })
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
    auction: await import('../src/propstock/auction.js'),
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

// ---------------------------------------------------------------- Rail B (GIFT IFSC auctions)

const CENT = 1n // USD amounts are in cents
const USD = 100n * CENT
const RAILB_DOCS = {
  foreign: ['passport', 'overseas_address_proof', 'tax_residency_certificate', 'bank_proof', 'accreditation_certificate'],
  nri: [...DOCS.nri, 'accreditation_certificate'],
  oci: ['pan', 'passport', 'oci_card', 'overseas_address_proof', 'nre_nro_bank_proof', 'accreditation_certificate'],
}

async function onboardRailB(name, residency, fema, depositUsd) {
  const { investor } = await m.identity.register({ email: `${name}@investor.test`, password: 'correct horse battery',
    fullName: name, residency, femaStatus: fema, category: 'accredited' })
  // Accredited investors must also prove accreditation.
  await assert.rejects(m.identity.submitKyc(investor.id, DOCS.nri.map((type) => ({ type, sha256: sha(`${name}:${type}`) }))), /Missing documents/)
  const kc = await m.identity.submitKyc(investor.id, RAILB_DOCS[fema].map((type) => ({ type, sha256: sha(`${name}:${type}`) })))
  const { wallet } = await m.identity.decideKyc(kc.id, { approve: true, reviewer: OPS })
  await m.treasury.recordDeposit({ investorId: investor.id, amountMinor: BigInt(depositUsd) * USD, ccy: 'USD',
    fundingSource: 'foreign_remit', bankRef: `SWIFT-${name}`, actor: OPS })
  return { id: investor.id, wallet: wallet.address }
}

const usd = async (inv) => m.ledger.cashOf(pool, inv.id, 'USD')
const order = (inv, side, qty, dollars, key) => m.auction.placeOrder({ investorId: inv.id, classId: state.ifsc.id, side, qty,
  limitPriceMinor: BigInt(dollars) * USD, idempotencyKey: key || `${inv.id}:${side}:${qty}:${dollars}:${Math.random()}` })

test('Rail B: accredited non-residents onboard and fund in USD through the IFSC rail', async () => {
  state.dana = await onboardRailB('dana', 'US', 'foreign', 400_000)
  state.eli = await onboardRailB('eli', 'GB', 'nri', 300_000)
  state.fatima = await onboardRailB('fatima', 'AE', 'nri', 150_000)
  state.gita = await onboardRailB('gita', 'SG', 'oci', 100_000)
  assert.equal(Number(await m.chain.chain().registry.countryOf(state.dana.wallet)), 840)
  assert.deepEqual(await usd(state.dana), { available: 400_000n * USD, held: 0n })
  assert.equal((await m.ledger.cashOf(pool, state.dana.id)).available, 0n) // no rupee balance
  await assert.rejects(m.treasury.recordDeposit({ investorId: state.dana.id, amountMinor: 100n, ccy: 'USD', fundingSource: 'nre',
    bankRef: 'SWIFT-x', actor: OPS }), /not allowed for foreign investors in USD/)
})

test('Rail B: a completed asset issues a USD auction class; under-construction assets are refused', async () => {
  await assert.rejects(m.origination.createAsset({ name: 'Tower under construction', spvName: 'X', assetStage: 'under_construction',
    rail: 'B_IFSC', actor: OPS }), /only be offered on Rail C/)
  const asset = await m.origination.createAsset({ name: 'GIFT City Office One', city: 'Gandhinagar', spvName: 'YAX IFSC Office One Ltd',
    assetStage: 'completed_leased', rail: 'B_IFSC', actor: OPS })
  await m.origination.approveGate(asset.id, { gate: 0, actor: OPS })
  const items = await pool.query('SELECT id FROM ps_origination.dd_items WHERE asset_id = $1', [asset.id])
  for (const r of items.rows) await m.origination.updateDdItem(r.id, { status: 'done', evidenceText: `ifsc ${r.id}`, actor: OPS })
  await m.origination.approveGate(asset.id, { gate: 1, actor: OPS })
  await m.origination.approveGate(asset.id, { gate: 2, actor: OPS })
  const cls = await m.origination.createClass(asset.id, { symbol: 'YAX-IFSC-A', name: 'GIFT City Office One Units',
    totalUnits: 1000, unitPriceMinor: 1_000n * USD, maxUnitsPerHolder: 600, offerDocument: 'IFSC placement document v1', actor: OPS })
  assert.equal(cls.ccy, 'USD')
  assert.equal(cls.trading_mode, 'auction')
  assert.equal(cls.pack_id, 'ifsc-rail-b')
  assert.equal(cls.lockup_days, 0)
  await m.origination.approveGate(asset.id, { gate: 3, actor: OPS })
  state.ifsc = await m.origination.deployClass(cls.id, { actor: OPS })
  await m.origination.approveGate(asset.id, { gate: 4, actor: OPS })

  const o = await m.issuance.createOffering(state.ifsc.id, { unitsOffered: 500, maxUnitsPerInvestor: 400, actor: OPS })
  await m.issuance.openOffering(o.id, { actor: OPS })
  await assert.rejects(m.issuance.subscribe({ investorId: state.bilal.id, offeringId: o.id, units: 10, idempotencyKey: 'bilal-ifsc' }),
    /category retail is not eligible/)
  await m.issuance.subscribe({ investorId: state.dana.id, offeringId: o.id, units: 300, idempotencyKey: 'dana-ifsc' })
  await m.issuance.subscribe({ investorId: state.eli.id, offeringId: o.id, units: 200, idempotencyKey: 'eli-ifsc' })
  await m.issuance.closeOffering(o.id, { actor: OPS })
  const token = m.chain.chain().token(state.ifsc.token_address)
  assert.equal(await token.balanceOf(state.dana.wallet), 300n)
  assert.deepEqual(await usd(state.dana), { available: 100_000n * USD, held: 0n })
  await assert.rejects(m.bulletin.createListing({ investorId: state.dana.id, classId: state.ifsc.id, units: 10, priceMinor: 1_000n * USD }),
    /periodic auction/)
})

test('Rail B: the auction opens at NAV and the pre-trade gate holds cash, freezes units and refuses bad orders', async () => {
  await assert.rejects(order(state.eli, 'sell', 10, 1000), /No auction is open/)
  await m.origination.setNav(state.ifsc.id, { navMinor: 1_040n * USD, actor: OPS, note: 'Q3 valuation' })
  state.auction1 = await m.auction.openAuction(state.ifsc.id, { actor: OPS })
  assert.equal(state.auction1.reference_price_minor, String(1_040n * USD))
  await assert.rejects(m.auction.openAuction(state.ifsc.id, { actor: OPS }), /already open/)

  await assert.rejects(order(state.bilal, 'buy', 10, 1000), /category retail is not eligible/)
  await assert.rejects(order(state.fatima, 'buy', 10, 1300), /within ±15%/) // band is 884–1196
  await assert.rejects(order(state.dana, 'sell', 301, 1000), /Only 300 units are free/)

  state.o = {}
  state.o.eliSell = (await order(state.eli, 'sell', 100, 1000, 'eli-sell-1')).order
  const dup = await order(state.eli, 'sell', 100, 1000, 'eli-sell-1')
  assert.equal(dup.duplicate, true)
  const token = m.chain.chain().token(state.ifsc.token_address)
  assert.equal(await token.frozenTokens(state.eli.wallet), 100n)
  await assert.rejects(order(state.eli, 'buy', 5, 1000), /already have a sell order/) // self-trade prevention

  state.o.danaSell = (await order(state.dana, 'sell', 150, 1050)).order
  state.o.fatimaBuy = (await order(state.fatima, 'buy', 120, 1060)).order
  assert.deepEqual(await usd(state.fatima), { available: (150_000n - 127_200n) * USD, held: 127_200n * USD })
  await assert.rejects(order(state.fatima, 'buy', 200, 1100), (e) => e.code === 'insufficient_funds')
  state.o.gitaBuy = (await order(state.gita, 'buy', 80, 1040)).order
  const gitaExtra = (await order(state.gita, 'buy', 10, 1000)).order
  await m.auction.cancelOrder({ investorId: state.gita.id, orderId: gitaExtra.id })
  assert.deepEqual(await usd(state.gita), { available: (100_000n - 83_200n) * USD, held: 83_200n * USD })

  const rejected = await pool.query(`SELECT COUNT(*) AS n FROM ps_venue.events WHERE class_id = $1 AND type = 'OrderRejected'`, [state.ifsc.id])
  assert.ok(Number(rejected.rows[0].n) >= 5)
})

test('Rail B: the indicative price shows the uncross before it happens', async () => {
  const market = await m.auction.classMarket(pool, state.ifsc.id, { viewerId: state.fatima.id })
  // V(1050) = V(1060) = 120 with equal imbalance; 1050 is closer to the NAV of 1040.
  assert.equal(market.current.indicative.price, 1_050n * USD)
  assert.equal(market.current.indicative.volume, 120n)
  assert.equal(market.current.indicative.surplusSide, 'sell')
  assert.equal(market.myOrders.length, 1)
})

test('Rail B: the uncross clears at one price and every fill settles as DvP', async () => {
  const before = { eli: await usd(state.eli), dana: await usd(state.dana) }
  const res = await m.auction.uncrossAuction(state.auction1.id, { actor: OPS })
  assert.equal(res.auction.status, 'settled')
  assert.equal(res.auction.clearing_price_minor, String(1_050n * USD))
  assert.equal(res.auction.volume, '120')
  assert.deepEqual(res.fills.map((f) => [f.buy_order_id, f.sell_order_id, f.qty, f.status]), [
    [state.o.fatimaBuy.id, state.o.eliSell.id, '100', 'settled'], // best-priced sell first
    [state.o.fatimaBuy.id, state.o.danaSell.id, '20', 'settled'],
  ])

  const token = m.chain.chain().token(state.ifsc.token_address)
  assert.equal(await token.balanceOf(state.fatima.wallet), 120n)
  assert.equal(await token.balanceOf(state.eli.wallet), 100n)
  assert.equal(await token.balanceOf(state.dana.wallet), 280n)
  for (const w of [state.eli.wallet, state.dana.wallet]) assert.equal(await token.frozenTokens(w), 0n)

  // Buyer pays the clearing price, not the limit; sellers receive gross less the 0.25% fee.
  const fee = (g) => (g * 25n) / 10000n
  assert.deepEqual(await usd(state.fatima), { available: (150_000n - 126_000n) * USD, held: 0n })
  assert.equal((await usd(state.eli)).available - before.eli.available, 105_000n * USD - fee(105_000n * USD))
  assert.equal((await usd(state.dana)).available - before.dana.available, 21_000n * USD - fee(21_000n * USD))
  assert.deepEqual(await usd(state.gita), { available: 100_000n * USD, held: 0n }) // unfilled: hold returned
  assert.equal(await m.ledger.balanceOf(pool, m.ledger.acct.tradingFees('USD')), fee(105_000n * USD) + fee(21_000n * USD))

  const statuses = Object.fromEntries((await pool.query('SELECT id, status FROM ps_venue.orders WHERE auction_id = $1', [state.auction1.id]))
    .rows.map((r) => [r.id, r.status]))
  assert.equal(statuses[state.o.fatimaBuy.id], 'filled')
  assert.equal(statuses[state.o.eliSell.id], 'filled')
  assert.equal(statuses[state.o.danaSell.id], 'partially_filled')
  assert.equal(statuses[state.o.gitaBuy.id], 'expired')
  const lot = (await pool.query(`SELECT qty, cost_minor, source_type FROM ps_registry.lots WHERE investor_id = $1 AND class_id = $2`,
    [state.fatima.id, state.ifsc.id])).rows
  assert.deepEqual(lot.map((l) => [l.qty, l.source_type]), [['100', 'trade'], ['20', 'trade']])
  const tb = await m.ledger.trialBalance(pool)
  assert.equal(tb.byCcy.USD.balanced, true)
  assert.equal(tb.balanced, true)
})

test('Rail B: settlement is idempotent and the event log replays to the same state', async () => {
  const cash = await usd(state.eli)
  const again = await m.auction.settleAuction(state.auction1.id, { actor: OPS })
  assert.equal(again.auction.status, 'settled')
  assert.deepEqual(await usd(state.eli), cash)
  const replay = await m.auction.replayClass(pool, state.ifsc.id)
  assert.deepEqual(replay.mismatches, [])
  assert.equal(replay.ok, true)
  assert.equal(replay.fills, 2)
  const recon = (await m.views.syncAll()).find((r) => r.symbol === 'YAX-IFSC-A')
  assert.equal(recon.ok, true)
})

test('Rail B: a fill whose chain leg keeps failing is busted and both sides are made whole', async () => {
  const a2 = await m.auction.openAuction(state.ifsc.id, { actor: OPS })
  const sellOrder = (await order(state.eli, 'sell', 10, 1040)).order
  const buyOrder = (await order(state.fatima, 'buy', 10, 1040)).order
  const cashBefore = { eli: await usd(state.eli), fatima: await usd(state.fatima) }
  // The buyer's on-chain identity lapses after order entry, so transferFrozen reverts.
  const c = m.chain.chain()
  await (await c.registry.updateIdentity(state.fatima.wallet, 784, 1)).wait()
  const res = await m.auction.uncrossAuction(a2.id, { actor: OPS })
  assert.equal(res.auction.status, 'settled')
  assert.equal(res.fills[0].status, 'busted')
  assert.equal(res.fills[0].attempts, 3)
  assert.match(res.fills[0].last_error, /ReceiverNotVerified/)
  const token = c.token(state.ifsc.token_address)
  assert.equal(await token.frozenTokens(state.eli.wallet), 0n)
  assert.equal(await token.balanceOf(state.eli.wallet), 100n)
  assert.deepEqual(await usd(state.fatima), { available: cashBefore.fatima.available + cashBefore.fatima.held, held: 0n })
  assert.deepEqual(await usd(state.eli), cashBefore.eli)
  const s = (await pool.query('SELECT id, status FROM ps_venue.orders WHERE id = ANY($1)', [[sellOrder.id, buyOrder.id]])).rows
  assert.deepEqual(s.map((r) => r.status), ['expired', 'expired'])
  await (await c.registry.updateIdentity(state.fatima.wallet, 784, Math.floor(Date.now() / 1000) + 86400 * 365)).wait()
  assert.equal((await m.auction.replayClass(pool, state.ifsc.id)).ok, true)
  assert.equal((await m.ledger.trialBalance(pool)).balanced, true)
})

test('Rail B: the kill switch stops order entry and an ops cancel returns every hold', async () => {
  const a3 = await m.auction.openAuction(state.ifsc.id, { actor: OPS })
  await order(state.gita, 'buy', 10, 1040)
  await pool.query(`UPDATE ps_origination.security_classes SET trading_frozen = true, freeze_reason = 'surveillance alert' WHERE id = $1`, [state.ifsc.id])
  await assert.rejects(order(state.dana, 'sell', 10, 1040), /surveillance alert/)
  await assert.rejects(m.auction.uncrossAuction(a3.id, { actor: OPS }), /frozen/)
  const res = await m.auction.cancelAuction(a3.id, { actor: OPS, reason: 'surveillance alert' })
  assert.equal(res.auction.status, 'cancelled')
  assert.deepEqual(await usd(state.gita), { available: 100_000n * USD, held: 0n })
  await pool.query(`UPDATE ps_origination.security_classes SET trading_frozen = false, freeze_reason = NULL WHERE id = $1`, [state.ifsc.id])
})

test('Rail B: tampering with the venue event log is detected on replay', async () => {
  assert.equal((await m.auction.replayClass(pool, state.ifsc.id)).ok, true)
  const ev = (await pool.query(`SELECT seq, payload FROM ps_venue.events WHERE class_id = $1 AND type = 'AuctionUncrossed' ORDER BY seq LIMIT 1`,
    [state.ifsc.id])).rows[0]
  const edit = (payload) => pool.query(`
    ALTER TABLE ps_venue.events DISABLE TRIGGER venue_events_append_only;
    UPDATE ps_venue.events SET payload = '${JSON.stringify(payload)}' WHERE class_id = '${state.ifsc.id}' AND seq = ${ev.seq};
    ALTER TABLE ps_venue.events ENABLE TRIGGER venue_events_append_only;`)
  await edit({ ...ev.payload, price: String(1_100n * USD) })
  const bad = await m.auction.replayClass(pool, state.ifsc.id)
  assert.equal(bad.ok, false)
  assert.ok(bad.mismatches.some((x) => /hash chain/.test(x.msg)))
  await edit(ev.payload)
  assert.equal((await m.auction.replayClass(pool, state.ifsc.id)).ok, true)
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
