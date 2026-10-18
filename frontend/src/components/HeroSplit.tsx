import { forwardRef } from 'react'
import { BadgeIcon, ShieldCheckIcon, GlobeIcon, UserCheckIcon } from './Icons'

const PROOF = [
  { icon: BadgeIcon, value: '25 yrs', label: 'Client trust, since 2001' },
  { icon: ShieldCheckIcon, value: '100%', label: 'RERA-verified inventory' },
  { icon: GlobeIcon, value: '6', label: 'Currencies settled' },
  { icon: UserCheckIcon, value: '1', label: 'Accountable partner, start to exit' },
]

// Editorial/architectural hero: single sans typeface, no serif, no gold, no
// dark panel — just ink on cream, a hairline spine between columns, and the
// proof numbers presented as a quiet flowing list (same idea as the site's
// live rate ticker) rather than a boxed "luxury" card.
// Fall back to HeroClassic via HERO_VARIANT in Home.tsx.
const HeroSplit = forwardRef<HTMLDivElement>((_props, ref) => {
  return (
    <header ref={ref} className="hero-v2 max-w-7xl mx-auto px-6 pt-14 md:pt-20 pb-20">
      <div className="grid lg:grid-cols-[1fr_auto_1fr] gap-10 lg:gap-0">
        {/* left — the pitch */}
        <div className="lg:pr-14">
          <p className="rise d1 text-[12px] tracking-[0.35em] uppercase text-[var(--terra)] mb-6">
            Bengaluru · For Indians living abroad
          </p>
          <h1 className="rise d2 font-semibold text-5xl md:text-6xl lg:text-[3.6rem] leading-[1.08] text-[var(--ink)] text-balance">
            Own property in India <span className="font-extrabold">without flying home</span> to trust it.
          </h1>
          <p className="rise d3 mt-7 max-w-md text-[17px] leading-relaxed text-[color-mix(in_srgb,var(--ink)_65%,transparent)]">
            We check every project in person, handle the paperwork remotely, and look after
            your property once you own it — all from one place, in your time zone.
          </p>
          <div className="rise d4 mt-9 flex flex-wrap items-center gap-x-8 gap-y-4">
            <a
              href="#calculator"
              className="px-8 py-4 bg-[var(--terra-deep)] text-white text-sm font-semibold tracking-[0.03em] hover:bg-[var(--ink)] transition-colors"
            >
              Calculate your returns →
            </a>
            <a
              href="#platform"
              className="text-sm font-medium text-[color-mix(in_srgb,var(--ink)_70%,transparent)] hover:text-[var(--terra)] transition-colors underline underline-offset-4 decoration-[color-mix(in_srgb,var(--ink)_25%,transparent)] hover:decoration-[var(--terra)]"
            >
              See how it works
            </a>
          </div>
        </div>

        {/* hairline spine — architectural gutter, desktop only */}
        <div className="hidden lg:block w-px bg-[color-mix(in_srgb,var(--ink)_12%,transparent)]" aria-hidden />

        {/* right — proof, presented as a flowing list, not a card */}
        <div className="rise d5 lg:pl-14 flex flex-col justify-center">
          <p className="text-[12px] tracking-[0.35em] uppercase text-[color-mix(in_srgb,var(--ink)_45%,transparent)] mb-1">In numbers</p>
          <dl className="mt-4">
            {PROOF.map(({ icon: Icon, value, label }, i) => (
              <div
                key={label}
                className={`flex items-center gap-5 py-4 ${i > 0 ? 'border-t border-[color-mix(in_srgb,var(--ink)_12%,transparent)]' : ''}`}
              >
                <span className="text-[color-mix(in_srgb,var(--ink)_55%,transparent)] shrink-0"><Icon /></span>
                <dd className="font-semibold text-2xl tabular-nums text-[var(--ink)] m-0 shrink-0">{value}</dd>
                <dt className="text-[15px] leading-snug text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">{label}</dt>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </header>
  )
})
HeroSplit.displayName = 'HeroSplit'

export default HeroSplit
