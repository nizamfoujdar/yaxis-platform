import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  call, login, hasSession, signOut, storeInvestorToken, sha256File, inr, usd, money, toPaise, units, shortAddr, date, dateTime,
  DOC_LABELS, type Me, type Holding,
} from '../../lib/propstock'
import { btnGhost, btnPrimary, Eyebrow, inputCls, InvestNav, labelCls, Notice, Pill, Section, Stat, Table, Td } from '../../components/propstock/ui'

const RESIDENCIES = [
  ['IN', 'India'], ['AE', 'United Arab Emirates'], ['SG', 'Singapore'], ['GB', 'United Kingdom'],
  ['SA', 'Saudi Arabia'], ['QA', 'Qatar'], ['OM', 'Oman'], ['KW', 'Kuwait'], ['BH', 'Bahrain'], ['US', 'United States'],
]

function AuthPanel({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<'register' | 'login'>('register')
  const [f, setF] = useState({ full_name: '', email: '', password: '', phone: '', residency: 'IN', fema_status: 'resident', category: 'retail' })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k: string, v: string) => setF((p) => ({ ...p, [k]: v, ...(k === 'residency' ? { fema_status: v === 'IN' ? 'resident' : 'nri', category: v === 'IN' ? 'retail' : p.category } : {}) }))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setErr(''); setBusy(true)
    if (mode === 'login') {
      const r = await login('investor', f.email, f.password)
      setBusy(false)
      if (r.ok) onDone(); else setErr(r.error!)
      return
    }
    const r = await call<{ token: string }>('/register', { body: f })
    setBusy(false)
    if (!r.ok) { setErr(r.error!); return }
    storeInvestorToken(r.data!.token)
    onDone()
  }

  return (
    <div className="max-w-md mx-auto px-6 py-14">
      <form onSubmit={submit} className="border border-[var(--ink)] bg-[var(--cream)] p-8 grid gap-4">
        <div>
          <Eyebrow>Investor account</Eyebrow>
          <h1 className="font-display text-3xl">{mode === 'register' ? 'Open an investor account' : 'Sign in'}</h1>
        </div>
        {mode === 'register' && (
          <div><label htmlFor="full_name" className={labelCls}>Full name (as on PAN)</label>
            <input id="full_name" className={inputCls} value={f.full_name} onChange={(e) => set('full_name', e.target.value)} required /></div>
        )}
        <div><label htmlFor="email" className={labelCls}>Email</label>
          <input id="email" type="email" className={inputCls} value={f.email} onChange={(e) => set('email', e.target.value)} required autoComplete="email" /></div>
        <div><label htmlFor="password" className={labelCls}>Password{mode === 'register' ? ' (10+ characters)' : ''}</label>
          <input id="password" type="password" className={inputCls} value={f.password} onChange={(e) => set('password', e.target.value)} required
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'} /></div>
        {mode === 'register' && (
          <div className="grid grid-cols-2 gap-3">
            <div><label htmlFor="residency" className={labelCls}>Country of residence</label>
              <select id="residency" className={inputCls} value={f.residency} onChange={(e) => set('residency', e.target.value)}>
                {RESIDENCIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
              </select></div>
            <div><label htmlFor="fema" className={labelCls}>Status</label>
              <select id="fema" className={inputCls} value={f.fema_status} onChange={(e) => set('fema_status', e.target.value)}>
                {f.residency === 'IN' ? <option value="resident">Resident Indian</option> : <>
                  <option value="nri">NRI</option><option value="oci">OCI</option><option value="foreign">Foreign national</option></>}
              </select></div>
            {f.residency !== 'IN' && (
              <div className="col-span-2"><label htmlFor="category" className={labelCls}>Investor category</label>
                <select id="category" className={inputCls} value={f.category} onChange={(e) => set('category', e.target.value)}>
                  <option value="retail">Retail</option>
                  <option value="accredited">Accredited (needed for GIFT IFSC auctions; certificate required at KYC)</option>
                </select></div>
            )}
          </div>
        )}
        {err && <Notice tone="error">{err}</Notice>}
        <button className={btnPrimary} disabled={busy}>{busy ? 'Please wait…' : mode === 'register' ? 'Create account' : 'Sign in'}</button>
        <p className="text-xs text-[var(--ink)]/60 text-center">
          {mode === 'register'
            ? <>Already investing? <button type="button" className="underline text-[var(--terra)]" onClick={() => { setMode('login'); setErr('') }}>Sign in</button></>
            : <>New to Propstock? <button type="button" className="underline text-[var(--terra)]" onClick={() => { setMode('register'); setErr('') }}>Open an account</button></>}
        </p>
      </form>
    </div>
  )
}

