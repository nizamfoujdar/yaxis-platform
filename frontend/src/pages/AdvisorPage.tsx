import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useReveal } from '../lib/useReveal'
import { fetchShortlist, type AdvisorGoal, type AdvisorTimeline, type ShortlistedProject } from '../lib/api'
import { fmt, GOAL_META } from '../lib/constants'
import { useApp } from '../context/AppState'

const GOAL_OPTIONS: { value: AdvisorGoal; title: string; desc: string }[] = [
  { value: 'investment', title: GOAL_META.investment.label, desc: 'Rental yield and long-term appreciation are the point — you may never live in it.' },
  { value: 'luxury', title: GOAL_META.luxury.label, desc: 'A home for yourself or family — end-use first, returns second.' },
  { value: 'plotted', title: GOAL_META.plotted.label, desc: 'Land now, build later — on your own timeline.' },
]

const TIMELINE_OPTIONS: { value: AdvisorTimeline; label: string }[] = [
  { value: 'any', label: 'No preference' },
  { value: 'ready', label: 'Ready to move' },
  { value: 'new_launch', label: 'New launch' },
  { value: 'under_construction', label: 'Under construction' },
]

function ResultCard({ p }: { p: ShortlistedProject }) {
  const { rates } = useApp()
  const usd = rates.USD ?? 90
  return (
    <Link to={`/projects/${p.slug}`} className="block border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] hover:border-[var(--ink)] transition-colors group">
      <div className="aspect-[16/10] bg-[var(--cream-2)] overflow-hidden">
        {p.hero_image_url && <img src={p.hero_image_url} alt={p.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />}
      </div>
      <div className="p-5">
        <h3 className="font-display text-xl mb-1">{p.name}</h3>
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_60%,transparent)] mb-3">{p.micro_market}</p>
        <p className="text-sm mb-4">
          ₹{fmt(p.price_min_inr / 10000000, 2)}–{fmt(p.price_max_inr / 10000000, 2)} Cr
          <span className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)]"> · ${fmt(p.price_min_inr / usd / 1000)}k–${fmt(p.price_max_inr / usd / 1000)}k</span>
        </p>
        <div className="flex flex-wrap gap-1.5">
          {p.match_reasons.map((r) => (
            <span key={r} className="text-[12px] tracking-[0.05em] px-2 py-1 border border-[color-mix(in_srgb,var(--sage)_50%,transparent)] text-[var(--sage)]">{r}</span>
          ))}
        </div>
      </div>
    </Link>
  )
}

export default function AdvisorPage() {
  useReveal()
  const [goal, setGoal] = useState<AdvisorGoal | null>(null)
  const [budgetMin, setBudgetMin] = useState('')
  const [budgetMax, setBudgetMax] = useState('')
  const [timeline, setTimeline] = useState<AdvisorTimeline>('any')
  const [results, setResults] = useState<ShortlistedProject[] | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    document.title = 'Goal-Matched Property Shortlist | Y-AXIS Proptech'
    return () => { document.title = 'Y-AXIS Proptech — NRI Real Estate Intelligence Platform' }
  }, [])

  async function findMatches() {
    if (!goal) return
    setLoading(true)
    const res = await fetchShortlist({
      goal,
      budget_min_cr: budgetMin ? Number(budgetMin) : undefined,
      budget_max_cr: budgetMax ? Number(budgetMax) : undefined,
      timeline,
    })
    setResults(res.projects)
    setLoading(false)
  }

  return (
    <main className="max-w-7xl mx-auto px-6 py-20">
      <p className="sr text-[12px] tracking-[0.35em] uppercase text-[var(--terra)] mb-4">Free tool · 60 seconds</p>
      <h1 className="sr font-display font-light text-4xl md:text-6xl max-w-3xl leading-[1.05]">
        Tell us your goal<em className="font-medium text-[var(--ink-3)]"> — we'll rank the fit</em>
      </h1>
      <p className="sr mt-6 max-w-xl text-[15px] text-[color-mix(in_srgb,var(--ink)_70%,transparent)] leading-relaxed">
        This is a transparent matching engine, not a black box — every listing that comes back tells you exactly why it made the cut.
      </p>

      <section className="sr mt-14">
        <h2 className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-4">1. What's this for?</h2>
        <div className="grid sm:grid-cols-3 gap-4 mb-10">
          {GOAL_OPTIONS.map((g) => (
            <button
              key={g.value} onClick={() => setGoal(g.value)}
              className={`text-left border p-5 transition-colors ${goal === g.value ? 'border-[var(--ink)] bg-[var(--cream-2)]' : 'border-[color-mix(in_srgb,var(--ink)_20%,transparent)] hover:border-[color-mix(in_srgb,var(--ink)_50%,transparent)]'}`}
            >
              <div className="font-display text-lg mb-1.5">{g.title}</div>
              <p className="text-[15px] text-[color-mix(in_srgb,var(--ink)_60%,transparent)] leading-relaxed">{g.desc}</p>
            </button>
          ))}
        </div>

        <h2 className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-4">2. Narrow it down (optional)</h2>
        <div className="grid sm:grid-cols-3 gap-4 mb-10 max-w-3xl">
          <input value={budgetMin} onChange={(e) => setBudgetMin(e.target.value)} placeholder="Budget from (₹ Cr)" type="number" step="0.1"
            className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-3 text-sm focus:outline-none focus:border-[var(--ink)]" />
          <input value={budgetMax} onChange={(e) => setBudgetMax(e.target.value)} placeholder="Budget to (₹ Cr)" type="number" step="0.1"
            className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-3 text-sm focus:outline-none focus:border-[var(--ink)]" />
          <select value={timeline} onChange={(e) => setTimeline(e.target.value as AdvisorTimeline)}
            className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-3 text-sm focus:outline-none focus:border-[var(--ink)]">
            {TIMELINE_OPTIONS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>

        <button
          onClick={findMatches} disabled={!goal || loading}
          className="px-8 py-3.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.25em] uppercase disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {loading ? 'Matching…' : 'Find matches'}
        </button>
      </section>

      {results !== null && (
        <section className="sr mt-20">
          <h2 className="font-display text-2xl mb-8">
            {results.length ? `${results.length} matched propert${results.length === 1 ? 'y' : 'ies'}` : 'No matches for these filters'}
          </h2>
          {results.length ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {results.map((p) => <ResultCard key={p.id} p={p} />)}
            </div>
          ) : (
            <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">Try widening your budget range or dropping the timeline filter.</p>
          )}
        </section>
      )}
    </main>
  )
}
