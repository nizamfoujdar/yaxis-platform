import { useState, type MouseEvent } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../context/AppState'
import Calculator from '../components/Calculator'
import Tracker from '../components/Tracker'
import EnquiryForm from '../components/EnquiryForm'
import AssetImage, { type AssetStatus } from '../components/AssetImage'
import InsightArt, { type ArtVariant } from '../components/home/InsightArt'
import Indicators from '../components/home/Indicators'
import PixelField from '../components/home/PixelField'
import FeatureShowcase from '../components/home/FeatureShowcase'
import GardenBackdrop from '../components/home/GardenBackdrop'
import GardenHero from '../components/home/GardenHero'
import HowItWorks from '../components/home/HowItWorks'

// Homepage — "Garden Terrace": pale mint ground, leaf shapes swaying behind
// frosted-glass surfaces (GardenBackdrop), a hero with live developer-stated
// yields, then the platform story. Visual tokens live in index.css under
// ".hp"; glass is .hp-glass.

type Guide = { kicker: string; title: string; dek: string; to: string; art: ArtVariant }

const GUIDES: Guide[] = [
  { kicker: 'Due diligence', title: 'How to verify a RERA number before you wire money from abroad', dek: "The closest thing you have to a paper trail from overseas — here's how to check it in under ten minutes.", to: '/guides/verify-rera-number-nri', art: 'verify' },
  { kicker: 'Tax & legal', title: 'DTAA tax exposure and POA notarization, by country', dek: 'An NRI in Dubai and one in California face different treaty rules and a different consulate for the same Power of Attorney.', to: '/guides/dtaa-poa-by-country', art: 'tax' },
  { kicker: 'Buying', title: "The NRI's pre-purchase checklist", dek: "What actually needs to happen, roughly in order, when you can't inspect the property yourself.", to: '/guides/nri-buying-checklist', art: 'checklist' },
  { kicker: 'Exit', title: 'Selling from abroad and getting your money home', dek: 'FEMA repatriation limits, TDS on sale proceeds and the paperwork trail, in plain English.', to: '/guides/nri-repatriation', art: 'exit' },
]

const TOOLS = [
  { label: "A shortlist matched to why you're buying", to: '/advisor' },
  { label: 'Model your returns in your own currency', to: '/calculator' },
  { label: 'EMI, affordability and closing costs', to: '/financial-tools' },
  { label: 'Reviews from buyers in your city', to: '/reviews' },
  { label: 'Home-loan lenders that serve your country', to: '/loan-marketplace' },
  { label: 'Resale homes from NRI owners', to: '/resale' },
]