function KycPanel({ me, onDone }: { me: Me; onDone: () => void }) {
  const [files, setFiles] = useState<Record<string, { name: string; sha256: string }>>({})
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const missing = me.requiredDocuments.filter((d) => !files[d])

  async function pick(type: string, file?: File) {
    if (!file) return
    const sha256 = await sha256File(file)
    setFiles((p) => ({ ...p, [type]: { name: file.name, sha256 } }))
  }

  async function submit() {
    setErr('')
    if (missing.length) { setErr(`Add: ${missing.map((d) => DOC_LABELS[d] || d).join(', ')}`); return }
    setBusy(true)
    const r = await call('/kyc', { who: 'investor', body: { documents: Object.entries(files).map(([type, v]) => ({ type, sha256: v.sha256 })) } })
    setBusy(false)
    if (r.ok) onDone(); else setErr(r.error!)
  }

  if (me.investor.kyc_status === 'submitted') {
    return <Notice>Your documents are with our compliance team. You can subscribe as soon as KYC is approved; we usually review within one working day.</Notice>
  }
  return (
    <Section title="Verify your identity">
      <div className="grid gap-4">
        {me.investor.kyc_status === 'rejected' && <Notice tone="error">Your last submission was not approved{me.kyc?.decision_note ? `: ${me.kyc.decision_note}` : ''}. Please upload corrected documents.</Notice>}
        <p className="text-sm text-[var(--ink)]/70">Your files are fingerprinted (SHA-256) in your browser. In this pilot only the fingerprints are sent, never the files.</p>
        <div className="grid sm:grid-cols-2 gap-3">
          {me.requiredDocuments.map((d) => (
            <label key={d} className={`border px-4 py-3 cursor-pointer text-sm ${files[d] ? 'border-[var(--sage)] bg-[var(--sage)]/10' : 'border-[var(--ink)]/25 hover:border-[var(--ink)]'}`}>
              <span className="block font-semibold">{DOC_LABELS[d] || d}</span>
              <span className="block text-xs text-[var(--ink)]/60 truncate">{files[d] ? `${files[d].name} · ${files[d].sha256.slice(0, 12)}…` : 'Choose file'}</span>
              <input type="file" className="sr-only" onChange={(e) => pick(d, e.target.files?.[0])} />
            </label>
          ))}
        </div>
        {err && <Notice tone="error">{err}</Notice>}
        <div><button className={btnPrimary} disabled={busy} onClick={submit}>{busy ? 'Submitting…' : 'Submit for verification'}</button></div>
      </div>
    </Section>
  )
}

function ListForm({ h, onDone }: { h: Holding; onDone: () => void }) {
  const [qty, setQty] = useState('')
  const [price, setPrice] = useState(String(Number(BigInt(h.unit_price_minor) / 100n)))
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr('')
    const p = toPaise(price)
    if (!/^\d+$/.test(qty) || qty === '0') { setErr('Enter how many units to sell.'); return }
    if (!p) { setErr('Enter a valid price in rupees.'); return }
    setBusy(true)
    const r = await call('/listings', { who: 'investor', body: { class_id: h.class_id, units: qty, price_minor: p } })
    setBusy(false)
    if (r.ok) { setQty(''); onDone() } else setErr(r.error!)
  }
  return (
    <form onSubmit={submit} className="grid sm:grid-cols-[1fr_1fr_auto] gap-3 items-end mt-3">
      <div><label htmlFor={`q-${h.class_id}`} className={labelCls}>Units to sell (up to {units(h.unlocked)})</label>
        <input id={`q-${h.class_id}`} inputMode="numeric" className={inputCls} value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ''))} /></div>
      <div><label htmlFor={`p-${h.class_id}`} className={labelCls}>Price per unit (₹, ±15% of {inr(h.unit_price_minor)})</label>
        <input id={`p-${h.class_id}`} inputMode="decimal" className={inputCls} value={price} onChange={(e) => setPrice(e.target.value)} /></div>
      <button className={btnGhost} disabled={busy}>{busy ? 'Listing…' : 'List for sale'}</button>
      {err && <div className="sm:col-span-3"><Notice tone="error">{err}</Notice></div>}
    </form>
  )
}

