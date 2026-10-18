import { forwardRef } from 'react'
import CityscapeBackground from './CityscapeBackground'

const PROOF = [
  { value: '25 yrs', label: 'Client trust, since 2001' },
  { value: '100%', label: 'RERA-verified inventory' },
  { value: '6', label: 'Currencies settled' },
  { value: '1', label: 'Accountable partner, start to exit' },
]

// Ocean Depths theme (theme-factory) applied to HeroApple's exact layout —
// same centered structure and font system, deep-navy palette in place of
// Apple's light gray. The cityscape becomes a night skyline (seafoam on
// navy). Fall back to HeroApple / HeroSplit / HeroClassic / HeroVibrant via
// HERO_VARIANT in Home.tsx.
const HeroOcean = forwardRef<HTMLDivElement>((_props, ref) => {
  return (
    <header ref={ref} className="hero-ocean">
      <div className="max-w-3xl mx-auto px-6 pt-24 md:pt-32 pb-16 md:pb-20 text-center">
        <p className="rise d1 text-[15px] text-[var(--o-seafoam)] mb-3">Bengaluru · For Indians living abroad</p>
        <h1 className="rise d2 font-display font-semibold text-[40px] md:text-[64px] leading-[1.07] tracking-tight text-[var(--o-cream)] text-balance">
          Own property in India without flying home to trust it.
        </h1>
        <p className="rise d3 mt-6 text-[19px] md:text-[21px] leading-relaxed text-[var(--o-seafoam)] max-w-2xl mx-auto">
          We check every project in person, handle the paperwork remotely, and look after your
          property once you own it — all from one place, in your time zone.
        </p>
        <div className="rise d4 mt-7 flex items-center justify-center gap-8 text-[19px]">
          <a href="#calculator" className="text-[var(--o-teal-bright)] hover:underline underline-offset-4">
            Calculate your returns <span aria-hidden>›</span>
          </a>
          <a href="#platform" className="text-[var(--o-teal-bright)] hover:underline underline-offset-4">
            See how it works <span aria-hidden>›</span>
          </a>
        </div>
      </div>

      <div className="rise d5 max-w-5xl mx-auto px-6 pb-16 md:pb-20">
        <div className="flex flex-wrap justify-center gap-x-14 md:gap-x-20 gap-y-10">
          {PROOF.map((p) => (
            <div key={p.label} className="text-center max-w-[10rem]">
              <div className="font-semibold text-[40px] md:text-[56px] leading-none tracking-tight text-[var(--o-cream)] tabular-nums">
                {p.value}
              </div>
              <div className="mt-2 text-[15px] leading-snug text-[var(--o-seafoam)]">{p.label}</div>
            </div>
          ))}
        </div>
      </div>

      <CityscapeBackground color="var(--o-seafoam)" />
    </header>
  )
})
HeroOcean.displayName = 'HeroOcean'

export default HeroOcean
