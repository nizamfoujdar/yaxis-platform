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
import { useArmedInView } from '../lib/useArmedInView'

// Homepage — research-institute layout (gallup.com-inspired): no hero; the
// page opens on an editorial grid of insights, then live market indicators,
// a featured-tool band, and the platform story told as research rather than
// sales copy. Visual tokens live in index.css under ".hp". The previous hero
// variants (HeroOcean/HeroApple/…) still exist as components but are no
// longer wired in here.

type Insight = { kicker: string; title: string; dek: string; to: string; art: ArtVariant }

const LEAD: Insight[] = [
  {
    kicker: 'Our approach',
    title: 'Own property in India without flying home to trust it',
    dek: 'We check every project in person, handle the paperwork remotely, and look after your property once you own it — all from one place, in your time zone. See every feature →',
    to: '#features', art: 'approach',
  },
  {
    kicker: 'Due diligence',
    title: 'How to verify a RERA number before you wire money from abroad',
    dek: "The RERA number is the closest thing you have to a paper trail from overseas — here's how to actually check it, in under ten minutes.",
    to: '/guides/verify-rera-number-nri', art: 'verify',
  },
  {
    kicker: 'Tax & legal',
    title: 'DTAA tax exposure and POA notarization, by country',
    dek: 'An NRI in Dubai and one in California face different treaty rules and a different consulate for the same Power of Attorney.',
    to: '/guides/dtaa-poa-by-country', art: 'tax',
  },
]

const SECONDARY: Insight[] = [
  { kicker: 'Buying', title: "The NRI's pre-purchase checklist", dek: "What actually needs to happen, roughly in order, when you can't inspect the property yourself.", to: '/guides/nri-buying-checklist', art: 'checklist' },
  { kicker: 'Exit', title: 'Selling from abroad and getting your money home', dek: 'FEMA repatriation limits, TDS on sale proceeds and the paperwork trail, in plain English.', to: '/guides/nri-repatriation', art: 'exit' },
  { kicker: 'Advisor', title: "A shortlist matched to why you're buying", dek: 'Yield, end-use or return home — every recommendation states the reason it qualified.', to: '/advisor', art: 'advisor' },
]

const TOOLS = [
  { label: 'Model your returns in your own currency', to: '/calculator' },
  { label: 'EMI, affordability and closing costs', to: '/financial-tools' },
  { label: 'Reviews from buyers in your city', to: '/reviews' },
  { label: 'Home-loan lenders that serve your country', to: '/loan-marketplace' },
  { label: 'Resale homes from NRI owners', to: '/resale' },
  { label: 'Browse RERA-verified projects', to: '/projects' },
]

const JOURNEY = [
  { step: 'Discover', desc: 'Goal-matched, RERA-verified shortlists' },
  { step: 'Verify', desc: 'We visit. You watch live. Everything documented.' },
  { step: 'Acquire', desc: 'Remote KYC, Power of Attorney and banking-channel compliance' },
  { step: 'Manage', desc: 'Tenancy, rent and upkeep from any time zone' },
  { step: 'Exit', desc: 'Resale, capital-gains and repatriation support' },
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
    <div className={`text-[11px] font-semibold tracking-[0.08em] uppercase mb-2 ${onDark ? 'text-[var(--hp-teal-bright)]' : 'text-[var(--hp-teal-deep)]'}`}>
      {children}
    </div>
  )
}

function InsightCard({ item, size, i, isH1 = false }: { item: Insight; size: 'lg' | 'sm'; i: number; isH1?: boolean }) {
  const Title = isH1 ? 'h1' : 'h3'
  const inner = (
    <>
      <InsightArt variant={item.art} className={size === 'lg' ? 'aspect-[2/1] mb-4' : 'aspect-[16/9] mb-3'} />
      <Kicker>{item.kicker}</Kicker>
      <Title className={`font-display font-medium leading-[1.2] mb-2 ${size === 'lg' ? 'text-[22px] md:text-[24px]' : 'text-[18px]'}`}>
        <span className="gx-title">{item.title}</span>
      </Title>
      <p className={`text-[var(--hp-ink-muted)] leading-relaxed ${size === 'lg' ? 'text-[15px]' : 'text-[14px]'}`}>{item.dek}</p>
    </>
  )
  const cls = 'gx-card gx-load block'
  const style = { ['--i' as string]: i }
  return item.to.startsWith('#')
    ? <a href={item.to} onClick={jump(item.to.slice(1))} className={cls} style={style}>{inner}</a>
    : <Link to={item.to} className={cls} style={style}>{inner}</Link>
}

