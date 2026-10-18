import { useEffect, useState } from 'react'
import { useApp } from '../context/AppState'
import { useReveal } from '../lib/useReveal'
import EmiCalculator from '../components/EmiCalculator'
import AffordabilityCalculator from '../components/AffordabilityCalculator'
import ClosingCostEstimator from '../components/ClosingCostEstimator'
import CapitalGainsCalculator from '../components/CapitalGainsCalculator'
import EnquiryForm from '../components/EnquiryForm'

const TABS = [
  { key: 'affordability', label: 'What can I afford?' },
  { key: 'emi', label: 'EMI calculator' },
  { key: 'closing', label: 'Closing costs' },
  { key: 'capital-gains', label: 'Capital gains & TDS' },
] as const

type TabKey = typeof TABS[number]['key']

export default function FinancialToolsPage() {
  const { rates } = useApp()
  const [tab, setTab] = useState<TabKey>('affordability')
  const [currency, setCurrency] = useState('USD')
  useReveal([tab])

  useEffect(() => {
    document.title = 'Financial Tools — EMI, Affordability & Closing Costs | Y-AXIS Proptech'
    return () => { document.title = 'Y-AXIS Proptech — NRI Real Estate Intelligence Platform' }
  }, [])

  return (
    <main className="max-w-7xl mx-auto px-6 py-20">
      <p className="sr text-[12px] tracking-[0.35em] uppercase text-[var(--terra)] mb-4">Free tools · No account required</p>
      <h1 className="sr font-display font-light text-4xl md:text-6xl max-w-3xl leading-[1.05]">
        The financing math<em className="font-medium text-[var(--ink-3)]"> before you talk to anyone</em>
      </h1>
      <p className="sr mt-6 max-w-xl text-[15px] text-[color-mix(in_srgb,var(--ink)_70%,transparent)] leading-relaxed">
        What you can afford, what it costs monthly, what the closing bill adds up to, and — at the other end — what tax and TDS take out of a sale. All in your own currency.
      </p>

      <div className="sr mt-12 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.key} onClick={() => setTab(t.key)}
            className={`px-5 py-3 text-[12px] tracking-[0.15em] uppercase border transition-colors ${tab === t.key ? 'bg-[var(--ink)] text-[var(--gold-bright)] border-[var(--ink)]' : 'border-[color-mix(in_srgb,var(--ink)_30%,transparent)] hover:border-[var(--ink)]'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="sr mt-8">
        {tab === 'affordability' && <AffordabilityCalculator liveRates={rates} currency={currency} setCurrency={setCurrency} />}
        {tab === 'emi' && <EmiCalculator liveRates={rates} currency={currency} setCurrency={setCurrency} />}
        {tab === 'closing' && <ClosingCostEstimator liveRates={rates} currency={currency} setCurrency={setCurrency} />}
        {tab === 'capital-gains' && <CapitalGainsCalculator liveRates={rates} currency={currency} setCurrency={setCurrency} />}
      </div>

      <section className="mt-24 grid lg:grid-cols-2 gap-14">
        <div className="sr">
          <h2 className="font-display text-3xl mb-8">None of this is a loan offer</h2>
          <div className="space-y-6">
            <div className="border-b border-[color-mix(in_srgb,var(--ink)_10%,transparent)] pb-6">
              <div className="font-display text-lg mb-2">Why these numbers won't match your bank's</div>
              <p className="text-sm text-[color-mix(in_srgb,var(--ink)_65%,transparent)] leading-relaxed">Every lender has its own FOIR policy, NRI documentation requirements, and rate card by country of residence. These tools model common assumptions so you can plan — the actual number comes from a real loan application.</p>
            </div>
            <div>
              <div className="font-display text-lg mb-2">What to do with the affordability number</div>
              <p className="text-sm text-[color-mix(in_srgb,var(--ink)_65%,transparent)] leading-relaxed">Treat it as a ceiling, not a target — leave room for the closing costs modeled separately, and for currency movement between now and when funds actually transfer.</p>
            </div>
          </div>
        </div>

        <div className="sr">
          <div className="text-[12px] tracking-[0.3em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-2">Next step</div>
          <h2 className="font-display text-2xl mb-6">Get numbers specific to a real property</h2>
          <EnquiryForm source="financial_tools" defaultInterest="explorer" />
        </div>
      </section>
    </main>
  )
}
