import { useMemo, useState } from 'react'
import type { Rates } from '../lib/api'
import { CURRENCY_META, fmt } from '../lib/constants'

// Rule-based, transparent arithmetic only — same philosophy as the risk-flag
// scanner and shortlist engine elsewhere on the site. No AI in the loop.
//
// Rates reflect the Finance (No. 2) Act, 2024 change effective for transfers
// on or after 23 July 2024: LTCG on immovable property is 12.5% with NO
// indexation. The earlier 20%-with-indexation regime, and the resident-only
// option to choose whichever is lower, do NOT apply to NRI sellers — this
// tool deliberately doesn't offer that choice, to avoid modelling a benefit
// NRIs can't actually claim.
const LTCG_RATE_PCT = 12.5
const CESS_PCT = 4 // health & education cess, charged on the tax itself
const DEFAULT_STCG_TDS_RATE_PCT = 30 // conservative default a buyer withholds absent a lower/NIL certificate
const LONG_TERM_MONTHS = 24

function monthsBetween(a: string, b: string) {
  const d1 = new Date(a), d2 = new Date(b)
  if (isNaN(d1.getTime()) || isNaN(d2.getTime())) return 0
  return (d2.getFullYear() - d1.getFullYear()) * 12 + (d2.getMonth() - d1.getMonth()) + (d2.getDate() >= d1.getDate() ? 0 : -1)
}