function HoldingCard({ h, onChange }: { h: Holding; onChange: () => void }) {
  const [proof, setProof] = useState<{ balance: string; frozen: string; wallet: string } | null>(null)
  const [proofErr, setProofErr] = useState('')
  async function verify() {
    setProofErr('')
    const r = await call<{ balance: string; frozen: string; wallet: string }>(`/holdings/${h.class_id}/proof`, { who: 'investor' })
    if (r.ok) setProof(r.data!); else setProofErr(r.error!)
  }
  const matches = proof && proof.balance === h.balance
  return (
    <div className="border border-[var(--ink)]/15 p-5 grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="font-mono text-xs text-[var(--gold)]">{h.symbol}</div>
          <h3 className="font-display text-xl">{h.asset_name}</h3>
          {h.trading_frozen && <div className="mt-1"><Pill status="frozen" label="Trading paused for reconciliation" /></div>}
        </div>
        <div className="grid grid-cols-3 gap-6 text-right">
          <Stat label="Units" value={units(h.balance)} />
          <Stat label="Unlocked" value={units(h.unlocked)} />
          <Stat label={h.trading_mode === 'auction' ? 'Value at NAV' : 'Value at issue price'} value={money(h.value_minor, h.ccy)} />
        </div>
      </div>
      <Table head={['Lot', 'Units', 'Cost', 'Funded via', 'Acquired', 'Lock-up ends']}>
        {h.lots.map((l) => (
          <tr key={l.id}>
            <Td>{l.source_type === 'allocation' ? 'Allotment' : 'Purchase'}</Td><Td>{units(l.qty)}</Td><Td>{money(l.cost_minor, h.ccy)}</Td>
            <Td className="uppercase">{l.funding_source}</Td><Td>{date(l.acquired_at)}</Td>
            <Td>{l.lockup_until && new Date(l.lockup_until) > new Date() ? date(l.lockup_until) : 'Unlocked'}</Td>
          </tr>
        ))}
      </Table>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <button className={btnGhost} onClick={verify}>Check against the blockchain</button>
        {proof && (
          <span className={matches ? 'text-[var(--ink-3)]' : 'text-[var(--terra)]'}>
            {matches ? '✓ ' : '✗ '}Token contract reports {units(proof.balance)} units for wallet {shortAddr(proof.wallet)}
            {proof.frozen !== '0' ? ` (${units(proof.frozen)} listed)` : ''}.
          </span>
        )}
        {proofErr && <span className="text-[var(--terra)]">{proofErr}</span>}
      </div>
      {h.trading_mode === 'auction'
        ? <p className="text-sm text-[var(--ink)]/70">This class trades in the GIFT IFSC periodic auction. <Link to="/invest/auctions" className="underline text-[var(--terra)]">Place an order</Link></p>
        : BigInt(h.unlocked) > 0n && !h.trading_frozen && <ListForm h={h} onDone={onChange} />}
    </div>
  )
}

