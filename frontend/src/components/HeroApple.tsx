import { forwardRef } from 'react'
import CityscapeBackground from './CityscapeBackground'

const PROOF = [
  { value: '25 yrs', label: 'Client trust, since 2001' },
  { value: '100%', label: 'RERA-verified inventory' },
  { value: '6', label: 'Currencies settled' },
  { value: '1', label: 'Accountable partner, start to exit' },
]

// Apple.com-referenced hero: centered, no cards/icons/dividers/borders —
// scale, weight and whitespace do all the work instead. Two understated
// blue text links instead of filled buttons; stats are bare numerals with
// a small caption, the way Apple presents specs. Fall back to HeroSplit /
// HeroClassic / HeroVibrant via HERO_VARIANT in Home.tsx.
const HeroApple = forwardRef<HTMLDivElement>((_props, ref) => {
  return (
    <header ref={ref} className="hero-apple">
      <div className="max-w-3xl mx-auto px-6 pt-24 md:pt-32 pb-16 md:pb-20 text-center">
        <p className="rise d1 text-[15px] text-[var(--a-gray)] mb-3">Bengaluru · For Indians living abroad</p>
        <h1 className="rise d2 font-semibold text-[40px] md:text-[64px] leading-[1.07] tracking-tight text-[var(--a-ink)] text-balance">
          Own property in India without flying home to trust it.
        </h1>
        <p className="rise d3 mt-6 text-[19px] md:text-[21px] leading-relaxed text-[var(--a-gray)] max-w-2xl mx-auto">
          We check every project in person, handle the paperwork remotely, and look after your
          property once you own it — all from one place, in your time zone.
        </p>
        <div className="rise d4 mt-7 flex items-center justify-center gap-8 text-[19px]">
          <a href="#calculator" className="text-[var(--a-blue)] hover:underline underline-offset-4">
            Calculate your returns <span aria-hidden>›</span>
          </a>
          <a href="#platform" className="text-[var(--a-blue)] hover:underline underline-offset-4">
            See how it works <span aria-hidden>›</span>
          </a>
        </div>
      </div>

      <div className="rise d5 max-w-5xl mx-auto px-6 pb-16 md:pb-20">
        <div className="flex flex-wrap justify-center gap-x-14 md:gap-x-20 gap-y-10">
          {PROOF.map((p) => (
            <div key={p.label} className="text-center max-w-[10rem]">
              <div className="font-semibold text-[40px] md:text-[56px] leading-none tracking-tight text-[var(--a-ink)] tabular-nums">
                {p.value}
              </div>
              <div className="mt-2 text-[15px] leading-snug text-[var(--a-gray)]">{p.label}</div>
            </div>
          ))}
        </div>
      </div>

      <CityscapeBackground />
    </header>
  )
})
HeroApple.displayName = 'HeroApple'

export default HeroApple
