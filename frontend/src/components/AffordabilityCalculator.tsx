import { useMemo, useState } from 'react'
import type { Rates } from '../lib/api'
import { CURRENCY_META, fmt } from '../lib/constants'

export default function AffordabilityCalculator({ liveRates, currency, setCurrency }: { liveRates: Rates; currency: string; setCurrency: (c: string) => void }) {
  const [income, setIncome] = useState(8000)
  const [existingEmis, setExistingEmis] = useState(0)
  const [downPaymentL, setDownPaymentL] = useState(30)
  const [rate, setRate] = useState(8.5)
  const [years, setYears] = useState(20)
  const [foirPct, setFoirPct] = useState(40)

  const meta = CURRENCY_META[currency]
  const r = { ...meta, rate: liveRates[currency] ?? meta.rate }

  const out = useMemo(() => {
    const incomeInr = income * r.rate
    const existingEmisInr = existingEmis * r.rate
    const maxEmiInr = Math.max(0, incomeInr * (foirPct / 100) - existingEmisInr)
    const monthlyRate = rate / 12 / 100
    const n = years * 12
    const factor = Math.pow(1 + monthlyRate, n)
    const maxLoanInr = monthlyRate > 0 ? (maxEmiInr * (factor - 1)) / (monthlyRate * factor) : maxEmiInr * n
    const downPaymentInr = downPaymentL * 100000
    const maxPropertyInr = maxLoanInr + downPaymentInr
    return {
      maxEmiHome: maxEmiInr / r.rate, maxLoanHome: maxLoanInr / r.rate, maxPropertyHome: maxPropertyInr / r.rate,
      maxPropertyInr, maxEmiInr,
    }
  }, [income, existingEmis, downPaymentL, rate, years, foirPct, r])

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
          { label: 'Monthly net income', val: `${meta.symbol}${fmt(income)}`, min: 1000, max: 40000, step: 500, get: income, set: setIncome },
          { label: 'Existing monthly EMIs', val: `${meta.symbol}${fmt(existingEmis)}`, min: 0, max: 10000, step: 100, get: existingEmis, set: setExistingEmis },
          { label: 'Down payment available', val: `₹ ${fmt(downPaymentL)} L`, min: 5, max: 300, step: 5, get: downPaymentL, set: setDownPaymentL },
          { label: 'Interest rate', val: `${rate.toFixed(1)}% p.a.`, min: 6, max: 14, step: 0.1, get: rate, set: setRate },
          { label: 'Loan tenure', val: `${years} years`, min: 5, max: 30, step: 1, get: years, set: setYears },
          { label: 'Max EMI share of income', val: `${foirPct}%`, min: 20, max: 60, step: 5, get: foirPct, set: setFoirPct },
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
          Indicative only. Lenders assess NRI eligibility using their own FOIR (fixed-obligation-to-income ratio) policy, income documentation, and country of residence — this models a common 40% assumption, not a guaranteed approval amount.
        </p>
      </div>

      <div className="p-8 md:p-12 bg-[var(--ink)] text-[var(--cream)]">
        <div className="text-[12px] tracking-[0.25em] uppercase text-[var(--gold)] mb-8">What you could afford</div>
        <div className="space-y-7">
          <div>
            <div className="text-[12px] tracking-[0.2em] uppercase opacity-50 mb-1">Max property price</div>
            <div className="font-display text-4xl md:text-5xl text-[var(--gold-bright)]">{r.symbol}{fmt(out.maxPropertyHome, 0)}</div>
            <div className="text-xs opacity-50 mt-1">₹ {fmt(out.maxPropertyInr / 10000000, 2)} crore</div>
          </div>
          <div className="gold-rule opacity-40" />
          <div className="grid grid-cols-2 gap-6 pt-2">
            <div>
              <div className="text-[12px] tracking-[0.2em] uppercase opacity-50 mb-1">Max loan eligible</div>
              <div className="font-display text-2xl">{r.symbol}{fmt(out.maxLoanHome, 0)}</div>
            </div>
            <div>
              <div className="text-[12px] tracking-[0.2em] uppercase opacity-50 mb-1">Max monthly EMI</div>
              <div className="font-display text-2xl">{r.symbol}{fmt(out.maxEmiHome, 0)}</div>
            </div>
          </div>
          {out.maxEmiInr <= 0 && (
            <p className="text-sm text-[var(--terra)]">At these inputs, existing obligations use up your full EMI allowance — reduce them or raise the income share to see a loan amount.</p>
          )}
        </div>
      </div>
    </div>
  )
}
