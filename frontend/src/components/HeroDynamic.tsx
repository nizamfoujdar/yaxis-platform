import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Link } from 'react-router-dom'

gsap.registerPlugin(ScrollTrigger)

const FLOORS = [
  { w: '92%', windows: 5 },
  { w: '86%', windows: 4 },
  { w: '80%', windows: 4 },
  { w: '74%', windows: 3 },
  { w: '68%', windows: 3 },
  { w: '60%', windows: 2 },
]

const FLOOR_STEP = 31 // 28px floor + 3px gap

const STATS = [
  {
    value: '25 yrs',
    label: 'Client trust, since 2001',
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
        <path d="M12 3l2.2 4.5 5 .7-3.6 3.5.9 5.1L12 14.8 7.5 16.8l.9-5.1L4.8 8.2l5-.7L12 3z" />
      </svg>
    ),
  },
  {
    value: '100%',
    label: 'RERA-verified inventory',
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
        <path d="M12 3l7 3v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z" />
        <path d="M9 12l2 2 4-4" />
      </svg>
    ),
  },
  {
    value: '6',
    label: 'Currencies settled',
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9z" />
      </svg>
    ),
  },
  {
    value: '1',
    label: 'Accountable partner, start to exit',
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
        <circle cx="10" cy="8" r="3.5" />
        <path d="M4 19c0-3 2.5-5 6-5s6 2 6 5" />
        <path d="M17 10l1.5 1.5L22 8" />
      </svg>
    ),
  },
]

