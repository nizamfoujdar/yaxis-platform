import { useMemo, useState } from 'react'
import type { Rates } from '../lib/api'
import { CURRENCY_META, fmt } from '../lib/constants'

export default function Calculator({ liveRates }: { liveRates: Rates }) {
  const [currency, setCurrency] = useState('USD')
  const [priceL, setPriceL] = useState(150)
  const [yieldPct, setYieldPct] = useState(3.5)
  const [growth, setGrowth] = useState(8)
  const [years, setYears] = useState(7)

  const meta = CURRENCY_META[currency]
  const r = { ...meta, rate: liveRates[currency] ?? meta.rate }
  const out = useMemo(() => {
    const priceInr = priceL * 100000
    const fv = priceInr * Math.pow(1 + growth / 100, years)
    const rentTotal = priceInr * (yieldPct / 100) * years
    const gain = fv - priceInr + rentTotal
    return {
      priceHome: priceInr / r.rate,
      fvHome: fv / r.rate,
      rentHome: rentTotal / r.rate,
      totalReturnPct: (gain / priceInr) * 100,
      fvInr: fv,
    }
  }, [priceL, yieldPct, growth, years, r])

  return (
    <div className="grid lg:grid-cols-2 gap-0 border border-[var(--ink)] bg-[var(--cream)]">
      <div className="p-8 md:p-12 border-b lg:border-b-0 lg:border-r border-[var(--ink)]">
        <div className="flex flex-wrap gap-2 mb-10">
          {Object.keys(CURRENCY_META).map((c) => (
            <button
              key={c}
              onClick={() => setCurrency(c)}
              className={`px-4 py-2 text-xs tracking-[0.15em] border transition-colors ${
                currency === c
                  ? 'bg-white text-black font-bold border-white'
                  : 'border-[var(--ink)]/30 text-[var(--ink)] hover:border-[var(--ink)]'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        {[
          { label: 'Property value', val: `₹ ${fmt(priceL)} L`, min: 40, max: 1000, step: 5, get: priceL, set: setPriceL },
          { label: 'Rental yield', val: `${yieldPct.toFixed(1)} % p.a.`, min: 1, max: 8, step: 0.5, get: yieldPct, set: setYieldPct },
          { label: 'Capital appreciation', val: `${growth.toFixed(1)} % p.a.`, min: 2, max: 18, step: 0.5, get: growth, set: setGrowth },
          { label: 'Holding period', val: `${years} years`, min: 1, max: 20, step: 1, get: years, set: setYears },
        ].map((f) => (
          <div key={f.label} className="mb-8">
            <div className="flex justify-between items-baseline mb-2">
              <span className="text-[11px] tracking-[0.2em] uppercase text-[var(--ink)]/60">{f.label}</span>
              <span className="font-display text-xl">{f.val}</span>
            </div>
            <input
              type="range"
              min={f.min}
              max={f.max}
              step={f.step}
              value={f.get}
              onChange={(e) => f.set(Number(e.target.value))}
              className="w-full"
            />
          </div>
        ))}
        <p className="text-[11px] text-[var(--ink)]/45 leading-relaxed">
          Illustrative model. Rates indicative (1 {currency} ≈ ₹{r.rate}). Actual returns depend on
          project, micro-market & tax treatment — our advisors model these per property.
        </p>
      </div>

      <div className="p-8 md:p-12 bg-[var(--ink)] text-[var(--cream)] overflow-visible">
        <div className="text-[11px] tracking-[0.25em] uppercase text-[var(--gold)] mb-8">
          Your position in {CURRENCY_META[currency].label}s
        </div>
        <div className="space-y-7">
          <div>
            <div className="text-[11px] tracking-[0.2em] uppercase mb-1" style={{ color: 'rgba(245,240,230,0.5)' }}>
              Entry price today
            </div>
            <div className="font-display text-4xl md:text-5xl leading-[1.2] pt-1">
              {r.symbol}{fmt(out.priceHome)}
            </div>
          </div>
          <div className="gold-rule opacity-40" />
          <div>
            <div className="text-[11px] tracking-[0.2em] uppercase mb-1" style={{ color: 'rgba(245,240,230,0.5)' }}>
              Projected value · year {years}
            </div>
            <div className="font-display text-4xl md:text-5xl text-[var(--terra)] leading-[1.2] pt-1">
              {r.symbol}{fmt(out.fvHome)}
            </div>
            <div className="text-xs mt-1" style={{ color: 'rgba(245,240,230,0.5)' }}>
              ₹ {fmt(out.fvInr / 10000000, 2)} crore
            </div>
          </div>
          <div className="grid grid-cols-2 gap-6 pt-2">
            <div>
              <div className="text-[11px] tracking-[0.2em] uppercase mb-1" style={{ color: 'rgba(245,240,230,0.5)' }}>
                Cumulative rent
              </div>
              <div className="font-display text-2xl leading-snug">{r.symbol}{fmt(out.rentHome)}</div>
            </div>
            <div>
              <div className="text-[11px] tracking-[0.2em] uppercase mb-1" style={{ color: 'rgba(245,240,230,0.5)' }}>
                Total return
              </div>
              <div className="font-display text-2xl text-[var(--terra)] leading-snug">
                +{out.totalReturnPct.toFixed(0)}%
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
