import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { fetchProjects, type Project, type Rates } from '../../lib/api'
import { useArmedInView, useCountUp } from '../../lib/useArmedInView'

// "Market indicators" — research-publisher indicator cards, built only from
// real data: live FX rates and the live listings table. Nothing here is a
// made-up time series; every bar is a current, sourced value.

type Bar = { label: string; value: number; display: string; highlight?: boolean }

function Bars({ bars }: { bars: Bar[] }) {
  const max = Math.max(...bars.map((b) => b.value), 1)
  return (
    <div className="h-full flex items-end gap-1.5">
      {bars.map((b, k) => (
        <div key={b.label} className="flex-1 min-w-0 h-full flex flex-col justify-end items-center gap-1" title={`${b.label}: ${b.display}`}>
          <span className="text-[10px] tabular-nums text-[var(--hp-ink-muted)] leading-none">{b.display}</span>
          <div
            className="gx-bar w-full"
            style={{ height: `${Math.max(6, (b.value / max) * 72)}%`, background: b.highlight ? 'var(--hp-teal)' : '#c9cecc', ['--i' as string]: k }}
          />
          <span className="text-[10px] uppercase tracking-wide text-[var(--hp-ink-muted)] leading-none truncate w-full text-center">{b.label}</span>
        </div>
      ))}
    </div>
  )
}

