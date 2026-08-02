import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  getClientToken, fetchMyUnit, fetchMyMaintenance, fileMaintenanceRequest, submitPortalDocument,
  subscribeHealthCheck, cancelHealthCheck, submitExitRequest, submitAgreementReview,
  signRequest, fetchMyContract,
  type PortalUnit, type ProgressEntry, type PortalDocument, type Tenancy, type MaintenanceRequest,
  type HealthSubscription, type HealthVisit, type ExitRequest, type ExitRequestType, type AgreementReview,
  type PortalSignatureRequest, type PortalContract,
} from '../lib/api'
import { fmt } from '../lib/constants'

const STAGE_ORDER = ['foundation', 'structure', 'mep', 'finishes']
const STAGE_LABELS: Record<string, string> = { foundation: 'Foundation', structure: 'Structure', mep: 'MEP', finishes: 'Finishes' }
const DOC_LABELS: Record<string, string> = {
  title_deed: 'Title deed', ec: 'Encumbrance Certificate', sale_agreement: 'Sale agreement',
  approval: 'Approval', poa: 'Power of Attorney', kyc: 'KYC document',
}
const KYC_STATUS_STEPS = ['submitted', 'under_review', 'approved'] as const
const STATUS_LABELS: Record<string, string> = {
  submitted: 'Submitted', under_review: 'Under review', approved: 'Approved', rejected: 'Rejected',
}

