import { useMemo, useState } from 'react'
import type { Rates } from '../lib/api'
import { CURRENCY_META, fmt } from '../lib/constants'

const STAMP_DUTY_PCT = 5
const REGISTRATION_PCT = 1
const GST_UNDER_CONSTRUCTION_PCT = 5
const LEGAL_DOCS_PCT = 0.75

export default function ClosingCostEstimator({ liveRates, currency, setCurrency }: { liveRates: Rates; currency: string; setCurrency: (c: string) => void }) {
  const [priceL, setPriceL] = useState(150)
  const [status, setStatus] = useState<'ready' | 'under_construction'>('ready')

  const meta = CURRENCY_META[currency]
  const r = { ...meta, rate: liveRates[currency] ?? meta.rate }

  const out = useMemo(() => {
    const priceInr = priceL * 100000
    const stampDutyInr = priceInr * (STAMP_DUTY_PCT / 100)
    const registrationInr = priceInr * (REGISTRATION_PCT / 100)
    const gstInr = status === 'under_construction' ? priceInr * (GST_UNDER_CONSTRUCTION_PCT / 100) : 0
    const legalInr = priceInr * (LEGAL_DOCS_PCT / 100)
    const totalCostInr = stampDutyInr + registrationInr + gstInr + legalInr
    const allInInr = priceInr + totalCostInr
    return {
      stampDutyHome: stampDutyInr / r.rate, registrationHome: registrationInr / r.rate,
      gstHome: gstInr / r.rate, legalHome: legalInr / r.rate,
      totalCostHome: totalCostInr / r.rate, allInHome: allInInr / r.rate, allInInr,
    }
  }, [priceL, status, r])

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

        <div className="mb-8">
          <div className="flex justify-between items-baseline mb-2">
            <span className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_60%,transparent)]">Property value</span>
            <span className="font-display text-xl">₹ {fmt(priceL)} L</span>
          </div>
          <input type="range" min={40} max={1000} step={5} value={priceL} onChange={(e) => setPriceL(Number(e.target.value))} className="w-full" />
        </div>

        <div className="mb-8">
          <span className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_60%,transparent)] block mb-3">Property status</span>
          <div className="flex gap-2">
            {[{ v: 'ready' as const, l: 'Ready to move / resale' }, { v: 'under_construction' as const, l: 'Under construction' }].map((s) => (
              <button key={s.v} onClick={() => setStatus(s.v)}
                className={`flex-1 px-3 py-2.5 text-xs tracking-[0.1em] border transition-colors ${status === s.v ? 'bg-[var(--ink)] text-[var(--gold-bright)] border-[var(--ink)]' : 'border-[color-mix(in_srgb,var(--ink)_30%,transparent)] hover:border-[var(--ink)]'}`}>
                {s.l}
              </button>
            ))}
          </div>
        </div>

        <p className="text-[14px] text-[color-mix(in_srgb,var(--ink)_45%,transparent)] leading-relaxed">
          Indicative for Karnataka only — stamp duty, registration and GST rates change and vary by transaction value and state. Confirm exact figures with your sub-registrar's office or CA before budgeting closing costs.
        </p>
      </div>

      <div className="p-8 md:p-12 bg-[var(--ink)] text-[var(--cream)]">
        <div className="text-[12px] tracking-[0.25em] uppercase text-[var(--gold)] mb-8">Estimated closing costs</div>
        <div className="space-y-4">
          {[
            ['Stamp duty', STAMP_DUTY_PCT, out.stampDutyHome],
            ['Registration', REGISTRATION_PCT, out.registrationHome],
            ...(status === 'under_construction' ? [['GST', GST_UNDER_CONSTRUCTION_PCT, out.gstHome] as [string, number, number]] : []),
            ['Legal & documentation', LEGAL_DOCS_PCT, out.legalHome],
          ].map(([label, pct, val]) => (
            <div key={label as string} className="flex items-baseline justify-between">
              <span className="text-sm opacity-70">{label} <span className="opacity-45">({pct}%)</span></span>
              <span className="font-display text-lg">{r.symbol}{fmt(val as number, 0)}</span>
            </div>
          ))}
          <div className="gold-rule opacity-40 !my-5" />
          <div className="flex items-baseline justify-between">
            <span className="text-sm">Total closing costs</span>
            <span className="font-display text-2xl text-[var(--gold-bright)]">{r.symbol}{fmt(out.totalCostHome, 0)}</span>
          </div>
          <div className="flex items-baseline justify-between pt-4 border-t border-[color-mix(in_srgb,var(--cream)_15%,transparent)]">
            <span className="text-[12px] tracking-[0.2em] uppercase opacity-50">All-in price</span>
            <div className="text-right">
              <div className="font-display text-3xl">{r.symbol}{fmt(out.allInHome, 0)}</div>
              <div className="text-xs opacity-50 mt-1">₹ {fmt(out.allInInr / 10000000, 2)} crore</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
