import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../context/AppState'
import { useReveal } from '../lib/useReveal'
import { CURRENCY_META } from '../lib/constants'
import Calculator from '../components/Calculator'
import Tracker from '../components/Tracker'
import EnquiryForm from '../components/EnquiryForm'
import AssetImage, { type AssetStatus } from '../components/AssetImage'
import HeroSplit from '../components/HeroSplit'
import HeroClassic from '../components/HeroClassic'
import HeroVibrant from '../components/HeroVibrant'
import HeroApple from '../components/HeroApple'
import HeroOcean from '../components/HeroOcean'

// 'ocean' = Ocean Depths theme, same layout as HeroApple (current default)
// 'apple' = centered Apple.com-referenced hero · 'split' = calm editorial
// 'classic' = original ghost-Y hero · 'vibrant' = Union Jack gradient-mesh hero, for comparison
const HERO_VARIANT: 'split' | 'classic' | 'vibrant' | 'apple' | 'ocean' = 'ocean'

const PILLAR_LINKS: Record<string, string> = {
  'Goal-matched project shortlists — yield, growth or return home': '/advisor',
  'FEMA, TDS & repatriation guidance built into every step': '/guides/nri-repatriation',
}

const PILLARS = [
  {
    num: '01',
    title: 'Investment Command Center',
    tag: 'DECIDE',
    points: [
      'Currency-adjusted ROI modelling in your home currency',
      'RERA compliance & builder credibility scores per project',
      'Remote KYC & Power-of-Attorney workflow tracker',
    ],
  },
  {
    num: '02',
    title: 'Virtual Due Diligence Suite',
    tag: 'VERIFY',
    points: [
      'Site visits on your behalf — live video walkthroughs',
      'Geo-tagged, timestamped construction progress feeds',
      'Verified legal vault: title, EC, approvals per property',
    ],
  },
  {
    num: '03',
    title: 'Developer Intelligence',
    tag: 'TRUST',
    points: [
      'Live inventory & pricing shared by partner developers',
      'Delivery track-record and litigation-history scorecards',
      'Channel-partner grade access to pre-launch allocations',
    ],
  },
  {
    num: '04',
    title: 'Post-Purchase Concierge',
    tag: 'MANAGE',
    points: [
      'Tenant, rent & maintenance dashboard for NRI landlords',
      'Annual physical property health-check subscriptions',
      'Resale & repatriation assistance when you exit',
    ],
  },
  {
    num: '05',
    title: 'AI Advisory Layer',
    tag: 'ADVISE',
    points: [
      'Goal-matched project shortlists — yield, growth or return home',
      'Sale-agreement risk flags in plain English',
      'FEMA, TDS & repatriation guidance built into every step',
    ],
  },
]

const JOURNEY = [
  { step: 'Discover', desc: 'Goal-matched, RERA-verified shortlists' },
  { step: 'Verify', desc: 'We visit. You watch live. Everything documented.' },
  { step: 'Acquire', desc: 'Remote KYC, PoA & banking-channel compliance' },
  { step: 'Manage', desc: 'Tenancy, rent & upkeep from any time zone' },
  { step: 'Exit', desc: 'Resale, capital-gains & repatriation support' },
]

const TIERS = [
  {
    name: 'Explorer',
    price: 'Free',
    sub: 'For NRI buyers starting the search',
    features: ['Verified project listings', 'ROI calculator & market data', 'Webinars & buying guides'],
    cta: 'Start exploring',
    dark: false,
  },
  {
    name: 'Concierge',
    price: '₹24,000 / yr',
    sub: 'Your eyes, ears & legs in Bengaluru',
    features: [
      'Everything in Explorer',
      'On-ground site visits & live walkthroughs',
      'Legal vault & document verification',
      'Construction progress tracking',
      'Post-purchase property management',
    ],
    cta: 'Book a consultation',
    dark: true,
  },
  {
    name: 'Developer Portal',
    price: 'Custom',
    sub: 'For partner developers & CP networks',
    features: ['Live inventory syndication', 'NRI-qualified lead pipeline', 'Compliance-ready collateral engine'],
    cta: 'Partner with us',
    dark: false,
  },
]