export default function HeroDynamic() {
  const sectionRef = useRef<HTMLElement>(null)
  const pinRef = useRef<HTMLDivElement>(null)
  const floorRefs = useRef<(HTMLDivElement | null)[]>([])
  const hoistRef = useRef<HTMLDivElement>(null) // cable + hook together

  useEffect(() => {
    const ctx = gsap.context(() => {
      const floors = floorRefs.current.filter(Boolean) as HTMLDivElement[]

      gsap.set(floors, { scaleY: 0, opacity: 0, transformOrigin: '50% 100%' })
      gsap.set('.hero-spire', { opacity: 0, y: 12 })
      // Hoist starts sitting on the foundation (bottom of tower stack)
      gsap.set(hoistRef.current, { bottom: 48, opacity: 1 })

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: pinRef.current,
          start: 'top top',
          end: '+=150%',
          scrub: 0.6,
          pin: true,
          anticipatePin: 1,
          pinSpacing: true,
          invalidateOnRefresh: true,
        },
      })

      // Hook rises from foundation → top, placing each floor on the way
      floors.forEach((floor, i) => {
        const t = i * 0.35
        // Lift to this floor's height (bottom increases as we go up)
        tl.to(
          hoistRef.current,
          {
            bottom: 48 + (i + 1) * FLOOR_STEP,
            duration: 0.3,
            ease: 'none',
          },
          t
        )
        // Floor materializes as the slab arrives
        tl.to(
          floor,
          { scaleY: 1, opacity: 1, duration: 0.28, ease: 'power1.out' },
          t + 0.12
        )
      })

      // Cap the tower, then hoist vanishes near the top
      tl.to('.hero-spire', { opacity: 1, y: 0, duration: 0.3, ease: 'power2.out' })
      tl.to(
        hoistRef.current,
        { opacity: 0, bottom: 48 + (FLOORS.length + 1) * FLOOR_STEP + 8, duration: 0.35, ease: 'power1.in' },
        '-=0.05'
      )
      tl.to({}, { duration: 0.5 })
    }, sectionRef)

    const refresh = () => ScrollTrigger.refresh()
    const t = window.setTimeout(refresh, 100)
    window.addEventListener('load', refresh)
    return () => {
      window.clearTimeout(t)
      window.removeEventListener('load', refresh)
      ctx.revert()
    }
  }, [])

  return (
    <section ref={sectionRef} className="relative w-full bg-[var(--cream)]">
      <div
        ref={pinRef}
        className="relative w-full h-[100svh] max-h-[100svh] overflow-hidden flex flex-col"
      >
        <div
          className="absolute inset-0 z-0 opacity-[0.05]"
          aria-hidden
          style={{
            backgroundImage:
              'linear-gradient(var(--ink) 1px, transparent 1px), linear-gradient(90deg, var(--ink) 1px, transparent 1px)',
            backgroundSize: '40px 40px',
          }}
        />

        {/* Main hero: copy + building */}
        <div className="relative z-10 flex-1 min-h-0 flex flex-col md:flex-row w-full max-w-7xl mx-auto px-6 items-center gap-6 md:gap-10 pt-6 md:pt-8 pb-3">
          <div className="w-full md:w-[46%] flex flex-col shrink-0">
            <h1 className="font-display font-light text-3xl sm:text-4xl md:text-5xl lg:text-6xl leading-[1.08] mb-4 text-[var(--ink)]">
              Strong foundations. <br />
              <em className="font-medium">Infinite heights.</em>
            </h1>
            <p
              className="text-sm md:text-base max-w-md leading-relaxed mb-6"
              style={{ color: 'rgba(12,31,26,0.72)' }}
            >
              Y-AXIS Proptech — structural integrity for cross-border real estate. Scroll to raise
              the tower, floor by floor.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <Link
                to="/advisor"
                className="inline-flex justify-center items-center px-6 py-3 bg-[var(--ink)] text-[var(--cream)] border border-[var(--ink)] hover:bg-[var(--ink-3)] transition-colors tracking-widest uppercase text-xs font-semibold"
              >
                Find your property
              </Link>
              <Link
                to="/projects"
                className="inline-flex justify-center items-center px-6 py-3 border border-[var(--ink)] text-[var(--ink)] hover:bg-[var(--ink)]/5 transition-colors tracking-widest uppercase text-xs font-semibold"
              >
                View all projects
              </Link>
            </div>
          </div>

          <div
            className="w-full md:w-[54%] flex items-end justify-center min-h-0"
            style={{ height: 'min(42svh, 320px)' }}
          >
            <div
              className="relative flex flex-col items-center justify-end h-full w-full max-w-[260px]"
              aria-label="Building rising under a crane"
            >
              {/* Crane structure (fixed) */}
              <div
                className="absolute right-[8%] top-0 bottom-[11%] w-[5px] z-20 pointer-events-none"
                style={{ background: 'linear-gradient(180deg, #e3c477, #c9a24b)' }}
              >
                {Array.from({ length: 8 }).map((_, i) => (
                  <div
                    key={i}
                    className="absolute left-0 w-full"
                    style={{
                      top: `${8 + i * 11}%`,
                      height: 10,
                      borderTop: '1px solid rgba(12,31,26,0.25)',
                      transform: 'skewY(-25deg)',
                    }}
                  />
                ))}
              </div>
              <div
                className="absolute z-20 h-[3px] rounded-full pointer-events-none"
                style={{ top: '2%', right: '2%', width: '72%', background: '#e3c477' }}
              />
              <div
                className="absolute z-20 rounded-sm pointer-events-none"
                style={{ top: '0.5%', right: '2%', width: 18, height: 12, background: '#c9a24b' }}
              />
              <div
                className="absolute z-20 rounded-sm pointer-events-none"
                style={{
                  top: '3.5%',
                  right: '9%',
                  width: 16,
                  height: 12,
                  background: '#f5f0e6',
                  border: '1px solid rgba(12,31,26,0.15)',
                }}
              />

              <div
                ref={hoistRef}
                className="absolute z-30 left-1/2 -translate-x-1/2 flex flex-col items-center pointer-events-none"
                style={{ top: '2%', bottom: 48, width: 56 }}
              >
                <div
                  className="w-px flex-1 min-h-[8px]"
                  style={{ borderLeft: '1.5px dashed rgba(12,31,26,0.45)' }}
                />
                <div className="flex flex-col items-center shrink-0 pb-0.5">
                  <div className="rounded-full" style={{ width: 8, height: 8, background: '#e3c477' }} />
                  <div
                    className="mt-1 rounded-sm"
                    style={{
                      width: 52,
                      height: 10,
                      background: '#1a3a31',
                      border: '1.5px solid #e3c477',
                    }}
                  />
                </div>
              </div>

              <div
                className="hero-spire relative z-10 flex flex-col items-center mb-0.5"
                style={{ width: '36%', opacity: 0 }}
              >
                <div
                  style={{
                    width: 0,
                    height: 0,
                    borderLeft: '18px solid transparent',
                    borderRight: '18px solid transparent',
                    borderBottom: '28px solid #0c1f1a',
                  }}
                />
                <div className="absolute top-2 w-2 h-2 rounded-full" style={{ background: '#e3c477' }} />
              </div>

              {[...FLOORS].reverse().map((f, revIdx) => {
                const bottomIndex = FLOORS.length - 1 - revIdx
                return (
                  <div
                    key={bottomIndex}
                    className="relative z-10 mb-[3px] border"
                    style={{
                      width: f.w,
                      height: 28,
                      borderColor: 'rgba(12,31,26,0.2)',
                      background: 'rgba(12,31,26,0.03)',
                    }}
                  >
                    <div
                      ref={(el) => {
                        floorRefs.current[bottomIndex] = el
                      }}
                      className="absolute inset-0 flex items-center justify-center gap-1.5 origin-bottom"
                      style={{
                        background: 'linear-gradient(180deg, #1a3a31 0%, #0c1f1a 100%)',
                        transform: 'scaleY(0)',
                        opacity: 0,
                        transformOrigin: '50% 100%',
                      }}
                    >
                      {Array.from({ length: f.windows }).map((_, w) => (
                        <div
                          key={w}
                          style={{ width: 10, height: 12, background: '#ece4d4', opacity: 0.9 }}
                        />
                      ))}
                    </div>
                  </div>
                )
              })}

              <div
                className="relative z-10 w-full flex items-center justify-center rounded-sm border-2 shrink-0"
                style={{
                  height: 40,
                  background: 'linear-gradient(135deg, #0c1f1a, #7fa08f)',
                  borderColor: '#e3c477',
                }}
              >
                <span
                  className="text-[var(--cream)] text-[11px] font-bold tracking-[0.35em]"
                  style={{ fontFamily: 'Archivo, sans-serif' }}
                >
                  TRUST
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* IN NUMBERS — stays inside the hero viewport */}
        <div className="relative z-10 shrink-0 w-full border-t border-[var(--ink)]/10 bg-[var(--cream)]/80 backdrop-blur-sm">
          <div className="max-w-7xl mx-auto px-6 py-4 md:py-5">
            <p className="text-[10px] tracking-[0.3em] uppercase text-[var(--ink)]/45 mb-3 md:mb-4">
              In numbers
            </p>
            <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 list-none m-0 p-0 gap-0">
              {STATS.map((s, i) => (
                <li
                  key={s.value + s.label}
                  className={`flex items-center gap-3 py-3 lg:py-1 lg:pr-6 ${
                    i > 0 ? 'border-t border-[var(--ink)]/10 lg:border-t-0 lg:border-l lg:pl-6' : ''
                  }`}
                >
                  <span className="text-[var(--ink)] shrink-0 opacity-80">{s.icon}</span>
                  <span className="font-display text-xl md:text-2xl text-[var(--ink)] tabular-nums whitespace-nowrap">
                    {s.value}
                  </span>
                  <span className="text-[13px] md:text-sm text-[var(--ink)]/65 leading-snug">
                    {s.label}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}
