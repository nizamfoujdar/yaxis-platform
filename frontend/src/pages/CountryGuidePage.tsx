import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useReveal } from '../lib/useReveal'
import { COUNTRY_GUIDES, getCountryGuide } from '../lib/nriCountryGuide'

export default function CountryGuidePage() {
  const [currency, setCurrency] = useState('USD')
  useReveal([currency])
  const g = getCountryGuide(currency)

  useEffect(() => {
    document.title = 'DTAA & POA Notarization by Country | Y-AXIS Proptech'
    return () => { document.title = 'Y-AXIS Proptech — NRI Real Estate Intelligence Platform' }
  }, [])

  return (
    <main className="max-w-5xl mx-auto px-6 py-20">
      <p className="sr text-[12px] tracking-[0.35em] uppercase text-[var(--terra)] mb-4">Guides · By country of residence</p>
      <h1 className="sr font-display font-light text-4xl md:text-6xl max-w-3xl leading-[1.05]">
        Your tax treaty<em className="font-medium text-[var(--ink-3)]"> and your notary aren't one-size-fits-all</em>
      </h1>
      <p className="sr mt-6 max-w-xl text-[15px] text-[color-mix(in_srgb,var(--ink)_70%,transparent)] leading-relaxed">
        An NRI in Dubai and one in California face different tax exposure on the same Indian property sale, and their Power of Attorney needs to be notarized by a different office. Pick your country of residence.
      </p>

      <div className="sr mt-10 flex flex-wrap gap-2">
        {COUNTRY_GUIDES.map((c) => (
          <button key={c.currency} onClick={() => setCurrency(c.currency)}
            className={`px-5 py-3 text-[12px] tracking-[0.15em] uppercase border transition-colors ${currency === c.currency ? 'bg-[var(--ink)] text-[var(--gold-bright)] border-[var(--ink)]' : 'border-[color-mix(in_srgb,var(--ink)_30%,transparent)] hover:border-[var(--ink)]'}`}>
            {c.country}
          </button>
        ))}
      </div>

      <div className="sr mt-12 grid lg:grid-cols-2 gap-6">
        <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-7">
          <div className="text-[12px] tracking-[0.25em] uppercase text-[var(--terra)] mb-2">DTAA guidance</div>
          <h2 className="font-display text-xl mb-5">Tax exposure on a sale, {g.country}</h2>
          <dl className="space-y-5 text-sm">
            <div>
              <dt className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-1.5">Treaty status</dt>
              <dd className="text-[color-mix(in_srgb,var(--ink)_75%,transparent)] leading-relaxed">{g.dtaa.status}</dd>
            </div>
            <div>
              <dt className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-1.5">Capital gains treatment</dt>
              <dd className="text-[color-mix(in_srgb,var(--ink)_75%,transparent)] leading-relaxed">{g.dtaa.capitalGains}</dd>
            </div>
            <div>
              <dt className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-1.5">Foreign tax credit</dt>
              <dd className="text-[color-mix(in_srgb,var(--ink)_75%,transparent)] leading-relaxed">{g.dtaa.foreignCredit}</dd>
            </div>
            <div>
              <dt className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-1.5">Home-country filing</dt>
              <dd className="text-[color-mix(in_srgb,var(--ink)_75%,transparent)] leading-relaxed">{g.dtaa.homeFilingNote}</dd>
            </div>
          </dl>
          <Link to="/financial-tools" className="inline-block mt-6 text-[14px] text-[var(--terra)] hover:underline">
            Estimate the Indian-side gain, TDS &amp; filings →
          </Link>
        </div>

        <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-7">
          <div className="text-[12px] tracking-[0.25em] uppercase text-[var(--terra)] mb-2">POA notarization</div>
          <h2 className="font-display text-xl mb-5">Getting a POA recognized in India, {g.country}</h2>
          <div className="mb-5">
            <div className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-1.5">Jurisdiction</div>
            <p className="text-sm text-[color-mix(in_srgb,var(--ink)_75%,transparent)] leading-relaxed">{g.notarization.consulate}</p>
          </div>
          <div className="mb-5">
            <div className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-2">Process</div>
            <ol className="space-y-2.5">
              {g.notarization.process.map((step, i) => (
                <li key={i} className="text-sm text-[color-mix(in_srgb,var(--ink)_75%,transparent)] leading-relaxed flex gap-3">
                  <span className="text-[var(--terra)] font-display shrink-0">{i + 1}.</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
          <div className="mb-5">
            <div className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-1.5">Apostille vs. consular attestation</div>
            <p className="text-sm text-[color-mix(in_srgb,var(--ink)_75%,transparent)] leading-relaxed">{g.notarization.apostille}</p>
          </div>
          <div>
            <div className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-1.5">Typical timeline</div>
            <p className="text-sm text-[color-mix(in_srgb,var(--ink)_75%,transparent)] leading-relaxed">{g.notarization.timeline}</p>
          </div>
          <p className="mt-6 text-[14px] text-[color-mix(in_srgb,var(--ink)_45%,transparent)] leading-relaxed border-l-2 border-[color-mix(in_srgb,var(--ink)_15%,transparent)] pl-3">
            Most NRIs assume any local notary works — it doesn't. A POA for Indian property generally needs the Indian consulate or embassy with jurisdiction over your place of residence, not just any notary public.
          </p>
        </div>
      </div>

      <div className="sr mt-10 text-center">
        <p className="text-[15px] text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-4">Ready to draft the POA itself?</p>
        <Link to="/portal" className="inline-block px-8 py-3.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase">
          Generate a draft in your portal
        </Link>
      </div>
    </main>
  )
}
