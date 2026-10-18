export default function Tracker() {
  const stages = [
    { name: 'Foundation & plinth', pct: 100 },
    { name: 'Structure — Tower B, Floor 14/22', pct: 64 },
    { name: 'MEP & internal works', pct: 22 },
    { name: 'Finishes & handover', pct: 0 },
  ]
  return (
    <div className="rounded-[1.75rem] bg-[#2c3c5c] shadow-[0_25px_60px_-25px_rgba(0,0,0,0.6)] p-6 md:p-8">
      <div className="flex items-center justify-between mb-6 gap-4 flex-wrap">
        <div>
          <div className="text-[12px] tracking-[0.25em] uppercase text-[var(--hp-seafoam)]">Unit B-1404 · Whitefield</div>
          <div className="font-display text-xl text-[var(--hp-cream)]">Construction Progress</div>
        </div>
        <div className="flex items-center gap-2 text-[12px] tracking-[0.2em] uppercase text-[var(--hp-seafoam)]">
          <span className="w-2 h-2 rounded-full bg-[var(--hp-seafoam)] pulse-dot" /> Verified 3 days ago
        </div>
      </div>
      <div className="space-y-5">
        {stages.map((s) => (
          <div key={s.name}>
            <div className="flex justify-between text-xs text-[color-mix(in_srgb,var(--hp-cream)_70%,transparent)] mb-1.5">
              <span>{s.name}</span>
              <span className="text-[var(--hp-teal-bright)]">{s.pct}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-[color-mix(in_srgb,var(--hp-cream)_10%,transparent)] overflow-hidden">
              <div className="h-full rounded-full bg-gradient-to-r from-[var(--hp-teal)] to-[var(--hp-teal-bright)]" style={{ width: `${s.pct}%` }} />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-6 flex flex-wrap gap-3 text-[12px] tracking-[0.15em] uppercase">
        {['Geo-tagged photos · 48', 'Drone survey · Jun 26', 'Site visit report · PDF'].map((t) => (
          <span key={t} className="px-3 py-1.5 rounded-full bg-[color-mix(in_srgb,var(--hp-cream)_10%,transparent)] text-[color-mix(in_srgb,var(--hp-cream)_60%,transparent)]">{t}</span>
        ))}
      </div>
    </div>
  )
}
