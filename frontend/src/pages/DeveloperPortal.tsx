import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  getDeveloperToken, developerLogin, developerSignup, developerLogout,
  fetchMyDeveloperProfile, fetchMyDeveloperProjects, submitDeveloperProject, fetchMyDeveloperLeads,
  type Developer, type DeveloperProject, type DeveloperProjectInput, type DeveloperLead,
} from '../lib/api'

const inputCls = "w-full border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-3 text-sm focus:outline-none focus:border-[var(--ink)]"

const STATUS_META: Record<string, { label: string; cls: string }> = {
  pending_review: { label: 'Pending review', cls: 'border-[color-mix(in_srgb,var(--gold)_60%,transparent)] text-[var(--gold-deep)]' },
  active: { label: 'Live', cls: 'border-[color-mix(in_srgb,var(--sage)_60%,transparent)] text-[var(--sage)]' },
  sold_out: { label: 'Sold out', cls: 'border-[color-mix(in_srgb,var(--ink)_25%,transparent)] text-[color-mix(in_srgb,var(--ink)_60%,transparent)]' },
  archived: { label: 'Archived', cls: 'border-[color-mix(in_srgb,var(--ink)_15%,transparent)] text-[color-mix(in_srgb,var(--ink)_40%,transparent)]' },
}

function AuthGate({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [form, setForm] = useState({ email: '', password: '', full_name: '' })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit() {
    setBusy(true); setErr('')
    const res = mode === 'login'
      ? await developerLogin(form.email, form.password)
      : await developerSignup({ email: form.email, password: form.password, full_name: form.full_name })
    setBusy(false)
    if (res.ok) onDone()
    else setErr(res.error || 'Something went wrong')
  }

  return (
    <main className="min-h-[70vh] flex items-center justify-center px-6 py-16">
      <div className="w-full max-w-sm border border-[var(--ink)] p-10 bg-[var(--cream)]">
        <div className="text-[12px] tracking-[0.3em] uppercase text-[var(--terra)] mb-2">Developer Portal</div>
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
            Use the email your Y-AXIS contact has on file — that's what links this login to your developer profile.
          </p>
        )}
      </div>
    </main>
  )
}

const EMPTY_LISTING: DeveloperProjectInput = { name: '', micro_market: '', city: 'Bengaluru', price_min_inr: undefined, price_max_inr: undefined, expected_yield: undefined, possession_by: '', summary: '', property_type: '' }

function NewListingForm({ onSubmitted }: { onSubmitted: (p: DeveloperProject) => void }) {
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(EMPTY_LISTING)
  const [priceMinCr, setPriceMinCr] = useState('')
  const [priceMaxCr, setPriceMaxCr] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function submit() {
    if (!form.name.trim()) { setErr('Project name is required.'); return }
    setBusy(true); setErr('')
    const res = await submitDeveloperProject({
      ...form,
      price_min_inr: priceMinCr ? Math.round(Number(priceMinCr) * 10000000) : undefined,
      price_max_inr: priceMaxCr ? Math.round(Number(priceMaxCr) * 10000000) : undefined,
    })
    setBusy(false)
    if (res.ok && res.project) {
      onSubmitted({
        id: res.project.id, slug: res.project.slug, name: form.name, micro_market: form.micro_market || null,
        city: form.city || null, status: res.project.status,
        price_min_inr: priceMinCr ? Math.round(Number(priceMinCr) * 10000000) : null,
        price_max_inr: priceMaxCr ? Math.round(Number(priceMaxCr) * 10000000) : null,
        expected_yield: form.expected_yield ?? null, possession_by: form.possession_by || null,
        property_type: form.property_type || null, created_at: new Date().toISOString(),
      })
      setForm(EMPTY_LISTING); setPriceMinCr(''); setPriceMaxCr(''); setOpen(false)
    } else {
      setErr(res.error || 'Could not submit this listing.')
    }
  }

  if (!open) return (
    <button onClick={() => setOpen(true)} className="min-h-11 px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase">
      + Submit a listing
    </button>
  )

  return (
    <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6 mb-6">
      <h3 className="font-display text-lg mb-4">Submit a listing for review</h3>
      <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)] mb-5">Goes live once a Y-AXIS admin reviews and approves it — usually within a business day.</p>
      <div className="grid sm:grid-cols-2 gap-3 mb-3">
        <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Project name *" className={inputCls} />
        <input value={form.micro_market} onChange={(e) => setForm({ ...form, micro_market: e.target.value })} placeholder="Micro-market (e.g. Whitefield)" className={inputCls} />
        <input value={priceMinCr} onChange={(e) => setPriceMinCr(e.target.value)} placeholder="Price from (₹ Cr)" type="number" step="0.01" className={inputCls} />
        <input value={priceMaxCr} onChange={(e) => setPriceMaxCr(e.target.value)} placeholder="Price to (₹ Cr)" type="number" step="0.01" className={inputCls} />
        <input value={form.expected_yield ?? ''} onChange={(e) => setForm({ ...form, expected_yield: e.target.value ? Number(e.target.value) : undefined })} placeholder="Expected yield (%)" type="number" step="0.1" className={inputCls} />
        <input value={form.possession_by} onChange={(e) => setForm({ ...form, possession_by: e.target.value })} type="date" className={inputCls} />
      </div>
      <textarea value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} placeholder="Short summary" rows={3} className={`${inputCls} mb-3`} />
      {err && <p className="text-[var(--terra)] text-xs mb-3">{err}</p>}
      <div className="flex gap-3">
        <button onClick={submit} disabled={busy} className="min-h-11 px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40">
          {busy ? 'Submitting…' : 'Submit for review'}
        </button>
        <button onClick={() => setOpen(false)} className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] hover:text-[var(--terra)]">Cancel</button>
      </div>
    </div>
  )
}

