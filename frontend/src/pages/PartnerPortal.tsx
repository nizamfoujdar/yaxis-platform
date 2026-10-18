import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  getPartnerToken, partnerLogin, partnerSignup, partnerLogout,
  fetchMyPartnerProfile, fetchMyPartnerLeads, fetchMyPartnerAllocations, fetchMyPartnerCommissions,
  type Partner, type PartnerLead, type PartnerAllocation, type PartnerCommission,
} from '../lib/api'

const COMMISSION_STATUS_LABELS: Record<string, string> = { pending: 'Pending', approved: 'Approved', paid: 'Paid' }

const inputCls = "w-full border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-3 text-sm focus:outline-none focus:border-[var(--ink)]"

function AuthGate({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [form, setForm] = useState({ email: '', password: '', full_name: '' })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit() {
    setBusy(true); setErr('')
    const res = mode === 'login'
      ? await partnerLogin(form.email, form.password)
      : await partnerSignup({ email: form.email, password: form.password, full_name: form.full_name })
    setBusy(false)
    if (res.ok) onDone()
    else setErr(res.error || 'Something went wrong')
  }

  return (
    <main className="min-h-[70vh] flex items-center justify-center px-6 py-16">
      <div className="w-full max-w-sm border border-[var(--ink)] p-10 bg-[var(--cream)]">
        <div className="text-[12px] tracking-[0.3em] uppercase text-[var(--terra)] mb-2">Partner Portal</div>
        <h1 className="font-display text-3xl mb-8">{mode === 'login' ? 'Welcome back' : 'Claim your account'}</h1>

        {mode === 'signup' && (
          <input className={`${inputCls} mb-4`} placeholder="Full name" value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
        )}
        <input className={`${inputCls} mb-4`} placeholder="Email" type="email" value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <input className={`${inputCls} mb-4`} placeholder="Password" type="password" value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          onKeyDown={(e) => e.key === 'Enter' && submit()} />
        {mode === 'login' && (
          <Link to="/reset-password" state={{ email: form.email }} className="block -mt-2 mb-4 text-right text-xs text-[var(--terra)] underline">Forgot password?</Link>
        )}
        {err && <p className="text-[var(--terra)] text-xs mb-4">{err}</p>}
        <button onClick={submit} disabled={busy}
          className="w-full py-3.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.25em] uppercase disabled:opacity-50 mb-4">
          {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Claim account'}
        </button>
        <p className="text-xs text-[color-mix(in_srgb,var(--ink)_60%,transparent)] text-center">
          {mode === 'login' ? (
            <>First time here? <button onClick={() => { setMode('signup'); setErr('') }} className="text-[var(--terra)] underline">Claim your account</button></>
          ) : (
            <>Already claimed it? <button onClick={() => { setMode('login'); setErr('') }} className="text-[var(--terra)] underline">Sign in</button></>
          )}
        </p>
        {mode === 'signup' && (
          <p className="text-[14px] text-[color-mix(in_srgb,var(--ink)_45%,transparent)] text-center mt-3">
            Use the email your Y-AXIS contact has on file — that's what links this login to your partner profile.
          </p>
        )}
      </div>
    </main>
  )
}

function Dashboard({ onLogout }: { onLogout: () => void }) {
  const [profile, setProfile] = useState<Partner | null>(null)
  const [leads, setLeads] = useState<PartnerLead[]>([])
  const [allocations, setAllocations] = useState<PartnerAllocation[]>([])
  const [commissions, setCommissions] = useState<PartnerCommission[]>([])
  const [loading, setLoading] = useState(true)
  const [copied, setCopied] = useState(false)
  const name = localStorage.getItem('yaxis_partner_name') || 'there'

  useEffect(() => {
    (async () => {
      const [p, l, a, c] = await Promise.all([fetchMyPartnerProfile(), fetchMyPartnerLeads(), fetchMyPartnerAllocations(), fetchMyPartnerCommissions()])
      setProfile(p); setLeads(l); setAllocations(a); setCommissions(c)
      setLoading(false)
    })().catch(() => setLoading(false))
  }, [])

  const totalPaid = commissions.filter((c) => c.status === 'paid').reduce((sum, c) => sum + Number(c.commission_amount_inr), 0)
  const totalPending = commissions.filter((c) => c.status !== 'paid').reduce((sum, c) => sum + Number(c.commission_amount_inr), 0)

  async function copyLink() {
    if (!profile) return
    await navigator.clipboard.writeText(`${window.location.origin}/?ref=${profile.code}`)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  if (loading) return <main className="min-h-[50vh] flex items-center justify-center text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Loading…</main>

  if (!profile) return (
    <main className="min-h-[50vh] flex items-center justify-center text-sm text-center px-6 max-w-md mx-auto">
      No partner profile is linked to this account yet — ask your Y-AXIS contact to link it, then sign in again.
    </main>
  )

  return (
    <main className="max-w-6xl mx-auto px-6 py-14">
      <div className="flex items-center justify-between mb-10">
        <div>
          <div className="text-[12px] tracking-[0.3em] uppercase text-[var(--terra)] mb-2">Partner Portal</div>
          <h1 className="font-display text-3xl">Welcome back, {name.split(' ')[0]}</h1>
        </div>
        <button onClick={onLogout} className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_60%,transparent)] hover:text-[var(--terra)]">Log out</button>
      </div>

      <section className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6 mb-12">
        <h2 className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-3">Your referral link</h2>
        <div className="flex flex-wrap items-center gap-3">
          <code className="text-[var(--terra)] text-sm">{window.location.origin}/?ref={profile.code}</code>
          <button onClick={copyLink} className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_60%,transparent)] hover:text-[var(--terra)]">
            {copied ? 'Copied ✓' : 'Copy link'}
          </button>
        </div>
        <p className="text-[15px] text-[color-mix(in_srgb,var(--ink)_55%,transparent)] mt-2">
          Anyone who visits through this link is tracked for as long as they're on the site, even if they convert on a different page later.
        </p>
      </section>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-px bg-[color-mix(in_srgb,var(--ink)_15%,transparent)] border border-[color-mix(in_srgb,var(--ink)_15%,transparent)] mb-12">
        <div className="bg-[var(--cream)] p-5">
          <div className="font-display text-2xl">{leads.length}</div>
          <div className="text-[12px] tracking-wide text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mt-1">Attributed leads</div>
        </div>
        <div className="bg-[var(--cream)] p-5">
          <div className="font-display text-2xl">{leads.filter((l) => l.status === 'qualified' || l.status === 'closed').length}</div>
          <div className="text-[12px] tracking-wide text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mt-1">Qualified / closed</div>
        </div>
        <div className="bg-[var(--cream)] p-5">
          <div className="font-display text-2xl">{allocations.reduce((sum, a) => sum + a.units_allocated, 0)}</div>
          <div className="text-[12px] tracking-wide text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mt-1">Units reserved for you</div>
        </div>
        <div className="bg-[var(--cream)] p-5">
          <div className="font-display text-2xl">₹{totalPaid.toLocaleString('en-IN')}</div>
          <div className="text-[12px] tracking-wide text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mt-1">Commission paid</div>
        </div>
        <div className="bg-[var(--cream)] p-5">
          <div className="font-display text-2xl">₹{totalPending.toLocaleString('en-IN')}</div>
          <div className="text-[12px] tracking-wide text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mt-1">Commission pending</div>
        </div>
      </div>

      {commissions.length > 0 && (
        <section className="mb-12">
          <h2 className="font-display text-xl mb-5">Commissions</h2>
          <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
            {commissions.map((c) => (
              <div key={c.id} className="px-5 py-4 flex items-center justify-between text-sm">
                <div>
                  <span className="font-medium">{c.unit_label} · {c.project_name}</span>
                  <span className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)]"> — {c.commission_rate_pct}% of ₹{(Number(c.sale_price_inr) / 10000000).toFixed(2)} Cr</span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="tabular-nums">₹{Number(c.commission_amount_inr).toLocaleString('en-IN')}</span>
                  <span className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">{COMMISSION_STATUS_LABELS[c.status]}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {allocations.length > 0 && (
        <section className="mb-12">
          <h2 className="font-display text-xl mb-5">Pre-launch allocations</h2>
          <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
            {allocations.map((a) => (
              <div key={a.id} className="px-5 py-4 flex items-center justify-between text-sm">
                <div>
                  <span className="font-medium">{a.project_name}</span>
                  {a.note && <span className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)]"> — {a.note}</span>}
                </div>
                <span className="tabular-nums text-[color-mix(in_srgb,var(--ink)_60%,transparent)]">{a.units_claimed} / {a.units_allocated} claimed</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="font-display text-xl mb-5">Attributed leads</h2>
        {leads.length ? (
          <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
            {leads.map((l) => (
              <div key={l.id} className="px-5 py-4 flex items-center justify-between text-sm">
                <div>
                  <span className="font-medium">{l.full_name}</span>
                  <span className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)]"> · {l.email}{l.interest ? ` · ${l.interest}` : ''}</span>
                </div>
                <span className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">{l.status}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No leads attributed to your link yet — share it to start tracking.</p>
        )}
      </section>
    </main>
  )
}

export default function PartnerPortal() {
  const [authed, setAuthed] = useState(!!getPartnerToken())
  useEffect(() => { document.title = 'Partner Portal | Y-AXIS Proptech' }, [])
  if (!authed) return <AuthGate onDone={() => setAuthed(true)} />
  return <Dashboard onLogout={() => { partnerLogout(); setAuthed(false) }} />
}
