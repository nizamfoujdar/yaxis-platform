import { useEffect, useState } from 'react'
import { call, login, hasSession, signOut, inr, usd, money, toPaise, units, shortAddr, dateTime, newKey, DOC_LABELS } from '../lib/propstock'
import { btnGhost, btnPrimary, Eyebrow, inputCls, labelCls, Notice, Pill, Section, Stat, Table, Td } from '../components/propstock/ui'

// Ops console for the Propstock pilot: KYC, deposits, asset gates, token deployment,
// offerings, distributions, Rail B auctions, reconciliation and the evidence log.

type Msg = { tone: 'error' | 'success'; text: string } | null
type Any = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

const TABS = ['Overview', 'KYC', 'Investors', 'Assets', 'Offerings', 'Auctions', 'Distributions', 'Evidence'] as const
type Tab = typeof TABS[number]

function useAction(reload: () => void) {
  const [msg, setMsg] = useState<Msg>(null)
  const [busy, setBusy] = useState('')
  async function run(id: string, path: string, body: unknown = {}, success = 'Done', idempotencyKey?: string) {
    setMsg(null); setBusy(id)
    const r = await call(path, { who: 'ops', body, idempotencyKey })
    setBusy('')
    setMsg(r.ok ? { tone: 'success', text: success } : { tone: 'error', text: r.error! })
    reload()
    return r.ok
  }
  return { msg, setMsg, busy, run }
}

function LoginPanel({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const r = await login('ops', email, password)
    if (r.ok) onDone(); else setErr(r.error!)
  }
  return (
    <main className="min-h-[70vh] flex items-center justify-center px-6 py-16">
      <form onSubmit={submit} className="w-full max-w-sm border border-[var(--ink)] p-8 bg-[var(--cream)] grid gap-4">
        <div><Eyebrow>Propstock operations</Eyebrow><h1 className="font-display text-3xl">Ops sign-in</h1></div>
        <div><label htmlFor="ops-email" className={labelCls}>Email</label><input id="ops-email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" /></div>
        <div><label htmlFor="ops-pw" className={labelCls}>Password</label><input id="ops-pw" type="password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></div>
        {err && <Notice tone="error">{err}</Notice>}
        <button className={btnPrimary}>Sign in</button>
      </form>
    </main>
  )
}

function Overview({ data, reload }: { data: Any | null; reload: () => void }) {
  const { msg, busy, run } = useAction(reload)
  if (!data) return <p className="text-sm text-[var(--ink)]/50">Loading…</p>
  return (
    <div className="grid gap-6">
      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-6 border border-[var(--ink)]/15 bg-[var(--cream)] p-6">
        <Stat label="Escrow balance" value={inr(data.counts.escrow)} sub={`IFSC: ${usd(data.counts.escrow_usd)}`} />
        <Stat label="TDS payable" value={inr(data.counts.tds_payable)} />
        <Stat label="Trading fees" value={inr(data.counts.fees)} sub={`IFSC: ${usd(data.counts.fees_usd)}`} />
        <Stat label="Investors" value={data.counts.investors} sub={`${data.counts.kyc_pending} KYC pending`} />
        <Stat label="Chain" value={data.chain ? 'Connected' : 'Not configured'} />
      </div>
      <div className="grid lg:grid-cols-3 gap-6">
        <Section title="Ledger">
          <p className="text-sm mb-2"><Pill status={data.ledger.balanced ? 'ok' : 'break'} label={data.ledger.balanced ? 'Balanced' : 'Out of balance'} /></p>
          <p className="text-sm text-[var(--ink)]/70 tabular-nums">{data.ledger.postings} postings · assets {inr(data.ledger.assets)} = liabilities and revenue {inr(data.ledger.liabilitiesAndRevenue)}</p>
        </Section>
        <Section title="Evidence chain">
          <p className="text-sm mb-2"><Pill status={data.evidence.ok ? 'ok' : 'break'} label={data.evidence.ok ? 'Intact' : `Broken at #${data.evidence.brokenAt}`} /></p>
          <p className="text-sm text-[var(--ink)]/70">{data.evidence.checked} records verified. {data.anchors[0] ? `Last anchored ${dateTime(data.anchors[0].anchored_at)}.` : 'Not anchored yet.'}</p>
          <button className={`${btnGhost} mt-3`} disabled={busy === 'anchor'} onClick={() => run('anchor', '/ops/anchor', {}, 'Evidence anchored on-chain')}>Anchor on-chain</button>
        </Section>
        <Section title="Reconciliation">
          <div className="grid gap-2 text-sm">
            {data.recon.length === 0 && <p className="text-[var(--ink)]/60">No runs yet.</p>}
            {data.recon.map((r: Any) => (
              <div key={r.class_id} className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs">{r.symbol}</span><Pill status={r.ok ? 'ok' : 'break'} />
                {r.trading_frozen && <Pill status="frozen" label="Trading frozen" />}
                <span className="text-xs text-[var(--ink)]/55">{dateTime(r.run_at)}</span>
                {r.trading_frozen && <button className={btnGhost} disabled={busy === r.class_id} onClick={() => run(r.class_id, `/ops/classes/${r.class_id}/unfreeze`, { note: 'Investigated' }, 'Trading resumed')}>Resume trading</button>}
              </div>
            ))}
          </div>
          <button className={`${btnGhost} mt-3`} disabled={busy === 'sync'} onClick={() => run('sync', '/ops/sync', {}, 'Indexed and reconciled with the chain')}>Index and reconcile now</button>
        </Section>
      </div>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <Section title="Recent compliance decisions">
        <Table head={['When', 'Action', 'Subject', 'Decision', 'Reasons', 'Pack']}>
          {data.decisions.map((d: Any, i: number) => (
            <tr key={i}><Td>{dateTime(d.created_at)}</Td><Td>{d.action}</Td><Td className="font-mono text-xs">{d.subject.slice(0, 22)}</Td>
              <Td><Pill status={d.decision} /></Td><Td className="text-xs">{(d.reasons || []).map((r: Any) => r.msg).join('; ') || '—'}</Td><Td className="text-xs">{d.pack_version}</Td></tr>
          ))}
        </Table>
      </Section>
    </div>
  )
}

