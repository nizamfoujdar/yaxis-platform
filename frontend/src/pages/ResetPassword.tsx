import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { requestPasswordReset, checkPasswordResetToken, resetPassword } from '../lib/api'

// One page for every account type (client, admin, developer, partner):
// - no token → ask for an email and send a reset link
// - #token=… (from the email) → choose a new password
// The token arrives in the URL fragment, which browsers never send to a
// server; it's read once and then replaced out of the address bar and history.

const inputCls = "w-full border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-3 text-sm focus:outline-none focus:border-[var(--ink)]"
const buttonCls = 'w-full py-3.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.25em] uppercase disabled:opacity-50'
const muted = 'text-[color-mix(in_srgb,var(--ink)_60%,transparent)]'

const tokenFrom = (hash: string) => hash.match(/token=([A-Za-z0-9_-]+)/)?.[1] || null

function RequestLink({ initialEmail }: { initialEmail: string }) {
  const [email, setEmail] = useState(initialEmail)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [sent, setSent] = useState('')

  async function submit() {
    if (!email.trim()) { setErr('Enter your email address.'); return }
    setBusy(true); setErr('')
    const res = await requestPasswordReset(email.trim())
    setBusy(false)
    if (res.ok) setSent(res.message || 'Check your inbox for a reset link.')
    else setErr(res.error || 'Something went wrong — please try again.')
  }

  if (sent) {
    return (
      <>
        <h1 className="font-display text-3xl mb-4">Check your inbox</h1>
        <p className={`text-sm leading-relaxed mb-6 ${muted}`} role="status">{sent}</p>
        <p className={`text-[13px] ${muted}`}>Nothing after a few minutes? Check spam, or <button onClick={() => setSent('')} className="text-[var(--terra)] underline">try again</button>.</p>
      </>
    )
  }
  return (
    <>
      <h1 className="font-display text-3xl mb-3">Forgot your password?</h1>
      <p className={`text-sm mb-8 ${muted}`}>Enter the email you sign in with and we'll send you a link to choose a new one.</p>
      <label className="sr-only" htmlFor="reset-email">Email</label>
      <input id="reset-email" className={`${inputCls} mb-4`} placeholder="Email" type="email" autoComplete="email" value={email} autoFocus
        onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} />
      {err && <p className="text-[var(--terra)] text-xs mb-4" role="alert">{err}</p>}
      <button onClick={submit} disabled={busy} className={buttonCls}>{busy ? 'Sending…' : 'Send reset link'}</button>
    </>
  )
}

function ChooseNew({ token }: { token: string }) {
  const [state, setState] = useState<'checking' | 'ready' | 'dead' | 'done'>('checking')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [signIn, setSignIn] = useState('/portal')

  useEffect(() => {
    checkPasswordResetToken(token).then((r) => {
      if (r.ok && r.valid) setState('ready')
      else { setState('dead'); setErr(r.error || 'This reset link has expired or was already used.') }
    })
  }, [token])

  async function submit() {
    if (password.length < 8) { setErr('Use at least 8 characters.'); return }
    if (password !== confirm) { setErr('The two passwords don\'t match.'); return }
    setBusy(true); setErr('')
    const res = await resetPassword(token, password)
    setBusy(false)
    if (res.ok) { setSignIn(res.sign_in || '/portal'); setState('done') }
    else if (/expired|already used/i.test(res.error || '')) { setState('dead'); setErr(res.error!) }
    else setErr(res.error || 'Something went wrong — please try again.')
  }

  if (state === 'checking') return <p className={`text-sm ${muted}`}>Checking your link…</p>
  if (state === 'dead') {
    return (
      <>
        <h1 className="font-display text-3xl mb-4">Link expired</h1>
        <p className={`text-sm mb-6 ${muted}`} role="alert">{err}</p>
        <Link to="/reset-password" reloadDocument className={`${buttonCls} block text-center`}>Send a new link</Link>
      </>
    )
  }
  if (state === 'done') {
    return (
      <>
        <h1 className="font-display text-3xl mb-4">Password changed</h1>
        <p className={`text-sm mb-6 ${muted}`} role="status">You can sign in with your new password now. For your security, any device that was signed in has been signed out.</p>
        <Link to={signIn} className={`${buttonCls} block text-center`}>Sign in</Link>
      </>
    )
  }
  return (
    <>
      <h1 className="font-display text-3xl mb-3">Choose a new password</h1>
      <p className={`text-sm mb-8 ${muted}`}>At least 8 characters. A short phrase is easier to remember and harder to guess.</p>
      <label className="sr-only" htmlFor="new-password">New password</label>
      <input id="new-password" className={`${inputCls} mb-4`} placeholder="New password" type="password" autoComplete="new-password" value={password} autoFocus
        onChange={(e) => setPassword(e.target.value)} />
      <label className="sr-only" htmlFor="confirm-password">Confirm new password</label>
      <input id="confirm-password" className={`${inputCls} mb-4`} placeholder="Confirm new password" type="password" autoComplete="new-password" value={confirm}
        onChange={(e) => setConfirm(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} />
      {err && <p className="text-[var(--terra)] text-xs mb-4" role="alert">{err}</p>}
      <button onClick={submit} disabled={busy} className={buttonCls}>{busy ? 'Saving…' : 'Set new password'}</button>
    </>
  )
}

export default function ResetPassword() {
  const location = useLocation()
  const navigate = useNavigate()
  const [token, setToken] = useState(() => tokenFrom(location.hash))
  const initialEmail = (location.state as { email?: string } | null)?.email || ''

  // Take the token whenever one appears — on first load, or when the link is
  // opened in a tab already showing this page (a same-page hash change) — then
  // drop it from the URL and history.
  useEffect(() => {
    const t = tokenFrom(location.hash)
    if (!t) return
    setToken(t)
    navigate(location.pathname, { replace: true })
  }, [location.hash, location.pathname, navigate])

  useEffect(() => {
    document.title = 'Reset password | Y-AXIS Proptech'
    return () => { document.title = 'Y-AXIS Proptech — NRI Real Estate Intelligence Platform' }
  }, [])

  return (
    <main className="min-h-[70vh] flex items-center justify-center px-6 py-16">
      <div className="w-full max-w-sm border border-[var(--ink)] p-10 bg-[var(--cream)]">
        <div className="text-[12px] tracking-[0.3em] uppercase text-[var(--terra)] mb-2">Account</div>
        {token ? <ChooseNew key={token} token={token} /> : <RequestLink initialEmail={initialEmail} />}
      </div>
    </main>
  )
}