function JourneySteps() {
  const ref = useArmedInView<HTMLOListElement>(0.3)
  return (
    <ol ref={ref} className="relative list-none m-0 p-0 mt-10">
      <span className="gx-bar-v absolute left-[11px] top-2 bottom-2 w-px bg-[var(--hp-teal)]" aria-hidden />
      {JOURNEY.map((j, k) => (
        <li key={j.step} className="relative pl-10 pb-7 last:pb-0">
          <span className="absolute left-0 top-0.5 w-[23px] h-[23px] rounded-full bg-white border-2 border-[var(--hp-teal)] text-[11px] font-semibold flex items-center justify-center tabular-nums">
            {k + 1}
          </span>
          <div className="font-display text-[20px] leading-tight mb-1">{j.step}</div>
          <p className="text-[15px] text-[var(--hp-ink-muted)]">{j.desc}</p>
        </li>
      ))}
    </ol>
  )
}

export default function Home() {
  const { rates } = useApp()
  const [bannerStatus, setBannerStatus] = useState<AssetStatus>('loading')

  const TIERS = [
    {
      name: 'Explorer', price: 'Free', sub: 'For NRI buyers starting the search',
      features: ['Verified project listings', 'Returns calculator and market data', 'Webinars and buying guides'],
      cta: <Link to="/projects" className="block text-center py-3 border border-[var(--hp-ink)] text-[13px] font-semibold tracking-[0.06em] uppercase hover:bg-[var(--hp-ink)] hover:text-white transition-colors">Start exploring</Link>,
      featured: false,
    },
    {
      name: 'Concierge', price: '₹24,000 / yr', sub: 'Your eyes, ears and legs in Bengaluru',
      features: ['Everything in Explorer', 'On-ground site visits and live walkthroughs', 'Legal vault and document verification', 'Construction progress tracking', 'Post-purchase property management'],
      cta: <a href="#contact" onClick={jump('contact')} className="block text-center py-3 bg-[var(--hp-teal)] text-[var(--hp-ink)] text-[13px] font-semibold tracking-[0.06em] uppercase hover:brightness-95 transition">Book a consultation</a>,
      featured: true,
    },
    {
      name: 'Developer Portal', price: 'Custom', sub: 'For partner developers and CP networks',
      features: ['Live inventory syndication', 'NRI-qualified lead pipeline', 'Compliance-ready collateral'],
      cta: <Link to="/developer-portal" className="block text-center py-3 border border-[var(--hp-ink)] text-[13px] font-semibold tracking-[0.06em] uppercase hover:bg-[var(--hp-ink)] hover:text-white transition-colors">Partner with us</Link>,
      featured: false,
    },
  ]

  return (
    <div className="hp hp-page">
      {/* ── insights: lead row ───────────────────────────── */}
      <section className="max-w-7xl mx-auto px-6 pt-10 md:pt-14 pb-12">
        <div className="grid md:grid-cols-3 gap-x-6 gap-y-10">
          {LEAD.map((item, k) => <InsightCard key={item.title} item={item} size="lg" i={k} isH1={k === 0} />)}
        </div>
      </section>

      {/* ── every feature, by buying stage — the second thing a visitor sees ── */}
      <FeatureShowcase />

      {/* optional marketing image — appears only once frontend/public/marketing/homepage-hero.jpg exists */}
      {bannerStatus !== 'missing' && (
        <section className="max-w-7xl mx-auto px-6 pb-12">
          <AssetImage
            src="/marketing/homepage-hero.jpg"
            alt="Y-AXIS Proptech — Bengaluru real estate for the Indian diaspora"
            className="w-full h-[300px] md:h-[420px] object-cover"
            onStatus={setBannerStatus}
          />
        </section>
      )}

      {/* ── live market indicators ───────────────────────── */}
      <Indicators rates={rates} />

      {/* ── featured tool band ───────────────────────────── */}
      <section
        className="relative overflow-hidden text-white"
        style={{ background: 'radial-gradient(ellipse at 50% 40%, var(--hp-forest-2), var(--hp-forest) 70%)' }}
      >
        <PixelField />
        <div className="relative max-w-3xl mx-auto px-6 py-20 md:py-24 text-center">
          <Kicker onDark>Featured tool</Kicker>
          <h2 className="font-display font-light text-[34px] md:text-[48px] leading-[1.1] mb-5">
            What is a Bengaluru home worth in your own currency?
          </h2>
          <p className="text-[16px] md:text-[17px] leading-relaxed text-white/80 max-w-xl mx-auto mb-8">
            Model price, rent and appreciation in USD, GBP, EUR, SGD, CAD or AED with today's rates — before you speak to anyone.
          </p>
          <a href="#calculator" onClick={jump('calculator')}
            className="inline-block px-6 py-3 bg-[var(--hp-teal)] text-[var(--hp-ink)] text-[13px] font-semibold tracking-[0.08em] uppercase hover:brightness-110 transition">
            Open the calculator
          </a>
        </div>
      </section>

      {/* ── calculator ───────────────────────────────────── */}
      <section id="calculator" className="max-w-7xl mx-auto px-6 py-16 md:py-20 scroll-mt-20">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <Kicker>The command center · live</Kicker>
            <h2 className="font-display font-light text-[32px] md:text-[42px] leading-tight">Think in your currency.</h2>
          </div>
          <Link to="/calculator" className="text-[14px] font-semibold text-[var(--hp-teal-deep)] hover:underline underline-offset-4">Open the full calculator →</Link>
        </div>
        <div className="border border-[var(--hp-rule)]">
          <Calculator liveRates={rates} theme="ocean" />
        </div>
      </section>

      {/* ── the journey, told as a research piece ────────── */}
      <section id="journey" className="bg-[var(--hp-tint)] scroll-mt-20">
        <div className="max-w-7xl mx-auto px-6 py-16 md:py-24 grid lg:grid-cols-2 gap-12 lg:gap-16">
          <div>
            <Kicker>The NRI ownership journey</Kicker>
            <h2 className="font-display font-light text-[34px] md:text-[48px] leading-[1.08]">
              Discover how one accountable partner takes you from shortlist to sale proceeds
            </h2>
            <JourneySteps />
          </div>
          <div className="lg:pt-24">
            <h3 className="font-display font-medium text-[24px] leading-snug mb-3">Watch your walls rise from 13,000 km away</h3>
            <p className="text-[15px] leading-relaxed text-[var(--hp-ink-muted)] mb-6 max-w-lg">
              Every tracked unit gets scheduled site visits, geo-tagged photo evidence, drone surveys and a downloadable report — timestamped and archived in your legal vault.
            </p>
            <Tracker />
          </div>
        </div>
      </section>

      {/* ── guides + tools ───────────────────────────────── */}
      <section className="max-w-7xl mx-auto px-6 py-16 md:py-24">
        <Kicker>From our guides</Kicker>
        <h2 className="font-display font-light text-[34px] md:text-[48px] leading-tight mb-10">What we tell every buyer before they ask</h2>
        <div className="grid lg:grid-cols-3 gap-x-6 gap-y-10">
          <div className="lg:col-span-2 grid sm:grid-cols-3 gap-x-5 gap-y-8">
            {SECONDARY.map((item, k) => <InsightCard key={item.title} item={item} size="sm" i={k} />)}
          </div>
          <aside>
            <h3 className="font-display font-medium text-[26px] mb-3">Tools for NRI buyers</h3>
            <ul className="list-none m-0 p-0">
              {TOOLS.map((t) => (
                <li key={t.to} className="border-b border-[var(--hp-rule)]">
                  <Link to={t.to} className="gx-card flex items-start gap-3 py-3.5 group">
                    <span className="w-[3px] self-stretch bg-[var(--hp-teal)] shrink-0" aria-hidden />
                    <span className="font-display text-[17px] leading-snug"><span className="gx-title">{t.label}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </section>

      {/* ── membership ───────────────────────────────────── */}
      <section id="pricing" className="border-t border-[var(--hp-rule)] scroll-mt-20">
        <div className="max-w-7xl mx-auto px-6 py-16 md:py-24">
          <Kicker>Membership</Kicker>
          <h2 className="font-display font-light text-[34px] md:text-[48px] leading-tight mb-10 max-w-3xl">Priced for long relationships, not transactions.</h2>
          <div className="grid md:grid-cols-3 gap-6">
            {TIERS.map((t) => (
              <div key={t.name} className={`bg-white border flex flex-col p-7 ${t.featured ? 'border-[var(--hp-ink)] border-t-[6px] border-t-[var(--hp-teal)]' : 'border-[var(--hp-rule)]'}`}>
                {t.featured && <Kicker>Most chosen</Kicker>}
                <h3 className="font-display font-medium text-[26px] leading-tight">{t.name}</h3>
                <div className="text-[18px] font-semibold mt-1 mb-2 tabular-nums">{t.price}</div>
                <p className="text-[15px] text-[var(--hp-ink-muted)] mb-6">{t.sub}</p>
                <ul className="list-none m-0 p-0 space-y-2.5 mb-8 flex-1">
                  {t.features.map((f) => (
                    <li key={f} className="flex gap-2.5 text-[14px] leading-snug">
                      <span className="text-[var(--hp-teal-deep)] font-bold" aria-hidden>✓</span>{f}
                    </li>
                  ))}
                </ul>
                {t.cta}
              </div>
            ))}
          </div>
          <p className="text-[14px] text-[var(--hp-ink-muted)] mt-8">Concierge fee fully adjusted against brokerage on your first acquisition through Y-AXIS.</p>
        </div>
      </section>

      {/* ── contact ──────────────────────────────────────── */}
      <section id="contact" className="bg-[var(--hp-navy)] text-white scroll-mt-20">
        <div className="max-w-7xl mx-auto px-6 py-16 md:py-24 grid lg:grid-cols-2 gap-12">
          <div>
            <Kicker onDark>Y-AXIS Ventures · Est. 2001</Kicker>
            <h2 className="font-display font-light text-[34px] md:text-[46px] leading-[1.1]">
              Your homeland investment deserves an institution's diligence and a family's care.
            </h2>
            <p className="mt-5 text-[16px] leading-relaxed text-white/70 max-w-md">
              Tell us what you're looking for. An advisor will reply within one working day, India time.
            </p>
          </div>
          <EnquiryForm theme="ocean" />
        </div>
      </section>
    </div>
  )
}