function ProgressTimeline({ progress }: { progress: ProgressEntry[] }) {
  const byStage = Object.fromEntries(progress.map((p) => [p.stage, p]))
  return (
    <div className="border border-[var(--ink)]/20 p-6">
      <h2 className="font-display text-xl mb-6">Construction progress</h2>
      <div className="space-y-5">
        {STAGE_ORDER.map((stage) => {
          const entry = byStage[stage]
          const pct = entry?.pct ?? 0
          return (
            <div key={stage}>
              <div className="flex items-center justify-between text-sm mb-1.5">
                <span className={entry ? '' : 'text-[var(--ink)]/40'}>{STAGE_LABELS[stage]}</span>
                <span className="tabular-nums text-[var(--ink)]/60">{entry ? `${pct}%` : '—'}</span>
              </div>
              <div className="h-1.5 bg-[var(--cream-2)] overflow-hidden">
                <div className="h-full bg-[var(--terra)]" style={{ width: `${pct}%` }} />
              </div>
              {entry?.note && <p className="text-[13px] text-[var(--ink)]/60 mt-1.5">{entry.note}</p>}
              {entry?.verified_by && <p className="text-[11px] text-[var(--ink)]/40 mt-0.5">Verified by {entry.verified_by} · {new Date(entry.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</p>}
              {!!entry?.media?.length && (
                <div className="grid grid-cols-3 gap-2 mt-3">
                  {entry.media.map((m, i) => m.type === 'report' ? (
                    <a key={i} href={m.url} target="_blank" rel="noreferrer"
                      className="col-span-3 flex items-center gap-2 text-[12px] text-[var(--ink)]/60 hover:text-[var(--terra)] border border-[var(--ink)]/15 px-3 py-2">
                      Site report{m.taken_at ? ` · ${new Date(m.taken_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : ''}
                    </a>
                  ) : (
                    <a key={i} href={m.url} target="_blank" rel="noreferrer" className="relative block aspect-square bg-[var(--cream-2)] overflow-hidden group">
                      <img src={m.url} alt={`${STAGE_LABELS[stage]} — ${m.type}`} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                      {m.type === 'drone' && <span className="absolute top-1 left-1 text-[9px] tracking-[0.1em] uppercase bg-[var(--ink)]/70 text-[var(--cream)] px-1.5 py-0.5">Drone</span>}
                      {m.geotag && <span className="absolute bottom-1 left-1 right-1 text-[9px] text-[var(--cream)] bg-[var(--ink)]/70 px-1.5 py-0.5 truncate">📍 {m.geotag}</span>}
                    </a>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
      {!progress.length && <p className="text-sm text-[var(--ink)]/55">No updates posted yet — your first construction update will appear here.</p>}
    </div>
  )
}

function DocumentVault({ documents }: { documents: PortalDocument[] }) {
  const vaultDocs = documents.filter((d) => d.doc_type !== 'kyc' && d.doc_type !== 'poa')
  return (
    <div className="border border-[var(--ink)]/20 p-6">
      <h2 className="font-display text-xl mb-5">Document vault</h2>
      {vaultDocs.length ? (
        <div className="divide-y divide-[var(--ink)]/10">
          {vaultDocs.map((d) => (
            <a key={d.id} href={d.file_url} target="_blank" rel="noreferrer" className="flex items-center justify-between py-3 text-sm hover:text-[var(--terra)]">
              <span>{DOC_LABELS[d.doc_type] || d.doc_type}{d.version && d.version > 1 ? <span className="text-[var(--ink)]/40"> · v{d.version}</span> : ''}</span>
              <span className={`text-[10px] tracking-[0.15em] uppercase px-2 py-1 border ${d.verified ? 'border-[var(--sage)]/60 text-[var(--sage)]' : 'border-[var(--ink)]/15 text-[var(--ink)]/40'}`}>
                {d.verified ? 'Verified' : 'Pending'}
              </span>
            </a>
          ))}
        </div>
      ) : (
        <p className="text-sm text-[var(--ink)]/55">No documents uploaded yet.</p>
      )}
    </div>
  )
}

function KycPoaTracker({ unitId, initialDocuments }: { unitId: string; initialDocuments: PortalDocument[] }) {
  const [docs, setDocs] = useState(initialDocuments.filter((d) => d.doc_type === 'kyc' || d.doc_type === 'poa'))
  const [form, setForm] = useState<{ doc_type: 'kyc' | 'poa'; file_url: string }>({ doc_type: 'kyc', file_url: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function submit() {
    if (!form.file_url.trim()) { setErr('Enter a link to your document.'); return }
    setBusy(true); setErr('')
    const res = await submitPortalDocument(unitId, form.doc_type, form.file_url.trim())
    setBusy(false)
    if (res.ok && res.document) {
      setDocs((d) => [res.document!, ...d])
      setForm({ doc_type: 'kyc', file_url: '' })
    } else {
      setErr(res.error || 'Could not submit this document.')
    }
  }

  return (
    <div className="border border-[var(--ink)]/20 p-6">
      <h2 className="font-display text-xl mb-1">KYC & Power of Attorney</h2>
      <p className="text-sm text-[var(--ink)]/55 mb-5">Submit remotely, track review status here — no chasing email replies.</p>

      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <select value={form.doc_type} onChange={(e) => setForm({ ...form, doc_type: e.target.value as 'kyc' | 'poa' })}
          className="border border-[var(--ink)]/30 bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]">
          <option value="kyc">KYC document</option>
          <option value="poa">Power of Attorney</option>
        </select>
        <input value={form.file_url} onChange={(e) => setForm({ ...form, file_url: e.target.value })}
          placeholder="Link to your document" className="flex-1 border border-[var(--ink)]/30 bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
        <button onClick={submit} disabled={busy} className="px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[11px] tracking-[0.2em] uppercase disabled:opacity-40 whitespace-nowrap">
          {busy ? 'Submitting…' : 'Submit'}
        </button>
      </div>
      {err && <p className="text-[var(--terra)] text-xs mb-4">{err}</p>}

      {docs.length ? (
        <div className="space-y-5">
          {docs.map((d) => (
            <div key={d.id}>
              <div className="flex items-center justify-between text-sm mb-2">
                <span>{DOC_LABELS[d.doc_type] || d.doc_type}</span>
                <span className={`text-[10px] tracking-[0.15em] uppercase ${d.status === 'rejected' ? 'text-[var(--terra)]' : 'text-[var(--ink)]/50'}`}>
                  {STATUS_LABELS[d.status]}
                </span>
              </div>
              {d.status === 'rejected' ? (
                <p className="text-[13px] text-[var(--terra)]">{d.reviewer_note || 'Rejected — please resubmit.'}</p>
              ) : (
                <div className="flex gap-1.5">
                  {KYC_STATUS_STEPS.map((step, i) => (
                    <div key={step} className={`h-1.5 flex-1 ${(KYC_STATUS_STEPS as readonly string[]).indexOf(d.status) >= i ? 'bg-[var(--terra)]' : 'bg-[var(--cream-2)]'}`} />
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-[var(--ink)]/55">No KYC or PoA documents submitted yet.</p>
      )}
    </div>
  )
}

function TenancyCard({ tenancy }: { tenancy: Tenancy | null }) {
  if (!tenancy) return null
  return (
    <div className="border border-[var(--ink)]/20 p-6">
      <h2 className="font-display text-xl mb-5">Tenancy & rent</h2>
      <dl className="text-sm space-y-2.5">
        <div className="flex justify-between"><dt className="text-[var(--ink)]/55">Tenant</dt><dd>{tenancy.tenant_name}</dd></div>
        {tenancy.rent_inr != null && <div className="flex justify-between"><dt className="text-[var(--ink)]/55">Monthly rent</dt><dd>₹{fmt(tenancy.rent_inr)}</dd></div>}
        {tenancy.lease_start && <div className="flex justify-between"><dt className="text-[var(--ink)]/55">Lease</dt><dd>{tenancy.lease_start} → {tenancy.lease_end || 'ongoing'}</dd></div>}
        <div className="flex justify-between"><dt className="text-[var(--ink)]/55">Status</dt><dd className="capitalize">{tenancy.status}</dd></div>
      </dl>
    </div>
  )
}

const VISIT_STATUS_LABELS: Record<string, string> = { scheduled: 'Scheduled', completed: 'Completed', cancelled: 'Cancelled' }

function HealthCheckPanel({ unitId, initialSubscription, initialVisits }: { unitId: string; initialSubscription: HealthSubscription | null; initialVisits: HealthVisit[] }) {
  const [subscription, setSubscription] = useState(initialSubscription)
  const [visits] = useState(initialVisits)
  const [busy, setBusy] = useState(false)

  async function subscribe() {
    setBusy(true)
    const res = await subscribeHealthCheck(unitId)
    setBusy(false)
    if (res.ok && res.subscription) setSubscription(res.subscription)
  }

  async function cancel() {
    setBusy(true)
    const res = await cancelHealthCheck(unitId)
    setBusy(false)
    if (res.ok) setSubscription(res.subscription || null)
  }

  return (
    <div className="border border-[var(--ink)]/20 p-6">
      <h2 className="font-display text-xl mb-1">Annual property health check</h2>
      <p className="text-sm text-[var(--ink)]/55 mb-5">A yearly physical inspection of your property, with a written report — useful when you can't check on it yourself.</p>

      {subscription?.status === 'active' ? (
        <div className="flex items-center justify-between mb-5">
          <span className="text-[10px] tracking-[0.15em] uppercase px-2 py-1 border border-[var(--sage)]/60 text-[var(--sage)]">Subscribed</span>
          <button onClick={cancel} disabled={busy} className="text-[11px] tracking-[0.15em] uppercase text-[var(--ink)]/50 hover:text-[var(--terra)] disabled:opacity-40">
            Cancel subscription
          </button>
        </div>
      ) : (
        <button onClick={subscribe} disabled={busy} className="px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[11px] tracking-[0.2em] uppercase disabled:opacity-40 mb-5">
          {busy ? 'Subscribing…' : 'Subscribe'}
        </button>
      )}

      {visits.length ? (
        <div className="divide-y divide-[var(--ink)]/10">
          {visits.map((v) => (
            <div key={v.id} className="py-3 text-sm">
              <div className="flex items-center justify-between">
                <span>{new Date(v.scheduled_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                <span className="text-[10px] tracking-[0.15em] uppercase text-[var(--ink)]/50">{VISIT_STATUS_LABELS[v.status]}</span>
              </div>
              {v.findings && <p className="text-[13px] text-[var(--ink)]/60 mt-1">{v.findings}</p>}
              {v.report_url && <a href={v.report_url} target="_blank" rel="noreferrer" className="text-[12px] text-[var(--terra)] hover:underline">View full report</a>}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-[var(--ink)]/55">No visits scheduled yet.</p>
      )}
    </div>
  )
}

const EXIT_TYPE_LABELS: Record<ExitRequestType, string> = { resale: 'Resale', repatriation: 'Repatriation' }
const EXIT_STATUS_LABELS: Record<string, string> = {
  requested: 'Requested', in_progress: 'In progress', completed: 'Completed', cancelled: 'Cancelled',
}

function ExitRequestPanel({ unitId, initialRequests }: { unitId: string; initialRequests: ExitRequest[] }) {
  const [requests, setRequests] = useState(initialRequests)
  const [form, setForm] = useState<{ request_type: ExitRequestType; detail: string; target_price_cr: string }>({ request_type: 'resale', detail: '', target_price_cr: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function submit() {
    setBusy(true); setErr('')
    const res = await submitExitRequest(unitId, {
      request_type: form.request_type,
      detail: form.detail.trim() || undefined,
      target_price_inr: form.target_price_cr ? Math.round(Number(form.target_price_cr) * 10000000) : undefined,
    })
    setBusy(false)
    if (res.ok && res.request) {
      setRequests((r) => [res.request!, ...r])
      setForm({ request_type: 'resale', detail: '', target_price_cr: '' })
    } else {
      setErr(res.error || 'Could not submit this request.')
    }
  }

  return (
    <div className="border border-[var(--ink)]/20 p-6">
      <h2 className="font-display text-xl mb-1">Resale & repatriation</h2>
      <p className="text-sm text-[var(--ink)]/55 mb-5">Ready to sell, or need help moving proceeds out of India? Tell us what you need — an advisor picks it up from here.</p>

      <div className="grid sm:grid-cols-2 gap-3 mb-3">
        <select value={form.request_type} onChange={(e) => setForm({ ...form, request_type: e.target.value as ExitRequestType })}
          className="border border-[var(--ink)]/30 bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]">
          <option value="resale">Resale assistance</option>
          <option value="repatriation">Repatriation assistance</option>
        </select>
        {form.request_type === 'resale' && (
          <input value={form.target_price_cr} onChange={(e) => setForm({ ...form, target_price_cr: e.target.value })}
            placeholder="Target price (₹ Cr, optional)" type="number" step="0.01"
            className="border border-[var(--ink)]/30 bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
        )}
      </div>
      {form.request_type === 'repatriation' && (
        <Link to="/guides/nri-repatriation" target="_blank" className="inline-block text-[12px] text-[var(--terra)] hover:underline mb-3">
          Read our FEMA/TDS &amp; repatriation guide first →
        </Link>
      )}
      <textarea value={form.detail} onChange={(e) => setForm({ ...form, detail: e.target.value })}
        placeholder="Anything specific we should know?" rows={3}
        className="w-full border border-[var(--ink)]/30 bg-transparent px-4 py-2.5 text-sm mb-3 focus:outline-none focus:border-[var(--ink)]" />
      {err && <p className="text-[var(--terra)] text-xs mb-3">{err}</p>}
      <button onClick={submit} disabled={busy} className="px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[11px] tracking-[0.2em] uppercase disabled:opacity-40 mb-5">
        {busy ? 'Submitting…' : 'Submit request'}
      </button>

      {requests.length ? (
        <div className="divide-y divide-[var(--ink)]/10">
          {requests.map((r) => (
            <div key={r.id} className="py-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-medium">{EXIT_TYPE_LABELS[r.request_type]}</span>
                <span className="text-[10px] tracking-[0.15em] uppercase text-[var(--ink)]/50">{EXIT_STATUS_LABELS[r.status]}</span>
              </div>
              {r.detail && <p className="text-[13px] text-[var(--ink)]/60 mt-1">{r.detail}</p>}
              {r.admin_note && <p className="text-[13px] text-[var(--terra)] mt-1">Note from our team: {r.admin_note}</p>}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-[var(--ink)]/55">No requests filed yet.</p>
      )}
    </div>
  )
}

const SEVERITY_STYLES: Record<string, string> = {
  high: 'border-[var(--terra)]/50 text-[var(--terra)]',
  medium: 'border-[var(--gold)]/60 text-[var(--gold)]',
  low: 'border-[var(--ink)]/20 text-[var(--ink)]/50',
}

function RiskCheckPanel({ unitId, initialReview }: { unitId: string; initialReview: AgreementReview | null }) {
  const [review, setReview] = useState(initialReview)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function submit() {
    if (text.trim().length < 50) { setErr('Paste at least a few paragraphs of the agreement text.'); return }
    setBusy(true); setErr('')
    const res = await submitAgreementReview(unitId, text)
    setBusy(false)
    if (res.ok && res.review) {
      setReview(res.review)
      setText('')
    } else {
      setErr(res.error || 'Could not run this check.')
    }
  }

  return (
    <div className="border border-[var(--ink)]/20 p-6">
      <h2 className="font-display text-xl mb-1">Sale agreement risk check</h2>
      <p className="text-sm text-[var(--ink)]/55 mb-5">
        Paste the text of your sale agreement (or a section of it) — we scan for language patterns that commonly cause problems.
        This is an automated keyword screen, not legal advice.
      </p>

      <textarea value={text} onChange={(e) => setText(e.target.value)}
        placeholder="Paste agreement text here…" rows={6}
        className="w-full border border-[var(--ink)]/30 bg-transparent px-4 py-3 text-sm mb-3 focus:outline-none focus:border-[var(--ink)]" />
      {err && <p className="text-[var(--terra)] text-xs mb-3">{err}</p>}
      <button onClick={submit} disabled={busy} className="px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[11px] tracking-[0.2em] uppercase disabled:opacity-40 mb-6">
        {busy ? 'Scanning…' : 'Run risk check'}
      </button>

      {review && (
        <div>
          <p className="text-[11px] tracking-[0.15em] uppercase text-[var(--ink)]/50 mb-4">
            {review.flag_count ? `${review.flag_count} item${review.flag_count === 1 ? '' : 's'} to review` : 'No flags found'}
            {' · '}{new Date(review.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
          </p>
          {review.flags.length ? (
            <div className="space-y-4">
              {review.flags.map((f) => (
                <div key={f.id} className="border-l-2 pl-4" style={{ borderColor: 'var(--ink)' }}>
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`text-[9px] tracking-[0.15em] uppercase px-2 py-0.5 border ${SEVERITY_STYLES[f.severity]}`}>{f.severity}</span>
                    <span className="text-sm font-medium">{f.label}</span>
                  </div>
                  <p className="text-[13px] text-[var(--ink)]/65 leading-relaxed mb-1">{f.explanation}</p>
                  <p className="text-[13px] text-[var(--terra)]">{f.advice}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[var(--ink)]/55">No common risk patterns detected in the text submitted — still worth a full legal review before signing.</p>
          )}
        </div>
      )}
    </div>
  )
}

function ContractsPanel({ unitId, contracts }: { unitId: string; contracts: PortalContract[] }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [content, setContent] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function view(contractId: string) {
    if (openId === contractId) { setOpenId(null); setContent(null); return }
    setOpenId(contractId); setLoading(true)
    const c = await fetchMyContract(unitId, contractId)
    setContent(c?.content || 'Could not load this contract.')
    setLoading(false)
  }

  if (!contracts.length) return null

  return (
    <div className="border border-[var(--ink)]/20 p-6">
      <h2 className="font-display text-xl mb-1">Generated contracts</h2>
      <p className="text-sm text-[var(--ink)]/55 mb-5">System-generated drafts for review — not final until your lawyer reviews and you execute them.</p>
      <div className="divide-y divide-[var(--ink)]/10">
        {contracts.map((c) => (
          <div key={c.id}>
            <button onClick={() => view(c.id)} className="w-full flex items-center justify-between py-3 text-sm hover:text-[var(--terra)] text-left">
              <span>{c.template_key.replace(/_/g, ' ')}</span>
              <span className="text-[11px] text-[var(--ink)]/45">{new Date(c.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
            </button>
            {openId === c.id && (
              <div className="pb-4">
                {loading ? (
                  <p className="text-sm text-[var(--ink)]/50">Loading…</p>
                ) : (
                  <pre className="whitespace-pre-wrap text-[12.5px] text-[var(--ink)]/70 leading-relaxed bg-[var(--cream-2)] p-4 max-h-96 overflow-y-auto">{content}</pre>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

const SIGNATURE_STATUS_LABELS: Record<string, string> = { sent: 'Awaiting your signature', signed: 'Signed', declined: 'Declined', voided: 'Voided' }

function SignaturePanel({ requests, esignConfigured, onSigned }: { requests: PortalSignatureRequest[]; esignConfigured: boolean; onSigned: (r: PortalSignatureRequest) => void }) {
  const [busyId, setBusyId] = useState<string | null>(null)

  async function sign(requestId: string) {
    setBusyId(requestId)
    const res = await signRequest(requestId)
    setBusyId(null)
    if (res.ok && res.request) onSigned(res.request)
  }

  if (!requests.length) return null

  return (
    <div className="border border-[var(--ink)]/20 p-6">
      <h2 className="font-display text-xl mb-1">Signatures</h2>
      {!esignConfigured && (
        <p className="text-[12px] text-[var(--terra)] mb-5 border-l-2 border-[var(--terra)] pl-3">
          Demo signature flow — no e-signature provider is connected yet, so signing here records your name and the time only. It is not a legally binding signature.
        </p>
      )}
      <div className="divide-y divide-[var(--ink)]/10">
        {requests.map((r) => (
          <div key={r.id} className="py-3 flex items-center justify-between text-sm gap-4">
            <div>
              <span>{DOC_LABELS[r.doc_type] || r.doc_type}</span>
              <div className="text-[11px] text-[var(--ink)]/45 mt-0.5">
                {SIGNATURE_STATUS_LABELS[r.status]}
                {r.signed_at && ` · ${new Date(r.signed_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`}
              </div>
            </div>
            {r.status === 'sent' && (
              <button onClick={() => sign(r.id)} disabled={busyId === r.id} className="px-4 py-2 bg-[var(--ink)] text-[var(--gold-bright)] text-[11px] tracking-[0.15em] uppercase disabled:opacity-40 shrink-0">
                {busyId === r.id ? 'Signing…' : 'Review & sign (demo)'}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

function MaintenancePanel({ unitId }: { unitId: string }) {
  const [requests, setRequests] = useState<MaintenanceRequest[]>([])
  const [form, setForm] = useState({ title: '', detail: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => { fetchMyMaintenance(unitId).then(setRequests) }, [unitId])

  async function submit() {
    if (!form.title.trim()) { setErr('Please describe the issue.'); return }
    setBusy(true); setErr('')
    const res = await fileMaintenanceRequest(unitId, form.title.trim(), form.detail.trim() || undefined)
    setBusy(false)
    if (res.ok && res.request) {
      setRequests((r) => [res.request!, ...r])
      setForm({ title: '', detail: '' })
    } else {
      setErr(res.error || 'Could not submit this request.')
    }
  }

  return (
    <div className="border border-[var(--ink)]/20 p-6">
      <h2 className="font-display text-xl mb-5">Maintenance requests</h2>
      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}
          placeholder="What needs attention?" className="flex-1 border border-[var(--ink)]/30 bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
        <button onClick={submit} disabled={busy} className="px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[11px] tracking-[0.2em] uppercase disabled:opacity-40 whitespace-nowrap">
          {busy ? 'Sending…' : 'Raise request'}
        </button>
      </div>
      {err && <p className="text-[var(--terra)] text-xs mb-4">{err}</p>}
      {requests.length ? (
        <div className="divide-y divide-[var(--ink)]/10">
          {requests.map((r) => (
            <div key={r.id} className="py-3 flex items-center justify-between text-sm">
              <div>
                <span className="font-medium">{r.title}</span>
                {r.detail && <span className="text-[var(--ink)]/50"> — {r.detail}</span>}
              </div>
              <span className="text-[10px] tracking-[0.15em] uppercase text-[var(--ink)]/50 whitespace-nowrap ml-4">{r.status.replace('_', ' ')}</span>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-[var(--ink)]/55">No maintenance requests filed.</p>
      )}
    </div>
  )
}

export default function PortalUnit() {
  const { id } = useParams()
  const [data, setData] = useState<{
    unit: PortalUnit; progress: ProgressEntry[]; documents: PortalDocument[]; tenancy: Tenancy | null
    healthSubscription: HealthSubscription | null; healthVisits: HealthVisit[]; exitRequests: ExitRequest[]
    agreementReview: AgreementReview | null
    signatureRequests: PortalSignatureRequest[]; contracts: PortalContract[]; esignConfigured: boolean
  } | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)

  useEffect(() => {
    if (!id) return
    fetchMyUnit(id).then((d) => {
      if (d) setData(d); else setNotFound(true)
      setLoading(false)
    })
  }, [id])

  if (!getClientToken()) return (
    <main className="min-h-[50vh] flex items-center justify-center text-sm">
      <Link to="/portal" className="text-[var(--terra)] underline">Log in to your portal to view this property</Link>
    </main>
  )
  if (loading) return <main className="min-h-[50vh] flex items-center justify-center text-sm text-[var(--ink)]/50">Loading…</main>
  if (notFound || !data) return <main className="min-h-[50vh] flex items-center justify-center text-sm text-[var(--ink)]/50">Property not found.</main>

  const { unit, progress, documents, tenancy, healthSubscription, healthVisits, exitRequests, agreementReview, contracts, esignConfigured, signatureRequests } = data

  return (
    <main className="max-w-5xl mx-auto px-6 py-14">
      <Link to="/portal" className="text-[11px] tracking-[0.15em] uppercase text-[var(--ink)]/50 hover:text-[var(--terra)]">← Your properties</Link>
      <div className="mt-4 mb-10">
        <div className="text-[10px] tracking-[0.2em] uppercase text-[var(--terra)] mb-2">{unit.unit_label}</div>
        <h1 className="font-display text-3xl mb-1">{unit.project_name}</h1>
        <p className="text-sm text-[var(--ink)]/60">{unit.micro_market}</p>
      </div>

      <div className="grid md:grid-cols-2 gap-6 mb-6">
        <ProgressTimeline progress={progress} />
        <DocumentVault documents={documents} />
      </div>
      <div className="grid md:grid-cols-2 gap-6 mb-6">
        <KycPoaTracker unitId={unit.id} initialDocuments={documents} />
        {tenancy && <TenancyCard tenancy={tenancy} />}
      </div>
      {(contracts.length > 0 || signatureRequests.length > 0) && (
        <div className="grid md:grid-cols-2 gap-6 mb-6">
          <ContractsPanel unitId={unit.id} contracts={contracts} />
          <SignaturePanel
            requests={signatureRequests} esignConfigured={esignConfigured}
            onSigned={(updated) => setData((d) => d ? {
              ...d, signatureRequests: d.signatureRequests.map((r) => r.id === updated.id ? { ...r, ...updated } : r),
            } : d)}
          />
        </div>
      )}
      <div className="mb-6"><MaintenancePanel unitId={unit.id} /></div>
      <div className="grid md:grid-cols-2 gap-6 mb-6">
        <HealthCheckPanel unitId={unit.id} initialSubscription={healthSubscription} initialVisits={healthVisits} />
        <ExitRequestPanel unitId={unit.id} initialRequests={exitRequests} />
      </div>
      <RiskCheckPanel unitId={unit.id} initialReview={agreementReview} />
    </main>
  )
}
