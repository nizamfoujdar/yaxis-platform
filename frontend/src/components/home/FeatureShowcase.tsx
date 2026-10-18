import { Link } from 'react-router-dom'
import { useArmedInView, useCountUp } from '../../lib/useArmedInView'

// The platform's actual features, named concretely and grouped by the stage
// of buying from abroad — so a visitor can see everything the platform does
// without opening a single page. Every tile links to where the feature lives:
// a public page, or the Client Portal for features that need an account.

type Feature = { name: string; desc: string; to: string; icon: IconName; portal?: boolean }
type Stage = { stage: string; line: string; features: Feature[] }

const STAGES: Stage[] = [
  {
    stage: 'Discover', line: 'Find the right property',
    features: [
      { name: 'RERA-verified listings', desc: 'Every project registration-checked and site-visited', to: '/projects', icon: 'search' },
      { name: 'Goal-matched shortlist', desc: 'Yield, end-use or return home — with the reason each fits', to: '/advisor', icon: 'target' },
      { name: 'Returns in your currency', desc: 'Price, rent and appreciation at live FX rates', to: '/calculator', icon: 'chart' },
      { name: 'EMI & affordability tools', desc: 'Loan EMI, budget, closing costs, capital gains', to: '/financial-tools', icon: 'calc' },
      { name: 'Reviews by city', desc: 'Hear from buyers who live where you live', to: '/reviews', icon: 'users' },
    ],
  },
  {
    stage: 'Verify', line: 'Trust it from abroad',
    features: [
      { name: 'Site visits & live video tours', desc: 'We walk the site; you watch from your time zone', to: '/projects', icon: 'video' },
      { name: 'Independent verification', desc: 'A second opinion from outside the deal', to: '/projects', icon: 'shield' },
      { name: 'Developer track record', desc: 'Delivery history and litigation, per developer', to: '/projects', icon: 'building' },
      { name: 'Sale-agreement risk check', desc: 'Unusual clauses flagged in plain English', to: '/portal', icon: 'doc', portal: true },
    ],
  },
  {
    stage: 'Acquire', line: 'Buy without flying in',
    features: [
      { name: 'Video KYC', desc: 'Identity verified over video, not at a branch', to: '/portal', icon: 'id', portal: true },
      { name: 'Power of Attorney generator', desc: 'Drafted for you, with your country\'s notarization steps', to: '/guides/dtaa-poa-by-country', icon: 'pen' },
      { name: 'Escrow-held token money', desc: 'Released only when the milestone is met', to: '/portal', icon: 'lock', portal: true },
      { name: 'NRI home-loan marketplace', desc: 'Lenders that actually serve your country', to: '/loan-marketplace', icon: 'bank' },
      { name: 'E-signatures & legal vault', desc: 'Every document signed and stored in one place', to: '/portal', icon: 'folder', portal: true },
    ],
  },
  {
    stage: 'Manage', line: 'Own it from anywhere',
    features: [
      { name: 'Construction tracking', desc: 'Geo-tagged photos and site reports by stage', to: '/portal', icon: 'crane', portal: true },
      { name: 'Tenancy & rent dashboard', desc: 'Lease, rent and tenant status at a glance', to: '/portal', icon: 'key', portal: true },
      { name: 'Utility & society auto-pay', desc: 'Electricity, water and maintenance, paid on time', to: '/portal', icon: 'bolt', portal: true },
      { name: 'RWA voting proxy', desc: 'Represented at society meetings you can\'t attend', to: '/portal', icon: 'vote', portal: true },
      { name: 'Property & title insurance', desc: 'Cover bought at a published rate', to: '/portal', icon: 'umbrella', portal: true },
      { name: 'Health checks & maintenance', desc: 'Yearly inspections; repairs logged and tracked', to: '/portal', icon: 'wrench', portal: true },
    ],
  },
  {
    stage: 'Exit', line: 'Sell and bring it home',
    features: [
      { name: 'Repatriation tracker', desc: 'Transfers against your FEMA limit, by financial year', to: '/guides/nri-repatriation', icon: 'rupee' },
      { name: 'Capital-gains & TDS calculator', desc: 'What you\'ll owe before you list', to: '/financial-tools', icon: 'calc' },
      { name: 'NRI resale marketplace', desc: 'List your unit for buyers who understand NRI sales', to: '/resale', icon: 'tag' },
      { name: 'Succession & nominees', desc: 'Nominees and will status recorded per unit', to: '/portal', icon: 'family', portal: true },
    ],
  },
]

const TOTAL = STAGES.reduce((n, s) => n + s.features.length, 0)

// One outline icon set, same weight as components/Icons.tsx.
type IconName = 'search' | 'target' | 'chart' | 'calc' | 'users' | 'video' | 'shield' | 'building' | 'doc' | 'id' | 'pen' | 'lock'
  | 'bank' | 'folder' | 'crane' | 'key' | 'bolt' | 'vote' | 'umbrella' | 'wrench' | 'rupee' | 'tag' | 'family'