export default function CapitalGainsCalculator({ liveRates, currency, setCurrency }: { liveRates: Rates; currency: string; setCurrency: (c: string) => void }) {
  const today = new Date().toISOString().slice(0, 10)
  const [purchasePriceL, setPurchasePriceL] = useState(80)
  const [purchaseDate, setPurchaseDate] = useState('2020-06-15')
  const [salePriceL, setSalePriceL] = useState(150)
  const [saleDate, setSaleDate] = useState(today)
  const [improvementL, setImprovementL] = useState(0)
  const [transferExpL, setTransferExpL] = useState(0)

  const meta = CURRENCY_META[currency]
  const r = { ...meta, rate: liveRates[currency] ?? meta.rate }

  const out = useMemo(() => {
    const months = monthsBetween(purchaseDate, saleDate)
    const isLongTerm = months >= LONG_TERM_MONTHS
    const costBaseInr = (purchasePriceL + improvementL) * 100000
    const netSaleInr = (salePriceL - transferExpL) * 100000
    const gainInr = netSaleInr - costBaseInr

    let taxInr = 0, tdsInr = 0, tdsRatePct = 0
    if (gainInr > 0) {
      if (isLongTerm) {
        taxInr = gainInr * (LTCG_RATE_PCT / 100) * (1 + CESS_PCT / 100)
        tdsRatePct = LTCG_RATE_PCT * (1 + CESS_PCT / 100)
        tdsInr = taxInr // statutory TDS rate mirrors the tax rate for LTCG, absent surcharge
      } else {
        tdsRatePct = DEFAULT_STCG_TDS_RATE_PCT * (1 + CESS_PCT / 100)
        tdsInr = gainInr * (DEFAULT_STCG_TDS_RATE_PCT / 100) * (1 + CESS_PCT / 100)
        // actual STCG tax depends on the seller's total taxable income/slab — not computed here
      }
    }
    const netProceedsInr = netSaleInr - tdsInr

    return {
      months, isLongTerm, gainInr,
      taxInr, tdsInr, tdsRatePct,
      netProceedsInr,
      gainHome: gainInr / r.rate, taxHome: taxInr / r.rate, tdsHome: tdsInr / r.rate, netProceedsHome: netProceedsInr / r.rate,
    }
  }, [purchasePriceL, purchaseDate, salePriceL, saleDate, improvementL, transferExpL, r])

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

        <div className="grid sm:grid-cols-2 gap-6 mb-6">
          <div>
            <div className="flex justify-between items-baseline mb-2">
              <span className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_60%,transparent)]">Purchase price</span>
              <span className="font-display text-lg">₹ {fmt(purchasePriceL)} L</span>
            </div>
            <input type="range" min={10} max={1000} step={5} value={purchasePriceL} onChange={(e) => setPurchasePriceL(Number(e.target.value))} className="w-full" />
          </div>
          <div>
            <span className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_60%,transparent)] block mb-2">Purchase date</span>
            <input type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} max={today}
              className="w-full border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-3 py-2 text-sm focus:outline-none focus:border-[var(--ink)]" />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-6 mb-6">
          <div>
            <div className="flex justify-between items-baseline mb-2">
              <span className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_60%,transparent)]">Sale price</span>
              <span className="font-display text-lg">₹ {fmt(salePriceL)} L</span>
            </div>
            <input type="range" min={10} max={1000} step={5} value={salePriceL} onChange={(e) => setSalePriceL(Number(e.target.value))} className="w-full" />
          </div>
          <div>
            <span className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_60%,transparent)] block mb-2">Sale date</span>
            <input type="date" value={saleDate} onChange={(e) => setSaleDate(e.target.value)}
              className="w-full border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-3 py-2 text-sm focus:outline-none focus:border-[var(--ink)]" />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-6 mb-8">
          <div>
            <span className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_60%,transparent)] block mb-2">Improvement cost, ₹L <span className="normal-case text-[color-mix(in_srgb,var(--ink)_40%,transparent)]">(optional)</span></span>
            <input type="number" min={0} step={1} value={improvementL} onChange={(e) => setImprovementL(Number(e.target.value) || 0)}
              className="w-full border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-3 py-2 text-sm focus:outline-none focus:border-[var(--ink)]" />
          </div>
          <div>
            <span className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_60%,transparent)] block mb-2">Transfer expenses, ₹L <span className="normal-case text-[color-mix(in_srgb,var(--ink)_40%,transparent)]">(optional)</span></span>
            <input type="number" min={0} step={1} value={transferExpL} onChange={(e) => setTransferExpL(Number(e.target.value) || 0)}
              className="w-full border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-3 py-2 text-sm focus:outline-none focus:border-[var(--ink)]" />
          </div>
        </div>

        <p className="text-[14px] text-[color-mix(in_srgb,var(--ink)_45%,transparent)] leading-relaxed">
          Reflects the rule in force for transfers on or after 23 July 2024: 12.5% LTCG with no indexation, held ≥24 months. Surcharge, any exemption under Sections 54/54EC/54F, and state-specific factors are not modelled. Confirm with a CA before filing or wiring funds.
        </p>
      </div>

      <div className="p-8 md:p-12 bg-[var(--ink)] text-[var(--cream)]">
        <div className="text-[12px] tracking-[0.25em] uppercase text-[var(--gold)] mb-8">
          {out.isLongTerm ? 'Long-term capital gain' : 'Short-term capital gain'} · held {out.months} months
        </div>

        {out.gainInr <= 0 ? (
          <p className="text-sm opacity-70">No taxable gain on these numbers — a loss carries its own set-off/carry-forward rules, worth a CA conversation before the sale closes.</p>
        ) : (
          <div className="space-y-4">
            <div className="flex items-baseline justify-between">
              <span className="text-sm opacity-70">Taxable gain</span>
              <span className="font-display text-lg">{r.symbol}{fmt(out.gainHome, 0)}</span>
            </div>

            {out.isLongTerm ? (
              <div className="flex items-baseline justify-between">
                <span className="text-sm opacity-70">LTCG tax <span className="opacity-45">(12.5% + 4% cess)</span></span>
                <span className="font-display text-lg">{r.symbol}{fmt(out.taxHome, 0)}</span>
              </div>
            ) : (
              <div className="text-sm opacity-70 leading-relaxed">STCG is added to your total Indian taxable income and taxed at your applicable slab rate — not a flat percentage, so it isn't computed here.</div>
            )}

            <div className="gold-rule opacity-40 !my-5" />

            <div className="flex items-baseline justify-between">
              <span className="text-sm">TDS withheld by buyer <span className="opacity-45">({fmt(out.tdsRatePct, 1)}%)</span></span>
              <span className="font-display text-2xl text-[var(--gold-bright)]">{r.symbol}{fmt(out.tdsHome, 0)}</span>
            </div>
            <p className="text-[14px] opacity-55 leading-relaxed">
              {out.isLongTerm
                ? 'The buyer is required to deduct this under Section 195 before paying you — it isn\'t an extra cost, it\'s an advance against your final Indian tax liability.'
                : 'Buyers commonly withhold at the maximum marginal rate by default since they can\'t know your actual slab — apply for a Lower/NIL TDS certificate (Form 13) beforehand if your real liability is lower.'}
            </p>

            <div className="flex items-baseline justify-between pt-4 border-t border-[color-mix(in_srgb,var(--cream)_15%,transparent)]">
              <span className="text-[12px] tracking-[0.2em] uppercase opacity-50">Est. net proceeds after TDS</span>
              <div className="text-right">
                <div className="font-display text-3xl">{r.symbol}{fmt(out.netProceedsHome, 0)}</div>
                <div className="text-xs opacity-50 mt-1">₹ {fmt(out.netProceedsInr / 10000000, 2)} crore</div>
              </div>
            </div>
          </div>
        )}

        <a href="/guides/nri-repatriation" className="inline-block mt-8 text-[14px] text-[var(--gold-bright)] hover:underline">
          Form 15CA/15CB, Lower/NIL TDS certificates &amp; repatriation limits →
        </a>
      </div>
    </div>
  )
}
