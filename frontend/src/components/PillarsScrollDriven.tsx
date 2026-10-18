import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

const PILLAR_LINKS: Record<string, string> = {
  'Goal-matched project shortlists — yield, growth or return home': '/advisor',
  'FEMA, TDS & repatriation guidance built into every step': '/guides/nri-repatriation',
}

export const PILLARS = [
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

export default function PillarsScrollDriven() {
  const sectionRef = useRef<HTMLDivElement>(null)
  const pinRef = useRef<HTMLDivElement>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const [overviewProgress, setOverviewProgress] = useState(0)
  const [flipped, setFlipped] = useState<Record<string, boolean>>({})

  useEffect(() => {
    if (!pinRef.current) return
    // ~95vh per instrument + long hold on flip-card overview
    const scrollEnd = `${PILLARS.length * 95 + 160}vh`
    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: pinRef.current,
        start: 'top top',
        end: `+=${scrollEnd}`,
        pin: true,
        anticipatePin: 1,
        pinSpacing: true,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          const p = self.progress
          const walkEnd = 0.68
          if (p < walkEnd) {
            setOverviewProgress(0)
            setActiveIndex(
              Math.min(PILLARS.length - 1, Math.floor((p / walkEnd) * PILLARS.length))
            )
          } else {
            setOverviewProgress(Math.min(1, (p - walkEnd) / 0.1))
            setActiveIndex(PILLARS.length - 1)
          }
        },
      })
    }, sectionRef)
    return () => ctx.revert()
  }, [])

  const listOpacity = 1 - overviewProgress
  const gridOpacity = overviewProgress

  return (
    <div ref={sectionRef} className="relative w-full" style={{ background: 'var(--ink)' }}>
      <div
        ref={pinRef}
        className="relative min-h-screen w-full flex flex-col justify-center py-14 md:py-10"
      >
        <div className="max-w-7xl mx-auto px-6 w-full">
          <div className="flex items-end justify-between mb-10 gap-4">
            <h2 className="font-display font-light text-4xl md:text-5xl text-[var(--cream)]">
              Five instruments.<br />
              <em className="font-medium">One platform.</em>
            </h2>
            <p
              className="hidden md:block text-[11px] tracking-[0.3em] uppercase transition-opacity duration-500 shrink-0"
              style={{ color: 'rgba(245,240,230,0.4)', opacity: overviewProgress > 0.4 ? 1 : 0 }}
            >
              Full suite · click to flip
            </p>
          </div>

          <div className="relative" style={{ minHeight: 420 }}>
            {/* Accordion phase */}
            <div
              className="absolute inset-x-0 top-0 border-t transition-opacity duration-700 ease-out"
              style={{
                borderColor: 'rgba(245,240,230,0.12)',
                opacity: listOpacity,
                pointerEvents: listOpacity < 0.25 ? 'none' : 'auto',
              }}
            >
              {PILLARS.map((p, i) => {
                const isActive = i === activeIndex
                const isDone = i < activeIndex
                return (
                  <div
                    key={p.num}
                    className="transition-all duration-700 ease-out"
                    style={{
                      borderBottom: '1px solid rgba(245,240,230,0.1)',
                      background: isActive ? 'rgba(245,240,230,0.05)' : 'transparent',
                    }}
                  >
                    <div className="flex items-center gap-6 px-4 md:px-6 py-4">
                      <span
                        className="font-display text-4xl w-14 shrink-0 tabular-nums transition-colors duration-500"
                        style={{
                          color: isActive
                            ? 'var(--gold-bright)'
                            : isDone
                              ? 'rgba(245,240,230,0.4)'
                              : 'rgba(245,240,230,0.18)',
                        }}
                      >
                        {p.num}
                      </span>
                      <div className="flex-1 min-w-0">
                        <h3
                          className="font-display text-xl md:text-2xl transition-colors duration-500"
                          style={{
                            color: isActive
                              ? 'var(--cream)'
                              : isDone
                                ? 'rgba(245,240,230,0.55)'
                                : 'rgba(245,240,230,0.35)',
                          }}
                        >
                          {p.title}
                        </h3>
                      </div>
                      <span
                        className="hidden md:block text-[10px] tracking-[0.3em] uppercase transition-colors duration-500"
                        style={{ color: isActive ? 'var(--gold)' : 'rgba(245,240,230,0.25)' }}
                      >
                        {p.tag}
                      </span>
                    </div>
                    <div
                      className="overflow-hidden transition-all duration-700 ease-out"
                      style={{ maxHeight: isActive ? '240px' : '0px', opacity: isActive ? 1 : 0 }}
                    >
                      <ul className="pb-5 list-none m-0 space-y-2.5" style={{ paddingLeft: 88, paddingRight: 24 }}>
                        {p.points.map((pt) => (
                          <li
                            key={pt}
                            className="flex gap-3 text-[13px] leading-relaxed"
                            style={{ color: 'rgba(245,240,230,0.75)' }}
                          >
                            <span className="mt-0.5 shrink-0" style={{ color: 'var(--gold)' }}>›</span>
                            {PILLAR_LINKS[pt] ? (
                              <Link
                                to={PILLAR_LINKS[pt]}
                                className="hover:text-[var(--gold-bright)] transition-colors"
                                style={{ color: 'rgba(245,240,230,0.88)' }}
                              >
                                {pt}
                              </Link>
                            ) : (
                              pt
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Flip-card overview */}
            <div
              className="absolute inset-x-0 top-0 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3 md:gap-0 transition-opacity duration-700 ease-out"
              style={{
                opacity: gridOpacity,
                pointerEvents: gridOpacity < 0.25 ? 'none' : 'auto',
              }}
            >
              {PILLARS.map((p, i) => {
                const isFlipped = !!flipped[p.num]
                return (
                  <button
                    key={p.num}
                    type="button"
                    onClick={() => setFlipped((prev) => ({ ...prev, [p.num]: !prev[p.num] }))}
                    className="relative text-left h-[260px] md:h-[340px] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--gold)]"
                    style={{
                      borderTop: '1px solid rgba(245,240,230,0.12)',
                      borderBottom: '1px solid rgba(245,240,230,0.12)',
                      borderRight: i < PILLARS.length - 1 ? '1px solid rgba(245,240,230,0.1)' : 'none',
                      background: 'transparent',
                      perspective: '1000px',
                    }}
                    aria-pressed={isFlipped}
                  >
                    <div
                      className="relative w-full h-full transition-transform duration-700 ease-[cubic-bezier(0.2,0.7,0.2,1)]"
                      style={{
                        transformStyle: 'preserve-3d',
                        transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
                      }}
                    >
                      <div
                        className="absolute inset-0 p-6 flex flex-col"
                        style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
                      >
                        <div className="font-display text-5xl mb-4" style={{ color: 'rgba(245,240,230,0.1)' }}>
                          {p.num}
                        </div>
                        <div className="text-[10px] tracking-[0.3em] uppercase mb-3 text-[var(--gold)]">{p.tag}</div>
                        <div className="font-display text-base text-[var(--cream)] flex-1">{p.title}</div>
                        <p className="text-[10px] tracking-[0.2em] uppercase mt-4" style={{ color: 'rgba(245,240,230,0.35)' }}>
                          Click to open →
                        </p>
                      </div>

                      <div
                        className="absolute inset-0 p-5 flex flex-col"
                        style={{
                          backfaceVisibility: 'hidden',
                          WebkitBackfaceVisibility: 'hidden',
                          transform: 'rotateY(180deg)',
                          background: 'var(--ink-2)',
                          borderTop: '2px solid var(--gold)',
                        }}
                      >
                        <div className="text-[10px] tracking-[0.3em] uppercase mb-2 text-[var(--gold)]">{p.tag}</div>
                        <div className="font-display text-sm text-[var(--cream)] mb-4">{p.title}</div>
                        <ul className="space-y-2.5 list-none m-0 p-0 flex-1 overflow-auto">
                          {p.points.map((pt) => (
                            <li
                              key={pt}
                              className="flex gap-2 text-[12px] leading-snug"
                              style={{ color: 'rgba(245,240,230,0.78)' }}
                            >
                              <span style={{ color: 'var(--gold-bright)' }}>›</span>
                              {PILLAR_LINKS[pt] ? (
                                <Link
                                  to={PILLAR_LINKS[pt]}
                                  className="hover:text-[var(--gold-bright)]"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {pt}
                                </Link>
                              ) : (
                                pt
                              )}
                            </li>
                          ))}
                        </ul>
                        <p className="text-[10px] tracking-[0.2em] uppercase mt-3" style={{ color: 'rgba(245,240,230,0.35)' }}>
                          ← Click to close
                        </p>
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