const PATHS: Record<IconName, string> = {
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM20 20l-4-4',
  target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 12h.01',
  chart: 'M4 19h16M6 16l4-5 3 3 5-7',
  calc: 'M6 3h12v18H6zM9 7h6M9 11h.01M12 11h.01M15 11h.01M9 15h.01M12 15h.01M15 15h.01',
  users: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3 20c0-3 3-5 6-5s6 2 6 5M17 11a3 3 0 0 0 0-6M21 20c0-2.5-1.5-4.3-4-4.8',
  video: 'M4 6h11v12H4zM15 10l5-3v10l-5-3',
  shield: 'M12 3.5 19 6v6c0 4.5-3 7.5-7 8.5-4-1-7-4-7-8.5V6l7-2.5ZM9 12l2 2 4-4.5',
  building: 'M5 21V5h9v16M14 9h5v12M8 9h3M8 13h3M8 17h3M3 21h18',
  doc: 'M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5',
  id: 'M3 6h18v12H3zM8 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3ZM13 10h5M13 14h4',
  pen: 'M15 4l5 5L9 20H4v-5L15 4ZM13 6l5 5',
  lock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3',
  bank: 'M3 9l9-5 9 5M5 9v9M10 9v9M14 9v9M19 9v9M3 20h18',
  folder: 'M3 7h6l2 2h10v10H3z',
  crane: 'M6 21V4h2M8 6h11l-3 3M12 6v5M3 21h10M8 10h3',
  key: 'M8 15a4 4 0 1 1 3.5-6L21 9v3h-2v2h-3l-1.5-1.5',
  bolt: 'M13 3 5 14h6l-1 7 8-11h-6l1-7Z',
  vote: 'M5 11h14l-2 9H7l-2-9ZM9 11V4h6v7M10 7l1.5 1.5L14 6',
  umbrella: 'M3 12a9 9 0 0 1 18 0H3ZM12 12v7a2 2 0 0 1-4 0',
  wrench: 'M14 6a4 4 0 0 0 5 5l-9 9a2 2 0 0 1-3-3l9-9a4 4 0 0 0-2-2Z',
  rupee: 'M7 5h10M7 9h10M7 5c5 0 7 2 7 4s-2 4-7 4l7 7',
  tag: 'M3 12V4h8l10 10-8 8L3 12ZM7.5 7.5h.01',
  family: 'M8 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM16 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM3 20v-4a4 4 0 0 1 4-4h2a4 4 0 0 1 4 4v4M13 13a4 4 0 0 1 2-1h2a4 4 0 0 1 4 4v4',
}
function Icon({ name }: { name: IconName }) {
  return (
    <svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}

export default function FeatureShowcase() {
  const ref = useArmedInView<HTMLDivElement>(0.08)
  const countRef = useCountUp(TOTAL)
  let tile = 0

  return (
    <section id="features" className="bg-[var(--hp-tint)] scroll-mt-20">
      <div className="max-w-7xl mx-auto px-6 py-16 md:py-20">
        <div className="flex flex-wrap items-end justify-between gap-6 mb-10">
          <div className="max-w-2xl">
            <div className="text-[11px] font-semibold tracking-[0.08em] uppercase text-[var(--hp-teal-deep)] mb-2">The platform</div>
            <h2 className="font-display font-light text-[34px] md:text-[48px] leading-[1.08]">
              Everything you need to buy, own and sell property in India — from abroad
            </h2>
          </div>
          <div className="flex gap-8">
            <div>
              <div className="font-display text-[44px] leading-none"><span ref={countRef} className="tabular-nums">{TOTAL}</span></div>
              <div className="text-[13px] text-[var(--hp-ink-muted)] mt-1">features</div>
            </div>
            <div>
              <div className="font-display text-[44px] leading-none">5</div>
              <div className="text-[13px] text-[var(--hp-ink-muted)] mt-1">stages, one login</div>
            </div>
          </div>
        </div>

        <div ref={ref} className="grid md:grid-cols-2 lg:grid-cols-5 gap-x-5 gap-y-10">
          {STAGES.map((s, si) => (
            <div key={s.stage}>
              <div className="border-t-2 border-[var(--hp-ink)] pt-3 mb-4 relative">
                <span className="gx-bar-h absolute -top-[2px] left-0 h-[2px] w-full bg-[var(--hp-teal)]" style={{ ['--i' as string]: si }} aria-hidden />
                <div className="flex items-baseline gap-2">
                  <span className="text-[12px] font-semibold tabular-nums text-[var(--hp-teal-deep)]">0{si + 1}</span>
                  <h3 className="font-display font-medium text-[24px] leading-none">{s.stage}</h3>
                </div>
                <p className="text-[13px] text-[var(--hp-ink-muted)] mt-1.5">{s.line}</p>
              </div>
              <ul className="list-none m-0 p-0 space-y-2">
                {s.features.map((f) => {
                  const i = tile++
                  return (
                    <li key={f.name} className="gx-tile" style={{ ['--i' as string]: i }}>
                      <Link to={f.to} className="gx-card group flex gap-3 bg-white border border-[var(--hp-rule)] p-3 hover:border-[var(--hp-ink)] transition-colors">
                        <span className="shrink-0 w-9 h-9 bg-[color-mix(in_srgb,var(--hp-teal)_12%,white)] text-[var(--hp-teal-deep)] flex items-center justify-center group-hover:bg-[var(--hp-teal)] group-hover:text-[var(--hp-ink)] transition-colors">
                          <Icon name={f.icon} />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[14px] font-semibold leading-snug"><span className="gx-title">{f.name}</span></span>
                          <span className="block text-[12.5px] leading-snug text-[var(--hp-ink-muted)] mt-0.5">{f.desc}</span>
                          {f.portal && <span className="inline-block mt-1.5 text-[10px] font-semibold tracking-[0.08em] uppercase text-[var(--hp-teal-deep)]">Client Portal</span>}
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link to="/portal" className="px-6 py-3 bg-[var(--hp-teal)] text-[var(--hp-ink)] text-[13px] font-semibold tracking-[0.06em] uppercase hover:brightness-95 transition">Open the Client Portal</Link>
          <Link to="/projects" className="text-[14px] font-semibold text-[var(--hp-teal-deep)] hover:underline underline-offset-4">Browse verified projects →</Link>
        </div>
      </div>
    </section>
  )
}
