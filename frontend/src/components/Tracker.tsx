import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

const stages = [
  { name: 'Foundation & plinth', pct: 100 },
  { name: 'Structure — Tower B, Floor 14/22', pct: 64 },
  { name: 'MEP & internal works', pct: 22 },
  { name: 'Finishes & handover', pct: 0 },
]

/** Compact tower so the whole scene fits inside one viewport */
const TOTAL_FLOORS = 8
const BUILT_UP_TO = 6
const FLOOR_H = 14
const FLOOR_GAP = 2
const GROUND_Y = 168
const TOWER_X = 36
const TOWER_W = 72
const MAST_X = 128
const JIB_Y = 18
const HOOK_X = TOWER_X + TOWER_W / 2

function floorY(i: number) {
  return GROUND_Y - (i + 1) * (FLOOR_H + FLOOR_GAP)
}

export default function Tracker() {
  const sectionRef = useRef<HTMLDivElement>(null)
  const pinRef = useRef<HTMLDivElement>(null)
  const progressRefs = useRef<(HTMLDivElement | null)[]>([])
  const floorRefs = useRef<(SVGGElement | null)[]>([])
  const hookRef = useRef<SVGGElement>(null)
  const cableRef = useRef<SVGLineElement>(null)
  const slabRef = useRef<SVGRectElement>(null)
  const pctLabelRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const ctx = gsap.context(() => {
      const floors = floorRefs.current.filter(Boolean) as SVGGElement[]
      const bars = progressRefs.current.filter(Boolean) as HTMLDivElement[]

      gsap.set(floors, { opacity: 0, y: 8 })
      gsap.set(bars, { width: '0%' })
      gsap.set(hookRef.current, { y: 0 })
      gsap.set(slabRef.current, { opacity: 1 })
      gsap.set(cableRef.current, { attr: { y2: floorY(0) - 3 } })

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: pinRef.current,
          start: 'top top',
          end: '+=220%',
          scrub: 0.55,
          pin: true,
          anticipatePin: 1,
          pinSpacing: true,
          invalidateOnRefresh: true,
        },
      })

      floors.forEach((floor, i) => {
        const t = 0.15 + i * 0.4
        const hookShift = floorY(i) - floorY(0)

        tl.to(hookRef.current, { y: hookShift, duration: 0.28, ease: 'none' }, t)
        tl.to(cableRef.current, { attr: { y2: floorY(i) - 3 }, duration: 0.28, ease: 'none' }, t)
        tl.to(slabRef.current, { opacity: 0, duration: 0.08 }, t + 0.2)
        tl.to(floor, { opacity: 1, y: 0, duration: 0.25, ease: 'power1.out' }, t + 0.22)
        if (i < floors.length - 1) {
          tl.set(slabRef.current, { opacity: 1 }, t + 0.38)
        }
      })

      bars.forEach((bar, i) => {
        tl.to(bar, { width: `${stages[i].pct}%`, ease: 'none', duration: 0.45 }, 0.35 + i * 0.55)
      })

      tl.to({}, { duration: 0.55 })

      ScrollTrigger.create({
        trigger: pinRef.current,
        start: 'top top',
        end: '+=220%',
        onUpdate: (self) => {
          if (!pctLabelRef.current) return
          const built = Math.min(
            BUILT_UP_TO,
            Math.max(0, Math.round(self.progress * BUILT_UP_TO * 0.9))
          )
          pctLabelRef.current.textContent = `${Math.round((built / TOTAL_FLOORS) * 100)}% complete`
        },
      })
    }, sectionRef)

    const t = window.setTimeout(() => ScrollTrigger.refresh(), 120)
    return () => {
      window.clearTimeout(t)
      ctx.revert()
    }
  }, [])

  return (
    <div ref={sectionRef} style={{ background: 'var(--ink)' }}>
      <div
        ref={pinRef}
        className="h-[100svh] max-h-[100svh] overflow-hidden flex flex-col"
        style={{ background: 'var(--ink)', color: 'var(--cream)' }}
      >
        <div className="flex-1 min-h-0 max-w-7xl mx-auto px-5 md:px-6 w-full py-5 md:py-8 flex flex-col">
          {/* Intro — compact */}
          <div className="shrink-0 mb-4 md:mb-5 max-w-xl">
            <p className="text-[10px] tracking-[0.35em] uppercase mb-2" style={{ color: 'var(--gold)' }}>
              Due Diligence Suite
            </p>
            <h3 className="font-display font-light text-2xl md:text-3xl text-[var(--cream)] leading-snug mb-2">
              Watch your walls rise from 13,000 km away.
            </h3>
            <p
              className="text-[13px] leading-relaxed border-l-2 pl-3 hidden sm:block"
              style={{ color: 'rgba(245,240,230,0.65)', borderColor: 'rgba(201,162,75,0.4)' }}
            >
              Site visits, geo-tagged evidence and drone surveys — archived in your vault.
            </p>
          </div>

          {/* Main stage: left text stack + right crane — fits remaining viewport */}
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6">
            {/* LEFT — location top, verified/status bottom */}
            <div
              className="lg:col-span-4 flex flex-col justify-between border p-4 md:p-5 min-h-0"
              style={{ background: 'var(--ink-2)', borderColor: 'rgba(245,240,230,0.12)' }}
            >
              <div>
                <p
                  className="text-[10px] tracking-[0.3em] uppercase mb-0.5"
                  style={{ color: 'rgba(245,240,230,0.45)' }}
                >
                  Your location
                </p>
                <p className="font-display text-4xl md:text-5xl text-[var(--cream)] leading-none">
                  13,000
                </p>
                <p
                  className="text-[11px] tracking-[0.25em] uppercase mt-1"
                  style={{ color: 'rgba(245,240,230,0.45)' }}
                >
                  kilometres away
                </p>
              </div>

              <div className="mt-6 lg:mt-0">
                <p
                  className="text-[10px] tracking-[0.25em] uppercase"
                  style={{ color: 'rgba(245,240,230,0.4)' }}
                >
                  Verified
                </p>
                <p className="text-sm font-medium" style={{ color: 'rgba(245,240,230,0.75)' }}>
                  3 days ago
                </p>
                <p
                  ref={pctLabelRef}
                  className="mt-2 text-[11px] tracking-[0.12em] uppercase tabular-nums"
                  style={{ color: 'var(--gold-bright)' }}
                >
                  0% complete
                </p>

                <div className="mt-5 space-y-3">
                  {stages.map((s, i) => (
                    <div key={s.name}>
                      <div className="flex justify-between items-baseline mb-1.5 gap-2">
                        <span
                          className="text-[9px] tracking-[0.1em] uppercase truncate"
                          style={{ color: 'rgba(245,240,230,0.5)' }}
                        >
                          {s.name}
                        </span>
                        <span
                          className="font-bold text-[11px] tabular-nums shrink-0"
                          style={{ color: 'var(--gold-bright)' }}
                        >
                          {s.pct}%
                        </span>
                      </div>
                      <div className="h-px relative" style={{ background: 'rgba(245,240,230,0.12)' }}>
                        <div
                          ref={(el) => {
                            progressRefs.current[i] = el
                          }}
                          className="absolute top-0 left-0 h-full"
                          style={{ width: '0%', background: 'var(--gold-bright)' }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* RIGHT — crane + building, height-capped to fit */}
            <div
              className="lg:col-span-8 flex items-center justify-center border min-h-0 overflow-hidden"
              style={{ background: 'var(--ink-2)', borderColor: 'rgba(245,240,230,0.12)' }}
            >
              <svg
                viewBox="0 0 180 190"
                className="w-full h-full max-h-full"
                style={{ maxHeight: 'min(52svh, 380px)' }}
                preserveAspectRatio="xMidYMid meet"
                xmlns="http://www.w3.org/2000/svg"
                aria-label="Tower crane placing floors"
              >
                <defs>
                  <linearGradient id="slabGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f5f0e6" stopOpacity="0.98" />
                    <stop offset="100%" stopColor="#cfc4ae" stopOpacity="0.92" />
                  </linearGradient>
                  <linearGradient id="mastGrad" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#c9a24b" />
                    <stop offset="100%" stopColor="#e3c477" />
                  </linearGradient>
                </defs>

                <rect
                  className="crane-foundation"
                  x="12"
                  y={GROUND_Y}
                  width="156"
                  height="5"
                  rx="1"
                  fill="rgba(245,240,230,0.22)"
                />

                {Array.from({ length: TOTAL_FLOORS }).map((_, i) => (
                  <rect
                    key={`g-${i}`}
                    x={TOWER_X}
                    y={floorY(i)}
                    width={TOWER_W}
                    height={FLOOR_H}
                    fill="none"
                    stroke="rgba(245,240,230,0.14)"
                    strokeWidth="1"
                    strokeDasharray={i >= BUILT_UP_TO ? '3 3' : undefined}
                  />
                ))}

                {Array.from({ length: BUILT_UP_TO }).map((_, i) => {
                  const y = floorY(i)
                  return (
                    <g
                      key={`f-${i}`}
                      ref={(el) => {
                        floorRefs.current[i] = el
                      }}
                    >
                      <rect
                        x={TOWER_X}
                        y={y}
                        width={TOWER_W}
                        height={FLOOR_H}
                        fill="url(#slabGrad)"
                        stroke="rgba(12,31,26,0.3)"
                        strokeWidth="0.5"
                      />
                      {[10, 26, 42, 58].map((wx) => (
                        <rect
                          key={wx}
                          x={TOWER_X + wx}
                          y={y + 3}
                          width="8"
                          height={FLOOR_H - 6}
                          fill="#122b24"
                          opacity="0.45"
                        />
                      ))}
                    </g>
                  )
                })}

                <rect
                  x={MAST_X - 2.5}
                  y={10}
                  width="5"
                  height={GROUND_Y - 10}
                  fill="url(#mastGrad)"
                />
                {Array.from({ length: 10 }).map((_, i) => (
                  <line
                    key={`b-${i}`}
                    x1={MAST_X - 2.5}
                    y1={16 + i * 14}
                    x2={MAST_X + 2.5}
                    y2={24 + i * 14}
                    stroke="rgba(12,31,26,0.4)"
                    strokeWidth="0.6"
                  />
                ))}

                <line
                  x1={TOWER_X + 6}
                  y1={JIB_Y}
                  x2={MAST_X + 32}
                  y2={JIB_Y}
                  stroke="#e3c477"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <rect x={MAST_X + 26} y={JIB_Y - 4} width="12" height="9" rx="1" fill="#c9a24b" />
                <circle cx={MAST_X} cy="12" r="2.5" fill="#e3c477" />
                <rect
                  x={MAST_X - 9}
                  y={JIB_Y + 3}
                  width="12"
                  height="10"
                  rx="1"
                  fill="#f5f0e6"
                  opacity="0.9"
                />

                <line
                  ref={cableRef}
                  x1={HOOK_X}
                  y1={JIB_Y}
                  x2={HOOK_X}
                  y2={floorY(0) - 3}
                  stroke="rgba(245,240,230,0.55)"
                  strokeWidth="1.1"
                  strokeDasharray="3 2"
                />

                <g ref={hookRef}>
                  <circle cx={HOOK_X} cy={floorY(0) - 1} r="3" fill="#e3c477" />
                  <rect
                    ref={slabRef}
                    x={TOWER_X + 8}
                    y={floorY(0) - 14}
                    width={TOWER_W - 16}
                    height="8"
                    rx="1"
                    fill="url(#slabGrad)"
                    stroke="#e3c477"
                    strokeWidth="0.9"
                  />
                </g>

                <line
                  x1={MAST_X - 14}
                  y1={GROUND_Y}
                  x2={MAST_X + 14}
                  y2={GROUND_Y}
                  stroke="#e3c477"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
