import { test } from 'node:test'
import assert from 'node:assert/strict'
import { uncross, curve } from '../src/propstock/uncross.js'

// Pure tests of the call-auction uncross (architecture §6.3). Prices are minor units.

let seq = 0
const buy = (id, qty, limit, owner = id) => ({ id, side: 'buy', qty, limit, seq: ++seq, owner })
const sell = (id, qty, limit, owner = id) => ({ id, side: 'sell', qty, limit, seq: ++seq, owner })
const fills = (r) => r.fills.map((f) => `${f.buyOrderId}>${f.sellOrderId}:${f.qty}`)

test('no cross when the best bid is below the best offer', () => {
  const r = uncross([buy('b1', 10, 95), sell('s1', 10, 105)], 100)
  assert.equal(r.crossed, false)
  assert.equal(r.price, null)
  assert.equal(r.volume, 0n)
  assert.deepEqual(r.fills, [])
})

test('no cross with only one side of the book, or no orders at all', () => {
  assert.equal(uncross([buy('b1', 10, 120), buy('b2', 5, 110)], 100).crossed, false)
  assert.equal(uncross([sell('s1', 10, 90)], 100).crossed, false)
  assert.equal(uncross([], 100).crossed, false)
})

test('a simple cross clears at the common price in full', () => {
  const r = uncross([buy('b1', 10, 100), sell('s1', 10, 100)], 100)
  assert.equal(r.price, 100n)
  assert.equal(r.volume, 10n)
  assert.equal(r.imbalance, 0n)
  assert.deepEqual(fills(r), ['b1>s1:10'])
})

test('the clearing price maximises executable volume', () => {
  // V(95) = min(30, 5) = 5, V(100) = min(20, 15) = 15, V(105) = min(10, 25) = 10
  const orders = [buy('b105', 10, 105), buy('b100', 10, 100), buy('b95', 10, 95),
    sell('s95', 5, 95), sell('s100', 10, 100), sell('s105', 10, 105)]
  const r = uncross(orders, 102)
  assert.equal(r.price, 100n)
  assert.equal(r.volume, 15n)
  assert.equal(r.imbalance, 5n)
  assert.equal(r.surplusSide, 'buy')
  // Buys fill best price first; the 100 bid is only partly filled.
  assert.equal(r.allocations.get('b105'), 10n)
  assert.equal(r.allocations.get('b100'), 5n)
  assert.equal(r.allocations.has('b95'), false)
  assert.deepEqual(fills(r), ['b105>s95:5', 'b105>s100:5', 'b100>s100:5'])
})

test('equal volume: the smaller imbalance wins over closeness to the reference price', () => {
  // V = 10 at 98, 101 and 102; imbalance 0 at 98, 5 at 101 and 102. Reference 102.
  const r = uncross([buy('b1', 10, 102), sell('s1', 10, 98), sell('s2', 5, 101)], 102)
  assert.equal(r.price, 98n)
  assert.equal(r.volume, 10n)
  assert.equal(r.imbalance, 0n)
})

test('equal volume and imbalance: the price closest to the reference (NAV) wins', () => {
  const book = () => [buy('b1', 10, 110), sell('s1', 10, 90)]
  assert.equal(uncross(book(), 100).price, 100n) // reference inside the range clears at NAV
  assert.equal(uncross(book(), 95).price, 95n)
  assert.equal(uncross(book(), 130).price, 110n) // reference above: nearest end
  assert.equal(uncross(book(), 50).price, 90n)
  for (const ref of [50, 95, 100, 130]) assert.equal(uncross(book(), ref).volume, 10n)
})

test('without a reference price the final tie-break is the lower price', () => {
  const r = uncross([buy('b1', 10, 110), sell('s1', 10, 90)], 0)
  assert.equal(r.price, 90n)
})

test('partial fills follow price then time priority on the long side', () => {
  // V(99) = min(15, 10) = 10; V(100) = min(15, 30) = 15 → 100. Sells are long by 15.
  const orders = [sell('s1', 10, 100), sell('s2', 10, 100), sell('s3', 10, 99), buy('b1', 15, 100)]
  const r = uncross(orders, 100)
  assert.equal(r.price, 100n)
  assert.equal(r.volume, 15n)
  assert.equal(r.surplusSide, 'sell')
  // s3 has the better price, then s1 beats s2 on time; s2 gets nothing.
  assert.equal(r.allocations.get('s3'), 10n)
  assert.equal(r.allocations.get('s1'), 5n)
  assert.equal(r.allocations.has('s2'), false)
  assert.deepEqual(fills(r), ['b1>s3:10', 'b1>s1:5'])
})

test('fills conserve quantity: each side sums to the volume and to each allocation', () => {
  const orders = [buy('b1', 7, 104), buy('b2', 13, 103), buy('b3', 9, 101), buy('b4', 4, 99),
    sell('s1', 6, 98), sell('s2', 11, 100), sell('s3', 8, 102), sell('s4', 20, 105)]
  const r = uncross(orders, 100)
  assert.ok(r.crossed)
  const sum = (pred) => r.fills.filter(pred).reduce((s, f) => s + f.qty, 0n)
  assert.equal(sum(() => true), r.volume)
  for (const [id, q] of r.allocations) assert.equal(sum((f) => f.buyOrderId === id || f.sellOrderId === id), q)
  for (const o of orders) {
    const q = r.allocations.get(o.id) || 0n
    assert.ok(q <= BigInt(o.qty))
    if (q > 0n) assert.ok(o.side === 'buy' ? BigInt(o.limit) >= r.price : BigInt(o.limit) <= r.price)
  }
})

test('the result does not depend on the order the book is read in', () => {
  const orders = [buy('b1', 7, 104), buy('b2', 13, 103), buy('b3', 9, 103), sell('s1', 6, 98), sell('s2', 11, 103), sell('s3', 8, 103)]
  const a = uncross(orders, 101)
  const b = uncross([...orders].reverse(), 101)
  assert.equal(a.price, b.price)
  assert.deepEqual(fills(a), fills(b))
})

test('zero-quantity orders are ignored and string inputs are accepted', () => {
  const r = uncross([{ id: 'b0', side: 'buy', qty: '0', limit: '200', seq: 1 }, { id: 'b1', side: 'buy', qty: '5', limit: '100', seq: 2 },
    { id: 's1', side: 'sell', qty: '5', limit: '100', seq: 3 }], '100')
  assert.deepEqual(fills(r), ['b1>s1:5'])
})

test('a self-match is refused rather than executed', () => {
  assert.throws(() => uncross([buy('b1', 5, 100, 'alice'), sell('s1', 5, 100, 'alice')], 100), /self-match/)
})

test('the curve reports demand and supply at each candidate price', () => {
  const pts = curve([buy('b1', 10, 105), sell('s1', 4, 95)], 100)
  assert.deepEqual(pts.map((p) => [p.price, p.buy, p.sell, p.volume]), [[95n, 10n, 4n, 4n], [100n, 10n, 4n, 4n], [105n, 10n, 4n, 4n]])
})
