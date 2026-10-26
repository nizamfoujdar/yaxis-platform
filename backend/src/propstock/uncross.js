// Uniform-price call-auction uncross (architecture §6.3). Pure and deterministic: the same
// orders and reference price always give the same price, volume and fills, which is what lets
// the per-class event log be replayed and every past auction re-derived.
//
// Order: { id, side: 'buy'|'sell', qty, limit, seq, owner } with qty/limit as BigInt-compatible
// integers (units, minor currency units) and seq the order's time priority (lower = earlier).
//
// Price selection, over candidates = every limit price plus the reference price:
//   1. maximise executable volume V(p) = min(Σ buy qty with limit ≥ p, Σ sell qty with limit ≤ p)
//   2. then minimise the imbalance |buy(p) − sell(p)|
//   3. then the price closest to the reference price (NAV)
//   4. then the lower price (final, deterministic tie-break)
// Between two adjacent limit prices volume can only be equal or lower than at the ends, so the
// reference price is the only interior point worth testing: it wins rule 3 whenever it ties.
//
// Allocation at the clearing price is price-time priority on both sides: buys by highest
// limit then earliest seq, sells by lowest limit then earliest seq. The short side fills in
// full; the long side fills in priority order until the volume runs out. Fills then pair the
// two allocated queues in that same order.

const big = (v) => (typeof v === 'bigint' ? v : BigInt(v ?? 0))
const abs = (v) => (v < 0n ? -v : v)

function normalise(orders) {
  return orders
    .map((o) => ({ ...o, qty: big(o.qty), limit: big(o.limit), seq: Number(o.seq) }))
    .filter((o) => o.qty > 0n)
}

const buyPriority = (a, b) => (a.limit === b.limit ? a.seq - b.seq : a.limit > b.limit ? -1 : 1)
const sellPriority = (a, b) => (a.limit === b.limit ? a.seq - b.seq : a.limit < b.limit ? -1 : 1)

/** Demand and supply at every candidate price, ascending. */
export function curve(orders, referencePrice) {
  const os = normalise(orders)
  const ref = big(referencePrice)
  const prices = [...new Set([...os.map((o) => o.limit), ...(ref > 0n ? [ref] : [])].map(String))]
    .map(BigInt).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  return prices.map((p) => {
    let buy = 0n
    let sell = 0n
    for (const o of os) {
      if (o.side === 'buy' && o.limit >= p) buy += o.qty
      if (o.side === 'sell' && o.limit <= p) sell += o.qty
    }
    const volume = buy < sell ? buy : sell
    return { price: p, buy, sell, volume, imbalance: abs(buy - sell) }
  })
}

function better(a, b, ref) {
  if (a.volume !== b.volume) return a.volume > b.volume
  if (a.imbalance !== b.imbalance) return a.imbalance < b.imbalance
  const da = abs(a.price - ref)
  const db = abs(b.price - ref)
  if (da !== db) return da < db
  return a.price < b.price
}

function allocate(queue, volume) {
  const out = []
  let left = volume
  for (const o of queue) {
    if (left === 0n) break
    const q = o.qty < left ? o.qty : left
    out.push({ order: o, qty: q })
    left -= q
  }
  return out
}

/**
 * Returns { crossed, price, volume, imbalance, buyVolume, sellVolume, surplusSide, fills,
 * allocations } where fills = [{ buyOrderId, sellOrderId, qty }] and allocations maps order
 * id → allocated qty. When nothing crosses, crossed is false and price is null.
 */
export function uncross(orders, referencePrice) {
  const os = normalise(orders)
  const ref = big(referencePrice)
  const none = {
    crossed: false, price: null, volume: 0n, imbalance: 0n, buyVolume: 0n, sellVolume: 0n,
    surplusSide: null, fills: [], allocations: new Map(),
  }
  let best = null
  for (const pt of curve(os, ref)) {
    if (pt.volume === 0n) continue
    if (!best || better(pt, best, ref)) best = pt
  }
  if (!best) return none

  const buys = os.filter((o) => o.side === 'buy' && o.limit >= best.price).sort(buyPriority)
  const sells = os.filter((o) => o.side === 'sell' && o.limit <= best.price).sort(sellPriority)
  const buyAlloc = allocate(buys, best.volume)
  const sellAlloc = allocate(sells, best.volume)

  const fills = []
  let i = 0
  let j = 0
  let bLeft = buyAlloc[0]?.qty ?? 0n
  let sLeft = sellAlloc[0]?.qty ?? 0n
  while (i < buyAlloc.length && j < sellAlloc.length) {
    const q = bLeft < sLeft ? bLeft : sLeft
    const b = buyAlloc[i].order
    const s = sellAlloc[j].order
    if (b.owner !== undefined && b.owner === s.owner) {
      // The pre-trade gate rejects an order when its owner already has one on the other side,
      // so this cannot happen in a live auction. Fail loudly rather than self-match.
      throw new Error(`self-match between orders ${b.id} and ${s.id}`)
    }
    fills.push({ buyOrderId: b.id, sellOrderId: s.id, qty: q })
    bLeft -= q
    sLeft -= q
    if (bLeft === 0n) { i += 1; bLeft = buyAlloc[i]?.qty ?? 0n }
    if (sLeft === 0n) { j += 1; sLeft = sellAlloc[j]?.qty ?? 0n }
  }

  const allocations = new Map()
  for (const a of [...buyAlloc, ...sellAlloc]) allocations.set(a.order.id, a.qty)
  return {
    crossed: true,
    price: best.price,
    volume: best.volume,
    imbalance: best.imbalance,
    buyVolume: best.buy,
    sellVolume: best.sell,
    surplusSide: best.buy > best.sell ? 'buy' : best.sell > best.buy ? 'sell' : null,
    fills,
    allocations,
  }
}
