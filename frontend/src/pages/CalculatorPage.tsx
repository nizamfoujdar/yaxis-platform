import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../context/AppState'
import { useReveal } from '../lib/useReveal'
import Calculator from '../components/Calculator'
import EnquiryForm from '../components/EnquiryForm'

const FAQS = [
  {
    q: 'How is this projection different from a builder’s brochure number?',
    a: 'Brochure returns are usually a single optimistic scenario. This model lets you move rental yield, appreciation and holding period independently, in your own currency, so you can see the range of outcomes — not just the best case.',
  },
  {
    q: 'Are the properties behind these numbers actually RERA-verified?',
    a: 'Every listing on Y-AXIS carries a checked RERA number and a developer credibility score before it’s shown to you. We site-visit on your behalf and document it — you don’t have to take a broker’s word for it.',
  },
  {
    q: 'I’m not ready to buy — can I still use this?',
    a: 'Yes. Most NRI buyers run these numbers months before they’re ready to act, just to understand what a realistic entry point looks like in their home currency. No obligation, no account required.',
  },
  {
    q: 'What happens after I submit my details?',
    a: 'An advisor reaches out within one business day, scheduled around your time zone — not a call center script, a real conversation about the micro-markets and configurations that fit the numbers you modelled.',
  },
]

export default function CalculatorPage() {
  const { audience, rates } = useApp()
  useReveal()
  useEffect(() => {
    document.title = 'NRI Property Return Calculator — Model Your Investment in Any Currency | Y-AXIS Proptech'
    return () => { document.title = 'Y-AXIS Proptech — NRI Real Estate Intelligence Platform' }
  }, [])

  return (
    <main className="max-w-7xl mx-auto px-6 py-20">
      <p className="sr text-[12px] tracking-[0.35em] uppercase text-[var(--terra)] mb-4">
        Free tool · No account required
      </p>
      <h1 className="sr font-display font-light text-4xl md:text-6xl max-w-3xl leading-[1.05]">
        What would this property actually cost you<em className="font-medium text-[var(--ink-3)]"> — in your currency, after every fee?</em>
      </h1>
      <p className="sr mt-6 max-w-xl text-[15px] text-[color-mix(in_srgb,var(--ink)_70%,transparent)] leading-relaxed">
        {audience === 'nri'
          ? 'Most return projections you’ll see are in rupees, optimistic, and built by the person selling you the property. This one is yours — model rental yield, capital appreciation and holding period independently, priced in your own currency.'
          : 'Model rental yield, capital appreciation and holding period independently before you commit — priced against live currency rates and grounded in RERA-verified inventory.'}
      </p>

      <div className="sr mt-14">
        <Calculator liveRates={rates} />
      </div>
      <p className="sr mt-6 text-sm text-[color-mix(in_srgb,var(--ink)_60%,transparent)]">
        This models the return on a purchase — for what you could afford, monthly EMI, or closing costs, see the{' '}
        <Link to="/financial-tools" className="text-[var(--terra)] hover:underline">financial tools</Link>.
      </p>

      <section className="mt-24 grid lg:grid-cols-2 gap-14">
        <div className="sr">
          <h2 className="font-display text-3xl mb-8">Before you ask an advisor</h2>
          <div className="space-y-6">
            {FAQS.map((f) => (
              <div key={f.q} className="border-b border-[color-mix(in_srgb,var(--ink)_10%,transparent)] pb-6">
                <div className="font-display text-lg mb-2">{f.q}</div>
                <p className="text-sm text-[color-mix(in_srgb,var(--ink)_65%,transparent)] leading-relaxed">{f.a}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="sr">
          <div className="text-[12px] tracking-[0.3em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-2">Next step</div>
          <h2 className="font-display text-2xl mb-6">Match this to a real, verified property</h2>
          <EnquiryForm source="calculator" defaultInterest="explorer" />
        </div>
      </section>
    </main>
  )
}
