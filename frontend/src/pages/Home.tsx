import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useApp } from '../context/AppState'
import { useReveal } from '../lib/useReveal'
import Calculator from '../components/Calculator'
import Tracker from '../components/Tracker'
import EnquiryForm from '../components/EnquiryForm'
import AssetImage, { type AssetStatus } from '../components/AssetImage'
import HeroDynamic from '../components/HeroDynamic'
import JourneyInteractive from '../components/JourneyInteractive'
import PillarsScrollDriven from '../components/PillarsScrollDriven'

gsap.registerPlugin(ScrollTrigger)

export default function Home() {
  useReveal()
  const { rates } = useApp()
  const [bannerStatus, setBannerStatus] = useState<AssetStatus>('loading')

  useEffect(() => {
    // Recalculate pins after layout/fonts settle — prevents mid-scroll jumps
    const refresh = () => ScrollTrigger.refresh()
    refresh()
    const t = window.setTimeout(refresh, 400)
    window.addEventListener('load', refresh)
    return () => {
      window.clearTimeout(t)
      window.removeEventListener('load', refresh)
    }
  }, [])

  return (
    <>
      {/* hero */}
      <HeroDynamic />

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

      {/* pillars — scroll-driven */}
      <section id="platform" className="relative">
        <PillarsScrollDriven />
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
        <div className="sr overflow-visible"><Calculator liveRates={rates} /></div>
      </section>

      <JourneyInteractive />

      {/* tracker — Due Diligence copy + 13k live in the same pinned section */}
      <Tracker />

      {/* pricing */}
      <section id="pricing" className="py-24 bg-[var(--cream-2)]">
        <div className="max-w-7xl mx-auto px-6">
          <div className="sr mb-16">
            <p className="text-[11px] tracking-[0.35em] uppercase mb-4 text-[var(--terra)]">Access</p>
            <h2 className="font-display font-light text-4xl md:text-5xl text-[var(--ink)]">
              Priced for <em className="font-medium">long relationships</em>, not transactions.
            </h2>
          </div>

          {/* Tier grid */}
          <div className="grid md:grid-cols-3 gap-0 border border-[var(--ink)]/15">

            {/* Explorer */}
            <div className="sr p-8 md:p-10 flex flex-col border-r border-[var(--ink)]/15 bg-[var(--cream)]">
              <p className="text-[10px] tracking-[0.3em] uppercase mb-6 text-[var(--ink)]/40">Explorer</p>
              <div className="font-display text-4xl mb-1 text-[var(--ink)]">Free</div>
              <p className="text-[13px] mb-8 text-[var(--ink)]/55">For NRI buyers starting the search</p>
              <ul className="space-y-3 mb-10 flex-1 list-none m-0 p-0">
                {['Verified project listings', 'ROI calculator & market data', 'Webinars & buying guides'].map(f => (
                  <li key={f} className="flex gap-3 text-[14px] leading-snug text-[var(--ink)]/70">
                    <span className="text-[var(--ink)]/25 mt-0.5">›</span>
                    {f}
                  </li>
                ))}
              </ul>
              <button
                className="py-3.5 text-[12px] tracking-[0.2em] uppercase transition-all duration-200 font-medium border border-[var(--ink)]/25 text-[var(--ink)] hover:bg-[var(--ink)] hover:text-[var(--cream)]"
              >
                Start exploring
              </button>
            </div>

            {/* Concierge — Hero card */}
            <div className="flex flex-col md:-my-6 shadow-2xl relative z-10 bg-[var(--ink)]">
              <div className="h-1 w-full" style={{ background: 'linear-gradient(90deg, var(--gold), var(--gold-bright), var(--gold))' }} />

              <div className="p-8 md:p-10 flex flex-col flex-1">
                <div className="flex items-center justify-between mb-6">
                  <p className="text-[10px] tracking-[0.3em] uppercase" style={{ color: 'rgba(245,240,230,0.45)' }}>
                    Concierge
                  </p>
                  <span
                    className="text-[10px] tracking-[0.2em] uppercase px-2 py-1"
                    style={{
                      color: 'var(--gold-bright)',
                      border: '1px solid rgba(201,162,75,0.4)',
                      background: 'rgba(201,162,75,0.12)',
                    }}
                  >
                    Most chosen
                  </span>
                </div>

                <div className="font-display text-4xl md:text-5xl text-[var(--cream)] mb-1 leading-snug">
                  ₹24,000
                </div>
                <div className="font-display text-sm mb-1" style={{ color: 'rgba(245,240,230,0.45)' }}>
                  / year
                </div>
                <p className="text-[13px] mb-10" style={{ color: 'rgba(245,240,230,0.55)' }}>
                  Your eyes, ears & legs in Bengaluru
                </p>

                <div className="mb-8 h-px" style={{ background: 'rgba(245,240,230,0.12)' }} />

                <ul className="space-y-4 mb-10 flex-1 list-none m-0 p-0">
                  {[
                    'Everything in Explorer',
                    'On-ground site visits & live walkthroughs',
                    'Legal vault & document verification',
                    'Construction progress tracking',
                    'Post-purchase property management',
                  ].map((f) => (
                    <li key={f} className="flex gap-3 text-[14px] leading-snug">
                      <span className="mt-0.5 shrink-0" style={{ color: 'var(--gold-bright)' }}>
                        ◆
                      </span>
                      <span style={{ color: 'rgba(245,240,230,0.85)' }}>{f}</span>
                    </li>
                  ))}
                </ul>

                <button className="py-4 text-[12px] tracking-[0.25em] uppercase font-bold transition-all duration-200 bg-[var(--cream)] text-[var(--ink)] hover:bg-[var(--gold-bright)]">
                  Book a consultation
                </button>

                <p className="text-[11px] text-center mt-4" style={{ color: 'rgba(245,240,230,0.35)' }}>
                  Fee adjusted against brokerage on first acquisition
                </p>
              </div>
            </div>

            {/* Developer Portal */}
            <div className="sr p-8 md:p-10 flex flex-col border-l border-[var(--ink)]/15 bg-[var(--cream)]">
              <p className="text-[10px] tracking-[0.3em] uppercase mb-6 text-[var(--ink)]/40">Developer Portal</p>
              <div className="font-display text-4xl mb-1 text-[var(--ink)]">Custom</div>
              <p className="text-[13px] mb-8 text-[var(--ink)]/55">For partner developers & CP networks</p>
              <ul className="space-y-3 mb-10 flex-1 list-none m-0 p-0">
                {['Live inventory syndication', 'NRI-qualified lead pipeline', 'Compliance-ready collateral engine'].map(f => (
                  <li key={f} className="flex gap-3 text-[14px] leading-snug text-[var(--ink)]/70">
                    <span className="text-[var(--ink)]/25 mt-0.5">›</span>
                    {f}
                  </li>
                ))}
              </ul>
              <button
                className="py-3.5 text-[12px] tracking-[0.2em] uppercase transition-all duration-200 font-medium border border-[var(--ink)]/25 text-[var(--ink)] hover:bg-[var(--ink)] hover:text-[var(--cream)]"
              >
                Partner with us
              </button>
            </div>

          </div>
        </div>
      </section>

      {/* closing CTA */}
      <section className="relative overflow-hidden bg-[var(--cream)] border-t border-[var(--ink)]/10">
        <div className="relative z-10 max-w-7xl mx-auto px-6 py-32 text-center">
          <p className="sr text-[11px] tracking-[0.35em] uppercase mb-6 text-[var(--terra)]">Y-AXIS VENTURES · EST. 2001</p>
          <h2 className="sr font-display font-light text-4xl md:text-6xl max-w-4xl mx-auto leading-tight text-[var(--ink)]">
            Your homeland investment deserves an <br />
            <em className="font-medium" style={{ borderBottom: '2px solid var(--gold)', paddingBottom: '2px' }}>institution&apos;s diligence</em>
            {' '}and a{' '}
            <em className="font-medium" style={{ borderBottom: '2px solid var(--gold)', paddingBottom: '2px' }}>family&apos;s care</em>.
          </h2>
          <div className="sr mt-14 max-w-2xl mx-auto text-left">
            <EnquiryForm />
          </div>
        </div>
      </section>
    </>
  )
}