function Dashboard({ onLogout }: { onLogout: () => void }) {
  const [profile, setProfile] = useState<Developer | null>(null)
  const [projects, setProjects] = useState<DeveloperProject[]>([])
  const [leads, setLeads] = useState<DeveloperLead[]>([])
  const [loading, setLoading] = useState(true)
  const name = localStorage.getItem('yaxis_developer_name') || 'there'

  useEffect(() => {
    (async () => {
      const [p, proj, l] = await Promise.all([fetchMyDeveloperProfile(), fetchMyDeveloperProjects(), fetchMyDeveloperLeads()])
      setProfile(p); setProjects(proj); setLeads(l)
      setLoading(false)
    })().catch(() => setLoading(false))
  }, [])

  if (loading) return <main className="min-h-[50vh] flex items-center justify-center text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Loading…</main>

  if (!profile) return (
    <main className="min-h-[50vh] flex items-center justify-center text-sm text-center px-6 max-w-md mx-auto">
      No developer profile is linked to this account yet — ask your Y-AXIS contact to link it, then sign in again.
    </main>
  )

  return (
    <main className="max-w-6xl mx-auto px-6 py-14">
      <div className="flex items-center justify-between mb-10">
        <div>
          <div className="text-[12px] tracking-[0.3em] uppercase text-[var(--terra)] mb-2">Developer Portal</div>
          <h1 className="font-display text-3xl">Welcome back, {name.split(' ')[0]}</h1>
        </div>
        <button onClick={onLogout} className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_60%,transparent)] hover:text-[var(--terra)]">Log out</button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-[color-mix(in_srgb,var(--ink)_15%,transparent)] border border-[color-mix(in_srgb,var(--ink)_15%,transparent)] mb-12">
        <div className="bg-[var(--cream)] p-5">
          <div className="font-display text-2xl">{profile.credibility ?? '—'}<span className="text-base text-[color-mix(in_srgb,var(--ink)_40%,transparent)]">/10</span></div>
          <div className="text-[12px] tracking-wide text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mt-1">Credibility score</div>
        </div>
        <div className="bg-[var(--cream)] p-5">
          <div className="font-display text-2xl">{projects.filter((p) => p.status === 'active').length}</div>
          <div className="text-[12px] tracking-wide text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mt-1">Live listings</div>
        </div>
        <div className="bg-[var(--cream)] p-5">
          <div className="font-display text-2xl">{projects.filter((p) => p.status === 'pending_review').length}</div>
          <div className="text-[12px] tracking-wide text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mt-1">Pending review</div>
        </div>
        <div className="bg-[var(--cream)] p-5">
          <div className="font-display text-2xl">{leads.length}</div>
          <div className="text-[12px] tracking-wide text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mt-1">NRI-qualified leads</div>
        </div>
      </div>

      <section className="mb-14">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display text-xl">Your inventory</h2>
        </div>
        <NewListingForm onSubmitted={(p) => setProjects((ps) => [p, ...ps])} />
        {projects.length ? (
          <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] overflow-x-auto">
            <table className="w-full text-[15px]">
              <thead>
                <tr className="bg-[var(--ink)] text-[var(--cream)] text-left text-[12px] tracking-[0.2em] uppercase">
                  {['Project', 'Market', 'Price', 'Status'].map((h) => <th key={h} className="px-4 py-3 font-normal">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {projects.map((p) => (
                  <tr key={p.id} className="border-t border-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
                    <td className="px-4 py-3 font-medium">{p.name}</td>
                    <td className="px-4 py-3 text-[color-mix(in_srgb,var(--ink)_70%,transparent)]">{p.micro_market || '—'}</td>
                    <td className="px-4 py-3 tabular-nums whitespace-nowrap">
                      {p.price_min_inr && p.price_max_inr ? `₹${(Number(p.price_min_inr) / 10000000).toFixed(2)}–${(Number(p.price_max_inr) / 10000000).toFixed(2)} Cr` : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-1 text-[12px] tracking-[0.15em] uppercase border ${STATUS_META[p.status]?.cls || ''}`}>
                        {STATUS_META[p.status]?.label || p.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No listings yet — submit your first one above.</p>
        )}
      </section>

      <section>
        <h2 className="font-display text-xl mb-5">NRI-qualified lead pipeline</h2>
        {leads.length ? (
          <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
            {leads.map((l) => (
              <div key={l.id} className="px-5 py-4 flex items-center justify-between text-sm">
                <div>
                  <span className="font-medium">{l.full_name}</span>
                  <span className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)]"> · {l.interest || 'General enquiry'}{l.country ? ` · ${l.country}` : ''}</span>
                </div>
                <span className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">{l.status}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No leads against your listings yet.</p>
        )}
      </section>
    </main>
  )
}

export default function DeveloperPortal() {
  const [authed, setAuthed] = useState(!!getDeveloperToken())
  useEffect(() => { document.title = 'Developer Portal | Y-AXIS Proptech' }, [])
  if (!authed) return <AuthGate onDone={() => setAuthed(true)} />
  return <Dashboard onLogout={() => { developerLogout(); setAuthed(false) }} />
}
