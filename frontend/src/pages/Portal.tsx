import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  getClientToken, clientLogin, clientSignup, clientLogout,
  fetchMyUnits, fetchMyTours, fetchSavedProjects,
  fetchMySubscription, subscribeConcierge, cancelConcierge,
  type PortalUnit, type PortalTour, type Project, type Subscription,
} from '../lib/api'
import { fmt } from '../lib/constants'
import SsoButtons from '../components/SsoButtons'

const inputCls = "w-full border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-3 text-sm focus:outline-none focus:border-[var(--ink)]"

function AuthGate({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [form, setForm] = useState({ email: '', password: '', full_name: '', phone: '', country: '' })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit() {
    setBusy(true); setErr('')
    const res = mode === 'login'
      ? await clientLogin(form.email, form.password)
      : await clientSignup({ email: form.email, password: form.password, full_name: form.full_name, phone: form.phone || undefined, country: form.country || undefined })
    setBusy(false)
    if (res.ok) onDone()
    else setErr(res.error || 'Something went wrong')
  }

  return (
    <main className="min-h-[70vh] flex items-center justify-center px-6 py-16">
      <div className="w-full max-w-sm border border-[var(--ink)] p-10 bg-[var(--cream)]">
        <div className="text-[12px] tracking-[0.3em] uppercase text-[var(--terra)] mb-2">Client Portal</div>
        <h1 className="font-display text-3xl mb-8">{mode === 'login' ? 'Welcome back' : 'Set up your account'}</h1>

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
        {mode === 'signup' && (
          <div className="grid grid-cols-2 gap-3 mb-4">
            <input className={inputCls} placeholder="Phone (optional)" value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <input className={inputCls} placeholder="Country (optional)" value={form.country}
              onChange={(e) => setForm({ ...form, country: e.target.value })} />
          </div>
        )}
        {err && <p className="text-[var(--terra)] text-xs mb-4">{err}</p>}
        <button onClick={submit} disabled={busy}
          className="w-full py-3.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.25em] uppercase disabled:opacity-50 mb-4">
          {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
        </button>
        {mode === 'login' && <SsoButtons />}
        <p className="text-xs text-[color-mix(in_srgb,var(--ink)_60%,transparent)] text-center">
          {mode === 'login' ? (
            <>New here? <button onClick={() => { setMode('signup'); setErr('') }} className="text-[var(--terra)] underline">Set up your account</button></>
          ) : (
            <>Already have an account? <button onClick={() => { setMode('login'); setErr('') }} className="text-[var(--terra)] underline">Sign in</button></>
          )}
        </p>
        {mode === 'signup' && (
          <p className="text-[14px] text-[color-mix(in_srgb,var(--ink)_45%,transparent)] text-center mt-3">
            Use the same email your advisor has on file — if a property is already linked to it, it'll appear automatically.
          </p>
        )}
      </div>
    </main>
  )
}

function UnitCard({ unit }: { unit: PortalUnit }) {
  return (
    <Link to={`/portal/units/${unit.id}`} className="block border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] hover:border-[var(--ink)] transition-colors bg-[var(--cream)] group">
      <div className="aspect-[16/9] bg-[var(--cream-2)] overflow-hidden">
        {unit.hero_image && <img src={unit.hero_image} alt={unit.project_name} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />}
      </div>
      <div className="p-5">
        <div className="text-[12px] tracking-[0.2em] uppercase text-[var(--terra)] mb-1">{unit.unit_label}</div>
        <h3 className="font-display text-xl mb-1">{unit.project_name}</h3>
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_60%,transparent)] mb-3">{unit.micro_market}</p>
        {unit.purchase_price_inr && (
          <p className="text-sm">₹{fmt(unit.purchase_price_inr / 100000)} L
            {unit.purchase_date && <span className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)]"> · purchased {new Date(unit.purchase_date).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</span>}
          </p>
        )}
      </div>
    </Link>
  )
}

