import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { resetPropstock, makeInvestor, pool } from './helpers.js'
import { withTx } from '../src/propstock/db.js'
import { post, acct, hold, releaseHold, settleHold, cashOf, trialBalance, balanceOf } from '../src/propstock/ledger.js'

before(resetPropstock)
after(() => pool.end())

const deposit = (db, investorId, amount, key) => post(db, {
  kind: 'deposit', idempotencyKey: key,
  lines: [{ account: acct.escrow(), amount }, { account: acct.available(investorId), amount: -BigInt(amount) }],
})

test('deposits credit investor cash and balance the books', async () => {
  const inv = await makeInvestor()
  await withTx((db) => deposit(db, inv.id, 500000n, 'dep-1'))
  const cash = await cashOf(pool, inv.id)
  assert.equal(cash.available, 500000n)
  assert.equal((await trialBalance(pool)).balanced, true)
})

test('entries are idempotent by key', async () => {
  const inv = await makeInvestor()
  await withTx((db) => deposit(db, inv.id, 1000n, 'dep-same'))
  const r = await withTx((db) => deposit(db, inv.id, 1000n, 'dep-same'))
  assert.equal(r.duplicate, true)
  assert.equal((await cashOf(pool, inv.id)).available, 1000n)
})

test('unbalanced entries are rejected', async () => {
  await assert.rejects(
    withTx((db) => post(db, { kind: 'bad', idempotencyKey: 'bad-1', lines: [
      { account: acct.escrow(), amount: 10n }, { account: acct.tdsPayable(), amount: -9n }] })),
    /unbalanced/)
})

test('investor cash cannot go negative', async () => {
  const inv = await makeInvestor()
  await withTx((db) => deposit(db, inv.id, 100n, 'dep-small'))
  await assert.rejects(
    withTx((db) => hold(db, { investorId: inv.id, amount: 101n, refType: 't', refId: 'x', idempotencyKey: 'h-over' })),
    (e) => e.code === 'insufficient_funds')
  assert.equal((await cashOf(pool, inv.id)).available, 100n)
})

test('holds move cash aside and release or settle with remainder back', async () => {
  const inv = await makeInvestor()
  await withTx((db) => deposit(db, inv.id, 10000n, 'dep-h'))
  const h1 = await withTx((db) => hold(db, { investorId: inv.id, amount: 4000n, refType: 't', refId: '1', idempotencyKey: 'h1' }))
  assert.deepEqual(await cashOf(pool, inv.id), { available: 6000n, held: 4000n })
  await withTx((db) => releaseHold(db, h1))
  assert.deepEqual(await cashOf(pool, inv.id), { available: 10000n, held: 0n })

  const h2 = await withTx((db) => hold(db, { investorId: inv.id, amount: 5000n, refType: 't', refId: '2', idempotencyKey: 'h2' }))
  await withTx((db) => settleHold(db, h2, {
    kind: 'settle', idempotencyKey: 'h2-settle', credits: [{ account: acct.spvPayable('c1'), amount: 3000n }] }))
  assert.deepEqual(await cashOf(pool, inv.id), { available: 7000n, held: 0n })
  assert.equal(await balanceOf(pool, acct.spvPayable('c1')), 3000n)
  await assert.rejects(withTx((db) => releaseHold(db, h2)), /settled/)
  assert.equal((await trialBalance(pool)).balanced, true)
})

test('postings are append-only', async () => {
  await assert.rejects(pool.query('DELETE FROM ps_ledger.postings'), /append-only/)
})