// Smooth in-page jump that doesn't go through the URL hash — App.tsx's
// ScrollToTop also reacts to hash changes, and the two fight on a same-page
// click (same fix as the Client Portal's group nav).
function jump(id: string) {
  return (e: MouseEvent) => {
    e.preventDefault()
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
}

function Kicker({ children, onDark = false }: { children: string; onDark?: boolean }) {
  return (
    <div className={`text-[12px] font-bold tracking-[0.16em] uppercase mb-3 ${onDark ? 'text-[var(--hp-teal-bright)]' : 'text-[var(--hp-teal-deep)]'}`}>
      {children}
    </div>
  )
}

function GuideCard({ item, i }: { item: Guide; i: number }) {
  return (
    <Link to={item.to} className="gx-card gx-load hp-glass hp-lift block p-4 pb-5" style={{ ['--i' as string]: i }}>
      <InsightArt variant={item.art} className="aspect-[16/9] mb-4 rounded-[16px]" />
      <Kicker>{item.kicker}</Kicker>
      <h3 className="font-display font-bold text-[19px] leading-[1.25] mb-2"><span className="gx-title">{item.title}</span></h3>
      <p className="text-[14px] leading-relaxed text-[var(--hp-ink-muted)]">{item.dek}</p>
    </Link>
  )
}

export default function Home() {
  const { rates } = useApp()
  const [bannerStatus, setBannerStatus] = useState<AssetStatus>('loading')

  const TIERS = [
    {
      name: 'Explorer', price: 'Free', sub: 'For NRI buyers starting the search',
      features: ['Verified project listings', 'Returns calculator and market data', 'Webinars and buying guides'],
      cta: <Link to="/projects" className="hp-btn-glass w-full py-3.5 text-[15px] border border-[var(--hp-ink)]">Start exploring</Link>,
      featured: false,
    },
    {
      name: 'Concierge', price: '₹24,000 / yr', sub: 'Your eyes, ears and legs in Bengaluru',
      features: ['Everything in Explorer', 'On-ground site visits and live walkthroughs', 'Legal vault and document verification', 'Construction progress tracking', 'Post-purchase property management'],
      cta: <a href="#contact" onClick={jump('contact')} className="hp-btn w-full py-3.5 text-[15px]">Book a consultation</a>,
      featured: true,
    },
    {
      name: 'Developer Portal', price: 'Custom', sub: 'For partner developers and CP networks',
      features: ['Live inventory syndication', 'NRI-qualified lead pipeline', 'Compliance-ready collateral'],
      cta: <Link to="/developer-portal" className="hp-btn-glass w-full py-3.5 text-[15px] border border-[var(--hp-ink)]">Partner with us</Link>,
      featured: false,
    },
  ]

  return (
    <div className="hp hp-page relative isolate">
      <GardenBackdrop />

      {/* ── hero: headline + live yields ──────────────────── */}
      <GardenHero onModel={jump('calculator')} />

      {/* ── how buying from abroad works ─────────────────── */}
      <HowItWorks />

      {/* ── every feature, by buying stage ───────────────── */}
      <FeatureShowcase />

      {/* optional marketing image — appears only once frontend/public/marketing/homepage-hero.jpg exists */}
      {bannerStatus !== 'missing' && (
        <section className="max-w-7xl mx-auto px-6 pb-12">
          <AssetImage
            src="/marketing/homepage-hero.jpg"
            alt="Y-AXIS Proptech — Bengaluru real estate for the Indian diaspora"
            className="w-full h-[300px] md:h-[420px] object-cover rounded-[var(--hp-radius)]"
            onStatus={setBannerStatus}
          />
        </section>
      )}

      {/* ── live market indicators ───────────────────────── */}
      <Indicators rates={rates} />

      {/* ── featured tool band ───────────────────────────── */}
      <section className="max-w-7xl mx-auto px-6 pb-16 md:pb-20">
        <div
          className="relative overflow-hidden text-white rounded-[32px]"
          style={{ background: 'radial-gradient(ellipse at 50% 40%, var(--hp-forest-2), var(--hp-forest) 70%)' }}
        >
          <PixelField />
          <div className="relative max-w-3xl mx-auto px-6 py-16 md:py-20 text-center">
            <Kicker onDark>Featured tool</Kicker>
            <h2 className="font-display font-bold text-[32px] md:text-[46px] leading-[1.08] mb-5">
              What is a Bengaluru home worth in your own currency?
            </h2>
            <p className="text-[16px] md:text-[17px] leading-relaxed text-white/85 max-w-xl mx-auto mb-8">
              Model price, rent and appreciation in USD, GBP, EUR, SGD, CAD or AED with today's rates — before you speak to anyone.
            </p>
            <a href="#calculator" onClick={jump('calculator')}
              className="inline-flex px-7 py-3.5 rounded-[14px] bg-white text-[var(--hp-ink)] text-[15px] font-bold hover:-translate-y-0.5 transition-transform">
              Open the calculator
            </a>
          </div>
        </div>
      </section>

      {/* ── calculator ───────────────────────────────────── */}
      <section id="calculator" className="max-w-7xl mx-auto px-6 pb-16 md:pb-24 scroll-mt-24">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <Kicker>Live exchange rates</Kicker>
            <h2 className="font-display font-bold text-[32px] md:text-[42px] leading-tight">Think in your currency.</h2>
          </div>
          <Link to="/calculator" className="text-[15px] font-bold text-[var(--hp-teal-deep)] hover:underline underline-offset-4">Open the full calculator →</Link>
        </div>
        <div className="hp-glass overflow-hidden">
          <Calculator liveRates={rates} theme="ocean" />
        </div>
      </section>

      {/* ── construction tracking ────────────────────────── */}
      <section id="journey" className="max-w-7xl mx-auto px-6 pb-16 md:pb-24 scroll-mt-24 grid lg:grid-cols-2 gap-10 lg:gap-16 items-center">
        <div>
          <Kicker>After you buy</Kicker>
          <h2 className="font-display font-bold text-[32px] md:text-[44px] leading-[1.08] mb-5">Watch your walls rise from 13,000 km away</h2>
          <p className="text-[16px] leading-relaxed text-[var(--hp-ink-muted)] max-w-lg mb-6">
            Every tracked unit gets scheduled site visits, geo-tagged photo evidence, drone surveys and a downloadable report — timestamped and stored in your private document vault.
          </p>
          <Link to="/portal" className="hp-btn px-6 py-3.5 text-[15px]">Open the Client Portal</Link>
        </div>
        <Tracker />
      </section>

      {/* ── guides + tools ───────────────────────────────── */}
      <section className="max-w-7xl mx-auto px-6 pb-16 md:pb-24">
        <Kicker>From our guides</Kicker>
        <h2 className="font-display font-bold text-[32px] md:text-[44px] leading-tight mb-10">What we tell every buyer before they ask</h2>
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 grid sm:grid-cols-2 gap-5">
            {GUIDES.map((item, k) => <GuideCard key={item.title} item={item} i={k} />)}
          </div>
          <aside className="hp-glass p-6 md:p-7 self-start">
            <h3 className="font-display font-bold text-[24px] mb-3">Tools for NRI buyers</h3>
            <ul className="list-none m-0 p-0">
              {TOOLS.map((t) => (
                <li key={t.to} className="border-b border-[var(--hp-rule)] last:border-b-0">
                  <Link to={t.to} className="gx-card flex items-center justify-between gap-3 py-3.5 group">
                    <span className="text-[16px] font-medium leading-snug"><span className="gx-title">{t.label}</span></span>
                    <span className="text-[var(--hp-teal-deep)] transition-transform group-hover:translate-x-1" aria-hidden>→</span>
                  </Link>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </section>

      {/* ── membership ───────────────────────────────────── */}
      <section id="pricing" className="max-w-7xl mx-auto px-6 pb-16 md:pb-24 scroll-mt-24">
        <Kicker>Membership</Kicker>
        <h2 className="font-display font-bold text-[32px] md:text-[44px] leading-tight mb-10 max-w-3xl">Priced for long relationships, not transactions.</h2>
        <div className="grid md:grid-cols-3 gap-6">
          {TIERS.map((t) => (
            <div key={t.name} className={`hp-glass hp-lift flex flex-col p-7 ${t.featured ? '!border-2 !border-[var(--hp-btn)]' : ''}`}>
              {t.featured && <Kicker>Most chosen</Kicker>}
              <h3 className="font-display font-bold text-[26px] leading-tight">{t.name}</h3>
              <div className="text-[20px] font-bold mt-1 mb-2 tabular-nums">{t.price}</div>
              <p className="text-[15px] text-[var(--hp-ink-muted)] mb-6">{t.sub}</p>
              <ul className="list-none m-0 p-0 space-y-2.5 mb-8 flex-1">
                {t.features.map((f) => (
                  <li key={f} className="flex gap-2.5 text-[15px] leading-snug">
                    <span className="text-[var(--hp-teal-deep)] font-bold" aria-hidden>✓</span>{f}
                  </li>
                ))}
              </ul>
              {t.cta}
            </div>
          ))}
        </div>
        <p className="text-[14px] text-[var(--hp-ink-muted)] mt-8">Concierge fee fully adjusted against brokerage on your first acquisition through Y-AXIS.</p>
      </section>

      {/* ── contact ──────────────────────────────────────── */}
      <section id="contact" className="max-w-7xl mx-auto px-6 scroll-mt-24">
        <div className="rounded-[32px] bg-[var(--hp-navy)] text-white p-8 md:p-14 grid lg:grid-cols-2 gap-12">
          <div>
            <Kicker onDark>Y-AXIS Ventures · Est. 2001</Kicker>
            <h2 className="font-display font-bold text-[32px] md:text-[44px] leading-[1.08]">
              Your homeland investment deserves an institution's diligence and a family's care.
            </h2>
            <p className="mt-5 text-[16px] leading-relaxed text-white/80 max-w-md">
              Tell us what you're looking for. An advisor will reply within one working day, India time.
            </p>
          </div>
          <EnquiryForm theme="ocean" />
        </div>
      </section>
    </div>
  )
}
