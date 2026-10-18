import { forwardRef, useRef, useState, type ReactNode, type MouseEvent } from 'react'
import { BadgeIcon, ShieldCheckIcon, GlobeIcon, UserCheckIcon } from './Icons'

const PROOF = [
  { icon: BadgeIcon, value: '25 yrs', label: 'Client trust, since 2001', offset: 'lg:translate-y-2 lg:-rotate-1' },
  { icon: ShieldCheckIcon, value: '100%', label: 'RERA-verified inventory', offset: 'lg:-translate-y-3 lg:rotate-1' },
  { icon: GlobeIcon, value: '6', label: 'Currencies settled', offset: 'lg:translate-y-4 lg:rotate-1' },
  { icon: UserCheckIcon, value: '1', label: 'Accountable partner, start to exit', offset: 'lg:-translate-y-1 lg:-rotate-1' },
]

// Cursor-tilt wrapper — Stripe-style floating card feel. Transform/opacity
// only, resets instantly on mouse-leave, and does nothing at all under
// prefers-reduced-motion so it never fights that setting.
function TiltCard({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [tilt, setTilt] = useState('')

  function handleMove(e: MouseEvent<HTMLDivElement>) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const el = ref.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const x = (e.clientX - rect.left) / rect.width - 0.5
    const y = (e.clientY - rect.top) / rect.height - 0.5
    setTilt(`perspective(700px) rotateX(${(-y * 9).toFixed(2)}deg) rotateY(${(x * 9).toFixed(2)}deg) scale(1.03)`)
  }

  return (
    <div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={() => setTilt('')}
      style={{ transform: tilt || undefined, transition: tilt ? 'transform 60ms linear' : 'transform 300ms cubic-bezier(0.2,0.7,0.2,1)' }}
      className={className}
    >
      {children}
    </div>
  )
}

// Alternate hero for comparison against the calm HeroSplit — Union Jack
// palette (navy / flag red / white) as an animated gradient field, Stripe-
// referenced: bold type over a live colorful surface, floating interactive
// stat cards instead of a static photo. Not the default — see HERO_VARIANT
// in Home.tsx.
const HeroVibrant = forwardRef<HTMLDivElement>((_props, ref) => {
  return (
    <header ref={ref} className="hero-vibrant">
      <div className="hero-vibrant-bg" aria-hidden />
      <div className="relative z-10 max-w-7xl mx-auto px-6 pt-20 md:pt-28 pb-28 md:pb-36">
        <p className="rise d1 text-[12px] tracking-[0.35em] uppercase text-white/60 mb-6">
          Bengaluru · For Indians living abroad
        </p>
        <h1 className="rise d2 font-extrabold text-5xl md:text-6xl lg:text-[4.2rem] leading-[1.05] text-white max-w-3xl text-balance">
          Own property in India <span style={{ color: 'var(--v-red-light)' }}>without flying home</span> to trust it.
        </h1>
        <p className="rise d3 mt-7 max-w-lg text-[17px] leading-relaxed text-white/75">
          We check every project in person, handle the paperwork remotely, and look after
          your property once you own it — all from one place, in your time zone.
        </p>
        <div className="rise d4 mt-9 flex flex-wrap items-center gap-x-8 gap-y-4">
          <a
            href="#calculator"
            className="px-8 py-4 bg-white text-[var(--v-navy)] text-sm font-bold tracking-[0.03em] hover:bg-white/90 transition-colors"
          >
            Calculate your returns →
          </a>
          <a
            href="#platform"
            className="px-8 py-4 border border-white/35 text-white text-sm font-semibold tracking-[0.03em] hover:border-white transition-colors"
          >
            See how it works
          </a>
        </div>
      </div>

      {/* floating proof cards — overlap the section below like Stripe's UI-card clusters */}
      <div className="relative z-10 max-w-7xl mx-auto px-6 pb-16 md:pb-0">
        <div className="md:-mb-20 grid grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6">
          {PROOF.map(({ icon: Icon, value, label, offset }) => (
            <TiltCard key={label} className={`rise d5 bg-white p-5 shadow-[0_20px_50px_-15px_rgba(11,29,81,0.45)] ${offset}`}>
              <span className="text-[var(--v-red)]"><Icon /></span>
              <div className="font-extrabold text-2xl tabular-nums text-[var(--v-navy)] mt-3">{value}</div>
              <p className="text-[12.5px] leading-snug text-[color-mix(in_srgb,var(--v-navy)_60%,transparent)] mt-1">{label}</p>
            </TiltCard>
          ))}
        </div>
      </div>
    </header>
  )
})
HeroVibrant.displayName = 'HeroVibrant'

export default HeroVibrant
