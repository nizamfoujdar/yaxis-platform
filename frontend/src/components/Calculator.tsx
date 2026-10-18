import { useMemo, useState } from 'react'
import type { Rates } from '../lib/api'
import { CURRENCY_META, fmt } from '../lib/constants'

// Inline SVG in the house style (see CityscapeBackground.tsx): geometric,
// generated from real data, no gradients or drop shadows — a flat stroke,
// a low-opacity fill under it, and nothing else competing for attention.
function GrowthCurve({ curve, years, accent, mutedColor }: {
  curve: { t: number; valueHome: number }[]; years: number; accent: string; mutedColor: string
}) {
  const W = 400, H = 120, PAD_TOP = 10, PAD_BOTTOM = 22
  const values = curve.map((p) => p.valueHome)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const x = (t: number) => (t / years) * W
  const y = (v: number) => PAD_TOP + (1 - (v - min) / span) * (H - PAD_TOP - PAD_BOTTOM)
  const baseline = H - PAD_BOTTOM

  const linePath = curve.map((p, i) => `${i === 0 ? 'M' : 'L'} ${x(p.t).toFixed(1)} ${y(p.valueHome).toFixed(1)}`).join(' ')
  const areaPath = `${linePath} L ${W} ${baseline} L 0 ${baseline} Z`
  const last = curve[curve.length - 1]

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto mt-2" role="img"
      aria-label={`Projected value growing from year 0 to year ${years}`}>
      <line x1="0" y1={baseline} x2={W} y2={baseline} stroke={mutedColor} strokeOpacity="0.25" strokeWidth="1" />
      <path d={areaPath} fill={accent} fillOpacity="0.12" stroke="none" />
      <path d={linePath} fill="none" stroke={accent} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(curve[0].t)} cy={y(curve[0].valueHome)} r="3" fill={accent} />
      <circle cx={x(last.t)} cy={y(last.valueHome)} r="3" fill={accent} />
      <text x="0" y={H - 4} fontSize="9" letterSpacing="0.05em" fill={mutedColor} fillOpacity="0.7">YEAR 0</text>
      <text x={W} y={H - 4} textAnchor="end" fontSize="9" letterSpacing="0.05em" fill={mutedColor} fillOpacity="0.7">YEAR {years}</text>
    </svg>
  )
}

export default function Calculator({ liveRates, theme = 'default' }: { liveRates: Rates; theme?: 'default' | 'ocean' }) {
  const ocean = theme === 'ocean'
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
    // Sampled compounding curve for the chart below — enough points that the
    // exponential shape (the accelerating curve is the actual story) reads
    // smoothly even at a short holding period.
    const steps = 24
    const curve = Array.from({ length: steps + 1 }, (_, i) => {
      const t = (years * i) / steps
      return { t, valueHome: (priceInr * Math.pow(1 + growth / 100, t)) / r.rate }
    })
    return {
      priceHome: priceInr / r.rate,
      fvHome: fv / r.rate,
      rentHome: rentTotal / r.rate,
      totalReturnPct: (gain / priceInr) * 100,
      fvInr: fv,
      curve,
    }
  }, [priceL, yieldPct, growth, years, r])

  const surfaceText = ocean ? 'var(--hp-surface-text)' : 'var(--ink)'
  const accentOnDark = ocean ? 'var(--hp-teal-bright)' : 'var(--gold-bright)' // for accents on the dark/navy results panel

  return (
    <div className={`grid lg:grid-cols-2 gap-0 ${ocean ? 'bg-[var(--hp-surface)]' : 'border border-[var(--ink)] bg-[var(--cream)]'}`}>
      <div className={`p-8 md:p-12 border-b lg:border-b-0 lg:border-r ${ocean ? 'border-[color-mix(in_srgb,var(--hp-surface-text)_15%,transparent)]' : 'border-[var(--ink)]'}`}>
        <div className="flex flex-wrap gap-2 mb-10">
          {Object.keys(CURRENCY_META).map((c) => (
            <button
              key={c}
              onClick={() => setCurrency(c)}
              className={`px-4 py-2 text-xs tracking-[0.15em] border transition-colors ${
                currency === c
                  ? ocean
                    ? 'bg-[var(--hp-teal-deep)] text-[var(--hp-cream)] border-[var(--hp-teal-deep)]'
                    : 'bg-[var(--ink)] text-[var(--gold-bright)] border-[var(--ink)]'
                  : ocean
                    ? 'border-[color-mix(in_srgb,var(--hp-surface-text)_30%,transparent)] text-[var(--hp-surface-text)] hover:border-[var(--hp-surface-text)]'
                    : 'border-[color-mix(in_srgb,var(--ink)_30%,transparent)] text-[var(--ink)] hover:border-[var(--ink)]'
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
              <span className={`text-[12px] tracking-[0.2em] uppercase ${ocean ? 'text-[var(--hp-surface-text-muted)]' : 'text-[color-mix(in_srgb,var(--ink)_60%,transparent)]'}`}>{f.label}</span>
              <span className="font-display text-xl" style={{ color: surfaceText }}>{f.val}</span>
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
        <p className={`text-[14px] leading-relaxed ${ocean ? 'text-[var(--hp-surface-text-muted)]' : 'text-[color-mix(in_srgb,var(--ink)_45%,transparent)]'}`}>
          Illustrative model. Rates indicative (1 {currency} ≈ ₹{r.rate}). Actual returns depend on
          project, micro-market & tax treatment — our advisors model these per property.
        </p>
      </div>

      <div className={`p-8 md:p-12 ${ocean ? 'bg-[var(--hp-navy)] text-[var(--hp-cream)]' : 'bg-[var(--ink)] text-[var(--cream)]'}`}>
        <div className={`text-[12px] tracking-[0.25em] uppercase mb-8 ${ocean ? 'text-[var(--hp-teal-bright)]' : 'text-[var(--gold)]'}`}>
          Your position in {CURRENCY_META[currency].label}s
        </div>
        <div className="space-y-7">
          <div>
            <div className="text-[12px] tracking-[0.2em] uppercase opacity-50 mb-1">Entry price today</div>
            <div className="font-display text-4xl md:text-5xl">{r.symbol}{fmt(out.priceHome)}</div>
          </div>
          <div className="gold-rule opacity-40" />
          <div>
            <div className="text-[12px] tracking-[0.2em] uppercase opacity-50 mb-1">
              Projected value · year {years}
            </div>
            <div className="font-display text-4xl md:text-5xl" style={{ color: accentOnDark }}>
              {r.symbol}{fmt(out.fvHome)}
            </div>
            <div className="text-xs mt-1" style={{ color: 'rgba(245,240,230,0.5)' }}>
              ₹ {fmt(out.fvInr / 10000000, 2)} crore
            </div>
          </div>
          <GrowthCurve curve={out.curve} years={years} accent={accentOnDark} mutedColor={ocean ? 'var(--hp-cream)' : 'var(--cream)'} />
          <div className="grid grid-cols-2 gap-6 pt-2">
            <div>
              <div className="text-[12px] tracking-[0.2em] uppercase opacity-50 mb-1">Cumulative rent</div>
              <div className="font-display text-2xl">{r.symbol}{fmt(out.rentHome)}</div>
            </div>
            <div>
              <div className="text-[12px] tracking-[0.2em] uppercase opacity-50 mb-1">Total return</div>
              <div className="font-display text-2xl" style={{ color: accentOnDark }}>
                +{out.totalReturnPct.toFixed(0)}%
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
