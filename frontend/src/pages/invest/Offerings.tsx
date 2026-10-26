import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { call, money, units, type Offering } from '../../lib/propstock'
import { Eyebrow, InvestNav, Notice, Pill } from '../../components/propstock/ui'

function OfferingCard({ o }: { o: Offering }) {
  const pct = Math.min(100, Math.round((Number(o.units_requested) / Number(o.units_offered)) * 100))
  const minTicket = BigInt(o.min_units) * BigInt(o.unit_price_minor)
  return (
    <Link to={`/invest/offerings/${o.id}`} className="block border border-[var(--ink)]/20 hover:border-[var(--ink)] transition-colors bg-[var(--cream)] group">
      <div className="aspect-[16/9] bg-[var(--ink-2)] overflow-hidden relative">
        {o.hero_image && <img src={o.hero_image} alt="" className="w-full h-full object-cover opacity-90 group-hover:scale-105 transition-transform" />}
        <div className="absolute top-3 left-3 flex gap-2"><Pill status={o.status} /></div>
        <div className="absolute bottom-3 left-3 font-mono text-[11px] tracking-[0.15em] text-[var(--gold-bright)] bg-[var(--ink)]/80 px-2 py-1">{o.symbol}</div>
      </div>
      <div className="p-5 grid gap-4">
        <div>
          <div className="text-[10px] tracking-[0.2em] uppercase text-[var(--terra)] mb-1">{o.micro_market || o.city || 'India'} · Private placement</div>
          <h3 className="font-display text-xl leading-snug">{o.asset_name}</h3>
          <p className="text-xs text-[var(--ink)]/55 mt-1">Issuer: {o.spv_name}</p>
        </div>
        <dl className="grid grid-cols-3 gap-3 text-sm">
          <div><dt className="text-[10px] tracking-[0.15em] uppercase text-[var(--ink)]/50">Per unit</dt><dd className="tabular-nums">{money(o.unit_price_minor, o.ccy)}</dd></div>
          <div><dt className="text-[10px] tracking-[0.15em] uppercase text-[var(--ink)]/50">Min. ticket</dt><dd className="tabular-nums">{money(minTicket.toString(), o.ccy)}</dd></div>
          <div><dt className="text-[10px] tracking-[0.15em] uppercase text-[var(--ink)]/50">Yield (est.)</dt><dd className="tabular-nums">{o.expected_yield ? `${o.expected_yield}%` : '—'}</dd></div>
        </dl>
        <div>
          <div className="flex justify-between text-xs text-[var(--ink)]/60 mb-1.5 tabular-nums">
            <span>{units(o.units_requested)} of {units(o.units_offered)} units requested</span><span>{pct}%</span>
          </div>
          <div className="h-1.5 bg-[var(--ink)]/10"><div className="h-full bg-[var(--gold)]" style={{ width: `${pct}%` }} /></div>
        </div>
      </div>
    </Link>
  )
}

export default function Offerings() {
  const [offerings, setOfferings] = useState<Offering[] | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    call<{ offerings: Offering[] }>('/offerings').then((r) => (r.ok ? setOfferings(r.data!.offerings) : setErr(r.error!)))
  }, [])
  const live = (offerings || []).filter((o) => o.status === 'open')
  const past = (offerings || []).filter((o) => o.status !== 'open')

  return (
    <main>
      <InvestNav />
      <section className="max-w-7xl mx-auto px-6 pt-12 pb-10 grid md:grid-cols-[1.4fr_1fr] gap-10 items-end">
        <div>
          <Eyebrow>Fractional income property</Eyebrow>
          <h1 className="font-display text-4xl md:text-5xl leading-[1.05] mb-4" style={{ textWrap: 'balance' }}>
            Own a share of leased Indian real estate.
          </h1>
          <p className="text-[var(--ink)]/70 max-w-xl">
            Each offering is a private placement in a company (SPV) that holds one building. Your units are recorded on a
            permissioned blockchain register, rent is paid out quarterly after TDS, and you can resell to other verified
            investors after the lock-up.
          </p>
        </div>
        <ul className="grid gap-2 text-sm text-[var(--ink)]/75 border-l border-[var(--gold)] pl-5">
          <li>Up to 200 investors per offering (Companies Act s.42)</li>
          <li>12-month lock-up, then resale with existing holders offered first</li>
          <li>Cash held in a segregated escrow account, never with Y-AXIS</li>
          <li>Open to resident Indians and NRIs in the Gulf, Singapore and the UK</li>
        </ul>
      </section>

      <section className="max-w-7xl mx-auto px-6 pb-20 grid gap-8">
        {err && <Notice tone="error">{err}</Notice>}
        {offerings === null && !err && <p className="text-sm text-[var(--ink)]/50">Loading offerings…</p>}
        {offerings && live.length === 0 && (
          <Notice>No offerings are open right now. Create an account and complete KYC so you are ready when the next one opens.</Notice>
        )}
        {live.length > 0 && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">{live.map((o) => <OfferingCard key={o.id} o={o} />)}</div>
        )}
        {past.length > 0 && (
          <div>
            <h2 className="font-display text-2xl mb-4">Closed offerings</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">{past.map((o) => <OfferingCard key={o.id} o={o} />)}</div>
          </div>
        )}
        <p className="text-[11px] text-[var(--ink)]/45 max-w-3xl">
          Pilot environment. Offerings shown here run on a local test network with simulated bank and KYC providers; they are not offers of securities.
        </p>
      </section>
    </main>
  )
}