function Kyc({ reload }: { reload: () => void }) {
  const [cases, setCases] = useState<Any[]>([])
  const load = async () => { const r = await call<{ cases: Any[] }>('/ops/kyc', { who: 'ops' }); if (r.ok) setCases(r.data!.cases) }
  const { msg, busy, run } = useAction(() => { load(); reload() })
  useEffect(() => { load() }, [])
  return (
    <Section title="KYC queue">
      {msg && <div className="mb-4"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      <Table head={['Submitted', 'Investor', 'Residency', 'Documents (SHA-256)', 'Status', '']} empty="No KYC cases.">
        {cases.map((c) => (
          <tr key={c.id}>
            <Td>{dateTime(c.created_at)}</Td><Td><div>{c.full_name}</div><div className="text-xs text-[var(--ink)]/55">{c.email}</div></Td>
            <Td>{c.residency} · {c.fema_status}</Td>
            <Td className="text-xs">{c.documents.map((d: Any) => <div key={d.type}>{DOC_LABELS[d.type] || d.type} <span className="font-mono text-[var(--ink)]/50">{d.sha256.slice(0, 10)}…</span></div>)}</Td>
            <Td><Pill status={c.status} /></Td>
            <Td className="whitespace-nowrap">{c.status === 'submitted' && <div className="flex gap-2">
              <button className={btnPrimary} disabled={busy === c.id} onClick={() => run(c.id, `/ops/kyc/${c.id}/decision`, { approve: true }, `${c.full_name} approved; wallet registered on-chain`)}>Approve</button>
              <button className={btnGhost} disabled={busy === c.id} onClick={() => run(c.id, `/ops/kyc/${c.id}/decision`, { approve: false, note: 'Documents unclear' }, 'Rejected')}>Reject</button>
            </div>}</Td>
          </tr>
        ))}
      </Table>
    </Section>
  )
}

function Investors() {
  const [rows, setRows] = useState<Any[]>([])
  const [form, setForm] = useState({ investor_id: '', amount: '', ccy: 'INR', funding_source: 'resident', bank_ref: '' })
  const load = async () => { const r = await call<{ investors: Any[] }>('/ops/investors', { who: 'ops' }); if (r.ok) setRows(r.data!.investors) }
  const { msg, setMsg, busy, run } = useAction(load)
  useEffect(() => { load() }, [])
  const pick = (inv: Any, ccy = 'INR') => setForm({ investor_id: inv.id, amount: '', ccy,
    funding_source: ccy === 'USD' ? 'foreign_remit' : inv.fema_status === 'resident' ? 'resident' : 'nre',
    bank_ref: `${ccy === 'USD' ? 'SWIFT' : 'UTR'}${Date.now().toString().slice(-9)}` })
  async function deposit(e: React.FormEvent) {
    e.preventDefault()
    const p = toPaise(form.amount)
    if (!form.investor_id || !p || p === '0') { setMsg({ tone: 'error', text: 'Choose an investor and enter an amount.' }); return }
    if (await run('deposit', '/ops/deposits', { investor_id: form.investor_id, amount_minor: p, ccy: form.ccy, funding_source: form.funding_source, bank_ref: form.bank_ref }, `Deposit of ${money(p, form.ccy)} recorded`)) {
      setForm({ ...form, amount: '', bank_ref: `${form.ccy === 'USD' ? 'SWIFT' : 'UTR'}${Date.now().toString().slice(-9)}` })
    }
  }
  const selected = rows.find((r) => r.id === form.investor_id)
  return (
    <div className="grid lg:grid-cols-[1.6fr_1fr] gap-6">
      <Section title="Investors">
        <Table head={['Investor', 'Status', 'KYC', 'Wallet', 'Cash', '']} empty="No investors yet.">
          {rows.map((r) => (
            <tr key={r.id}><Td><div>{r.full_name}</div><div className="text-xs text-[var(--ink)]/55">{r.email}</div></Td>
              <Td>{r.residency} · {r.fema_status} · {r.category}</Td><Td><Pill status={r.kyc_status} /></Td><Td className="font-mono text-xs">{shortAddr(r.wallet)}</Td>
              <Td><div>{inr(r.cash_available)}</div>{r.cash_available_usd !== '0' && <div className="text-xs">{usd(r.cash_available_usd)}</div>}</Td>
              <Td className="whitespace-nowrap"><button className={btnGhost} onClick={() => pick(r)}>₹</button> {r.fema_status !== 'resident' && <button className={btnGhost} onClick={() => pick(r, 'USD')}>$</button>}</Td></tr>
          ))}
        </Table>
      </Section>
      <Section title="Record a bank deposit">
        <form onSubmit={deposit} className="grid gap-3">
          <Notice>Sandbox stand-in for the escrow bank's virtual-account notification.</Notice>
          <p className="text-sm">{selected ? <>For <strong>{selected.full_name}</strong></> : 'Choose an investor from the list.'}</p>
          <div><label htmlFor="dep-amt" className={labelCls}>Amount ({form.ccy === 'USD' ? 'US$, IFSC Banking Unit' : '₹'})</label><input id="dep-amt" inputMode="decimal" className={inputCls} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></div>
          <div><label htmlFor="dep-src" className={labelCls}>Received from</label>
            <select id="dep-src" className={inputCls} value={form.funding_source} onChange={(e) => setForm({ ...form, funding_source: e.target.value })}>
              {form.ccy === 'USD'
                ? <><option value="foreign_remit">Foreign inward remittance (SWIFT)</option><option value="nre">NRE account</option></>
                : <><option value="resident">Resident savings account</option><option value="nre">NRE account</option><option value="nro">NRO account</option></>}
            </select></div>
          <div><label htmlFor="dep-ref" className={labelCls}>Bank reference (UTR)</label><input id="dep-ref" className={inputCls} value={form.bank_ref} onChange={(e) => setForm({ ...form, bank_ref: e.target.value })} /></div>
          {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
          <button className={btnPrimary} disabled={busy === 'deposit'}>Record deposit</button>
        </form>
      </Section>
    </div>
  )
}

function AssetCard({ a, gates, reload }: { a: Any; gates: Any[]; reload: () => void }) {
  const { msg, setMsg, busy, run } = useAction(reload)
  const cls = a.classes[0]
  const nextGate = a.gate_level + 1
  const railB = a.rail === 'B_IFSC'
  const [cf, setCf] = useState({ symbol: '', name: `${a.name} Class A`, total_units: '1000', price: railB ? '1000' : '25000', max_units_per_holder: '400', lockup_days: railB ? '0' : '365', offer_document: '' })
  const [of, setOf] = useState({ units_offered: '', min_units: '4', max_units_per_investor: '400', allocation_rule: 'pro_rata' })
  const openDd = a.dd.filter((d: Any) => d.status === 'open')

  async function createClass(e: React.FormEvent) {
    e.preventDefault()
    const p = toPaise(cf.price)
    if (!p) { setMsg({ tone: 'error', text: `Enter a unit price in ${railB ? 'US dollars' : 'rupees'}.` }); return }
    await run('class', `/ops/assets/${a.id}/classes`, { ...cf, unit_price_minor: p }, 'Security class designed')
  }

  return (
    <div className="border border-[var(--ink)]/15 bg-[var(--cream)] p-5 grid gap-5">
      <div className="flex flex-wrap justify-between gap-3">
        <div><div className="text-[10px] tracking-[0.2em] uppercase text-[var(--terra)]">{a.rail === 'B_IFSC' ? 'Rail B · GIFT IFSC' : 'Rail C'} · {a.asset_stage.replace(/_/g, ' ')}</div>
          <h3 className="font-display text-xl">{a.name}</h3><p className="text-xs text-[var(--ink)]/55">{a.spv_name}{a.dataroom_root ? ` · data room root ${a.dataroom_root.slice(0, 12)}…` : ''}</p></div>
        <div className="flex gap-1 items-start">
          {gates.slice(0, 6).map((g) => (
            <span key={g.gate} title={`Gate ${g.gate}: ${g.name}`}
              className={`w-7 h-7 grid place-items-center text-xs font-semibold ${a.gate_level >= g.gate ? 'bg-[var(--ink)] text-[var(--gold-bright)]' : 'border border-[var(--ink)]/25 text-[var(--ink)]/40'}`}>{g.gate}</span>
          ))}
        </div>
      </div>

      {nextGate <= 4 && (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span>Next: <strong>Gate {nextGate} · {gates[nextGate]?.name}</strong> <span className="text-[var(--ink)]/55">({gates[nextGate]?.approver})</span></span>
          <button className={btnPrimary} disabled={busy === 'gate'} onClick={() => run('gate', `/ops/assets/${a.id}/gates`, { gate: nextGate, note: 'Approved in ops console' }, `Gate ${nextGate} approved`)}>Approve gate {nextGate}</button>
        </div>
      )}

      {a.gate_level >= 0 && a.gate_level < 1 && (
        <div>
          <div className="flex items-center justify-between mb-2"><h4 className="font-semibold text-sm">Due diligence ({a.dd.length - openDd.length}/{a.dd.length} done)</h4>
            {openDd.length > 0 && <button className={btnGhost} onClick={async () => { for (const d of openDd) await call(`/ops/dd/${d.id}`, { who: 'ops', method: 'PATCH', body: { status: 'done', evidence: `Reviewed ${d.item}` } }); reload() }}>Mark all reviewed</button>}</div>
          <div className="grid sm:grid-cols-2 gap-1 text-sm">
            {a.dd.map((d: Any) => (
              <label key={d.id} className="flex items-center gap-2">
                <input type="checkbox" checked={d.status !== 'open'} onChange={(e) => run(d.id, `/ops/dd/${d.id}`, { status: e.target.checked ? 'done' : 'open', evidence: `Reviewed ${d.item}` }, 'Checklist updated').catch(() => {})} />
                <span className="text-[var(--ink)]/55 text-xs w-24 shrink-0">{d.workstream}</span><span>{d.item}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {!cls && a.gate_level >= 2 && (
        <form onSubmit={createClass} className="grid sm:grid-cols-3 gap-3">
          <h4 className="sm:col-span-3 font-semibold text-sm">Token design (security class)</h4>
          <div><label className={labelCls} htmlFor={`sym-${a.id}`}>Symbol</label><input id={`sym-${a.id}`} className={inputCls} placeholder="YAX-WFD-A" value={cf.symbol} onChange={(e) => setCf({ ...cf, symbol: e.target.value.toUpperCase() })} /></div>
          <div className="sm:col-span-2"><label className={labelCls} htmlFor={`nm-${a.id}`}>Name</label><input id={`nm-${a.id}`} className={inputCls} value={cf.name} onChange={(e) => setCf({ ...cf, name: e.target.value })} /></div>
          <div><label className={labelCls} htmlFor={`tu-${a.id}`}>Total units</label><input id={`tu-${a.id}`} className={inputCls} value={cf.total_units} onChange={(e) => setCf({ ...cf, total_units: e.target.value })} /></div>
          <div><label className={labelCls} htmlFor={`pr-${a.id}`}>Unit price ({railB ? 'US$' : '₹'})</label><input id={`pr-${a.id}`} className={inputCls} value={cf.price} onChange={(e) => setCf({ ...cf, price: e.target.value })} /></div>
          <div><label className={labelCls} htmlFor={`mx-${a.id}`}>Max units per holder</label><input id={`mx-${a.id}`} className={inputCls} value={cf.max_units_per_holder} onChange={(e) => setCf({ ...cf, max_units_per_holder: e.target.value })} /></div>
          <div><label className={labelCls} htmlFor={`lk-${a.id}`}>Lock-up (days)</label><input id={`lk-${a.id}`} className={inputCls} value={cf.lockup_days} onChange={(e) => setCf({ ...cf, lockup_days: e.target.value })} /></div>
          <div className="sm:col-span-2"><label className={labelCls} htmlFor={`doc-${a.id}`}>Offer document text (hashed on-chain)</label><textarea id={`doc-${a.id}`} rows={2} className={inputCls} value={cf.offer_document} onChange={(e) => setCf({ ...cf, offer_document: e.target.value })} /></div>
          <div className="sm:col-span-3"><button className={btnPrimary} disabled={busy === 'class'}>Save design</button></div>
        </form>
      )}

      {cls && (
        <div className="grid gap-3 text-sm">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-[var(--gold)]">{cls.symbol}</span><Pill status={cls.status} />
            {cls.trading_frozen && <Pill status="frozen" label="Trading frozen" />}
            <span className="tabular-nums">{units(cls.total_units)} units × {money(cls.unit_price_minor, cls.ccy)}</span>
            {cls.trading_mode === 'auction' && <span className="text-xs">trades in the auction · NAV {money(cls.nav_minor, cls.ccy)}</span>}
            {cls.token_address && <span className="font-mono text-xs">token {shortAddr(cls.token_address)}</span>}
            {cls.status === 'draft' && a.gate_level >= 3 && (
              <button className={btnPrimary} disabled={busy === 'deploy'} onClick={() => run('deploy', `/ops/classes/${cls.id}/deploy`, {}, 'Token, compliance and modules deployed')}>{busy === 'deploy' ? 'Deploying…' : 'Deploy contracts'}</button>
            )}
          </div>
          {cls.status === 'deployed' && a.gate_level >= 4 && (
            <form onSubmit={(e) => { e.preventDefault(); run('offering', `/ops/classes/${cls.id}/offerings`, of, 'Offering drafted; open it from the Offerings tab') }} className="grid sm:grid-cols-5 gap-3 items-end">
              <div><label className={labelCls} htmlFor={`uo-${a.id}`}>Units to offer</label><input id={`uo-${a.id}`} className={inputCls} value={of.units_offered} onChange={(e) => setOf({ ...of, units_offered: e.target.value })} /></div>
              <div><label className={labelCls} htmlFor={`mu-${a.id}`}>Min units</label><input id={`mu-${a.id}`} className={inputCls} value={of.min_units} onChange={(e) => setOf({ ...of, min_units: e.target.value })} /></div>
              <div><label className={labelCls} htmlFor={`mi-${a.id}`}>Max per investor</label><input id={`mi-${a.id}`} className={inputCls} value={of.max_units_per_investor} onChange={(e) => setOf({ ...of, max_units_per_investor: e.target.value })} /></div>
              <div><label className={labelCls} htmlFor={`ar-${a.id}`}>Allocation</label><select id={`ar-${a.id}`} className={inputCls} value={of.allocation_rule} onChange={(e) => setOf({ ...of, allocation_rule: e.target.value })}><option value="pro_rata">Pro-rata</option><option value="fcfs">First come</option></select></div>
              <button className={btnGhost} disabled={busy === 'offering'}>Draft offering</button>
            </form>
          )}
        </div>
      )}
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
    </div>
  )
}

function Assets() {
  const [data, setData] = useState<{ assets: Any[]; gates: Any[] } | null>(null)
  const [projects, setProjects] = useState<Any[]>([])
  const [f, setF] = useState({ project_id: '', name: '', city: 'Bengaluru', spv_name: '', asset_stage: 'completed_leased', rail: 'C_PRIVATE' })
  const load = async () => { const r = await call<{ assets: Any[]; gates: Any[] }>('/ops/assets', { who: 'ops' }); if (r.ok) setData(r.data!) }
  const { msg, busy, run } = useAction(load)
  useEffect(() => { load(); call<{ projects: Any[] }>('/ops/projects', { who: 'ops' }).then((r) => r.ok && setProjects(r.data!.projects)) }, [])
  return (
    <div className="grid gap-6">
      <Section title="New asset">
        <form onSubmit={(e) => { e.preventDefault(); run('asset', '/ops/assets', f, 'Asset created with due-diligence checklist') }} className="grid sm:grid-cols-6 gap-3 items-end">
          <div><label className={labelCls} htmlFor="na-r">Rail</label><select id="na-r" className={inputCls} value={f.rail} onChange={(e) => setF({ ...f, rail: e.target.value })}>
            <option value="C_PRIVATE">C · Private SPV (INR)</option><option value="B_IFSC">B · GIFT IFSC (USD auctions)</option></select></div>
          <div><label className={labelCls} htmlFor="na-p">From project</label><select id="na-p" className={inputCls} value={f.project_id}
            onChange={(e) => { const p = projects.find((x) => x.id === e.target.value); setF({ ...f, project_id: e.target.value, name: p ? p.name : f.name, city: p?.city || f.city }) }}>
            <option value="">None</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
          <div><label className={labelCls} htmlFor="na-n">Asset name</label><input id="na-n" className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
          <div><label className={labelCls} htmlFor="na-s">SPV name</label><input id="na-s" className={inputCls} value={f.spv_name} onChange={(e) => setF({ ...f, spv_name: e.target.value })} /></div>
          <div><label className={labelCls} htmlFor="na-st">Stage</label><select id="na-st" className={inputCls} value={f.asset_stage} onChange={(e) => setF({ ...f, asset_stage: e.target.value })}>
            <option value="completed_leased">Completed, leased</option><option value="completed_vacant">Completed, vacant</option><option value="under_construction">Under construction</option></select></div>
          <button className={btnPrimary} disabled={busy === 'asset'}>Create asset</button>
        </form>
        {msg && <div className="mt-3"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      </Section>
      {data?.assets.map((a) => <AssetCard key={a.id} a={a} gates={data.gates} reload={load} />)}
    </div>
  )
}

function Offerings() {
  const [rows, setRows] = useState<Any[]>([])
  const load = async () => { const r = await call<{ offerings: Any[] }>('/ops/offerings', { who: 'ops' }); if (r.ok) setRows(r.data!.offerings) }
  const { msg, busy, run } = useAction(load)
  useEffect(() => { load() }, [])
  return (
    <Section title="Offerings">
      {msg && <div className="mb-4"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      <Table head={['Offering', 'Units offered', 'Requested', 'Subscribers', 'Price', 'Rule', 'Status', '']} empty="No offerings yet.">
        {rows.map((o) => (
          <tr key={o.id}>
            <Td><div className="font-mono text-xs text-[var(--gold)]">{o.symbol}</div><div>{o.asset_name}</div></Td>
            <Td>{units(o.units_offered)}</Td><Td>{units(o.units_requested)}</Td><Td>{o.subscribers}</Td><Td>{money(o.unit_price_minor, o.ccy)}</Td>
            <Td>{o.allocation_rule === 'pro_rata' ? 'Pro-rata' : 'First come'}</Td><Td><Pill status={o.status} /></Td>
            <Td className="whitespace-nowrap">
              {o.status === 'draft' && <button className={btnPrimary} disabled={busy === o.id} onClick={() => run(o.id, `/ops/offerings/${o.id}/open`, {}, 'Offering opened')}>Open</button>}
              {(o.status === 'open' || o.status === 'closed') && <button className={btnPrimary} disabled={busy === o.id}
                onClick={() => run(o.id, `/ops/offerings/${o.id}/close`, {}, 'Closed: allocated, minted on-chain and lots recorded')}>
                {busy === o.id ? 'Minting…' : o.status === 'closed' ? 'Resume minting' : 'Close and allot'}</button>}
            </Td>
          </tr>
        ))}
      </Table>
    </Section>
  )
}

function Distributions() {
  const [rows, setRows] = useState<Any[]>([])
  const [classes, setClasses] = useState<Any[]>([])
  const [f, setF] = useState({ class_id: '', period_label: '', gross: '' })
  const load = async () => {
    const [d, a] = await Promise.all([call<{ distributions: Any[] }>('/ops/distributions', { who: 'ops' }), call<{ assets: Any[] }>('/ops/assets', { who: 'ops' })])
    if (d.ok) setRows(d.data!.distributions)
    if (a.ok) setClasses(a.data!.assets.flatMap((x: Any) => x.classes).filter((c: Any) => c.status === 'deployed'))
  }
  const { msg, setMsg, busy, run } = useAction(load)
  useEffect(() => { load() }, [])
  async function create(e: React.FormEvent) {
    e.preventDefault()
    const p = toPaise(f.gross)
    if (!f.class_id || !p || !f.period_label) { setMsg({ tone: 'error', text: 'Choose a class, a period and an amount.' }); return }
    await run('create', `/ops/classes/${f.class_id}/distributions`, { period_label: f.period_label, gross_minor: p, bank_ref: `RENT-${newKey().slice(0, 8)}` }, 'Rent received into the distribution pool')
  }
  return (
    <div className="grid gap-6">
      <Section title="Record rent received from the SPV">
        <form onSubmit={create} className="grid sm:grid-cols-4 gap-3 items-end">
          <div><label className={labelCls} htmlFor="d-c">Class</label><select id="d-c" className={inputCls} value={f.class_id} onChange={(e) => setF({ ...f, class_id: e.target.value })}>
            <option value="">Choose…</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.symbol}</option>)}</select></div>
          <div><label className={labelCls} htmlFor="d-p">Period</label><input id="d-p" className={inputCls} placeholder="2026-Q3" value={f.period_label} onChange={(e) => setF({ ...f, period_label: e.target.value })} /></div>
          <div><label className={labelCls} htmlFor="d-g">Distributable amount (₹)</label><input id="d-g" inputMode="decimal" className={inputCls} value={f.gross} onChange={(e) => setF({ ...f, gross: e.target.value })} /></div>
          <button className={btnPrimary} disabled={busy === 'create'}>Record</button>
        </form>
      </Section>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <Section title="Distributions">
        <Table head={['Class', 'Period', 'Gross', 'TDS withheld', 'Holders', 'Record block', 'Status', '']} empty="No distributions yet.">
          {rows.map((d) => (
            <tr key={d.id}><Td className="font-mono text-xs">{d.symbol}</Td><Td>{d.period_label}</Td><Td>{inr(d.gross_minor)}</Td><Td>{inr(d.tds_minor, true)}</Td>
              <Td>{d.holders}</Td><Td>{d.record_block ?? '—'}</Td><Td><Pill status={d.status} /></Td>
              <Td>{d.status === 'draft' && <button className={btnPrimary} disabled={busy === d.id} onClick={() => run(d.id, `/ops/distributions/${d.id}/pay`, {}, 'Paid: snapshot taken, TDS withheld, investors credited')}>Snapshot and pay</button>}</Td></tr>
          ))}
        </Table>
      </Section>
    </div>
  )
}

function AuctionClassCard({ c, auctions, reload }: { c: Any; auctions: Any[]; reload: () => void }) {
  const { msg, setMsg, busy, run } = useAction(reload)
  const [nav, setNav] = useState('')
  const [replay, setReplay] = useState<Any | null>(null)
  const mine = auctions.filter((a) => a.class_id === c.id)
  const active = mine.find((a) => ['open', 'uncrossed'].includes(a.status))
  async function check() {
    const r = await call<Any>(`/ops/classes/${c.id}/replay`, { who: 'ops' })
    if (r.ok) setReplay(r.data!); else setMsg({ tone: 'error', text: r.error! })
  }
  async function saveNav(e: React.FormEvent) {
    e.preventDefault()
    const p = toPaise(nav)
    if (!p) { setMsg({ tone: 'error', text: 'Enter the NAV per unit in US dollars.' }); return }
    if (await run('nav', `/ops/classes/${c.id}/nav`, { nav_minor: p, note: 'Valuation update' }, `NAV set to ${money(p, c.ccy)}`)) setNav('')
  }
  return (
    <div className="border border-[var(--ink)]/15 bg-[var(--cream)] p-5 grid gap-4">
      <div className="flex flex-wrap justify-between gap-3">
        <div><div className="font-mono text-xs text-[var(--gold)]">{c.symbol}</div><h3 className="font-display text-xl">{c.asset_name}</h3>
          <p className="text-xs text-[var(--ink)]/55">NAV {money(c.nav_minor, c.ccy)} · last clearing {c.last_price ? money(c.last_price, c.ccy) : '—'}</p></div>
        <div className="flex flex-wrap gap-2 items-start">
          {c.trading_frozen && <Pill status="frozen" label="Trading frozen" />}
          {!active && <button className={btnPrimary} disabled={busy === 'open'} onClick={() => run('open', `/ops/classes/${c.id}/auctions`, {}, 'Auction opened for orders')}>Open auction</button>}
          {active?.status === 'open' && <>
            <button className={btnPrimary} disabled={busy === 'uncross'} onClick={() => run('uncross', `/ops/auctions/${active.id}/uncross`, {}, 'Uncrossed and settled')}>{busy === 'uncross' ? 'Uncrossing…' : 'Close call and uncross'}</button>
            <button className={btnGhost} disabled={busy === 'cancel'} onClick={() => run('cancel', `/ops/auctions/${active.id}/cancel`, { reason: 'Cancelled by ops' }, 'Auction cancelled; holds and freezes returned')}>Cancel auction</button>
          </>}
          {active?.status === 'uncrossed' && <button className={btnPrimary} disabled={busy === 'settle'} onClick={() => run('settle', `/ops/auctions/${active.id}/settle`, {}, 'Settlement re-run')}>Resume settlement</button>}
          <button className={btnGhost} onClick={check}>Replay event log</button>
        </div>
      </div>
      <form onSubmit={saveNav} className="flex flex-wrap gap-3 items-end">
        <div><label className={labelCls} htmlFor={`nav-${c.id}`}>New NAV per unit (US$)</label><input id={`nav-${c.id}`} inputMode="decimal" className={inputCls} value={nav} onChange={(e) => setNav(e.target.value)} /></div>
        <button className={btnGhost} disabled={busy === 'nav'}>Record valuation</button>
      </form>
      {replay && <Notice tone={replay.ok ? 'success' : 'error'}>{replay.ok
        ? `Replayed ${replay.events} events: ${replay.auctions} auctions, ${replay.orders} orders and ${replay.fills} fills match the tables, and every uncross re-derives.`
        : `Replay found ${replay.mismatches.length} mismatch(es): ${replay.mismatches.slice(0, 3).map((x: Any) => `${x.where} ${x.msg}`).join('; ')}`}</Notice>}
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <Table head={['Auction', 'Opened', 'Status', 'Reference', 'Clearing', 'Volume', 'Orders', 'Fills']} empty="No auctions yet.">
        {mine.map((a) => (
          <tr key={a.id}><Td>#{a.auction_no}</Td><Td>{dateTime(a.opened_at)}</Td><Td><Pill status={a.status} /></Td>
            <Td>{money(a.reference_price_minor, a.ccy)} ±{a.band_pct}%</Td><Td>{a.clearing_price_minor ? money(a.clearing_price_minor, a.ccy) : '—'}</Td>
            <Td>{a.volume != null ? units(a.volume) : '—'}</Td><Td>{a.orders}</Td>
            <Td>{a.fills}{Number(a.busted) > 0 && <span className="ml-1"><Pill status="busted" label={`${a.busted} busted`} /></span>}</Td></tr>
        ))}
      </Table>
    </div>
  )
}

function Auctions() {
  const [data, setData] = useState<{ auctions: Any[]; classes: Any[] } | null>(null)
  const load = async () => { const r = await call<{ auctions: Any[]; classes: Any[] }>('/ops/auctions', { who: 'ops' }); if (r.ok) setData(r.data!) }
  useEffect(() => { load() }, [])
  if (!data) return <p className="text-sm text-[var(--ink)]/50">Loading…</p>
  return (
    <div className="grid gap-6">
      <Notice>Rail B call auctions. Open a call at the latest NAV, let orders collect, then close it: the engine picks one uniform price,
        settles each fill as DvP (units move on-chain, then cash moves in the ledger) and returns every unused hold and freeze.</Notice>
      {data.classes.length === 0 && <p className="text-sm text-[var(--ink)]/60">No Rail B classes are deployed. Create an asset on the GIFT IFSC rail in the Assets tab.</p>}
      {data.classes.map((c) => <AuctionClassCard key={c.id} c={c} auctions={data.auctions} reload={load} />)}
    </div>
  )
}

function Evidence() {
  const [rows, setRows] = useState<Any[]>([])
  useEffect(() => { call<{ evidence: Any[] }>('/ops/evidence', { who: 'ops' }).then((r) => r.ok && setRows(r.data!.evidence)) }, [])
  return (
    <Section title="Evidence log (hash-chained)">
      <Table head={['#', 'When', 'Actor', 'Action', 'Subject', 'Hash']} empty="No evidence yet.">
        {rows.map((e) => (
          <tr key={e.seq}><Td>{e.seq}</Td><Td>{dateTime(e.at)}</Td><Td className="text-xs">{e.actor}</Td><Td>{e.action}</Td>
            <Td className="font-mono text-xs">{e.subject.slice(0, 24)}</Td><Td className="font-mono text-xs">{e.hash.slice(0, 16)}…</Td></tr>
        ))}
      </Table>
    </Section>
  )
}

export default function PropstockOps() {
  const [signedIn, setSignedIn] = useState(hasSession('ops'))
  const [tab, setTab] = useState<Tab>('Overview')
  const [overview, setOverview] = useState<Any | null>(null)
  const [err, setErr] = useState('')
  const load = async () => {
    const r = await call<Any>('/ops/overview', { who: 'ops' })
    if (r.ok) { setOverview(r.data!); setErr('') } else { setErr(r.error!); if (!hasSession('ops')) setSignedIn(false) }
  }
  useEffect(() => { if (signedIn) load() }, [signedIn, tab]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!signedIn) return <LoginPanel onDone={() => setSignedIn(true)} />
  return (
    <main className="max-w-7xl mx-auto px-6 py-8 grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><Eyebrow>Propstock operations · Rail C pilot</Eyebrow><h1 className="font-display text-3xl">Ops console</h1></div>
        <button className={btnGhost} onClick={() => { signOut('ops'); setSignedIn(false) }}>Sign out</button>
      </div>
      <div role="tablist" className="flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden border-b border-[var(--ink)]/15">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
            className={`px-4 py-2.5 text-[11px] tracking-[0.2em] uppercase whitespace-nowrap border-b-2 -mb-px ${tab === t ? 'border-[var(--terra)] text-[var(--ink)]' : 'border-transparent text-[var(--ink)]/55 hover:text-[var(--ink)]'}`}>
            {t}{t === 'KYC' && Number(overview?.counts?.kyc_pending) > 0 ? ` (${overview?.counts?.kyc_pending})` : ''}
          </button>
        ))}
      </div>
      {err && <Notice tone="error">{err}</Notice>}
      {tab === 'Overview' && <Overview data={overview} reload={load} />}
      {tab === 'KYC' && <Kyc reload={load} />}
      {tab === 'Investors' && <Investors />}
      {tab === 'Assets' && <Assets />}
      {tab === 'Offerings' && <Offerings />}
      {tab === 'Auctions' && <Auctions />}
      {tab === 'Distributions' && <Distributions />}
      {tab === 'Evidence' && <Evidence />}
    </main>
  )
}
