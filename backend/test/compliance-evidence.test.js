import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { resetPropstock, pool } from './helpers.js'
import { withTx } from '../src/propstock/db.js'
import { evaluate, loadPack } from '../src/propstock/compliance.js'
import { append, verifyChain, merkleRoot } from '../src/propstock/evidence.js'

before(resetPropstock)
after(() => pool.end())

const pack = loadPack('india-rail-c')
const future = new Date(Date.now() + 86400e3).toISOString()
const investor = (o = {}) => ({ id: 'i1', kyc_status: 'approved', kyc_expires_at: future, residency: 'IN', fema_status: 'resident', category: 'retail', ...o })
const cls = (o = {}) => ({ id: 'c1', max_holders: 200, max_units_per_holder: 1000, trading_frozen: false, ...o })
const offering = (o = {}) => ({ id: 'o1', status: 'open', min_units: 10, max_units_per_investor: 500, ...o })
const sub = (o = {}) => ({ investor: investor(), cls: cls(), offering: offering(), units: 50, holderCount: 3, currentUnits: 0, isExistingHolder: false, ...o })

test('a verified resident can subscribe within limits', () => {
  assert.equal(evaluate(pack, 'subscribe', sub()).allow, true)
})

test('subscription denials explain themselves', () => {
  const codes = (ctx) => evaluate(pack, 'subscribe', ctx).reasons.map((r) => r.code)
  assert.deepEqual(codes(sub({ investor: investor({ kyc_status: 'submitted' }) })), ['kyc_not_approved'])
  assert.deepEqual(codes(sub({ investor: investor({ kyc_expires_at: '2020-01-01' }) })), ['kyc_expired'])
  assert.deepEqual(codes(sub({ investor: investor({ residency: 'US' }) })), ['residency_blocked'])
  assert.deepEqual(codes(sub({ units: 5 })), ['below_min_ticket'])
  assert.deepEqual(codes(sub({ units: 400, alreadyRequested: 200 })), ['above_max_ticket'])
  assert.deepEqual(codes(sub({ holderCount: 200 })), ['max_holders'])
  assert.deepEqual(codes(sub({ holderCount: 200, isExistingHolder: true, currentUnits: 10 })), [])
  assert.deepEqual(codes(sub({ cls: cls({ trading_frozen: true }) })), ['class_frozen'])
})

test('listing respects lock-ups and the price band', () => {
  const base = { investor: investor(), cls: cls(), units: 10, unlockedUnits: 20, referencePrice: 10000, price: 10000 }
  assert.equal(evaluate(pack, 'list', base).allow, true)
  assert.deepEqual(evaluate(pack, 'list', { ...base, unlockedUnits: 5 }).reasons.map((r) => r.code), ['locked'])
  assert.deepEqual(evaluate(pack, 'list', { ...base, price: 11600 }).reasons.map((r) => r.code), ['price_band'])
  assert.equal(evaluate(pack, 'list', { ...base, price: 8500 }).allow, true)
})

test('only existing holders can buy during the ROFR window', () => {
  const base = { investor: investor(), cls: cls(), units: 10, holderCount: 5, currentUnits: 0, isSeller: false,
    listing: { id: 'l1', status: 'rofr' } }
  assert.deepEqual(evaluate(pack, 'buy', { ...base, isExistingHolder: false }).reasons.map((r) => r.code), ['rofr_window'])
  assert.equal(evaluate(pack, 'buy', { ...base, isExistingHolder: true, currentUnits: 5 }).allow, true)
  assert.equal(evaluate(pack, 'buy', { ...base, listing: { id: 'l1', status: 'open' }, isExistingHolder: false }).allow, true)
  assert.ok(evaluate(pack, 'buy', { ...base, isSeller: true, isExistingHolder: true }).reasons.some((r) => r.code === 'self_trade'))
})

test('evidence chain verifies and detects tampering', async () => {
  for (let i = 0; i < 5; i++) {
    await withTx((db) => append(db, { actor: 'ops@test', action: 'gate.approved', subject: `asset:${i}`, payload: { gate: i, amount: 10n ** 20n } }))
  }
  const ok = await verifyChain(pool)
  assert.equal(ok.ok, true)
  assert.equal(ok.checked, 5)

  await pool.query('ALTER TABLE ps_compliance.evidence DISABLE TRIGGER evidence_append_only')
  await pool.query(`UPDATE ps_compliance.evidence SET payload = '{"gate":99}' WHERE seq = (SELECT MIN(seq) + 2 FROM ps_compliance.evidence)`)
  await pool.query('ALTER TABLE ps_compliance.evidence ENABLE TRIGGER evidence_append_only')
  const bad = await verifyChain(pool)
  assert.equal(bad.ok, false)
  assert.ok(bad.brokenAt > 0)
})

test('merkle root is deterministic', () => {
  const h = ['a'.repeat(64), 'b'.repeat(64), 'c'.repeat(64)]
  assert.equal(merkleRoot(h), merkleRoot([...h]))
  assert.notEqual(merkleRoot(h), merkleRoot(h.slice(0, 2)))
})
