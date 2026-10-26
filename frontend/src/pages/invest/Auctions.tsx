import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { call, dateTime, hasSession, money, newKey, toMinor, units, type AuctionClass, type ClassMarket } from '../../lib/propstock'
import { btnGhost, btnPrimary, Eyebrow, inputCls, InvestNav, labelCls, Notice, Pill, Section, Stat, Table, Td } from '../../components/propstock/ui'

// Rail B (GIFT IFSC) periodic call auctions: order entry and the live auction view. Orders
// collect while the call is open; one uniform price then clears as much volume as possible.
// Only the indicative price and imbalance are public, never the book itself.

type Msg = { tone: 'error' | 'success'; text: string } | null

function bandOf(m: ClassMarket) {
  const ref = BigInt(m.current?.reference_price_minor || m.class.nav_minor)
  const pct = BigInt(m.current?.band_pct ?? m.rules.bandPct)
  return { lo: (ref * (100n - pct) + 99n) / 100n, hi: (ref * (100n + pct)) / 100n, ref, pct }
}

function OrderForm({ m, onDone }: { m: ClassMarket; onDone: (msg: Msg) => void }) {
  const ccy = m.class.ccy
  const band = bandOf(m)
  const [side, setSide] = useState<'buy' | 'sell'>('buy')
  const [qty, setQty] = useState('')
  const [price, setPrice] = useState((Number(band.ref) / 100).toFixed(2))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const limit = toMinor(price)
  const notional = limit && /^\d+$/.test(qty) ? BigInt(qty) * BigInt(limit) : null

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr('')
    if (!/^\d+$/.test(qty) || qty === '0') { setErr('Enter a whole number of units.'); return }
    if (!limit) { setErr('Enter a valid limit price.'); return }
    setBusy(true)
    const r = await call('/orders', { who: 'investor', idempotencyKey: newKey(),
      body: { class_id: m.class.id, side, qty, limit_price_minor: limit } })
    setBusy(false)
    if (r.ok) { setQty(''); onDone({ tone: 'success', text: side === 'buy'
      ? `Buy order for ${units(qty)} units accepted. ${money(notional, ccy)} is held until the auction settles.`
      : `Sell order for ${units(qty)} units accepted. The units are frozen on-chain until the auction settles.` }) }
    else setErr(r.error!)
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <div role="radiogroup" aria-label="Side" className="grid grid-cols-2 border border-[var(--ink)]/30">
        {(['buy', 'sell'] as const).map((s) => (
          <button key={s} type="button" role="radio" aria-checked={side === s} onClick={() => setSide(s)}
            className={`py-2.5 text-[11px] tracking-[0.2em] uppercase font-bold ${side === s ? 'bg-[var(--ink)] text-[var(--cream)]' : 'text-[var(--ink)]/60'}`}>{s}</button>
        ))}
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        <div><label htmlFor="ord-qty" className={labelCls}>Units</label>
          <input id="ord-qty" inputMode="numeric" className={inputCls} value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ''))} /></div>
        <div><label htmlFor="ord-px" className={labelCls}>Limit price per unit ({ccy})</label>
          <input id="ord-px" inputMode="decimal" className={inputCls} value={price} onChange={(e) => setPrice(e.target.value)} /></div>
      </div>
      <p className="text-xs text-[var(--ink)]/60">Allowed range {money(band.lo, ccy)} – {money(band.hi, ccy)} (±{String(band.pct)}% of NAV {money(band.ref, ccy)}).
        {side === 'buy' ? ' You pay the clearing price, never more than your limit.' : ' You receive the clearing price, never less than your limit, less the platform fee.'}</p>
      {notional !== null && <p className="text-sm">{side === 'buy' ? 'Cash to hold' : 'Value at limit'}: <strong className="tabular-nums">{money(notional, ccy)}</strong></p>}
      {err && <Notice tone="error">{err}</Notice>}
      <button className={btnPrimary} disabled={busy}>{busy ? 'Checking…' : `Place ${side} order`}</button>
    </form>
  )
}