function CountUp({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const ref = useCountUp(value)
  return (
    <span ref={ref} data-decimals={decimals} className="tabular-nums">
      {value.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}
    </span>
  )
}

function IndicatorCard({ title, chart, source, to, i }: { title: string; chart: ReactNode; source: string; to?: string; i: number }) {
  const body = (
    <>
      <div className="h-32 bg-[var(--hp-tint)] px-4 pt-4 pb-3">{chart}</div>
      <div className="p-4 flex-1 flex flex-col">
        <div className="text-[11px] font-semibold tracking-[0.08em] uppercase text-[var(--hp-teal-deep)] mb-1.5">Indicator</div>
        <div className="font-display text-[19px] leading-snug mb-3"><span className="gx-title">{title}</span></div>
        <div className="mt-auto text-[12px] text-[var(--hp-ink-muted)]">{source}</div>
      </div>
    </>
  )
  const cls = 'gx-card snap-start shrink-0 w-[248px] sm:w-[260px] xl:w-auto xl:shrink border border-[var(--hp-rule)] bg-white flex flex-col gx-load'
  return to
    ? <Link to={to} className={cls} style={{ ['--i' as string]: i }}>{body}</Link>
    : <div className={cls} style={{ ['--i' as string]: i }}>{body}</div>
}

const cr = (inr: number) => inr / 10_000_000
const yearOf = (s: string) => { const m = String(s || '').match(/(\d{4})/); return m ? Number(m[1]) : null }

export default function Indicators({ rates }: { rates: Rates }) {
  const [projects, setProjects] = useState<Project[]>([])
  const armRef = useArmedInView<HTMLDivElement>(0.2)
  const rowRef = useRef<HTMLDivElement>(null)

  useEffect(() => { fetchProjects().then(setProjects).catch(() => setProjects([])) }, [])

  const data = useMemo(() => {
    const fx: Bar[] = ['USD', 'GBP', 'EUR', 'SGD', 'CAD', 'AED']
      .filter((c) => rates[c])
      .map((c) => ({ label: c, value: rates[c], display: `₹${Math.round(rates[c])}`, highlight: c === 'USD' }))

    const byMarket = new Map<string, number>()
    for (const p of projects) {
      const v = Number(p.price_min_inr)
      if (p.micro_market && v) byMarket.set(p.micro_market, Math.min(byMarket.get(p.micro_market) ?? Infinity, v))
    }
    const entry: Bar[] = [...byMarket].sort((a, b) => a[1] - b[1]).slice(0, 6)
      .map(([m, v], k) => ({ label: m.split(' ')[0], value: cr(v), display: `${cr(v).toFixed(2)}`, highlight: k === 0 }))

    const yields: Bar[] = projects.filter((p) => Number(p.expected_yield) > 0)
      .sort((a, b) => Number(b.expected_yield) - Number(a.expected_yield)).slice(0, 6)
      .map((p, k) => ({ label: p.micro_market.split(' ')[0], value: Number(p.expected_yield), display: `${Number(p.expected_yield).toFixed(1)}%`, highlight: k === 0 }))

    const years = new Map<number, number>()
    for (const p of projects) { const y = yearOf(p.possession_by); if (y) years.set(y, (years.get(y) || 0) + 1) }
    const possession: Bar[] = [...years].sort((a, b) => a[0] - b[0])
      .map(([y, n], k) => ({ label: String(y), value: n, display: String(n), highlight: k === 0 }))

    const verified = projects.filter((p) => p.rera_verified).length
    return { fx, entry, yields, possession, verified, total: projects.length }
  }, [rates, projects])

  const scrollBy = (dir: 1 | -1) => rowRef.current?.scrollBy({ left: dir * 280, behavior: 'smooth' })

  return (
    <section className="max-w-7xl mx-auto px-6 py-16 md:py-20 border-t border-[var(--hp-rule)]">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
        <div>
          <h2 className="font-display font-light text-[30px] md:text-[36px] leading-tight">Market indicators</h2>
          <p className="text-[15px] text-[var(--hp-ink-muted)] mt-1">Live figures from our verified listings and today's exchange rates.</p>
        </div>
        <div className="flex gap-2 xl:hidden">
          {([-1, 1] as const).map((dir) => (
            <button key={dir} onClick={() => scrollBy(dir)} aria-label={dir < 0 ? 'Previous indicators' : 'Next indicators'}
              className="w-10 h-10 rounded-full border border-[var(--hp-ink)] flex items-center justify-center hover:bg-[var(--hp-ink)] hover:text-white transition-colors">
              {dir < 0 ? '‹' : '›'}
            </button>
          ))}
        </div>
      </div>

      <div ref={armRef}>
        <div ref={rowRef} className="gx-scroll flex xl:grid xl:grid-cols-5 gap-4 overflow-x-auto xl:overflow-visible snap-x snap-mandatory scroll-px-6 -mx-6 px-6 xl:mx-0 xl:px-0 pb-2">
          {data.fx.length > 0 && (
            <IndicatorCard i={0} title="What one unit of your currency buys" source="₹ per unit · live rate, refreshed hourly" to="/calculator"
              chart={<Bars bars={data.fx} />} />
          )}
          {data.entry.length > 0 && (
            <IndicatorCard i={1} title="Entry price by micro-market" source="₹ crore, lowest listed unit · Y-AXIS listings" to="/projects"
              chart={<Bars bars={data.entry} />} />
          )}
          {data.yields.length > 0 && (
            <IndicatorCard i={2} title="Expected rental yield" source="% a year, developer-stated · Y-AXIS listings" to="/projects?sort=yield_desc"
              chart={<Bars bars={data.yields} />} />
          )}
          {data.total > 0 && (
            <IndicatorCard i={3} title="RERA-verified inventory" source="Registration checked on the state RERA portal" to="/guides/verify-rera-number-nri"
              chart={
                <div className="h-full flex flex-col justify-end">
                  <div className="font-display text-[44px] leading-none mb-3">
                    <CountUp value={data.verified} /><span className="text-[22px] text-[var(--hp-ink-muted)]"> / {data.total}</span>
                  </div>
                  <div className="h-2 bg-[#d6dad8]">
                    <div className="gx-bar-h h-full bg-[var(--hp-teal)]" style={{ width: `${(data.verified / data.total) * 100}%` }} />
                  </div>
                </div>
              } />
          )}
          {data.possession.length > 0 && (
            <IndicatorCard i={4} title="When listed homes are handed over" source="Projects by possession year · Y-AXIS listings" to="/projects"
              chart={<Bars bars={data.possession} />} />
          )}
        </div>
      </div>
    </section>
  )
}
