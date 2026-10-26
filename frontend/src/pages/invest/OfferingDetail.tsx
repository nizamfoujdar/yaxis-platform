import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { call, hasSession, money, newKey, units, shortAddr, type Me, type Offering } from '../../lib/propstock'
import { btnPrimary, Eyebrow, inputCls, InvestNav, labelCls, Notice, Pill, Stat } from '../../components/propstock/ui'

export default function OfferingDetail() {
  const { id } = useParams()
  const [o, setO] = useState<Offering | null>(null)
  const [me, setMe] = useState<Me | null>(null)
  const [qty, setQty] = useState('')
  const [err, setErr] = useState('')
  const [done, setDone] = useState('')
  const [busy, setBusy] = useState(false)
  const [key, setKey] = useState(newKey)

  async function load() {
    const r = await call<{ offering: Offering }>(`/offerings/${id}`)
    if (r.ok) setO(r.data!.offering); else setErr(r.error!)
    if (hasSession('investor')) {
      const m = await call<Me>('/me', { who: 'investor' })
      if (m.ok) setMe(m.data!)
    }
  }
  useEffect(() => { load() }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (o && !qty) setQty(o.min_units) }, [o]) // eslint-disable-line react-hooks/exhaustive-deps

  const amount = useMemo(() => {
    if (!o || !/^\d+$/.test(qty)) return null
    return (BigInt(qty) * BigInt(o.unit_price_minor)).toString()
  }, [o, qty])

  async function subscribe() {
    setErr(''); setDone('')
    if (!o || !/^\d+$/.test(qty) || BigInt(qty) < BigInt(o.min_units)) {
      setErr(`Enter at least ${o?.min_units} units.`); return
    }
    setBusy(true)
    const r = await call<{ subscription: { units_requested: string } }>(`/offerings/${o.id}/subscribe`, {
      who: 'investor', body: { units: qty }, idempotencyKey: key,
    })
    setBusy(false)
    if (!r.ok) { setErr(r.error!); return }
    setDone(`Subscription received for ${units(qty)} units. ${money(amount, o.ccy)} is held in escrow until the offering closes.`)
    setKey(newKey())
    load()
  }

  if (err && !o) return <main><InvestNav /><div className="max-w-3xl mx-auto px-6 py-16"><Notice tone="error">{err}</Notice></div></main>
  if (!o) return <main><InvestNav /><p className="max-w-3xl mx-auto px-6 py-16 text-sm text-[var(--ink)]/50">Loading…</p></main>

  const remainingForMe = BigInt(o.max_units_per_investor)
  const kycOk = me?.investor.kyc_status === 'approved'
  const cashOk = me && amount ? BigInt(me.cash.available) >= BigInt(amount) : false

  return (
    <main>
      <InvestNav />
      <div className="max-w-7xl mx-auto px-6 py-10 grid lg:grid-cols-[1.5fr_1fr] gap-10">
        <article className="grid gap-8 min-w-0">
          <div>
            <Link to="/invest" className="text-xs text-[var(--ink)]/60 hover:text-[var(--terra)]">← All offerings</Link>
            <div className="flex items-center gap-3 mt-4 mb-2"><Pill status={o.status} /><span className="font-mono text-xs text-[var(--gold)]">{o.symbol}</span></div>
            <h1 className="font-display text-4xl leading-tight mb-2" style={{ textWrap: 'balance' }}>{o.asset_name}</h1>
            <p className="text-sm text-[var(--ink)]/60">{[o.micro_market, o.city].filter(Boolean).join(', ')} · Issuer {o.spv_name}</p>
          </div>
          {o.hero_image && <img src={o.hero_image} alt="" className="w-full aspect-[16/8] object-cover" />}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 border-y border-[var(--ink)]/15 py-6">
            <Stat label="Price per unit" value={money(o.unit_price_minor, o.ccy)} />
            <Stat label="Units offered" value={units(o.units_offered)} sub={`of ${units(o.total_units)} total`} />
            <Stat label="Estimated yield" value={o.expected_yield ? `${o.expected_yield}%` : '—'} sub="before TDS" />
            <Stat label="Lock-up" value={`${o.lockup_days} days`} sub="from allotment" />
          </div>
          <div className="grid md:grid-cols-2 gap-8 text-sm leading-relaxed text-[var(--ink)]/80">
            <div>
              <h2 className="font-display text-xl mb-2 text-[var(--ink)]">What you own</h2>
              <p>Shares in {o.spv_name}, the company that holds the property. The blockchain token records your shareholding; it is not
                the property title itself. The title stays registered in the SPV's name.</p>
            </div>
            <div>
              <h2 className="font-display text-xl mb-2 text-[var(--ink)]">How allocation works</h2>
              <p>{o.allocation_rule === 'pro_rata'
                ? 'If requests exceed the units offered, every subscriber gets the same share of their request, rounded down. Unallocated cash goes straight back to your balance.'
                : 'Units are allocated first come, first served until the offering is full.'}</p>
            </div>
            <div>
              <h2 className="font-display text-xl mb-2 text-[var(--ink)]">Distributions</h2>
              <p>Rent, net of property costs and fees, is paid quarterly to your Propstock cash balance after TDS
                (10% for residents and 20% for NRIs in this pilot, before treaty claims).</p>
            </div>
            <div>
              <h2 className="font-display text-xl mb-2 text-[var(--ink)]">On-chain record</h2>
              <p className="break-all">Token contract <span className="font-mono text-xs">{shortAddr(o.token_address)}</span>.
                Offer document hash <span className="font-mono text-xs">{o.document_hash.slice(0, 18)}…</span>, stored on-chain so the terms cannot change silently.</p>
            </div>
          </div>
        </article>

        <aside className="lg:sticky lg:top-24 self-start border border-[var(--ink)] bg-[var(--cream)] p-6 grid gap-5">
          <div>
            <Eyebrow>Subscribe</Eyebrow>
            <p className="text-sm text-[var(--ink)]/65">{units(o.units_requested)} units requested by {o.subscribers} investor(s).</p>
          </div>
          {o.status !== 'open' && <Notice>This offering is {o.status}. New subscriptions are closed.</Notice>}
          {o.status === 'open' && !me && (
            <Notice>To subscribe, <Link to="/invest/account" className="underline text-[var(--terra)]">create an account or sign in</Link> and complete KYC.</Notice>
          )}
          {o.status === 'open' && me && !kycOk && (
            <Notice>Your KYC is {me.investor.kyc_status}. <Link to="/invest/account" className="underline text-[var(--terra)]">Finish verification</Link> to subscribe.</Notice>
          )}
          {o.status === 'open' && me && kycOk && (
            <>
              <div>
                <label htmlFor="qty" className={labelCls}>Units (min {o.min_units}, max {remainingForMe.toString()})</label>
                <input id="qty" inputMode="numeric" className={inputCls} value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ''))} />
              </div>
              <dl className="grid gap-1.5 text-sm tabular-nums">
                <div className="flex justify-between"><dt className="text-[var(--ink)]/60">Amount to hold</dt><dd className="font-semibold">{money(amount, o.ccy)}</dd></div>
                <div className="flex justify-between"><dt className="text-[var(--ink)]/60">Your available cash</dt><dd>{money(o.ccy === 'USD' ? me.cashByCcy?.USD.available : me.cash.available, o.ccy)}</dd></div>
              </dl>
              {!cashOk && amount && <Notice>Not enough cash. Add funds from <Link to="/invest/account" className="underline text-[var(--terra)]">your account</Link>.</Notice>}
              <button className={btnPrimary} disabled={busy || !cashOk} onClick={subscribe}>{busy ? 'Submitting…' : 'Subscribe and hold cash'}</button>
            </>
          )}
          {err && <Notice tone="error">{err}</Notice>}
          {done && <Notice tone="success">{done}</Notice>}
          <p className="text-[11px] text-[var(--ink)]/45">By subscribing you agree to the private placement memorandum. Cash stays in escrow until allotment.</p>
        </aside>
      </div>
    </main>
  )
}