function Dashboard({ me, reload }: { me: Me; reload: () => void }) {
  const [wd, setWd] = useState('')
  const [wdMsg, setWdMsg] = useState<{ tone: 'error' | 'success'; text: string } | null>(null)
  async function withdraw(e: React.FormEvent) {
    e.preventDefault(); setWdMsg(null)
    const p = toPaise(wd)
    if (!p || p === '0') { setWdMsg({ tone: 'error', text: 'Enter an amount in rupees.' }); return }
    const r = await call('/withdrawals', { who: 'investor', body: { amount_minor: p } })
    if (r.ok) { setWd(''); setWdMsg({ tone: 'success', text: `${inr(p)} is on its way to your registered bank account.` }); reload() }
    else setWdMsg({ tone: 'error', text: r.error! })
  }
  return (
    <div className="grid gap-6">
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6 border border-[var(--ink)]/15 bg-[var(--cream)] p-6">
        <Stat label="Available cash" value={inr(me.cash.available)} />
        <Stat label="Held for subscriptions" value={inr(me.cash.held)} />
        {me.cashByCcy && (BigInt(me.cashByCcy.USD.available) > 0n || BigInt(me.cashByCcy.USD.held) > 0n) && (
          <Stat label="USD cash (IFSC)" value={usd(me.cashByCcy.USD.available)} sub={`${usd(me.cashByCcy.USD.held)} held for orders`} />
        )}
        <Stat label="Holdings" value={me.holdings.length} sub={`${units(me.holdings.reduce((s, h) => s + Number(h.balance), 0))} units`} />
        <Stat label="Custodial wallet" value={<span className="font-mono text-base">{shortAddr(me.wallet?.address)}</span>}
          sub={me.wallet?.onchain_registered ? 'Registered on-chain' : 'Not registered yet'} />
      </div>

      <Section title="Add funds">
        <div className="grid md:grid-cols-2 gap-6 text-sm">
          <div className="grid gap-1.5">
            <p className="text-[var(--ink)]/70">Transfer from your {me.investor.fema_status === 'resident' ? 'savings account' : 'NRE or NRO account'} to your personal escrow account:</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 font-mono text-xs bg-[var(--cream-2)] p-3">
              <dt className="text-[var(--ink)]/50">Beneficiary</dt><dd>Propstock Investor Escrow</dd>
              <dt className="text-[var(--ink)]/50">Account</dt><dd>PSTK{me.investor.id.replace(/-/g, '').slice(0, 12).toUpperCase()}</dd>
              <dt className="text-[var(--ink)]/50">IFSC</dt><dd>SANDBOX0001</dd>
            </dl>
          </div>
          <Notice>Pilot: there is no real bank yet. Ops records your transfer from the ops console, which is what the bank's notification will do in production.</Notice>
        </div>
      </Section>

      <Section title="Holdings">
        {me.holdings.length === 0
          ? <p className="text-sm text-[var(--ink)]/60">No holdings yet. <Link to="/invest" className="underline text-[var(--terra)]">Browse open offerings</Link>.</p>
          : <div className="grid gap-4">{me.holdings.map((h) => <HoldingCard key={h.class_id} h={h} onChange={reload} />)}</div>}
      </Section>

      <div className="grid lg:grid-cols-2 gap-6">
        <Section title="Subscriptions">
          <Table head={['Offering', 'Requested', 'Allotted', 'Amount', 'Status']} empty="No subscriptions yet.">
            {me.subscriptions.map((s) => (
              <tr key={s.id}><Td>{s.symbol}</Td><Td>{units(s.units_requested)}</Td><Td>{units(s.units_allocated)}</Td><Td>{inr(s.amount_minor)}</Td><Td><Pill status={s.status} /></Td></tr>
            ))}
          </Table>
        </Section>
        <Section title="Distributions received">
          <Table head={['Period', 'Units', 'Gross', 'TDS', 'Net']} empty="No distributions yet.">
            {me.distributions.map((d) => (
              <tr key={d.id}><Td>{d.symbol} {d.period_label}</Td><Td>{units(d.units)}</Td><Td>{inr(d.gross_minor, true)}</Td>
                <Td>{inr(d.tds_minor, true)} <span className="text-[var(--ink)]/50">({d.tds_rate_bps / 100}%)</span></Td><Td className="font-semibold">{inr(d.net_minor, true)}</Td></tr>
            ))}
          </Table>
        </Section>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <Section title="Bank movements">
          <Table head={['When', 'Direction', 'Amount', 'Via', 'Reference']} empty="No transfers yet.">
            {me.movements.map((m) => (
              <tr key={m.bank_ref}><Td>{dateTime(m.created_at)}</Td><Td>{m.direction === 'in' ? 'Deposit' : 'Withdrawal'}</Td><Td>{inr(m.amount)}</Td>
                <Td className="uppercase">{m.funding_source}</Td><Td className="font-mono text-xs">{m.bank_ref.slice(0, 16)}</Td></tr>
            ))}
          </Table>
        </Section>
        <Section title="Withdraw">
          <form onSubmit={withdraw} className="grid gap-3">
            <div><label htmlFor="wd" className={labelCls}>Amount (₹)</label>
              <input id="wd" inputMode="decimal" className={inputCls} value={wd} onChange={(e) => setWd(e.target.value)} /></div>
            {wdMsg && <Notice tone={wdMsg.tone}>{wdMsg.text}</Notice>}
            <div><button className={btnGhost}>Withdraw to my bank</button></div>
          </form>
        </Section>
      </div>
    </div>
  )
}

export default function Account() {
  const [signedIn, setSignedIn] = useState(hasSession('investor'))
  const [me, setMe] = useState<Me | null>(null)
  const [err, setErr] = useState('')

  async function load() {
    if (!hasSession('investor')) { setSignedIn(false); return }
    const r = await call<Me>('/me', { who: 'investor' })
    if (r.ok) { setMe(r.data!); setErr('') } else { setErr(r.error!); if (!hasSession('investor')) setSignedIn(false) }
  }
  useEffect(() => { if (signedIn) load() }, [signedIn]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!signedIn) return <main><InvestNav /><AuthPanel onDone={() => setSignedIn(true)} /></main>

  return (
    <main>
      <InvestNav />
      <div className="max-w-7xl mx-auto px-6 py-10 grid gap-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Eyebrow>My account</Eyebrow>
            <h1 className="font-display text-3xl">{me ? `Hello, ${me.investor.full_name.split(' ')[0]}` : 'Loading…'}</h1>
            {me && <p className="text-sm text-[var(--ink)]/60 mt-1">{me.investor.fema_status.toUpperCase()} · {me.investor.residency} · KYC <Pill status={me.investor.kyc_status} />
              {me.investor.kyc_expires_at && me.investor.kyc_status === 'approved' && <> · valid until {date(me.investor.kyc_expires_at)}</>}</p>}
          </div>
          <button className={btnGhost} onClick={() => { signOut('investor'); setSignedIn(false); setMe(null) }}>Sign out</button>
        </div>
        {err && <Notice tone="error">{err}</Notice>}
        {me && me.investor.kyc_status !== 'approved' && <KycPanel me={me} onDone={load} />}
        {me && me.investor.kyc_status === 'approved' && <Dashboard me={me} reload={load} />}
      </div>
    </main>
  )
}
