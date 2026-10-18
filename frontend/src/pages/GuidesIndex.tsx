import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useReveal } from '../lib/useReveal'
import { GUIDES } from '../lib/guides'

const EXTRA_GUIDES = [
  {
    slug: 'nri-repatriation',
    title: 'Selling From Abroad and Getting Your Money Home',
    dek: 'FEMA repatriation limits, TDS on NRI property sales, and the paperwork trail — a plain-English orientation to exiting a property as an NRI.',
  },
  {
    slug: 'dtaa-poa-by-country',
    title: 'DTAA Tax Exposure & POA Notarization, by Country of Residence',
    dek: 'An NRI in Dubai and one in California face different tax treaty rules and a different consulate for notarizing the same Power of Attorney — pick your country to see exactly what applies.',
  },
]

export default function GuidesIndex() {
  useReveal()
  useEffect(() => {
    document.title = 'Guides for NRI Property Buyers | Y-AXIS Proptech'
    return () => { document.title = 'Y-AXIS Proptech — NRI Real Estate Intelligence Platform' }
  }, [])

  const all = [...GUIDES.map((g) => ({ slug: g.slug, title: g.title, dek: g.dek })), ...EXTRA_GUIDES]

  return (
    <main className="max-w-7xl mx-auto px-6 py-20">
      <p className="sr text-[12px] tracking-[0.35em] uppercase text-[var(--terra)] mb-4">Guides</p>
      <h1 className="sr font-display font-light text-4xl md:text-6xl max-w-3xl leading-[1.05]">
        What we tell every buyer<em className="font-medium text-[var(--ink-3)]"> before they ask</em>
      </h1>
      <p className="sr mt-6 max-w-xl text-[15px] text-[color-mix(in_srgb,var(--ink)_70%,transparent)] leading-relaxed">
        The questions NRI buyers and sellers run into most, answered plainly — no gated PDF, no email required.
      </p>

      <div className="sr mt-16 grid md:grid-cols-2 gap-6 max-w-4xl">
        {all.map((g) => (
          <Link key={g.slug} to={`/guides/${g.slug}`} className="block border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] hover:border-[var(--ink)] p-7 transition-colors group">
            <h2 className="font-display text-xl mb-2 group-hover:text-[var(--terra)] transition-colors">{g.title}</h2>
            <p className="text-sm text-[color-mix(in_srgb,var(--ink)_60%,transparent)] leading-relaxed">{g.dek}</p>
          </Link>
        ))}
      </div>
    </main>
  )
}
