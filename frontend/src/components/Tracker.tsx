export default function Tracker() {
  const stages = [
    { name: 'Foundation & plinth', pct: 100 },
    { name: 'Structure — Tower B, Floor 14/22', pct: 64 },
    { name: 'MEP & internal works', pct: 22 },
    { name: 'Finishes & handover', pct: 0 },
  ]
  return (
    <div className="border border-[var(--cream)]/20 bg-[var(--ink-2)] p-6 md:p-8">
      <div className="flex items-center justify-between mb-6 gap-4 flex-wrap">
        <div>
          <div className="text-[10px] tracking-[0.25em] uppercase text-[var(--gold)]">Unit B-1404 · Whitefield</div>
          <div className="font-display text-xl text-[var(--cream)]">Construction Progress</div>
        </div>
        <div className="flex items-center gap-2 text-[10px] tracking-[0.2em] uppercase text-[var(--sage)]">
          <span className="w-2 h-2 rounded-full bg-[var(--sage)] pulse-dot" /> Verified 3 days ago
        </div>
      </div>
      <div className="space-y-5">
        {stages.map((s) => (
          <div key={s.name}>
            <div className="flex justify-between text-xs text-[var(--cream)]/70 mb-1.5">
              <span>{s.name}</span>
              <span className="text-[var(--gold-bright)]">{s.pct}%</span>
            </div>
            <div className="h-1.5 bg-[var(--cream)]/10">
              <div className="h-full bg-gradient-to-r from-[var(--gold)] to-[var(--gold-bright)]" style={{ width: `${s.pct}%` }} />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-6 flex flex-wrap gap-3 text-[10px] tracking-[0.15em] uppercase">
        {['Geo-tagged photos · 48', 'Drone survey · Jun 26', 'Site visit report · PDF'].map((t) => (
          <span key={t} className="px-3 py-1.5 border border-[var(--cream)]/20 text-[var(--cream)]/60">{t}</span>
        ))}
      </div>
    </div>
  )
}
