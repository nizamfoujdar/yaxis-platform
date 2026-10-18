import { forwardRef } from 'react'

// Original single-column hero with the large ghost "Y" watermark.
// Preserved as-is so the homepage can fall back to it instantly —
// see HERO_VARIANT in Home.tsx.
const HeroClassic = forwardRef<HTMLDivElement>((_props, ref) => {
  return (
    <header ref={ref} className="relative max-w-7xl mx-auto px-6 pt-16 md:pt-24 pb-20">
      <div className="absolute right-0 top-10 hidden lg:block font-display text-[26rem] leading-none text-[color-mix(in_srgb,var(--ink)_4.5%,transparent)] select-none pointer-events-none">
        Y
      </div>
      <p className="rise d1 text-[12px] tracking-[0.35em] uppercase text-[var(--terra)] mb-6">
        Bengaluru · For the Indian diaspora, worldwide
      </p>
      <h1 className="rise d2 font-display font-light text-5xl md:text-7xl lg:text-[5.6rem] leading-[1.02] max-w-4xl">
        Own Indian real estate <em className="font-medium text-[var(--ink-3)]">without flying home</em> to trust it.
      </h1>
      <div className="rise d3 mt-10 max-w-xl">
        <p className="text-lg leading-relaxed text-[color-mix(in_srgb,var(--ink)_75%,transparent)]">
          Y-AXIS Proptech is the NRI real-estate intelligence platform — verified projects,
          on-ground due diligence, remote paperwork, and lifetime property care. One login,
          every time zone.
        </p>
      </div>
      <div className="rise d4 mt-10 flex flex-wrap gap-4">
        <a href="#calculator" className="px-8 py-4 bg-[var(--ink)] text-[var(--gold-bright)] text-sm tracking-[0.15em] uppercase hover:bg-[var(--ink-3)] transition-colors">
          Model your investment →
        </a>
        <a href="#platform" className="px-8 py-4 border border-[var(--ink)] text-sm tracking-[0.15em] uppercase hover:bg-[var(--ink)] hover:text-[var(--cream)] transition-colors">
          Explore the platform
        </a>
      </div>
      <div className="rise d5 mt-16 grid grid-cols-2 md:grid-cols-4 gap-px bg-[color-mix(in_srgb,var(--ink)_15%,transparent)] border border-[color-mix(in_srgb,var(--ink)_15%,transparent)] max-w-3xl">
        {[
          ['25 yrs', 'of client trust since 2001'],
          ['100%', 'RERA-verified inventory'],
          ['6', 'settlement currencies'],
          ['1', 'accountable partner, end-to-end'],
        ].map(([n, l]) => (
          <div key={l} className="bg-[var(--cream)] p-5">
            <div className="font-display text-3xl">{n}</div>
            <div className="text-[14px] tracking-wide text-[color-mix(in_srgb,var(--ink)_60%,transparent)] mt-1">{l}</div>
          </div>
        ))}
      </div>
    </header>
  )
})
HeroClassic.displayName = 'HeroClassic'

export default HeroClassic
