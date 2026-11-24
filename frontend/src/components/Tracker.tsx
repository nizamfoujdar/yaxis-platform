import { useArmedInView } from '../lib/useArmedInView'

// Homepage product preview of the construction-progress report. The figures
// are illustrative, so it's labelled "Sample report" — the real one is in each
// owner's Client Portal.
export default function Tracker() {
  const ref = useArmedInView<HTMLDivElement>(0.3)
  const stages = [
    { name: 'Foundation & plinth', pct: 100 },
    { name: 'Structure — Tower B, floor 14 of 22', pct: 64 },
    { name: 'MEP & internal works', pct: 22 },
    { name: 'Finishes & handover', pct: 0 },
  ]
  return (
    <div ref={ref} className="hp-glass p-6 md:p-8">
      <div className="flex items-start justify-between mb-6 gap-4 flex-wrap">
        <div>
          <div className="text-[11px] font-semibold tracking-[0.08em] uppercase text-[var(--hp-teal-deep)] mb-1">Sample report · Whitefield</div>
          <div className="font-display font-bold text-[22px]">Construction progress</div>
        </div>
        <div className="flex items-center gap-2 text-[12px] text-[var(--hp-ink-muted)]">
          <span className="w-2 h-2 rounded-full bg-[var(--hp-teal)] pulse-dot" /> Site-verified 3 days ago
        </div>
      </div>
      <div className="space-y-5">
        {stages.map((s, k) => (
          <div key={s.name}>
            <div className="flex justify-between text-[14px] mb-1.5">
              <span>{s.name}</span>
              <span className="tabular-nums font-semibold">{s.pct}%</span>
            </div>
            <div className="h-2 rounded-full bg-[var(--hp-rule)] overflow-hidden">
              <div className="gx-bar-h h-full rounded-full bg-[var(--hp-teal)]" style={{ width: `${s.pct}%`, ['--i' as string]: k }} />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-6 pt-5 border-t border-[var(--hp-rule)] flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-[var(--hp-ink-muted)]">
        {['48 geo-tagged photos', 'Drone survey', 'Site-visit report (PDF)'].map((t) => <span key={t}>{t}</span>)}
      </div>
    </div>
  )
}