function ClassView({ classId, onBack }: { classId: string; onBack: () => void }) {
  const [m, setM] = useState<ClassMarket | null>(null)
  const [msg, setMsg] = useState<Msg>(null)
  const [busy, setBusy] = useState('')
  async function load() {
    const r = await call<ClassMarket>(`/auctions/${classId}`, { who: 'investor' })
    if (r.ok) setM(r.data!); else setMsg({ tone: 'error', text: r.error! })
  }
  useEffect(() => { load(); const t = setInterval(load, 10_000); return () => clearInterval(t) }, [classId]) // eslint-disable-line react-hooks/exhaustive-deps

  async function cancel(id: string) {
    setBusy(id); setMsg(null)
    const r = await call(`/orders/${id}/cancel`, { who: 'investor', body: {} })
    setBusy('')
    setMsg(r.ok ? { tone: 'success', text: 'Order cancelled; the hold is released.' } : { tone: 'error', text: r.error! })
    load()
  }

  if (!m) return <p className="text-sm text-[var(--ink)]/50">{msg?.text || 'Loading…'}</p>
  const ccy = m.class.ccy
  const cur = m.current
  const ind = cur?.indicative
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <button className="text-xs underline text-[var(--ink)]/60 mb-2" onClick={onBack}>← All auction classes</button>
          <div className="font-mono text-xs text-[var(--gold)]">{m.class.symbol}</div>
          <h1 className="font-display text-3xl break-words">{m.class.asset_name}</h1>
          <p className="text-sm text-[var(--ink)]/60">{m.class.name}{m.class.city ? ` · ${m.class.city}` : ''}</p>
        </div>
        <div className="flex gap-2 items-center">
          {m.class.trading_frozen && <Pill status="frozen" label={`Halted: ${m.class.freeze_reason || 'kill switch'}`} />}
          {cur ? <Pill status={cur.status} label={cur.status === 'open' ? `Auction #${cur.auction_no} open` : undefined} /> : <Pill status="closed" label="No auction open" />}
        </div>
      </div>

      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6 border border-[var(--ink)]/15 bg-[var(--cream)] p-6">
        <Stat label="NAV per unit" value={money(m.class.nav_minor, ccy)} sub={`Valued ${dateTime(m.class.nav_at)}`} />
        <Stat label="Indicative price" value={ind?.price ? money(ind.price, ccy) : '—'}
          sub={cur?.status === 'open' ? (ind?.price ? 'If the call ended now' : 'Buy and sell interest do not cross yet') : 'Shown while a call is open'} />
        <Stat label="Indicative volume" value={ind ? `${units(ind.volume)} units` : '—'}
          sub={ind?.surplusSide ? `${units(ind.imbalance)} units surplus on the ${ind.surplusSide} side` : ind ? 'Balanced' : undefined} />
        <Stat label="Last clearing price" value={m.last?.clearing_price_minor ? money(m.last.clearing_price_minor, ccy) : '—'}
          sub={m.last ? `Auction #${m.last.auction_no}, ${units(m.last.volume)} units` : 'No completed auction yet'} />
      </div>

      <div className="grid lg:grid-cols-[1fr_1.3fr] gap-6">
        <Section title="Place an order">
          {cur?.status === 'open' && !m.class.trading_frozen
            ? <OrderForm m={m} onDone={(x) => { setMsg(x); load() }} />
            : <p className="text-sm text-[var(--ink)]/65">Orders open when the next auction starts{cur?.status === 'uncrossed' ? '; the last one is settling now' : ''}.</p>}
          <ul className="mt-5 text-xs text-[var(--ink)]/60 grid gap-1 border-t border-[var(--ink)]/10 pt-4">
            <li>One price for everyone, chosen to trade the most units; ties go to the smaller imbalance, then the price nearest NAV.</li>
            <li>Better prices fill first; at the same price, earlier orders fill first. Unfilled orders expire when the call ends.</li>
            <li>{(m.rules.tradeFeeBps / 100).toFixed(2)}% fee, paid by the seller. Settlement is same-day in {ccy} through the IFSC Banking Unit.</li>
          </ul>
        </Section>

        <Section title="Your orders">
          <Table head={['Auction', 'Side', 'Units', 'Limit', 'Filled', 'Status', '']} empty="No orders in this class yet.">
            {m.myOrders.map((o) => (
              <tr key={o.id}>
                <Td>#{o.auction_no}</Td><Td className="uppercase">{o.side}</Td><Td>{units(o.qty)}</Td><Td>{money(o.limit_price_minor, ccy)}</Td>
                <Td>{units(o.settled_qty)}{o.clearing_price_minor && BigInt(o.settled_qty) > 0n ? <span className="text-xs text-[var(--ink)]/55"> @ {money(o.clearing_price_minor, ccy)}</span> : null}</Td>
                <Td><Pill status={o.status} /></Td>
                <Td>{o.status === 'open' && <button className={btnGhost} disabled={busy === o.id} onClick={() => cancel(o.id)}>Cancel</button>}</Td>
              </tr>
            ))}
          </Table>
        </Section>
      </div>

      <Section title="Auction results">
        <Table head={['Auction', 'Opened', 'Status', 'Clearing price', 'Volume', 'Imbalance']} empty="No auctions yet.">
          {m.history.map((a) => (
            <tr key={a.id}><Td>#{a.auction_no}</Td><Td>{dateTime(a.opened_at)}</Td><Td><Pill status={a.status} /></Td>
              <Td>{a.clearing_price_minor ? money(a.clearing_price_minor, ccy) : a.status === 'open' ? '—' : 'No cross'}</Td>
              <Td>{a.volume != null ? units(a.volume) : '—'}</Td><Td>{a.imbalance != null ? units(a.imbalance) : '—'}</Td></tr>
          ))}
        </Table>
      </Section>
    </div>
  )
}

