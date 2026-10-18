import { useMemo, useState } from 'react'
import type { Rates } from '../lib/api'
import { CURRENCY_META, fmt } from '../lib/constants'

export default function EmiCalculator({ liveRates, currency, setCurrency }: { liveRates: Rates; currency: string; setCurrency: (c: string) => void }) {
  const [priceL, setPriceL] = useState(150)
  const [downPct, setDownPct] = useState(20)
  const [rate, setRate] = useState(8.5)
  const [years, setYears] = useState(20)

  const meta = CURRENCY_META[currency]
  const r = { ...meta, rate: liveRates[currency] ?? meta.rate }

  const out = useMemo(() => {
    const priceInr = priceL * 100000
    const loanInr = priceInr * (1 - downPct / 100)
    const monthlyRate = rate / 12 / 100
    const n = years * 12
    const factor = Math.pow(1 + monthlyRate, n)
    const emiInr = monthlyRate > 0 ? (loanInr * monthlyRate * factor) / (factor - 1) : loanInr / n
    const totalPaymentInr = emiInr * n
    const totalInterestInr = totalPaymentInr - loanInr
    return {
      loanHome: loanInr / r.rate, emiHome: emiInr / r.rate,
      totalInterestHome: totalInterestInr / r.rate, totalPaymentHome: totalPaymentInr / r.rate,
      loanInr, emiInr,
    }
  }, [priceL, downPct, rate, years, r])

  return (
    <div className="grid lg:grid-cols-2 gap-0 border border-[var(--ink)] bg-[var(--cream)]">
      <div className="p-8 md:p-12 border-b lg:border-b-0 lg:border-r border-[var(--ink)]">
        <div className="flex flex-wrap gap-2 mb-10">
          {Object.keys(CURRENCY_META).map((c) => (
            <button key={c} onClick={() => setCurrency(c)}
              className={`px-4 py-2 text-xs tracking-[0.15em] border transition-colors ${currency === c ? 'bg-[var(--ink)] text-[var(--gold-bright)] border-[var(--ink)]' : 'border-[color-mix(in_srgb,var(--ink)_30%,transparent)] text-[var(--ink)] hover:border-[var(--ink)]'}`}>
              {c}
            </button>
          ))}
        </div>

        {[
          { label: 'Property value', val: `₹ ${fmt(priceL)} L`, min: 40, max: 1000, step: 5, get: priceL, set: setPriceL },
          { label: 'Down payment', val: `${downPct}%`, min: 10, max: 50, step: 5, get: downPct, set: setDownPct },
          { label: 'Interest rate', val: `${rate.toFixed(1)}% p.a.`, min: 6, max: 14, step: 0.1, get: rate, set: setRate },
          { label: 'Loan tenure', val: `${years} years`, min: 5, max: 30, step: 1, get: years, set: setYears },
        ].map((f) => (
          <div key={f.label} className="mb-8">
            <div className="flex justify-between items-baseline mb-2">
              <span className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_60%,transparent)]">{f.label}</span>
              <span className="font-display text-xl">{f.val}</span>
            </div>
            <input type="range" min={f.min} max={f.max} step={f.step} value={f.get} onChange={(e) => f.set(Number(e.target.value))} className="w-full" />
          </div>
        ))}
        <p className="text-[14px] text-[color-mix(in_srgb,var(--ink)_45%,transparent)] leading-relaxed">
          Indicative EMI on a standard reducing-balance home loan. Actual rate, tenure and eligibility (including NRI-specific LTV limits) depend on the lender — confirm with your bank before budgeting around this.
        </p>
      </div>

      <div className="p-8 md:p-12 bg-[var(--ink)] text-[var(--cream)]">
        <div className="text-[12px] tracking-[0.25em] uppercase text-[var(--gold)] mb-8">Your EMI in {CURRENCY_META[currency].label}s</div>
        <div className="space-y-7">
          <div>
            <div className="text-[12px] tracking-[0.2em] uppercase opacity-50 mb-1">Monthly EMI</div>
            <div className="font-display text-4xl md:text-5xl text-[var(--gold-bright)]">{r.symbol}{fmt(out.emiHome, 0)}</div>
            <div className="text-xs opacity-50 mt-1">₹{fmt(out.emiInr, 0)}/mo</div>
          </div>
          <div className="gold-rule opacity-40" />
          <div>
            <div className="text-[12px] tracking-[0.2em] uppercase opacity-50 mb-1">Loan amount</div>
            <div className="font-display text-3xl">{r.symbol}{fmt(out.loanHome, 0)}</div>
            <div className="text-xs opacity-50 mt-1">₹ {fmt(out.loanInr / 10000000, 2)} crore</div>
          </div>
          <div className="grid grid-cols-2 gap-6 pt-2">
            <div>
              <div className="text-[12px] tracking-[0.2em] uppercase opacity-50 mb-1">Total interest</div>
              <div className="font-display text-2xl">{r.symbol}{fmt(out.totalInterestHome, 0)}</div>
            </div>
            <div>
              <div className="text-[12px] tracking-[0.2em] uppercase opacity-50 mb-1">Total payment</div>
              <div className="font-display text-2xl">{r.symbol}{fmt(out.totalPaymentHome, 0)}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