function MembershipSection() {
  const [subscription, setSubscription] = useState<Subscription | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)

  useEffect(() => { fetchMySubscription().then((s) => { setSubscription(s); setLoading(false) }) }, [])

  async function subscribe() {
    setBusy(true)
    const res = await subscribeConcierge()
    setBusy(false)
    if (res.ok && res.subscription) setSubscription(res.subscription)
  }

  async function cancel() {
    setBusy(true)
    const res = await cancelConcierge()
    setBusy(false)
    if (res.ok) setSubscription(res.subscription || null)
  }

  if (loading) return null
  const active = subscription?.status === 'active'

  return (
    <section className="mb-14 border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
      <h2 className="font-display text-xl mb-1">Membership</h2>
      {active ? (
        <>
          <p className="text-sm text-[color-mix(in_srgb,var(--ink)_60%,transparent)] mb-4">
            Concierge member since {new Date(subscription!.started_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
            {subscription!.renews_at && ` · renews ${new Date(subscription!.renews_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`}
          </p>
          <button onClick={cancel} disabled={busy} className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] hover:text-[var(--terra)] disabled:opacity-40">
            Cancel membership
          </button>
        </>
      ) : (
        <>
          <p className="text-sm text-[color-mix(in_srgb,var(--ink)_60%,transparent)] mb-4">
            You're on Explorer (free). Upgrade to Concierge for on-ground site visits, legal vault access, and post-purchase property management — ₹24,000/yr.
          </p>
          <button onClick={subscribe} disabled={busy} className="px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40">
            {busy ? 'Processing…' : 'Upgrade to Concierge — ₹24,000/yr'}
          </button>
        </>
      )}
    </section>
  )
}

function Dashboard({ onLogout }: { onLogout: () => void }) {
  const [units, setUnits] = useState<PortalUnit[]>([])
  const [tours, setTours] = useState<PortalTour[]>([])
  const [saved, setSaved] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const name = localStorage.getItem('yaxis_client_name') || 'there'

  useEffect(() => {
    (async () => {
      const sessionId = localStorage.getItem('yaxis_session_id')
      const [u, t, s] = await Promise.all([
        fetchMyUnits(), fetchMyTours(),
        sessionId ? fetchSavedProjects(sessionId) : Promise.resolve([]),
      ])
      setUnits(u); setTours(t); setSaved(s)
      setLoading(false)
    })().catch(() => setLoading(false))
  }, [])

  if (loading) return <main className="min-h-[50vh] flex items-center justify-center text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Loading your portal…</main>

  return (
    <main className="max-w-6xl mx-auto px-6 py-14">
      <div className="flex items-center justify-between mb-10">
        <div>
          <div className="text-[12px] tracking-[0.3em] uppercase text-[var(--terra)] mb-2">Client Portal</div>
          <h1 className="font-display text-3xl">Welcome back, {name.split(' ')[0]}</h1>
        </div>
        <button onClick={onLogout} className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_60%,transparent)] hover:text-[var(--terra)]">Log out</button>
      </div>

      <MembershipSection />

      <section className="mb-14">
        <h2 className="font-display text-xl mb-5">Your properties</h2>
        {units.length ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {units.map((u) => <UnitCard key={u.id} unit={u} />)}
          </div>
        ) : (
          <div className="border border-dashed border-[color-mix(in_srgb,var(--ink)_25%,transparent)] p-8 text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">
            No properties linked to your account yet. Once your purchase closes, your advisor will link it here — construction updates, documents and tenancy details will all show up automatically.
          </div>
        )}
      </section>

      {saved.length > 0 && (
        <section className="mb-14">
          <h2 className="font-display text-xl mb-5">Saved for later</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {saved.map((p) => (
              <Link key={p.id} to={`/projects/${p.slug}`} className="block border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] hover:border-[var(--ink)] p-5 transition-colors">
                <h3 className="font-display text-lg mb-1">{p.name}</h3>
                <p className="text-sm text-[color-mix(in_srgb,var(--ink)_60%,transparent)]">{p.micro_market}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="font-display text-xl mb-5">Enquiry & tour history</h2>
        {tours.length ? (
          <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
            {tours.map((t) => (
              <div key={t.id} className="px-5 py-4 flex items-center justify-between text-sm">
                <div>
                  <span className="font-medium">{t.project_name || 'Property'}</span>
                  <span className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)]"> · {t.tour_type === 'video_chat' ? 'Video call' : 'In-person visit'}{t.preferred_date ? ` · ${t.preferred_date}` : ''}</span>
                </div>
                <span className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">{t.status}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No tour requests yet.</p>
        )}
      </section>
    </main>
  )
}

export default function Portal() {
  const [authed, setAuthed] = useState(!!getClientToken())
  useEffect(() => { document.title = 'Client Portal | Y-AXIS Proptech' }, [])
  if (!authed) return <AuthGate onDone={() => setAuthed(true)} />
  return <Dashboard onLogout={() => { clientLogout(); setAuthed(false) }} />
}
