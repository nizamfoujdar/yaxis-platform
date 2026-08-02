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

// 'split' = calm editorial (current default) · 'classic' = original ghost-Y hero
// 'vibrant' = Union Jack gradient-mesh hero, Stripe-referenced, for comparison
const HERO_VARIANT: 'split' | 'classic' | 'vibrant' = 'split'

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
    <>
      {/* hero */}
      {HERO_VARIANT === 'split' ? <HeroSplit ref={heroRef} />
        : HERO_VARIANT === 'vibrant' ? <HeroVibrant ref={heroRef} />
        : <HeroClassic ref={heroRef} />}

      <div className="gold-rule max-w-7xl mx-auto" />

      {/* marketing banner — drop an image at frontend/public/marketing/homepage-hero.jpg
          (e.g. a Higgsfield export) and this section appears automatically */}
      {bannerStatus !== 'missing' && (
        <section className="max-w-7xl mx-auto px-6 py-16">
          <div className="relative overflow-hidden border border-[var(--ink)]/15">
            <AssetImage
              src="/marketing/homepage-hero.jpg"
              alt="Y-AXIS Proptech — Bengaluru real estate for the Indian diaspora"
              className="w-full h-[320px] md:h-[440px] object-cover"
              onStatus={setBannerStatus}
            />
          </div>
        </section>
      )}

      {/* pillars */}
      <section id="platform" className="max-w-7xl mx-auto px-6 py-24">
        <div className="sr flex flex-col md:flex-row md:items-end justify-between gap-6 mb-16">
          <h2 className="font-display font-light text-4xl md:text-6xl max-w-2xl">
            Five instruments.<br /><em className="font-medium">One platform.</em>
          </h2>
          <p className="max-w-sm text-sm leading-relaxed text-[var(--ink)]/65">
            Not another listings portal. A full-stack operating system for cross-border property
            ownership — built on 25 years of channel-partner relationships.
          </p>
        </div>

        <div className="space-y-px bg-[var(--ink)]/15 border-y border-[var(--ink)]/15">
          {PILLARS.map((p) => (
            <div key={p.num} className="sr bg-[var(--cream)] grid md:grid-cols-12 gap-6 py-10 px-2 md:px-6 group hover:bg-[var(--cream-2)] transition-colors">
              <div className="md:col-span-2 flex md:block items-baseline gap-4">
                <span className="font-display text-5xl text-[var(--ink)]/15 group-hover:text-[var(--gold)] transition-colors">{p.num}</span>
                <span className="text-[10px] tracking-[0.3em] uppercase text-[var(--terra)] md:mt-3 md:block">{p.tag}</span>
              </div>
              <div className="md:col-span-4">
                <h3 className="font-display text-2xl md:text-3xl">{p.title}</h3>
              </div>
              <ul className="md:col-span-6 space-y-2.5 list-none m-0 p-0">
                {p.points.map((pt) => (
                  <li key={pt} className="flex gap-3 text-[15px] text-[var(--ink)]/75 leading-snug">
                    <span className="text-[var(--gold)] mt-0.5">◆</span>
                    {PILLAR_LINKS[pt] ? <Link to={PILLAR_LINKS[pt]} className="hover:text-[var(--terra)] underline underline-offset-2">{pt}</Link> : pt}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* calculator */}
      <section id="calculator" className="max-w-7xl mx-auto px-6 py-24">
        <div className="sr mb-12 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] tracking-[0.35em] uppercase text-[var(--terra)] mb-4">The Command Center · Live preview</p>
            <h2 className="font-display font-light text-4xl md:text-6xl">
              Think in <em className="font-medium">your</em> currency.
            </h2>
          </div>
          <Link to="/calculator" className="text-[11px] tracking-[0.2em] uppercase text-[var(--terra)] hover:underline whitespace-nowrap">
            Open full calculator ↗
          </Link>
        </div>
        <div className="sr"><Calculator liveRates={rates} /></div>
      </section>

      {/* dark band: journey + tracker */}
      <section id="journey" className="bg-[var(--ink)] text-[var(--cream)] py-24">
        <div className="max-w-7xl mx-auto px-6">
          <div className="sr mb-16">
            <p className="text-[11px] tracking-[0.35em] uppercase text-[var(--gold)] mb-4">The NRI ownership journey</p>
            <h2 className="font-display font-light text-4xl md:text-6xl">
              From shortlist to sale proceeds —<br />
              <em className="font-medium text-[var(--gold-bright)]">we stay accountable.</em>
            </h2>
          </div>

          <div className="sr grid md:grid-cols-5 gap-px bg-[var(--cream)]/15 border border-[var(--cream)]/15 mb-20">
            {JOURNEY.map((j, i) => (
              <div key={j.step} className="bg-[var(--ink)] p-6 hover:bg-[var(--ink-2)] transition-colors">
                <div className="font-display text-[var(--gold)] text-lg mb-3">{String(i + 1).padStart(2, '0')}</div>
                <div className="font-display text-2xl mb-2">{j.step}</div>
                <p className="text-[13px] leading-relaxed text-[var(--cream)]/60">{j.desc}</p>
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-2 gap-10 items-center">
            <div className="sr">
              <p className="text-[11px] tracking-[0.35em] uppercase text-[var(--gold)] mb-4">Due Diligence Suite · Live preview</p>
              <h3 className="font-display font-light text-3xl md:text-4xl mb-5">
                Watch your walls rise from 13,000 km away.
              </h3>
              <p className="text-[15px] leading-relaxed text-[var(--cream)]/65 max-w-md">
                Every tracked unit gets scheduled site visits, geo-tagged photo evidence, drone
                surveys and a downloadable report — timestamped and archived in your legal vault.
                No more "trust me, it's on schedule" phone calls.
              </p>
            </div>
            <div className="sr"><Tracker /></div>
          </div>
        </div>
      </section>

      {/* pricing */}
      <section id="pricing" className="max-w-7xl mx-auto px-6 py-24">
        <div className="sr mb-14">
          <p className="text-[11px] tracking-[0.35em] uppercase text-[var(--terra)] mb-4">Access</p>
          <h2 className="font-display font-light text-4xl md:text-6xl">
            Priced for <em className="font-medium">long relationships</em>, not transactions.
          </h2>
        </div>
        <div className="grid md:grid-cols-3 gap-6">
          {TIERS.map((t) => (
            <div
              key={t.name}
              className={`sr border p-8 flex flex-col ${
                t.dark
                  ? 'bg-[var(--ink)] text-[var(--cream)] border-[var(--ink)] md:-my-4 md:py-12 shadow-2xl'
                  : 'bg-[var(--cream)] border-[var(--ink)]/25'
              }`}
            >
              {t.dark && <div className="text-[10px] tracking-[0.3em] uppercase text-[var(--gold-bright)] mb-4">Most chosen</div>}
              <h3 className="font-display text-3xl mb-1">{t.name}</h3>
              <div className={`font-display text-xl mb-2 ${t.dark ? 'text-[var(--gold-bright)]' : 'text-[var(--terra)]'}`}>{t.price}</div>
              <p className={`text-[13px] mb-8 ${t.dark ? 'text-[var(--cream)]/60' : 'text-[var(--ink)]/60'}`}>{t.sub}</p>
              <ul className="space-y-3 mb-10 flex-1 list-none m-0 p-0">
                {t.features.map((f) => (
                  <li key={f} className="flex gap-3 text-[14px] leading-snug">
                    <span className="text-[var(--gold)]">◆</span>
                    <span className={t.dark ? 'text-[var(--cream)]/80' : 'text-[var(--ink)]/80'}>{f}</span>
                  </li>
                ))}
              </ul>
              <button
                className={`py-3.5 text-[12px] tracking-[0.2em] uppercase transition-colors ${
                  t.dark
                    ? 'bg-[var(--gold)] text-[var(--ink)] hover:bg-[var(--gold-bright)]'
                    : 'border border-[var(--ink)] hover:bg-[var(--ink)] hover:text-[var(--cream)]'
                }`}
              >
                {t.cta}
              </button>
            </div>
          ))}
        </div>
        <p className="sr text-center text-[12px] text-[var(--ink)]/50 mt-12">
          Concierge fee fully adjusted against brokerage on your first acquisition through Y-AXIS.
        </p>
      </section>

      {/* closing CTA */}
      <section className="bg-[var(--ink-2)] text-[var(--cream)]">
        <div className="max-w-7xl mx-auto px-6 py-24 text-center">
          <p className="sr text-[11px] tracking-[0.35em] uppercase text-[var(--gold)] mb-6">Y-AXIS Ventures · Est. 2001</p>
          <h2 className="sr font-display font-light text-4xl md:text-6xl max-w-3xl mx-auto leading-tight">
            Your homeland investment deserves an <em className="font-medium text-[var(--gold-bright)]">institution's diligence</em> and a <em className="font-medium text-[var(--gold-bright)]">family's care</em>.
          </h2>
          <div className="sr mt-14 max-w-2xl mx-auto text-left">
            <EnquiryForm />
          </div>
        </div>
      </section>
    </>
  )
}