export default function Auctions() {
  const [classes, setClasses] = useState<AuctionClass[] | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [err, setErr] = useState('')
  const signedIn = hasSession('investor')
  useEffect(() => {
    if (!signedIn) return
    call<{ classes: AuctionClass[] }>('/auctions', { who: 'investor' }).then((r) => {
      if (r.ok) setClasses(r.data!.classes); else setErr(r.error!)
    })
  }, [signedIn, selected])

  return (
    <main>
      <InvestNav />
      <div className="max-w-7xl mx-auto px-6 py-10 grid gap-8">
        {selected ? <ClassView classId={selected} onBack={() => setSelected(null)} /> : (
          <>
            <div className="grid md:grid-cols-[1.4fr_1fr] gap-8 items-end">
              <div>
                <Eyebrow>GIFT IFSC · Rail B</Eyebrow>
                <h1 className="font-display text-4xl mb-3">Periodic auctions for completed income assets</h1>
                <p className="text-[var(--ink)]/70 max-w-xl">Orders collect during each call window and clear together at one fair price.
                  Your cash or units are reserved when you place an order, so every matched trade settles in full: units move on-chain and dollars move in the same step.</p>
              </div>
              <ul className="text-sm text-[var(--ink)]/70 border-l border-[var(--gold)] pl-5 grid gap-1.5">
                <li>For accredited NRI, OCI and foreign investors</li>
                <li>Prices settle in US dollars, within ±15% of the latest NAV</li>
                <li>Fund your USD account by SWIFT transfer to the IFSC Banking Unit</li>
              </ul>
            </div>
            {!signedIn && <Notice><Link to="/invest/account" className="underline text-[var(--terra)]">Sign in</Link> to see auctions and trade.</Notice>}
            {err && <Notice tone="error">{err}</Notice>}
            {signedIn && (
              <Table head={['Class', 'NAV', 'Last price', 'Auction', '']} empty={classes ? 'No auction classes are live yet.' : 'Loading…'}>
                {(classes || []).map((c) => (
                  <tr key={c.id}>
                    <Td><div className="font-mono text-xs text-[var(--gold)]">{c.symbol}</div><div>{c.asset_name}</div></Td>
                    <Td>{money(c.nav_minor, c.ccy)}</Td><Td>{c.last_price ? money(c.last_price, c.ccy) : '—'}</Td>
                    <Td>{c.trading_frozen ? <Pill status="frozen" label="Halted" /> : c.auction_status
                      ? <Pill status={c.auction_status} label={c.auction_status === 'open' ? `#${c.auction_no} open` : undefined} /> : <span className="text-xs text-[var(--ink)]/55">Between auctions</span>}</Td>
                    <Td className="text-right"><button className={c.auction_status === 'open' ? btnPrimary : btnGhost} onClick={() => setSelected(c.id)}>
                      {c.auction_status === 'open' ? 'Trade' : 'View'}</button></Td>
                  </tr>
                ))}
              </Table>
            )}
          </>
        )}
      </div>
    </main>
  )
}
