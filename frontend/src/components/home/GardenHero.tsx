import { useEffect, useState, type MouseEvent } from 'react'
import { Link } from 'react-router-dom'
import { fetchProjects, type Project } from '../../lib/api'

// Homepage hero: the headline beside a live comparison of developer-stated
// rental yields, built from the listings table — the four highest-yield
// verified projects with their entry price.

const priceLabel = (inr: number) => {
  const n = Number(inr)
  if (!n) return null
  return n >= 10_000_000 ? `₹${(n / 10_000_000).toFixed(2).replace(/\.?0+$/, '')} Cr` : `₹${Math.round(n / 100_000)} L`
}

function YieldPanel({ onModel }: { onModel: (e: MouseEvent) => void }) {
  const [projects, setProjects] = useState<Project[] | null>(null)
  useEffect(() => { fetchProjects().then(setProjects).catch(() => setProjects([])) }, [])

  const rows = (projects || [])
    .filter((p) => Number(p.expected_yield) > 0)
    .sort((a, b) => Number(b.expected_yield) - Number(a.expected_yield))
    .slice(0, 4)
  const max = Math.max(...rows.map((p) => Number(p.expected_yield)), 1) * 1.08

  return (
    <figure className="hp-glass m-0 p-6 md:p-8">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 mb-6">
        <span className="font-display font-bold text-[22px]">Expected rental yield</span>
        <span className="text-[13px] text-[var(--hp-ink-muted)]">% a year · developer-stated</span>
      </figcaption>

      {projects === null ? (
        <div className="space-y-6" aria-label="Loading yields">
          {[0, 1, 2, 3].map((k) => (
            <div key={k} className="space-y-2">
              <div className="gt-skeleton h-4 w-2/3 rounded-full" />
              <div className="gt-skeleton h-3.5 rounded-full" />
            </div>
          ))}
        </div>
      ) : rows.length ? (
        <ul className="list-none m-0 p-0 space-y-5">
          {rows.map((p, k) => (
            <li key={p.id}>
              <Link to={`/projects/${p.slug}`} className="group block">
                <span className="flex flex-wrap justify-between gap-x-3 text-[15px] mb-2">
                  <span className="font-bold group-hover:text-[var(--hp-teal-deep)] transition-colors">{p.name}</span>
                  <span className="text-[var(--hp-ink-muted)]">
                    {priceLabel(p.price_min_inr) && <>from {priceLabel(p.price_min_inr)} · </>}
                    <strong className="text-[var(--hp-ink)] tabular-nums">{Number(p.expected_yield).toFixed(1)}%</strong>
                  </span>
                </span>
                <span className="block h-3.5 rounded-full bg-[var(--hp-rule)] overflow-hidden">
                  <span
                    className="gt-bar block h-full rounded-full"
                    style={{ width: `${(Number(p.expected_yield) / max) * 100}%`, background: k === 0 ? 'var(--hp-btn)' : 'var(--hp-teal)', ['--i' as string]: k }}
                  />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[15px] text-[var(--hp-ink-muted)]">Live yields are unavailable right now — <Link to="/projects" className="font-bold text-[var(--hp-teal-deep)] underline">browse the projects</Link>.</p>
      )}

      <a href="#calculator" onClick={onModel} className="inline-block mt-6 text-[15px] font-bold text-[var(--hp-teal-deep)] hover:underline underline-offset-4">
        Model returns in your currency →
      </a>
    </figure>
  )
}

export default function GardenHero({ onModel }: { onModel: (e: MouseEvent) => void }) {
  return (
    <section className="max-w-7xl mx-auto px-6 pt-10 md:pt-16 pb-14 md:pb-20 grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
      <div className="lg:col-span-6 flex flex-col gap-6">
        <span className="rise d1 text-[13px] font-bold tracking-[0.2em] uppercase text-[var(--hp-teal-deep)]">Bengaluru homes for NRIs</span>
        <h1 className="rise d2 font-display font-extrabold text-[44px] sm:text-[56px] lg:text-[66px] leading-[1.02] tracking-[-0.04em] m-0">
          Own property in India without flying home to trust it.
        </h1>
        <p className="rise d3 text-[17px] md:text-[18px] leading-relaxed text-[var(--hp-ink-muted)] max-w-xl m-0">
          Compare RERA-verified projects on what matters to you, walk the site on a live video call, and buy with your token money held in escrow.
        </p>
        <div className="rise d4 flex flex-wrap gap-3">
          <Link to="/projects" className="hp-btn px-7 py-4 text-[16px]">Explore verified projects</Link>
          <Link to="/advisor" className="hp-btn-glass hp-glass !rounded-[14px] px-6 py-4 text-[16px]">Get a goal-matched shortlist</Link>
        </div>
      </div>
      <div className="lg:col-span-6 rise d3">
        <YieldPanel onModel={onModel} />
      </div>
    </section>
  )
}