export default function Home() {
  useReveal()
  const { rates } = useApp()
  const heroRef = useRef<HTMLDivElement>(null)
  const [bannerStatus, setBannerStatus] = useState<AssetStatus>('loading')

  return (
    <div className="hp">
      {/* hero */}
      {HERO_VARIANT === 'ocean' ? <HeroOcean ref={heroRef} />
        : HERO_VARIANT === 'apple' ? <HeroApple ref={heroRef} />
        : HERO_VARIANT === 'split' ? <HeroSplit ref={heroRef} />
        : HERO_VARIANT === 'vibrant' ? <HeroVibrant ref={heroRef} />
        : <HeroClassic ref={heroRef} />}

      {/* marketing banner — drop an image at frontend/public/marketing/homepage-hero.jpg
          (e.g. a Higgsfield export) and this section appears automatically */}
      {bannerStatus !== 'missing' && (
        <section className="max-w-7xl mx-auto px-6 py-16">
          <div className="relative overflow-hidden rounded-[var(--hp-radius)] shadow-[var(--hp-shadow-lg)]">
            <AssetImage
              src="/marketing/homepage-hero.jpg"
              alt="Y-AXIS Proptech — Bengaluru real estate for the Indian diaspora"
              className="w-full h-[320px] md:h-[440px] object-cover"
              onStatus={setBannerStatus}
            />
          </div>
        </section>
      )}

      {/* pillars — stacked, alternating-offset surfaces instead of a bordered grid */}
      <section id="platform" className="max-w-7xl mx-auto px-6 py-24 md:py-32">
        <div className="sr flex flex-col md:flex-row md:items-end justify-between gap-6 mb-16 md:mb-20">
          <h2 className="font-display font-light text-4xl md:text-6xl max-w-2xl">
            Five instruments.<br /><em className="font-medium">One platform.</em>
          </h2>
          <p className="max-w-sm text-sm leading-relaxed text-[var(--hp-text-muted)]">
            Not another listings portal. A full-stack operating system for cross-border property
            ownership — built on 25 years of channel-partner relationships.
          </p>
        </div>

        <div className="space-y-5 md:space-y-6">
          {PILLARS.map((p, i) => (
            <div
              key={p.num}
              className={`sr bg-[var(--hp-surface)] text-[var(--hp-surface-text)] rounded-[var(--hp-radius)] shadow-[var(--hp-shadow-sm)] hover:shadow-[var(--hp-shadow-lg)] transition-shadow duration-300 p-8 md:p-10 md:grid md:grid-cols-12 md:gap-8 md:items-start ${
                i % 2 === 1 ? 'md:mr-0 md:ml-12' : 'md:ml-0 md:mr-12'
              }`}
            >
              <div className="md:col-span-2 flex md:block items-center gap-4 mb-5 md:mb-0">
                <span className="font-display text-3xl text-[var(--hp-accent-on-surface)]">{p.num}</span>
                <span className="text-[12px] tracking-[0.3em] uppercase text-[var(--hp-surface-text-muted)]">{p.tag}</span>
              </div>
              <div className="md:col-span-4 mb-4 md:mb-0">
                <h3 className="font-display text-2xl md:text-3xl">{p.title}</h3>
              </div>
              <ul className="md:col-span-6 space-y-2.5 list-none m-0 p-0">
                {p.points.map((pt) => (
                  <li key={pt} className="flex gap-3 text-[15px] text-[var(--hp-surface-text-muted)] leading-snug">
                    <span className="text-[var(--hp-accent-on-surface)] mt-0.5">→</span>
                    {PILLAR_LINKS[pt] ? <Link to={PILLAR_LINKS[pt]} className="hover:text-[var(--hp-accent-on-surface)] underline underline-offset-2">{pt}</Link> : pt}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* calculator — rounded frame around the shared Calculator component (its own
          internals are untouched since it's also embedded on /calculator) */}
      <section id="calculator" className="max-w-7xl mx-auto px-6 py-24 md:py-32">
        <div className="sr mb-12 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[12px] tracking-[0.35em] uppercase text-[var(--hp-accent)] mb-4">The Command Center · Live preview</p>
            <h2 className="font-display font-light text-4xl md:text-6xl">
              Think in <em className="font-medium">your</em> currency.
            </h2>
          </div>
          <Link to="/calculator" className="text-[12px] tracking-[0.2em] uppercase text-[var(--hp-accent)] hover:underline whitespace-nowrap">
            Open full calculator ↗
          </Link>
        </div>
        <div className="sr rounded-[var(--hp-radius)] overflow-hidden shadow-[var(--hp-shadow-sm)]">
          <Calculator liveRates={rates} theme="ocean" />
        </div>
      </section>

      {/* journey + tracker — inset rounded panel, timeline nodes instead of a bordered grid */}
      <section id="journey" className="max-w-7xl mx-auto px-4 md:px-6 py-8">
        <div className="sr bg-[var(--hp-panel)] text-[var(--hp-cream)] rounded-[2.5rem] px-6 md:px-14 py-16 md:py-20 shadow-[var(--hp-shadow-lg)]">
          <div className="mb-16">
            <p className="text-[12px] tracking-[0.35em] uppercase text-[var(--hp-seafoam)] mb-4">The NRI ownership journey</p>
            <h2 className="font-display font-light text-4xl md:text-6xl">
              From shortlist to sale proceeds —<br />
              <em className="font-medium text-[var(--hp-teal-bright)]">we stay accountable.</em>
            </h2>
          </div>

          <div className="relative mb-20">
            <div className="hidden md:block absolute top-6 left-[10%] right-[10%] h-px bg-[color-mix(in_srgb,var(--hp-seafoam)_25%,transparent)]" aria-hidden />
            <div className="grid md:grid-cols-5 gap-y-8 gap-x-4">
              {JOURNEY.map((j, i) => (
                <div key={j.step} className="relative">
                  <div className="hidden md:flex w-12 h-12 rounded-full bg-[var(--hp-navy)] border border-[color-mix(in_srgb,var(--hp-seafoam)_40%,transparent)] items-center justify-center font-display text-[var(--hp-seafoam)] mb-5">
                    {i + 1}
                  </div>
                  <div className="md:hidden font-display text-[var(--hp-seafoam)] text-lg mb-3">{String(i + 1).padStart(2, '0')}</div>
                  <div className="font-display text-2xl mb-2">{j.step}</div>
                  <p className="text-[15px] leading-relaxed text-[color-mix(in_srgb,var(--hp-cream)_60%,transparent)]">{j.desc}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-10 items-center">
            <div>
              <p className="text-[12px] tracking-[0.35em] uppercase text-[var(--hp-seafoam)] mb-4">Due Diligence Suite · Live preview</p>
              <h3 className="font-display font-light text-3xl md:text-4xl mb-5">
                Watch your walls rise from 13,000 km away.
              </h3>
              <p className="text-[15px] leading-relaxed text-[color-mix(in_srgb,var(--hp-cream)_65%,transparent)] max-w-md">
                Every tracked unit gets scheduled site visits, geo-tagged photo evidence, drone
                surveys and a downloadable report — timestamped and archived in your legal vault.
                No more "trust me, it's on schedule" phone calls.
              </p>
            </div>
            <Tracker />
          </div>
        </div>
      </section>

      {/* pricing */}
      <section id="pricing" className="max-w-7xl mx-auto px-6 py-24 md:py-32">
        <div className="sr mb-14">
          <p className="text-[12px] tracking-[0.35em] uppercase text-[var(--hp-accent)] mb-4">Access</p>
          <h2 className="font-display font-light text-4xl md:text-6xl">
            Priced for <em className="font-medium">long relationships</em>, not transactions.
          </h2>
        </div>
        <div className="grid md:grid-cols-3 gap-6 md:gap-8">
          {TIERS.map((t) => (
            <div
              key={t.name}
              className={`sr bg-[var(--hp-surface)] text-[var(--hp-surface-text)] rounded-[var(--hp-radius-sm)] p-8 flex flex-col transition-shadow duration-300 ${
                t.dark
                  ? 'md:-my-4 md:py-12 ring-2 ring-[var(--hp-teal)] shadow-[var(--hp-shadow-lg)]'
                  : 'shadow-[var(--hp-shadow-sm)] hover:shadow-[var(--hp-shadow-lg)]'
              }`}
            >
              {t.dark && <div className="text-[12px] tracking-[0.3em] uppercase text-[var(--hp-accent-on-surface)] mb-4">Most chosen</div>}
              <h3 className="font-display text-3xl mb-1">{t.name}</h3>
              <div className="font-display text-xl mb-2 text-[var(--hp-accent-on-surface)]">{t.price}</div>
              <p className="text-[15px] mb-8 text-[var(--hp-surface-text-muted)]">{t.sub}</p>
              <ul className="space-y-3 mb-10 flex-1 list-none m-0 p-0">
                {t.features.map((f) => (
                  <li key={f} className="flex gap-3 text-[14px] leading-snug">
                    <span className="text-[var(--hp-accent-on-surface)]">→</span>
                    <span className="text-[color-mix(in_srgb,var(--hp-surface-text)_80%,transparent)]">{f}</span>
                  </li>
                ))}
              </ul>
              <button
                className={`py-3.5 rounded-full text-[12px] tracking-[0.2em] uppercase transition-colors ${
                  t.dark
                    ? 'bg-[var(--hp-teal-deep)] text-[var(--hp-cream)] hover:bg-[var(--hp-teal)]'
                    : 'bg-transparent border border-[color-mix(in_srgb,var(--hp-surface-text)_30%,transparent)] text-[var(--hp-surface-text)] hover:border-[var(--hp-surface-text)]'
                }`}
              >
                {t.cta}
              </button>
            </div>
          ))}
        </div>
        <p className="sr text-center text-[14px] text-[var(--hp-text-muted)] mt-12">
          Concierge fee fully adjusted against brokerage on your first acquisition through Y-AXIS.
        </p>
      </section>

      {/* closing CTA — inset rounded panel, matching the journey band's language */}
      <section className="max-w-7xl mx-auto px-4 md:px-6 py-8 pb-20 md:pb-28">
        <div className="sr bg-[var(--hp-panel)] text-[var(--hp-cream)] rounded-[2.5rem] px-6 md:px-16 py-20 md:py-28 text-center shadow-[var(--hp-shadow-lg)]">
          <p className="text-[12px] tracking-[0.35em] uppercase text-[var(--hp-seafoam)] mb-6">Y-AXIS Ventures · Est. 2001</p>
          <h2 className="font-display font-light text-4xl md:text-6xl max-w-3xl mx-auto leading-tight">
            Your homeland investment deserves an <em className="font-medium text-[var(--hp-teal-bright)]">institution's diligence</em> and a <em className="font-medium text-[var(--hp-teal-bright)]">family's care</em>.
          </h2>
          <div className="mt-14 max-w-2xl mx-auto text-left">
            <EnquiryForm theme="ocean" />
          </div>
        </div>
      </section>
    </div>
  )
}
