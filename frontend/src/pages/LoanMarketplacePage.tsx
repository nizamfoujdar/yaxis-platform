import { useEffect, useState } from 'react'
import { useReveal } from '../lib/useReveal'
import { matchLenders, submitLoanInquiry, type MatchedLender } from '../lib/api'

const COUNTRIES = ['United States', 'United Kingdom', 'UAE', 'Singapore', 'Canada', 'Australia', 'Other']

export default function LoanMarketplacePage() {
  const [propertyValueCr, setPropertyValueCr] = useState(1.5)
  const [desiredLoanCr, setDesiredLoanCr] = useState(1.0)
  const [country, setCountry] = useState('United States')
  const [lenders, setLenders] = useState<MatchedLender[] | null>(null)
  const [matching, setMatching] = useState(false)
  const [form, setForm] = useState({ full_name: '', email: '', phone: '' })
  const [status, setStatus] = useState<'idle' | 'sending' | 'done' | 'error'>('idle')
  useReveal([lenders])

  useEffect(() => {
    document.title = 'NRI Home Loan Marketplace | Y-AXIS Proptech'
    return () => { document.title = 'Y-AXIS Proptech — NRI Real Estate Intelligence Platform' }
  }, [])

  async function runMatch() {
    setMatching(true)
    const result = await matchLenders({
      property_value_inr: Math.round(propertyValueCr * 10000000),
      desired_loan_inr: Math.round(desiredLoanCr * 10000000),
      country,
    })
    setLenders(result)
    setMatching(false)
  }

  async function submit() {
    if (!form.full_name || !form.email) return
    setStatus('sending')
    const res = await submitLoanInquiry({
      full_name: form.full_name, email: form.email, phone: form.phone || undefined, country,
      property_value_inr: Math.round(propertyValueCr * 10000000), desired_loan_inr: Math.round(desiredLoanCr * 10000000),
      matched_lenders: lenders?.map((l) => l.bank_name),
    })
    setStatus(res.ok ? 'done' : 'error')
  }

  const ltvNeeded = (desiredLoanCr / propertyValueCr) * 100

  return (
    <main className="max-w-5xl mx-auto px-6 py-20">
      <p className="sr text-[12px] tracking-[0.35em] uppercase text-[var(--terra)] mb-4">Home loan marketplace</p>
      <h1 className="sr font-display font-light text-4xl md:text-6xl max-w-3xl leading-[1.05]">
        Lenders who actually<em className="font-medium text-[var(--ink-3)]"> work with NRIs</em>
      </h1>
      <p className="sr mt-6 max-w-xl text-[15px] text-[color-mix(in_srgb,var(--ink)_70%,transparent)] leading-relaxed">
        Different LTV ratios, NRE/NRO EMI debit options, different countries served — matched transparently, with the reason for every match. This routes your inquiry to lender partners; it isn't a loan approval.
      </p>

      <div className="sr mt-12 border border-[var(--ink)] bg-[var(--cream)] p-8 md:p-10">
        <div className="grid sm:grid-cols-2 gap-6 mb-6">
          <div>
            <div className="flex justify-between items-baseline mb-2">
              <span className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_60%,transparent)]">Property value</span>
              <span className="font-display text-lg">₹ {propertyValueCr.toFixed(2)} Cr</span>
            </div>
            <input type="range" min={0.3} max={10} step={0.1} value={propertyValueCr} onChange={(e) => setPropertyValueCr(Number(e.target.value))} className="w-full" />
          </div>
          <div>
            <div className="flex justify-between items-baseline mb-2">
              <span className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_60%,transparent)]">Loan needed</span>
              <span className="font-display text-lg">₹ {desiredLoanCr.toFixed(2)} Cr</span>
            </div>
            <input type="range" min={0.1} max={propertyValueCr} step={0.05} value={Math.min(desiredLoanCr, propertyValueCr)} onChange={(e) => setDesiredLoanCr(Number(e.target.value))} className="w-full" />
          </div>
        </div>
        <div className="flex items-center justify-between mb-6">
          <select value={country} onChange={(e) => setCountry(e.target.value)}
            className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]">
            {COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <span className="text-[15px] text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">LTV needed: {ltvNeeded.toFixed(0)}%</span>
        </div>
        <button onClick={runMatch} disabled={matching} className="px-8 py-3.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40">
          {matching ? 'Matching…' : 'Find matching lenders'}
        </button>

        {lenders !== null && (
          <div className="mt-10 pt-8 border-t border-[color-mix(in_srgb,var(--ink)_15%,transparent)]">
            {lenders.length ? (
              <div className="space-y-5 mb-8">
                {lenders.map((l) => (
                  <div key={l.id} className="border border-[color-mix(in_srgb,var(--ink)_15%,transparent)] p-5">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-display text-lg">{l.bank_name}</span>
                      <span className="text-[14px] text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Up to {l.max_ltv_pct}% LTV</span>
                    </div>
                    <ul className="text-[15px] text-[color-mix(in_srgb,var(--ink)_60%,transparent)] space-y-1">
                      {l.match_reasons.map((r, i) => <li key={i}>· {r}</li>)}
                    </ul>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)] mb-8">No lender partners match these numbers yet — submit an inquiry and our team will source options directly.</p>
            )}

            {status === 'done' ? (
              <p className="text-sm text-[var(--sage)]">Inquiry sent — an advisor will follow up with next steps.</p>
            ) : (
              <>
                <div className="grid sm:grid-cols-3 gap-3 mb-4">
                  <input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} placeholder="Full name"
                    className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
                  <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="Email" type="email"
                    className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
                  <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="Phone (optional)"
                    className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
                </div>
                {status === 'error' && <p className="text-[var(--terra)] text-xs mb-3">Something went wrong — please try again.</p>}
                <button onClick={submit} disabled={!form.full_name || !form.email || status === 'sending'}
                  className="px-8 py-3.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40">
                  {status === 'sending' ? 'Sending…' : 'Submit inquiry'}
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </main>
  )
}
