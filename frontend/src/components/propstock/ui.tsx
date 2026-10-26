import { useEffect, useState, type ReactNode } from 'react'
import { NavLink } from 'react-router-dom'

// Shared building blocks for the Propstock pages, in the site's Heritage Ink & Gold style.

export const inputCls = 'w-full border border-[var(--ink)]/30 bg-transparent px-4 py-3 text-sm focus:outline-none focus:border-[var(--ink)]'
export const labelCls = 'block text-[10px] tracking-[0.2em] uppercase text-[var(--ink)]/60 mb-1.5'
export const btnPrimary = 'px-6 py-3 bg-[var(--ink)] text-[var(--cream)] text-[11px] tracking-[0.2em] uppercase font-bold hover:bg-[var(--ink-3)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors'
export const btnGhost = 'px-5 py-2.5 border border-[var(--ink)]/40 text-[11px] tracking-[0.2em] uppercase hover:border-[var(--ink)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors'

export function Eyebrow({ children }: { children: ReactNode }) {
  return <div className="text-[10px] tracking-[0.3em] uppercase text-[var(--terra)] mb-2">{children}</div>
}

export function InvestNav() {
  const links = [
    { to: '/invest', label: 'Offerings', end: true },
    { to: '/invest/marketplace', label: 'Marketplace' },
    { to: '/invest/auctions', label: 'IFSC auctions' },
    { to: '/invest/account', label: 'My account' },
  ]
  return (
    <div className="border-b border-[var(--ink)]/15 bg-[var(--cream-2)]/60">
      <div className="max-w-7xl mx-auto px-6 flex gap-6 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden text-[11px] tracking-[0.2em] uppercase">
        <span className="py-3 text-[var(--gold)] font-semibold whitespace-nowrap">Propstock</span>
        {links.map((l) => (
          <NavLink key={l.to} to={l.to} end={l.end}
            className={({ isActive }) => `py-3 whitespace-nowrap border-b-2 ${isActive ? 'border-[var(--terra)] text-[var(--ink)]' : 'border-transparent text-[var(--ink)]/60 hover:text-[var(--ink)]'}`}>
            {l.label}
          </NavLink>
        ))}
      </div>
    </div>
  )
}

const PILL: Record<string, string> = {
  approved: 'bg-[var(--sage)]/20 text-[var(--ink-3)]', open: 'bg-[var(--sage)]/20 text-[var(--ink-3)]',
  allocated: 'bg-[var(--sage)]/20 text-[var(--ink-3)]', filled: 'bg-[var(--sage)]/20 text-[var(--ink-3)]',
  paid: 'bg-[var(--sage)]/20 text-[var(--ink-3)]', deployed: 'bg-[var(--sage)]/20 text-[var(--ink-3)]',
  submitted: 'bg-[var(--gold)]/20 text-[#6b5216]', pending: 'bg-[var(--gold)]/20 text-[#6b5216]',
  rofr: 'bg-[var(--gold)]/20 text-[#6b5216]', settling: 'bg-[var(--gold)]/20 text-[#6b5216]',
  draft: 'bg-[var(--ink)]/10 text-[var(--ink)]/70', closed: 'bg-[var(--ink)]/10 text-[var(--ink)]/70',
  refunded: 'bg-[var(--ink)]/10 text-[var(--ink)]/70', cancelled: 'bg-[var(--ink)]/10 text-[var(--ink)]/70',
  rejected: 'bg-[var(--terra)]/15 text-[var(--terra)]', frozen: 'bg-[var(--terra)]/15 text-[var(--terra)]',
  break: 'bg-[var(--terra)]/15 text-[var(--terra)]', deny: 'bg-[var(--terra)]/15 text-[var(--terra)]',
  allow: 'bg-[var(--sage)]/20 text-[var(--ink-3)]', ok: 'bg-[var(--sage)]/20 text-[var(--ink-3)]',
  settled: 'bg-[var(--sage)]/20 text-[var(--ink-3)]', partially_filled: 'bg-[var(--sage)]/20 text-[var(--ink-3)]',
  matched: 'bg-[var(--gold)]/20 text-[#6b5216]', uncrossed: 'bg-[var(--gold)]/20 text-[#6b5216]',
  expired: 'bg-[var(--ink)]/10 text-[var(--ink)]/70', busted: 'bg-[var(--terra)]/15 text-[var(--terra)]',
}

const PILL_LABEL: Record<string, string> = { rofr: 'Holders first', settling: 'Settling', ok: 'Reconciled', break: 'Break',
  uncrossed: 'Settling', matched: 'Matched', expired: 'Not filled' }

export function Pill({ status, label }: { status: string; label?: string }) {
  return (
    <span className={`inline-block px-2 py-0.5 text-[10px] tracking-[0.15em] uppercase font-semibold ${PILL[status] || 'bg-[var(--ink)]/10'}`}>
      {label || PILL_LABEL[status] || status.replace(/_/g, ' ')}
    </span>
  )
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-[10px] tracking-[0.2em] uppercase text-[var(--ink)]/55 mb-1">{label}</div>
      <div className="font-display text-2xl tabular-nums leading-tight break-words">{value}</div>
      {sub && <div className="text-xs text-[var(--ink)]/55 mt-1">{sub}</div>}
    </div>
  )
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'error' | 'success'; children: ReactNode }) {
  const cls = tone === 'error' ? 'border-[var(--terra)] text-[var(--terra)] bg-[var(--terra)]/5'
    : tone === 'success' ? 'border-[var(--sage)] text-[var(--ink-3)] bg-[var(--sage)]/10'
      : 'border-[var(--ink)]/20 text-[var(--ink)]/75 bg-[var(--cream-2)]/60'
  return <div role={tone === 'error' ? 'alert' : 'status'} className={`border px-4 py-3 text-sm ${cls}`}>{children}</div>
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="border border-[var(--ink)]/15 bg-[var(--cream)]">
      <div className="flex items-center justify-between gap-4 px-5 py-3 border-b border-[var(--ink)]/10">
        <h2 className="font-display text-lg">{title}</h2>
        {action}
      </div>
      <div className="p-5">{children}</div>
    </section>
  )
}

export function Table({ head, children, empty }: { head: string[]; children: ReactNode; empty?: string }) {
  const hasRows = Array.isArray(children) ? children.length > 0 : Boolean(children)
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-[10px] tracking-[0.15em] uppercase text-[var(--ink)]/55 border-b border-[var(--ink)]/20">
            {head.map((h) => <th key={h} className="py-2 pr-4 font-semibold whitespace-nowrap">{h}</th>)}
          </tr>
        </thead>
        <tbody className="tabular-nums">{children}</tbody>
      </table>
      {!hasRows && empty && <p className="text-sm text-[var(--ink)]/50 py-4">{empty}</p>}
    </div>
  )
}

export const Td = ({ children, className = '' }: { children: ReactNode; className?: string }) =>
  <td className={`py-2.5 pr-4 border-b border-[var(--ink)]/8 align-top ${className}`}>{children}</td>

/** Ticks once a second; used for ROFR countdowns. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t) }, [ms])
  return now
}

export function countdown(until: string, now: number) {
  const s = Math.max(0, Math.floor((new Date(until).getTime() - now) / 1000))
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60
  if (d > 0) return `${d}d ${h}h`
  if (h > 0) return `${h}h ${m}m`
  return `${m}m ${String(sec).padStart(2, '0')}s`
}
