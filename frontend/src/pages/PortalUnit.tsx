import { useEffect, useState, type MouseEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  getClientToken, fetchMyUnit, fetchMyMaintenance, fileMaintenanceRequest, submitPortalDocument,
  subscribeHealthCheck, cancelHealthCheck, submitExitRequest, submitAgreementReview,
  signRequest, fetchMyContract, generateMyContract, addNominee, removeNominee, updateSuccession,
  requestKycSession, placeEscrowTransaction,
  registerUtilityAccount, setUtilityAutopay, subscribeSocietyLiaison, cancelSocietyLiaison,
  submitSocietyVote, bindInsurancePolicy, submitReview,
  setFundingAccount, logRepatriationTransfer, submitResaleListing, withdrawResaleListing,
  openDocument, getPortalDocumentLink, DOCUMENT_ACCEPT, DOCUMENT_MAX_BYTES,
  type PortalUnit, type ProgressEntry, type PortalDocument, type Tenancy, type MaintenanceRequest,
  type HealthSubscription, type HealthVisit, type ExitRequest, type ExitRequestType, type AgreementReview,
  type PortalSignatureRequest, type PortalContract, type UnitNominee, type UnitSuccession,
  type KycSession, type EscrowTransaction,
  type UtilityAccount, type UtilityBill, type UtilityType, type SocietyLiaison, type SocietyVote,
  type SocietyVoteInstruction, type InsurancePolicy, type InsurancePolicyType, type BuyerReview,
  type FundingAccountType, type RepatriationTransfer, type ResaleListing,
} from '../lib/api'
import { fmt } from '../lib/constants'
import { HomeIcon, ShieldIcon, WalletIcon, ArrowExitIcon } from '../components/Icons'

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
    <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
      <h2 className="font-display text-xl mb-6">Construction progress</h2>
      <div className="space-y-5">
        {STAGE_ORDER.map((stage) => {
          const entry = byStage[stage]
          const pct = entry?.pct ?? 0
          return (
            <div key={stage}>
              <div className="flex items-center justify-between text-sm mb-1.5">
                <span className={entry ? '' : 'text-[color-mix(in_srgb,var(--ink)_40%,transparent)]'}>{STAGE_LABELS[stage]}</span>
                <span className="tabular-nums text-[color-mix(in_srgb,var(--ink)_60%,transparent)]">{entry ? `${pct}%` : '—'}</span>
              </div>
              <div className="h-1.5 bg-[var(--cream-2)] overflow-hidden">
                <div className="h-full bg-[var(--terra)]" style={{ width: `${pct}%` }} />
              </div>
              {entry?.note && <p className="text-[15px] text-[color-mix(in_srgb,var(--ink)_60%,transparent)] mt-1.5">{entry.note}</p>}
              {entry?.verified_by && <p className="text-[14px] text-[color-mix(in_srgb,var(--ink)_40%,transparent)] mt-0.5">Verified by {entry.verified_by} · {new Date(entry.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</p>}
              {!!entry?.media?.length && (
                <div className="grid grid-cols-3 gap-2 mt-3">
                  {entry.media.map((m, i) => m.type === 'report' ? (
                    <a key={i} href={m.url} target="_blank" rel="noreferrer"
                      className="col-span-3 flex items-center gap-2 text-[14px] text-[color-mix(in_srgb,var(--ink)_60%,transparent)] hover:text-[var(--terra)] border border-[color-mix(in_srgb,var(--ink)_15%,transparent)] px-3 py-2">
                      Site report{m.taken_at ? ` · ${new Date(m.taken_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : ''}
                    </a>
                  ) : (
                    <a key={i} href={m.url} target="_blank" rel="noreferrer" className="relative block aspect-square bg-[var(--cream-2)] overflow-hidden group">
                      <img src={m.url} alt={`${STAGE_LABELS[stage]} — ${m.type}`} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                      {m.type === 'drone' && <span className="absolute top-1 left-1 text-[11px] tracking-[0.1em] uppercase bg-[color-mix(in_srgb,var(--ink)_70%,transparent)] text-[var(--cream)] px-1.5 py-0.5">Drone</span>}
                      {m.geotag && <span className="absolute bottom-1 left-1 right-1 text-[11px] text-[var(--cream)] bg-[color-mix(in_srgb,var(--ink)_70%,transparent)] px-1.5 py-0.5 truncate">📍 {m.geotag}</span>}
                    </a>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
      {!progress.length && <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No updates posted yet — your first construction update will appear here.</p>}
    </div>
  )
}

const fileSize = (n?: number | null) => (!n ? '' : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)

// Documents open through a link fetched on click that expires in minutes —
// stored files are never reachable by a permanent URL.
function OpenDocButton({ doc, className = '', children }: { doc: PortalDocument; className?: string; children: React.ReactNode }) {
  const [err, setErr] = useState('')
  return (
    <>
      <button type="button" onClick={async () => setErr((await openDocument(() => getPortalDocumentLink(doc.id))) || '')} className={className}>
        {children}
      </button>
      {err && <span className="block text-[13px] text-[var(--terra)]">{err}</span>}
    </>
  )
}

function DocumentVault({ documents }: { documents: PortalDocument[] }) {
  const vaultDocs = documents.filter((d) => d.doc_type !== 'kyc' && d.doc_type !== 'poa')
  return (
    <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
      <h2 className="font-display text-xl mb-1">Document vault</h2>
      <p className="text-[13px] text-[color-mix(in_srgb,var(--ink)_55%,transparent)] mb-5">Stored privately — only you and the Y-AXIS team can open these.</p>
      {vaultDocs.length ? (
        <div className="divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
          {vaultDocs.map((d) => (
            <div key={d.id} className="py-3 text-sm">
              <OpenDocButton doc={d} className="w-full flex items-center justify-between gap-3 text-left hover:text-[var(--terra)]">
                <span>{DOC_LABELS[d.doc_type] || d.doc_type}{d.version && d.version > 1 ? <span className="text-[color-mix(in_srgb,var(--ink)_40%,transparent)]"> · v{d.version}</span> : ''}</span>
                <span className={`shrink-0 text-[12px] tracking-[0.15em] uppercase px-2 py-1 border ${d.verified ? 'border-[color-mix(in_srgb,var(--sage)_60%,transparent)] text-[var(--sage)]' : 'border-[color-mix(in_srgb,var(--ink)_15%,transparent)] text-[color-mix(in_srgb,var(--ink)_40%,transparent)]'}`}>
                  {d.verified ? 'Verified' : 'Pending'}
                </span>
              </OpenDocButton>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No documents uploaded yet.</p>
      )}
    </div>
  )
}

function KycPoaTracker({ unitId, initialDocuments }: { unitId: string; initialDocuments: PortalDocument[] }) {
  const [docs, setDocs] = useState(initialDocuments.filter((d) => d.doc_type === 'kyc' || d.doc_type === 'poa'))
  const [docType, setDocType] = useState<'kyc' | 'poa'>('kyc')
  const [file, setFile] = useState<File | null>(null)
  const [inputKey, setInputKey] = useState(0)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  function choose(f: File | null) {
    setErr('')
    if (f && f.size > DOCUMENT_MAX_BYTES) { setErr('Files can be up to 10 MB.'); setFile(null); setInputKey((k) => k + 1); return }
    setFile(f)
  }

  async function submit() {
    if (!file) { setErr('Choose a file to upload.'); return }
    setBusy(true); setErr('')
    const res = await submitPortalDocument(unitId, docType, file)
    setBusy(false)
    if (res.ok && res.document) {
      setDocs((d) => [res.document!, ...d])
      setFile(null); setInputKey((k) => k + 1)
    } else {
      setErr(res.error || 'Could not upload this document.')
    }
  }

  const fieldCls = 'border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]'
  return (
    <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
      <h2 className="font-display text-xl mb-1">KYC & Power of Attorney</h2>
      <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)] mb-5">Upload from wherever you are and track the review here — no chasing email replies.</p>

      <div className="flex flex-col sm:flex-row gap-3 mb-2">
        <select value={docType} onChange={(e) => setDocType(e.target.value as 'kyc' | 'poa')} aria-label="Document type" className={fieldCls}>
          <option value="kyc">KYC document</option>
          <option value="poa">Power of Attorney</option>
        </select>
        <label className={`${fieldCls} flex-1 min-w-0 cursor-pointer flex items-center gap-3 focus-within:border-[var(--ink)]`}>
          <input key={inputKey} type="file" accept={DOCUMENT_ACCEPT} onChange={(e) => choose(e.target.files?.[0] || null)} className="sr-only" />
          <span className="shrink-0 text-[12px] tracking-[0.15em] uppercase underline">Choose file</span>
          <span className="truncate text-[color-mix(in_srgb,var(--ink)_60%,transparent)]">{file ? `${file.name} · ${fileSize(file.size)}` : 'No file chosen'}</span>
        </label>
        <button onClick={submit} disabled={busy || !file} className="px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40 whitespace-nowrap">
          {busy ? 'Uploading…' : 'Upload'}
        </button>
      </div>
      <p className="text-[13px] text-[color-mix(in_srgb,var(--ink)_55%,transparent)] mb-5">
        PDF, JPG or PNG, up to 10 MB. Stored privately: only you and the Y-AXIS team can open it, and location data is removed from photos.
      </p>
      {err && <p className="text-[var(--terra)] text-[13px] mb-4" role="alert">{err}</p>}

      {docs.length ? (
        <div className="space-y-5">
          {docs.map((d) => (
            <div key={d.id}>
              <div className="flex items-center justify-between gap-3 text-sm mb-2">
                <span className="min-w-0">
                  {DOC_LABELS[d.doc_type] || d.doc_type}
                  {(d.has_file || d.file_url) && (
                    <OpenDocButton doc={d} className="ml-2 text-[13px] underline text-[color-mix(in_srgb,var(--ink)_60%,transparent)] hover:text-[var(--terra)]">
                      {d.file_name ? `View ${d.file_name}` : 'View'}
                    </OpenDocButton>
                  )}
                </span>
                <span className={`shrink-0 text-[12px] tracking-[0.15em] uppercase ${d.status === 'rejected' ? 'text-[var(--terra)]' : 'text-[color-mix(in_srgb,var(--ink)_50%,transparent)]'}`}>
                  {STATUS_LABELS[d.status]}
                </span>
              </div>
              {d.status === 'rejected' ? (
                <p className="text-[15px] text-[var(--terra)]">{d.reviewer_note || 'Rejected — please resubmit.'}</p>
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
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No KYC or PoA documents submitted yet.</p>
      )}
    </div>
  )
}

function TenancyCard({ tenancy }: { tenancy: Tenancy | null }) {
  if (!tenancy) return null
  return (
    <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
      <h2 className="font-display text-xl mb-5">Tenancy & rent</h2>
      <dl className="text-sm space-y-2.5">
        <div className="flex justify-between"><dt className="text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">Tenant</dt><dd>{tenancy.tenant_name}</dd></div>
        {tenancy.rent_inr != null && <div className="flex justify-between"><dt className="text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">Monthly rent</dt><dd>₹{fmt(tenancy.rent_inr)}</dd></div>}
        {tenancy.lease_start && <div className="flex justify-between"><dt className="text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">Lease</dt><dd>{tenancy.lease_start} → {tenancy.lease_end || 'ongoing'}</dd></div>}
        <div className="flex justify-between"><dt className="text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">Status</dt><dd className="capitalize">{tenancy.status}</dd></div>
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
    <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
      <h2 className="font-display text-xl mb-1">Annual property health check</h2>
      <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)] mb-5">A yearly physical inspection of your property, with a written report — useful when you can't check on it yourself.</p>

      {subscription?.status === 'active' ? (
        <div className="flex items-center justify-between mb-5">
          <span className="text-[12px] tracking-[0.15em] uppercase px-2 py-1 border border-[color-mix(in_srgb,var(--sage)_60%,transparent)] text-[var(--sage)]">Subscribed</span>
          <button onClick={cancel} disabled={busy} className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] hover:text-[var(--terra)] disabled:opacity-40">
            Cancel subscription
          </button>
        </div>
      ) : (
        <button onClick={subscribe} disabled={busy} className="px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40 mb-5">
          {busy ? 'Subscribing…' : 'Subscribe'}
        </button>
      )}

      {visits.length ? (
        <div className="divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
          {visits.map((v) => (
            <div key={v.id} className="py-3 text-sm">
              <div className="flex items-center justify-between">
                <span>{new Date(v.scheduled_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                <span className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">{VISIT_STATUS_LABELS[v.status]}</span>
              </div>
              {v.findings && <p className="text-[15px] text-[color-mix(in_srgb,var(--ink)_60%,transparent)] mt-1">{v.findings}</p>}
              {v.report_url && <a href={v.report_url} target="_blank" rel="noreferrer" className="text-[14px] text-[var(--terra)] hover:underline">View full report</a>}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No visits scheduled yet.</p>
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
    <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
      <h2 className="font-display text-xl mb-1">Resale & repatriation</h2>
      <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)] mb-5">
        Want an advisor to handle the sale end-to-end? Tell us what you need here. To list the unit yourself on the resale marketplace instead, use the panel below.
      </p>

      <div className="grid sm:grid-cols-2 gap-3 mb-3">
        <select value={form.request_type} onChange={(e) => setForm({ ...form, request_type: e.target.value as ExitRequestType })}
          className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]">
          <option value="resale">Resale assistance</option>
          <option value="repatriation">Repatriation assistance</option>
        </select>
        {form.request_type === 'resale' && (
          <input value={form.target_price_cr} onChange={(e) => setForm({ ...form, target_price_cr: e.target.value })}
            placeholder="Target price (₹ Cr, optional)" type="number" step="0.01"
            className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
        )}
      </div>
      {form.request_type === 'repatriation' && (
        <Link to="/guides/nri-repatriation" target="_blank" className="inline-block text-[14px] text-[var(--terra)] hover:underline mb-3">
          Read our FEMA/TDS &amp; repatriation guide first →
        </Link>
      )}
      <textarea value={form.detail} onChange={(e) => setForm({ ...form, detail: e.target.value })}
        placeholder="Anything specific we should know?" rows={3}
        className="w-full border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm mb-3 focus:outline-none focus:border-[var(--ink)]" />
      {err && <p className="text-[var(--terra)] text-xs mb-3">{err}</p>}
      <button onClick={submit} disabled={busy} className="px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40 mb-5">
        {busy ? 'Submitting…' : 'Submit request'}
      </button>

      {requests.length ? (
        <div className="divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
          {requests.map((r) => (
            <div key={r.id} className="py-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-medium">{EXIT_TYPE_LABELS[r.request_type]}</span>
                <span className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">{EXIT_STATUS_LABELS[r.status]}</span>
              </div>
              {r.detail && <p className="text-[15px] text-[color-mix(in_srgb,var(--ink)_60%,transparent)] mt-1">{r.detail}</p>}
              {r.admin_note && <p className="text-[15px] text-[var(--terra)] mt-1">Note from our team: {r.admin_note}</p>}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No requests filed yet.</p>
      )}
    </div>
  )
}

const SEVERITY_STYLES: Record<string, string> = {
  high: 'border-[color-mix(in_srgb,var(--terra)_50%,transparent)] text-[var(--terra)]',
  medium: 'border-[color-mix(in_srgb,var(--gold)_60%,transparent)] text-[var(--gold-deep)]',
  low: 'border-[color-mix(in_srgb,var(--ink)_20%,transparent)] text-[color-mix(in_srgb,var(--ink)_50%,transparent)]',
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
    <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
      <h2 className="font-display text-xl mb-1">Sale agreement risk check</h2>
      <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)] mb-5">
        Paste the text of your sale agreement (or a section of it) — we scan for language patterns that commonly cause problems.
        This is an automated keyword screen, not legal advice.
      </p>

      <textarea value={text} onChange={(e) => setText(e.target.value)}
        placeholder="Paste agreement text here…" rows={6}
        className="w-full border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-3 text-sm mb-3 focus:outline-none focus:border-[var(--ink)]" />
      {err && <p className="text-[var(--terra)] text-xs mb-3">{err}</p>}
      <button onClick={submit} disabled={busy} className="px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40 mb-6">
        {busy ? 'Scanning…' : 'Run risk check'}
      </button>

      {review && (
        <div>
          <p className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-4">
            {review.flag_count ? `${review.flag_count} item${review.flag_count === 1 ? '' : 's'} to review` : 'No flags found'}
            {' · '}{new Date(review.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
          </p>
          {review.flags.length ? (
            <div className="space-y-4">
              {review.flags.map((f) => (
                <div key={f.id} className="border-l-2 pl-4" style={{ borderColor: 'var(--ink)' }}>
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`text-[11px] tracking-[0.15em] uppercase px-2 py-0.5 border ${SEVERITY_STYLES[f.severity]}`}>{f.severity}</span>
                    <span className="text-sm font-medium">{f.label}</span>
                  </div>
                  <p className="text-[15px] text-[color-mix(in_srgb,var(--ink)_65%,transparent)] leading-relaxed mb-1">{f.explanation}</p>
                  <p className="text-[15px] text-[var(--terra)]">{f.advice}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No common risk patterns detected in the text submitted — still worth a full legal review before signing.</p>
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
    <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
      <h2 className="font-display text-xl mb-1">Generated contracts</h2>
      <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)] mb-5">System-generated drafts for review — not final until your lawyer reviews and you execute them.</p>
      <div className="divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
        {contracts.map((c) => (
          <div key={c.id}>
            <button onClick={() => view(c.id)} className="w-full flex items-center justify-between py-3 text-sm hover:text-[var(--terra)] text-left">
              <span>{c.template_key.replace(/_/g, ' ')}</span>
              <span className="text-[14px] text-[color-mix(in_srgb,var(--ink)_45%,transparent)]">{new Date(c.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
            </button>
            {openId === c.id && (
              <div className="pb-4">
                {loading ? (
                  <p className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Loading…</p>
                ) : (
                  <pre className="whitespace-pre-wrap text-[12.5px] text-[color-mix(in_srgb,var(--ink)_70%,transparent)] leading-relaxed bg-[var(--cream-2)] p-4 max-h-96 overflow-y-auto">{content}</pre>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

const POA_POWER_LABELS: Record<string, string> = {
  register: 'Register documents at the Sub-Registrar',
  execute_sale_deed: 'Sign the sale deed / conveyance',
  possession: 'Take or give possession',
  tenancy: 'Let out the property & collect rent',
  authorities: 'Represent me before RERA & local authorities',
  banking: 'Operate a dedicated property bank account',
  taxes: 'Pay property tax, maintenance & utilities',
  general: 'General incidental acts',
}

function PoaGeneratorPanel({ unitId, poaPowerKeys, onGenerated }: { unitId: string; poaPowerKeys: string[]; onGenerated: (c: PortalContract) => void }) {
  const [form, setForm] = useState({ attorney_name: '', attorney_relationship: '', attorney_address: '', execution_country: '' })
  const [powers, setPowers] = useState<string[]>(poaPowerKeys)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [draft, setDraft] = useState<string | null>(null)

  function togglePower(key: string) {
    setPowers((p) => p.includes(key) ? p.filter((k) => k !== key) : [...p, key])
  }

  async function submit() {
    if (!form.attorney_name.trim() || !form.attorney_relationship.trim() || !form.attorney_address.trim()) {
      setErr('Attorney name, relationship and address are required.'); return
    }
    if (!powers.length) { setErr('Select at least one power to grant.'); return }
    setBusy(true); setErr('')
    const res = await generateMyContract(unitId, {
      template_key: 'power_of_attorney',
      attorney_name: form.attorney_name.trim(),
      attorney_relationship: form.attorney_relationship.trim(),
      attorney_address: form.attorney_address.trim(),
      execution_country: form.execution_country.trim() || undefined,
      powers,
    })
    setBusy(false)
    if (res.ok && res.contract) {
      onGenerated(res.contract)
      const full = await fetchMyContract(unitId, res.contract.id)
      setDraft(full?.content || null)
    } else {
      setErr(res.error || 'Could not generate this draft.')
    }
  }

  return (
    <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
      <h2 className="font-display text-xl mb-1">Power of Attorney generator</h2>
      <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)] mb-5">
        Draft a starting POA naming who acts for you in India, and what they're allowed to do. It still needs your lawyer's review, and attestation at the Indian consulate with jurisdiction over where you live —
        {' '}<Link to="/guides/dtaa-poa-by-country" target="_blank" className="text-[var(--terra)] hover:underline">see the notarization guide for your country</Link>.
      </p>

      <div className="grid sm:grid-cols-2 gap-3 mb-3">
        <input value={form.attorney_name} onChange={(e) => setForm({ ...form, attorney_name: e.target.value })}
          placeholder="Attorney's full name" className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
        <input value={form.attorney_relationship} onChange={(e) => setForm({ ...form, attorney_relationship: e.target.value })}
          placeholder="Relationship (e.g. brother)" className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
      </div>
      <div className="grid sm:grid-cols-2 gap-3 mb-4">
        <input value={form.attorney_address} onChange={(e) => setForm({ ...form, attorney_address: e.target.value })}
          placeholder="Attorney's address in India" className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
        <input value={form.execution_country} onChange={(e) => setForm({ ...form, execution_country: e.target.value })}
          placeholder="Country you'll sign this in" className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
      </div>

      <div className="mb-5">
        <span className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_60%,transparent)] block mb-2.5">Powers to grant</span>
        <div className="grid sm:grid-cols-2 gap-x-4 gap-y-2">
          {poaPowerKeys.map((key) => (
            <label key={key} className="flex items-start gap-2.5 text-sm cursor-pointer">
              <input type="checkbox" checked={powers.includes(key)} onChange={() => togglePower(key)} className="mt-0.5" />
              <span>{POA_POWER_LABELS[key] || key}</span>
            </label>
          ))}
        </div>
      </div>

      {err && <p className="text-[var(--terra)] text-xs mb-3">{err}</p>}
      <button onClick={submit} disabled={busy} className="px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40 mb-2">
        {busy ? 'Generating…' : 'Generate draft'}
      </button>
      <p className="text-[14px] text-[color-mix(in_srgb,var(--ink)_45%,transparent)] mb-4">Your draft will also appear in "Generated contracts" below. Once executed, upload the notarized copy via the KYC &amp; POA tracker above.</p>

      {draft && (
        <pre className="whitespace-pre-wrap text-[12.5px] text-[color-mix(in_srgb,var(--ink)_70%,transparent)] leading-relaxed bg-[var(--cream-2)] p-4 max-h-96 overflow-y-auto">{draft}</pre>
      )}
    </div>
  )
}

const RELATIONSHIP_OPTIONS = ['Spouse', 'Son', 'Daughter', 'Parent', 'Sibling', 'Other relative', 'Other']

function SuccessionPanel({ unitId, initialNominees, initialSuccession }: { unitId: string; initialNominees: UnitNominee[]; initialSuccession: UnitSuccession }) {
  const [nominees, setNominees] = useState(initialNominees)
  const [form, setForm] = useState({ full_name: '', relationship: 'Spouse', share_pct: '', contact_email: '', contact_phone: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const [willRegistered, setWillRegistered] = useState(initialSuccession.will_registered)
  const [note, setNote] = useState(initialSuccession.registration_note || '')
  const [savingWill, setSavingWill] = useState(false)
  const [willSaved, setWillSaved] = useState(false)

  async function addOne() {
    if (!form.full_name.trim() || !form.relationship.trim()) { setErr('Name and relationship are required.'); return }
    setBusy(true); setErr('')
    const res = await addNominee(unitId, {
      full_name: form.full_name.trim(), relationship: form.relationship.trim(),
      share_pct: form.share_pct ? Number(form.share_pct) : undefined,
      contact_email: form.contact_email.trim() || undefined, contact_phone: form.contact_phone.trim() || undefined,
    })
    setBusy(false)
    if (res.ok && res.nominee) {
      setNominees((n) => [...n, res.nominee!])
      setForm({ full_name: '', relationship: 'Spouse', share_pct: '', contact_email: '', contact_phone: '' })
    } else {
      setErr(res.error || 'Could not add this nominee.')
    }
  }

  async function removeOne(id: string) {
    setNominees((n) => n.filter((x) => x.id !== id))
    await removeNominee(unitId, id)
  }

  async function saveWillStatus() {
    setSavingWill(true); setWillSaved(false)
    const res = await updateSuccession(unitId, { will_registered: willRegistered, registration_note: note.trim() || undefined })
    setSavingWill(false)
    if (res.ok) setWillSaved(true)
  }

  const totalShare = nominees.reduce((s, n) => s + (Number(n.share_pct) || 0), 0)

  return (
    <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
      <h2 className="font-display text-xl mb-1">Succession & nominees</h2>
      <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)] mb-5">
        A property with no nominee named is a real legal exposure for your family if something happens to you. Register who this property should go to, and whether a will covers it.
      </p>

      {nominees.length > 0 && (
        <div className="divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)] mb-5">
          {nominees.map((n) => (
            <div key={n.id} className="py-3 flex items-start justify-between gap-3 text-sm">
              <div>
                <span className="font-medium">{n.full_name}</span>
                <span className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)]"> · {n.relationship}{n.share_pct != null ? ` · ${n.share_pct}%` : ''}</span>
                {(n.contact_email || n.contact_phone) && (
                  <div className="text-[14px] text-[color-mix(in_srgb,var(--ink)_45%,transparent)] mt-0.5">{[n.contact_email, n.contact_phone].filter(Boolean).join(' · ')}</div>
                )}
              </div>
              <button onClick={() => removeOne(n.id)} className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_40%,transparent)] hover:text-[var(--terra)] shrink-0">Remove</button>
            </div>
          ))}
          {totalShare > 0 && totalShare !== 100 && (
            <p className="text-[14px] text-[var(--terra)] pt-2">Shares add up to {totalShare}%, not 100% — worth double-checking.</p>
          )}
        </div>
      )}

      <div className="grid sm:grid-cols-2 gap-3 mb-3">
        <input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })}
          placeholder="Nominee's full name" className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
        <select value={form.relationship} onChange={(e) => setForm({ ...form, relationship: e.target.value })}
          className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]">
          {RELATIONSHIP_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
      </div>
      <div className="grid sm:grid-cols-3 gap-3 mb-4">
        <input value={form.share_pct} onChange={(e) => setForm({ ...form, share_pct: e.target.value })}
          placeholder="Share %" type="number" min={0} max={100}
          className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
        <input value={form.contact_email} onChange={(e) => setForm({ ...form, contact_email: e.target.value })}
          placeholder="Contact email (optional)" className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
        <input value={form.contact_phone} onChange={(e) => setForm({ ...form, contact_phone: e.target.value })}
          placeholder="Contact phone (optional)" className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
      </div>
      {err && <p className="text-[var(--terra)] text-xs mb-3">{err}</p>}
      <button onClick={addOne} disabled={busy} className="px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40 mb-6">
        {busy ? 'Adding…' : 'Add nominee'}
      </button>

      <div className="pt-5 border-t border-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
        <span className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_60%,transparent)] block mb-2.5">Will registration</span>
        <label className="flex items-center gap-2.5 text-sm mb-3 cursor-pointer">
          <input type="checkbox" checked={willRegistered} onChange={(e) => { setWillRegistered(e.target.checked); setWillSaved(false) }} />
          A registered will already covers this property
        </label>
        <textarea value={note} onChange={(e) => { setNote(e.target.value); setWillSaved(false) }}
          placeholder="Where it's registered, or a note for your family (optional)" rows={2}
          className="w-full border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm mb-3 focus:outline-none focus:border-[var(--ink)]" />
        <button onClick={saveWillStatus} disabled={savingWill} className="px-6 py-2.5 border border-[var(--ink)] text-[var(--ink)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40">
          {savingWill ? 'Saving…' : willSaved ? 'Saved ✓' : 'Save'}
        </button>
      </div>
    </div>
  )
}

const KYC_SESSION_STEPS = ['requested', 'scheduled', 'verified'] as const
const KYC_SESSION_STATUS_LABELS: Record<string, string> = {
  requested: 'Requested', scheduled: 'Scheduled', completed: 'Completed — pending review', verified: 'Verified', rejected: 'Not verified',
}

function VideoKycPanel({ unitId, initialSessions }: { unitId: string; initialSessions: KycSession[] }) {
  const [sessions, setSessions] = useState(initialSessions)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function submit() {
    setBusy(true); setErr('')
    const res = await requestKycSession(unitId, { method: 'video', preferred_note: note.trim() || undefined })
    setBusy(false)
    if (res.ok && res.session) {
      setSessions((s) => [res.session!, ...s])
      setNote('')
    } else {
      setErr(res.error || 'Could not request a session.')
    }
  }

  return (
    <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
      <h2 className="font-display text-xl mb-1">Video KYC</h2>
      <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)] mb-5">
        No need to visit a physical KYC center — request a video call slot and our compliance team verifies you remotely.
      </p>

      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <input value={note} onChange={(e) => setNote(e.target.value)}
          placeholder="Preferred day/time or time zone (optional)" className="flex-1 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
        <button onClick={submit} disabled={busy} className="px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40 whitespace-nowrap">
          {busy ? 'Requesting…' : 'Request session'}
        </button>
      </div>
      {err && <p className="text-[var(--terra)] text-xs mb-4">{err}</p>}

      {sessions.length ? (
        <div className="space-y-5">
          {sessions.map((s) => (
            <div key={s.id}>
              <div className="flex items-center justify-between text-sm mb-2">
                <span className="capitalize">{s.method} KYC</span>
                <span className={`text-[12px] tracking-[0.15em] uppercase ${s.status === 'rejected' ? 'text-[var(--terra)]' : 'text-[color-mix(in_srgb,var(--ink)_50%,transparent)]'}`}>
                  {KYC_SESSION_STATUS_LABELS[s.status]}
                </span>
              </div>
              {s.status === 'rejected' ? (
                <p className="text-[15px] text-[var(--terra)]">{s.admin_note || 'Not verified from this session — request a new one.'}</p>
              ) : (
                <div className="flex gap-1.5 mb-2">
                  {KYC_SESSION_STEPS.map((step, i) => (
                    <div key={step} className={`h-1.5 flex-1 ${(KYC_SESSION_STEPS as readonly string[]).indexOf(s.status === 'completed' ? 'scheduled' : s.status) >= i ? 'bg-[var(--terra)]' : 'bg-[var(--cream-2)]'}`} />
                  ))}
                </div>
              )}
              {s.scheduled_at && (
                <p className="text-[15px] text-[color-mix(in_srgb,var(--ink)_60%,transparent)]">{new Date(s.scheduled_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</p>
              )}
              {s.meeting_link && s.status === 'scheduled' && (
                <a href={s.meeting_link} target="_blank" rel="noreferrer" className="text-[15px] text-[var(--terra)] hover:underline">Join call →</a>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No KYC sessions requested yet.</p>
      )}
    </div>
  )
}

const ESCROW_STATUS_LABELS: Record<string, string> = { held: 'Held in escrow', released: 'Released', refunded: 'Refunded' }

function EscrowPanel({ unitId, initialTransactions }: { unitId: string; initialTransactions: EscrowTransaction[] }) {
  const [txns, setTxns] = useState(initialTransactions)
  const [form, setForm] = useState({ amount_l: '', milestone: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function submit() {
    const amountInr = Number(form.amount_l) * 100000
    if (!amountInr || amountInr <= 0) { setErr('Enter a token amount.'); return }
    if (!form.milestone.trim()) { setErr('Say what this release should be conditional on.'); return }
    setBusy(true); setErr('')
    const res = await placeEscrowTransaction(unitId, { amount_inr: Math.round(amountInr), milestone: form.milestone.trim() })
    setBusy(false)
    if (res.ok && res.transaction) {
      setTxns((t) => [res.transaction!, ...t])
      setForm({ amount_l: '', milestone: '' })
    } else {
      setErr(res.error || 'Could not place this into escrow.')
    }
  }

  return (
    <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
      <h2 className="font-display text-xl mb-1">Escrow / token money</h2>
      <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)] mb-5">
        Token money held in escrow, released only once a milestone you name is verified — never paid to a seller or developer directly on trust.
      </p>

      <div className="grid sm:grid-cols-2 gap-3 mb-3">
        <input value={form.amount_l} onChange={(e) => setForm({ ...form, amount_l: e.target.value })}
          placeholder="Amount, ₹ Lakh" type="number" min={0} step="0.1"
          className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
        <input value={form.milestone} onChange={(e) => setForm({ ...form, milestone: e.target.value })}
          placeholder="Release when… (e.g. foundation verified)" className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
      </div>
      {err && <p className="text-[var(--terra)] text-xs mb-3">{err}</p>}
      <button onClick={submit} disabled={busy} className="px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40 mb-2">
        {busy ? 'Placing…' : 'Place in escrow'}
      </button>
      <p className="text-[14px] text-[color-mix(in_srgb,var(--ink)_45%,transparent)] mb-5">
        {txns.some((t) => !t.charged) && txns.length ? 'No live payment gateway is connected yet — this records the hold and the release workflow without moving real funds.' : ''}
      </p>

      {txns.length ? (
        <div className="divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
          {txns.map((t) => (
            <div key={t.id} className="py-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-medium">₹{fmt(Number(t.amount_inr) / 100000, 2)} L</span>
                <span className={`text-[12px] tracking-[0.15em] uppercase ${t.status === 'held' ? 'text-[color-mix(in_srgb,var(--ink)_50%,transparent)]' : t.status === 'released' ? 'text-[var(--sage)]' : 'text-[var(--terra)]'}`}>
                  {ESCROW_STATUS_LABELS[t.status]}
                </span>
              </div>
              <p className="text-[15px] text-[color-mix(in_srgb,var(--ink)_60%,transparent)] mt-1">Releases when: {t.milestone}</p>
              {t.release_note && <p className="text-[15px] text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mt-0.5">{t.release_note}</p>}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No token money placed into escrow yet.</p>
      )}
    </div>
  )
}

const UTILITY_TYPES: UtilityType[] = ['electricity', 'water', 'rwa_maintenance']
const UTILITY_LABELS: Record<UtilityType, string> = { electricity: 'Electricity', water: 'Water', rwa_maintenance: 'RWA / society maintenance' }
const BILL_STATUS_LABELS: Record<string, string> = { due: 'Due', paid: 'Paid', failed: 'Failed' }

function UtilityAutopayPanel({ unitId, initialAccounts, initialBills }: { unitId: string; initialAccounts: UtilityAccount[]; initialBills: UtilityBill[] }) {
  const [accounts, setAccounts] = useState(initialAccounts)
  const [bills] = useState(initialBills)
  const unregisteredTypes = UTILITY_TYPES.filter((t) => !accounts.some((a) => a.utility_type === t))
  const [form, setForm] = useState({ utility_type: unregisteredTypes[0] || 'electricity', provider_name: '', account_number: '', autopay_enabled: true })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [toggling, setToggling] = useState<string | null>(null)

  async function register() {
    setBusy(true); setErr('')
    const res = await registerUtilityAccount(unitId, {
      utility_type: form.utility_type as UtilityType,
      provider_name: form.provider_name.trim() || undefined,
      account_number: form.account_number.trim() || undefined,
      autopay_enabled: form.autopay_enabled,
    })
    setBusy(false)
    if (res.ok && res.account) {
      setAccounts((a) => [...a.filter((x) => x.utility_type !== res.account!.utility_type), res.account!])
      const next = UTILITY_TYPES.filter((t) => t !== res.account!.utility_type && !accounts.some((a) => a.utility_type === t))
      setForm({ utility_type: next[0] || 'electricity', provider_name: '', account_number: '', autopay_enabled: true })
    } else {
      setErr(res.error || 'Could not register this biller.')
    }
  }

  async function toggleAutopay(account: UtilityAccount) {
    setToggling(account.id)
    const res = await setUtilityAutopay(unitId, account.id, !account.autopay_enabled)
    setToggling(null)
    if (res.ok && res.account) setAccounts((a) => a.map((x) => x.id === account.id ? res.account! : x))
  }

  return (
    <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
      <h2 className="font-display text-xl mb-1">Utility & society maintenance auto-pay</h2>
      <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)] mb-5">Electricity, water and RWA dues, paid remotely — no local proxy needed to run to the office and pay a bill.</p>

      {accounts.length > 0 && (
        <div className="divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)] mb-5">
          {accounts.map((a) => (
            <div key={a.id} className="py-3 flex items-center justify-between gap-4 text-sm">
              <div>
                <span className="font-medium">{UTILITY_LABELS[a.utility_type]}</span>
                {(a.provider_name || a.account_number) && (
                  <div className="text-[14px] text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">{[a.provider_name, a.account_number].filter(Boolean).join(' · ')}</div>
                )}
              </div>
              <label className="flex items-center gap-2 text-[12px] tracking-[0.1em] uppercase text-[color-mix(in_srgb,var(--ink)_60%,transparent)] cursor-pointer shrink-0">
                <input type="checkbox" checked={a.autopay_enabled} disabled={toggling === a.id} onChange={() => toggleAutopay(a)} />
                Autopay
              </label>
            </div>
          ))}
        </div>
      )}

      {unregisteredTypes.length > 0 && (
        <div className="mb-6">
          <div className="grid sm:grid-cols-3 gap-3 mb-3">
            <select value={form.utility_type} onChange={(e) => setForm({ ...form, utility_type: e.target.value as UtilityType })}
              className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-3 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]">
              {unregisteredTypes.map((t) => <option key={t} value={t}>{UTILITY_LABELS[t]}</option>)}
            </select>
            <input value={form.provider_name} onChange={(e) => setForm({ ...form, provider_name: e.target.value })}
              placeholder="Provider (optional)" className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-3 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
            <input value={form.account_number} onChange={(e) => setForm({ ...form, account_number: e.target.value })}
              placeholder="Account number (optional)" className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-3 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
          </div>
          <label className="flex items-center gap-2 text-sm mb-3 cursor-pointer">
            <input type="checkbox" checked={form.autopay_enabled} onChange={(e) => setForm({ ...form, autopay_enabled: e.target.checked })} />
            Turn on autopay for this biller
          </label>
          {err && <p className="text-[var(--terra)] text-xs mb-3">{err}</p>}
          <button onClick={register} disabled={busy} className="px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40">
            {busy ? 'Registering…' : 'Register biller'}
          </button>
        </div>
      )}

      <div className="pt-5 border-t border-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
        <span className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_60%,transparent)] block mb-3">Bill history</span>
        {bills.length ? (
          <div className="divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
            {bills.map((b) => (
              <div key={b.id} className="py-2.5 flex items-center justify-between text-sm">
                <div>
                  <span>₹{fmt(Number(b.amount_inr))}</span>
                  {b.due_date && <span className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)]"> · due {new Date(b.due_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>}
                </div>
                <span className={`text-[12px] tracking-[0.15em] uppercase ${b.status === 'failed' ? 'text-[var(--terra)]' : b.status === 'paid' ? 'text-[var(--sage)]' : 'text-[color-mix(in_srgb,var(--ink)_50%,transparent)]'}`}>
                  {BILL_STATUS_LABELS[b.status]}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No bills posted yet.</p>
        )}
        {bills.some((b) => b.status === 'paid' && !b.charged) && (
          <p className="text-[14px] text-[color-mix(in_srgb,var(--ink)_40%,transparent)] mt-3">No live payment gateway is connected yet — paid bills here record the auto-pay workflow without moving real funds.</p>
        )}
      </div>
    </div>
  )
}

const VOTE_INSTRUCTION_LABELS: Record<SocietyVoteInstruction, string> = { for: 'For', against: 'Against', abstain: 'Abstain' }
const VOTE_STATUS_LABELS: Record<string, string> = { submitted: 'Awaiting the meeting', voted: 'Cast', cancelled: 'Cancelled' }

function SocietyLiaisonPanel({ unitId, initialLiaison, initialVotes }: { unitId: string; initialLiaison: SocietyLiaison; initialVotes: SocietyVote[] }) {
  const [liaison, setLiaison] = useState(initialLiaison)
  const [votes, setVotes] = useState(initialVotes)
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState<{ agenda_title: string; agenda_detail: string; meeting_date: string; buyer_instruction: SocietyVoteInstruction; buyer_note: string }>({
    agenda_title: '', agenda_detail: '', meeting_date: '', buyer_instruction: 'for', buyer_note: '',
  })
  const [voteBusy, setVoteBusy] = useState(false)
  const [err, setErr] = useState('')

  async function subscribe() {
    setBusy(true)
    const res = await subscribeSocietyLiaison(unitId)
    setBusy(false)
    if (res.ok && res.liaison) setLiaison(res.liaison)
  }
  async function cancel() {
    setBusy(true)
    const res = await cancelSocietyLiaison(unitId)
    setBusy(false)
    if (res.ok) setLiaison(res.liaison || { unit_id: unitId, status: 'cancelled', started_at: null, cancelled_at: null })
  }

  async function submitVote() {
    if (!form.agenda_title.trim()) { setErr('What is the society voting on?'); return }
    setVoteBusy(true); setErr('')
    const res = await submitSocietyVote(unitId, {
      agenda_title: form.agenda_title.trim(),
      agenda_detail: form.agenda_detail.trim() || undefined,
      meeting_date: form.meeting_date || undefined,
      buyer_instruction: form.buyer_instruction,
      buyer_note: form.buyer_note.trim() || undefined,
    })
    setVoteBusy(false)
    if (res.ok && res.vote) {
      setVotes((v) => [res.vote!, ...v])
      setForm({ agenda_title: '', agenda_detail: '', meeting_date: '', buyer_instruction: 'for', buyer_note: '' })
    } else {
      setErr(res.error || 'Could not submit this instruction.')
    }
  }

  return (
    <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
      <h2 className="font-display text-xl mb-1">RWA/society liaison & voting proxy</h2>
      <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)] mb-5">Someone represents you at society meetings you can't attend, and casts your vote exactly as you instruct.</p>

      {liaison.status === 'active' ? (
        <div className="flex items-center justify-between mb-6">
          <span className="text-[12px] tracking-[0.15em] uppercase px-2 py-1 border border-[color-mix(in_srgb,var(--sage)_60%,transparent)] text-[var(--sage)]">Liaison active</span>
          <button onClick={cancel} disabled={busy} className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] hover:text-[var(--terra)] disabled:opacity-40">
            Cancel
          </button>
        </div>
      ) : (
        <button onClick={subscribe} disabled={busy} className="px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40 mb-6">
          {busy ? 'Activating…' : 'Activate liaison'}
        </button>
      )}

      <div className="mb-5">
        <span className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_60%,transparent)] block mb-2.5">Give a voting instruction</span>
        <input value={form.agenda_title} onChange={(e) => setForm({ ...form, agenda_title: e.target.value })}
          placeholder="What's being voted on?" className="w-full border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm mb-3 focus:outline-none focus:border-[var(--ink)]" />
        <div className="grid sm:grid-cols-2 gap-3 mb-3">
          <select value={form.buyer_instruction} onChange={(e) => setForm({ ...form, buyer_instruction: e.target.value as SocietyVoteInstruction })}
            className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-3 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]">
            {(['for', 'against', 'abstain'] as SocietyVoteInstruction[]).map((v) => <option key={v} value={v}>{VOTE_INSTRUCTION_LABELS[v]}</option>)}
          </select>
          <input value={form.meeting_date} onChange={(e) => setForm({ ...form, meeting_date: e.target.value })} type="date"
            className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-3 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
        </div>
        <textarea value={form.buyer_note} onChange={(e) => setForm({ ...form, buyer_note: e.target.value })}
          placeholder="Any condition on your instruction (optional)" rows={2}
          className="w-full border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm mb-3 focus:outline-none focus:border-[var(--ink)]" />
        {err && <p className="text-[var(--terra)] text-xs mb-3">{err}</p>}
        <button onClick={submitVote} disabled={voteBusy} className="px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40">
          {voteBusy ? 'Submitting…' : 'Submit instruction'}
        </button>
      </div>

      {votes.length ? (
        <div className="divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)] pt-2">
          {votes.map((v) => (
            <div key={v.id} className="py-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="font-medium">{v.agenda_title}</span>
                <span className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] shrink-0">{VOTE_STATUS_LABELS[v.status]}</span>
              </div>
              <div className="text-[14px] text-[color-mix(in_srgb,var(--ink)_55%,transparent)] mt-0.5">Your instruction: {VOTE_INSTRUCTION_LABELS[v.buyer_instruction]}{v.meeting_date ? ` · ${new Date(v.meeting_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}</div>
              {v.outcome_note && <p className="text-[14px] text-[var(--terra)] mt-1">{v.outcome_note}</p>}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No voting instructions given yet.</p>
      )}
    </div>
  )
}

const POLICY_TYPE_LABELS: Record<InsurancePolicyType, string> = { title: 'Title only', property: 'Property only', bundled: 'Bundled (title + property)' }

function InsurancePanel({ unitId, initialPolicies, rateBps }: { unitId: string; initialPolicies: InsurancePolicy[]; rateBps: Record<InsurancePolicyType, number> }) {
  const [policies, setPolicies] = useState(initialPolicies)
  const [coverageCr, setCoverageCr] = useState(1.5)
  const [policyType, setPolicyType] = useState<InsurancePolicyType>('bundled')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const coverageInr = Math.round(coverageCr * 10000000)
  const bps = rateBps[policyType] ?? rateBps.bundled
  const premiumInr = Math.max(2000, Math.round((coverageInr * bps) / 10000))

  async function bind() {
    setBusy(true); setErr('')
    const res = await bindInsurancePolicy(unitId, { policy_type: policyType, coverage_inr: coverageInr })
    setBusy(false)
    if (res.ok && res.policy) {
      setPolicies((p) => [res.policy!, ...p])
    } else {
      setErr(res.error || 'Could not bind this policy.')
    }
  }

  return (
    <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
      <h2 className="font-display text-xl mb-1">Property & title insurance</h2>
      <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)] mb-5">Bundled cover is cheaper than buying title and property insurance separately — bound instantly, at a disclosed rate.</p>

      <div className="flex flex-wrap gap-2 mb-4">
        {(['bundled', 'title', 'property'] as InsurancePolicyType[]).map((t) => (
          <button key={t} onClick={() => setPolicyType(t)}
            className={`px-4 py-2 text-[12px] tracking-[0.1em] uppercase border transition-colors ${policyType === t ? 'bg-[var(--ink)] text-[var(--gold-bright)] border-[var(--ink)]' : 'border-[color-mix(in_srgb,var(--ink)_30%,transparent)] hover:border-[var(--ink)]'}`}>
            {POLICY_TYPE_LABELS[t]}
          </button>
        ))}
      </div>

      <div className="mb-4">
        <div className="flex justify-between items-baseline mb-2">
          <span className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_60%,transparent)]">Coverage</span>
          <span className="font-display text-lg">₹ {fmt(coverageCr, 2)} Cr</span>
        </div>
        <input type="range" min={0.2} max={10} step={0.1} value={coverageCr} onChange={(e) => setCoverageCr(Number(e.target.value))} className="w-full" />
      </div>

      <div className="flex items-baseline justify-between mb-1 p-4 bg-[var(--cream-2)]">
        <span className="text-sm text-[color-mix(in_srgb,var(--ink)_60%,transparent)]">Annual premium <span className="text-[color-mix(in_srgb,var(--ink)_40%,transparent)]">({(bps / 100).toFixed(2)}% of coverage)</span></span>
        <span className="font-display text-xl text-[var(--terra)]">₹{fmt(premiumInr)}</span>
      </div>
      <p className="text-[14px] text-[color-mix(in_srgb,var(--ink)_40%,transparent)] mb-5">Illustrative rate-card premium, not a real insurer's quote — confirm terms before relying on this for an actual claim.</p>

      {err && <p className="text-[var(--terra)] text-xs mb-3">{err}</p>}
      <button onClick={bind} disabled={busy} className="px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40 mb-6">
        {busy ? 'Binding…' : 'Bind policy'}
      </button>

      {policies.length ? (
        <div className="divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
          {policies.map((p) => (
            <div key={p.id} className="py-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-medium">{POLICY_TYPE_LABELS[p.policy_type]}</span>
                <span className={`text-[12px] tracking-[0.15em] uppercase ${p.status === 'active' ? 'text-[var(--sage)]' : 'text-[color-mix(in_srgb,var(--ink)_50%,transparent)]'}`}>{p.status}</span>
              </div>
              <div className="text-[14px] text-[color-mix(in_srgb,var(--ink)_55%,transparent)] mt-0.5">
                ₹{fmt(Number(p.coverage_inr) / 10000000, 2)} Cr cover · ₹{fmt(Number(p.premium_inr))} premium
                {p.end_date && ` · valid to ${new Date(p.end_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No policy bound yet.</p>
      )}
    </div>
  )
}

const REVIEW_STATUS_LABELS: Record<string, string> = { pending: 'Submitted — awaiting review', published: 'Published', rejected: 'Not published' }

function ReviewPanel({ unitId, initialReviews }: { unitId: string; initialReviews: BuyerReview[] }) {
  const [reviews, setReviews] = useState(initialReviews)
  const [form, setForm] = useState({ rating: 5, review_text: '', reviewer_city: '', reviewer_name: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function submit() {
    if (!form.review_text.trim()) { setErr('Share a few words about your experience.'); return }
    if (!form.reviewer_city.trim()) { setErr('Your city of residence helps other NRI buyers relate to your review.'); return }
    setBusy(true); setErr('')
    const res = await submitReview(unitId, {
      rating: form.rating, review_text: form.review_text.trim(), reviewer_city: form.reviewer_city.trim(),
      reviewer_name: form.reviewer_name.trim() || undefined,
    })
    setBusy(false)
    if (res.ok && res.review) {
      setReviews((r) => [res.review!, ...r])
      setForm({ rating: 5, review_text: '', reviewer_city: '', reviewer_name: '' })
    } else {
      setErr(res.error || 'Could not submit this review.')
    }
  }

  return (
    <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
      <h2 className="font-display text-xl mb-1">Leave a review</h2>
      <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)] mb-5">
        Your city of residence is shown alongside your review — an NRI in your own city trusts it more than a generic testimonial. We moderate before anything goes public.
      </p>

      {reviews.length > 0 && (
        <div className="divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)] mb-5">
          {reviews.map((r) => (
            <div key={r.id} className="py-3 text-sm">
              <div className="flex items-center justify-between">
                <span>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</span>
                <span className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">{REVIEW_STATUS_LABELS[r.status]}</span>
              </div>
              <p className="text-[15px] text-[color-mix(in_srgb,var(--ink)_60%,transparent)] mt-1">{r.review_text}</p>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center gap-1.5 mb-3">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} onClick={() => setForm({ ...form, rating: n })} className={`text-2xl leading-none ${n <= form.rating ? 'text-[var(--terra)]' : 'text-[color-mix(in_srgb,var(--ink)_20%,transparent)]'}`}>★</button>
        ))}
      </div>
      <textarea value={form.review_text} onChange={(e) => setForm({ ...form, review_text: e.target.value })}
        placeholder="How was buying with Y-AXIS from where you live?" rows={3}
        className="w-full border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm mb-3 focus:outline-none focus:border-[var(--ink)]" />
      <div className="grid sm:grid-cols-2 gap-3 mb-3">
        <input value={form.reviewer_city} onChange={(e) => setForm({ ...form, reviewer_city: e.target.value })}
          placeholder="Your city of residence (e.g. Dubai)" className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
        <input value={form.reviewer_name} onChange={(e) => setForm({ ...form, reviewer_name: e.target.value })}
          placeholder="Name to show (optional)" className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
      </div>
      {err && <p className="text-[var(--terra)] text-xs mb-3">{err}</p>}
      <button onClick={submit} disabled={busy} className="px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40">
        {busy ? 'Submitting…' : 'Submit review'}
      </button>
    </div>
  )
}

const FUNDING_ACCOUNT_OPTIONS: FundingAccountType[] = ['NRE', 'NRO', 'Both']

function RepatriationPanel({
  unitId, fundingAccountType, initialTransfers, currentFyTotalUsd, limitUsd, currentFy,
}: {
  unitId: string; fundingAccountType: FundingAccountType | null | undefined; initialTransfers: RepatriationTransfer[]
  currentFyTotalUsd: number; limitUsd: number; currentFy: string
}) {
  const [fundingAccount, setFundingAccountState] = useState(fundingAccountType || null)
  const [savingAccount, setSavingAccount] = useState(false)
  const [transfers, setTransfers] = useState(initialTransfers)
  const [total, setTotal] = useState(currentFyTotalUsd)
  const [form, setForm] = useState({ amount_usd: '', transfer_date: '', purpose: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function saveAccount(type: FundingAccountType) {
    setSavingAccount(true)
    const res = await setFundingAccount(unitId, type)
    setSavingAccount(false)
    if (res.ok) setFundingAccountState(type)
  }

  async function logTransfer() {
    const amount = Number(form.amount_usd)
    if (!amount || amount <= 0) { setErr('Enter a transfer amount.'); return }
    if (!form.transfer_date) { setErr('Enter the transfer date.'); return }
    setBusy(true); setErr('')
    const res = await logRepatriationTransfer(unitId, { amount_usd: amount, transfer_date: form.transfer_date, purpose: form.purpose.trim() || undefined })
    setBusy(false)
    if (res.ok && res.transfer) {
      setTransfers((t) => [res.transfer!, ...t])
      if (res.transfer.financial_year === currentFy) setTotal((t) => t + amount)
      setForm({ amount_usd: '', transfer_date: '', purpose: '' })
    } else {
      setErr(res.error || 'Could not log this transfer.')
    }
  }

  const pct = Math.min(100, (total / limitUsd) * 100)

  return (
    <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
      <h2 className="font-display text-xl mb-1">Repatriation tracker</h2>
      <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)] mb-5">
        A running total against the FEMA NRO repatriation limit — <strong>USD {fmt(limitUsd)}/financial year</strong>, across all your assets in India, not per property. This is often called the "LRS" limit, but LRS ($250,000/year) is actually for resident Indians remitting abroad — a different rule applies to you as an NRI. Self-reported: there's no bank integration, so log each transfer yourself.
      </p>

      <div className="mb-5">
        <span className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_60%,transparent)] block mb-2">Which account funded this purchase?</span>
        <div className="flex gap-2">
          {FUNDING_ACCOUNT_OPTIONS.map((t) => (
            <button key={t} onClick={() => saveAccount(t)} disabled={savingAccount}
              className={`px-4 py-2 text-[12px] tracking-[0.15em] uppercase border transition-colors disabled:opacity-40 ${fundingAccount === t ? 'bg-[var(--ink)] text-[var(--gold-bright)] border-[var(--ink)]' : 'border-[color-mix(in_srgb,var(--ink)_30%,transparent)] hover:border-[var(--ink)]'}`}>
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-6">
        <div className="flex justify-between items-baseline mb-2">
          <span className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_60%,transparent)]">FY {currentFy}</span>
          <span className="font-display text-lg">${fmt(total)} <span className="text-[color-mix(in_srgb,var(--ink)_40%,transparent)] text-sm">of ${fmt(limitUsd)}</span></span>
        </div>
        <div className="h-2 bg-[var(--cream-2)] overflow-hidden">
          <div className={`h-full ${pct >= 90 ? 'bg-[var(--terra)]' : 'bg-[var(--sage)]'}`} style={{ width: `${pct}%` }} />
        </div>
        {pct >= 90 && <p className="text-[14px] text-[var(--terra)] mt-2">Close to the annual limit — talk to your CA before transferring more this financial year.</p>}
      </div>

      <div className="grid sm:grid-cols-3 gap-3 mb-3">
        <input value={form.amount_usd} onChange={(e) => setForm({ ...form, amount_usd: e.target.value })}
          placeholder="Amount, USD" type="number" min={0} className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-3 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
        <input value={form.transfer_date} onChange={(e) => setForm({ ...form, transfer_date: e.target.value })}
          type="date" className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-3 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
        <input value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })}
          placeholder="Purpose (optional)" className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-3 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
      </div>
      {err && <p className="text-[var(--terra)] text-xs mb-3">{err}</p>}
      <button onClick={logTransfer} disabled={busy} className="px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40 mb-5">
        {busy ? 'Logging…' : 'Log transfer'}
      </button>

      {transfers.length ? (
        <div className="divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
          {transfers.map((t) => (
            <div key={t.id} className="py-2.5 flex items-center justify-between text-sm">
              <div>
                <span className="font-medium">${fmt(Number(t.amount_usd))}</span>
                {t.purpose && <span className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)]"> · {t.purpose}</span>}
              </div>
              <span className="text-[14px] text-[color-mix(in_srgb,var(--ink)_45%,transparent)]">{new Date(t.transfer_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No transfers logged yet.</p>
      )}
    </div>
  )
}

const RESALE_STATUS_LABELS: Record<string, string> = {
  pending: 'Submitted — awaiting review', published: 'Live on the resale marketplace', sold: 'Marked sold', withdrawn: 'Withdrawn', rejected: 'Not approved',
}

function ResaleListingPanel({ unitId, initialListing }: { unitId: string; initialListing: ResaleListing | null }) {
  const [listing, setListing] = useState(initialListing)
  const [form, setForm] = useState({
    asking_price_cr: listing ? String(Number(listing.asking_price_inr) / 10000000) : '',
    reason: listing?.reason || '', available_from: listing?.available_from?.slice(0, 10) || '', description: listing?.description || '',
  })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [editing, setEditing] = useState(!listing)

  async function submit() {
    const priceInr = Number(form.asking_price_cr) * 10000000
    if (!priceInr || priceInr <= 0) { setErr('Enter an asking price.'); return }
    if (!form.description.trim()) { setErr('Describe the unit for prospective buyers.'); return }
    setBusy(true); setErr('')
    const res = await submitResaleListing(unitId, {
      asking_price_inr: Math.round(priceInr), reason: form.reason.trim() || undefined,
      available_from: form.available_from || undefined, description: form.description.trim(),
    })
    setBusy(false)
    if (res.ok && res.listing) {
      setListing(res.listing)
      setEditing(false)
    } else {
      setErr(res.error || 'Could not submit this listing.')
    }
  }

  async function withdraw() {
    setBusy(true)
    const res = await withdrawResaleListing(unitId)
    setBusy(false)
    if (res.ok) setListing((l) => l ? { ...l, status: 'withdrawn' } : l)
  }

  return (
    <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
      <h2 className="font-display text-xl mb-1">Resale marketplace</h2>
      <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)] mb-5">
        List this unit for other NRI buyers to find — we moderate before it goes live. Estimate your capital gains and TDS on the <a href="/financial-tools" className="text-[var(--terra)] hover:underline">calculator</a> before you set a price.
      </p>

      {listing && !editing ? (
        <div className="mb-5">
          <div className="flex items-center justify-between mb-2">
            <span className="font-display text-lg">₹{fmt(Number(listing.asking_price_inr) / 10000000, 2)} Cr</span>
            <span className={`text-[12px] tracking-[0.15em] uppercase ${listing.status === 'published' ? 'text-[var(--sage)]' : listing.status === 'rejected' ? 'text-[var(--terra)]' : 'text-[color-mix(in_srgb,var(--ink)_50%,transparent)]'}`}>
              {RESALE_STATUS_LABELS[listing.status]}
            </span>
          </div>
          <p className="text-sm text-[color-mix(in_srgb,var(--ink)_70%,transparent)] leading-relaxed mb-3">{listing.description}</p>
          {listing.admin_note && <p className="text-[15px] text-[var(--terra)] mb-3">{listing.admin_note}</p>}
          {['pending', 'published'].includes(listing.status) && (
            <div className="flex gap-4">
              <button onClick={() => setEditing(true)} className="text-[12px] tracking-[0.15em] uppercase text-[var(--terra)] hover:underline">Edit</button>
              <button onClick={withdraw} disabled={busy} className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] hover:text-[var(--terra)] disabled:opacity-40">Withdraw</button>
            </div>
          )}
        </div>
      ) : (
        <div>
          <div className="grid sm:grid-cols-2 gap-3 mb-3">
            <input value={form.asking_price_cr} onChange={(e) => setForm({ ...form, asking_price_cr: e.target.value })}
              placeholder="Asking price, ₹ Cr" type="number" min={0} step="0.01" className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-3 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
            <input value={form.available_from} onChange={(e) => setForm({ ...form, available_from: e.target.value })}
              type="date" className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-3 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
          </div>
          <input value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })}
            placeholder="Reason for selling (optional, shared with ops only)" className="w-full border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm mb-3 focus:outline-none focus:border-[var(--ink)]" />
          <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Describe the unit for prospective buyers" rows={3}
            className="w-full border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm mb-3 focus:outline-none focus:border-[var(--ink)]" />
          {err && <p className="text-[var(--terra)] text-xs mb-3">{err}</p>}
          <div className="flex gap-3">
            <button onClick={submit} disabled={busy} className="px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40">
              {busy ? 'Submitting…' : listing ? 'Save changes' : 'Submit listing'}
            </button>
            {listing && <button onClick={() => setEditing(false)} className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] hover:text-[var(--terra)]">Cancel</button>}
          </div>
        </div>
      )}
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
    <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
      <h2 className="font-display text-xl mb-1">Signatures</h2>
      {!esignConfigured && (
        <p className="text-[14px] text-[var(--terra)] mb-5 border-l-2 border-[var(--terra)] pl-3">
          Demo signature flow — no e-signature provider is connected yet, so signing here records your name and the time only. It is not a legally binding signature.
        </p>
      )}
      <div className="divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
        {requests.map((r) => (
          <div key={r.id} className="py-3 flex items-center justify-between text-sm gap-4">
            <div>
              <span>{DOC_LABELS[r.doc_type] || r.doc_type}</span>
              <div className="text-[14px] text-[color-mix(in_srgb,var(--ink)_45%,transparent)] mt-0.5">
                {SIGNATURE_STATUS_LABELS[r.status]}
                {r.signed_at && ` · ${new Date(r.signed_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`}
              </div>
            </div>
            {r.status === 'sent' && (
              <button onClick={() => sign(r.id)} disabled={busyId === r.id} className="px-4 py-2 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.15em] uppercase disabled:opacity-40 shrink-0">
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
    <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
      <h2 className="font-display text-xl mb-5">Maintenance requests</h2>
      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}
          placeholder="What needs attention?" className="flex-1 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
        <button onClick={submit} disabled={busy} className="px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40 whitespace-nowrap">
          {busy ? 'Sending…' : 'Raise request'}
        </button>
      </div>
      {err && <p className="text-[var(--terra)] text-xs mb-4">{err}</p>}
      {requests.length ? (
        <div className="divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
          {requests.map((r) => (
            <div key={r.id} className="py-3 flex items-center justify-between text-sm">
              <div>
                <span className="font-medium">{r.title}</span>
                {r.detail && <span className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)]"> — {r.detail}</span>}
              </div>
              <span className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] whitespace-nowrap ml-4">{r.status.replace('_', ' ')}</span>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No maintenance requests filed.</p>
      )}
    </div>
  )
}

// ============ Orientation: header, status chips, group nav ============
// Twenty panels in one undifferentiated scroll was the actual usability
// problem here — not any single panel. These three pieces give the page a
// place to start (what's this unit, what's outstanding) and a way to jump
// around it, without touching how any individual panel works.

function StatusChip({ label, state }: { label: string; state: 'good' | 'attention' | 'none' }) {
  const cls = state === 'good'
    ? 'border-[color-mix(in_srgb,var(--sage)_60%,transparent)] text-[var(--sage)]'
    : state === 'attention'
      ? 'border-[color-mix(in_srgb,var(--terra)_60%,transparent)] text-[var(--terra)]'
      : 'border-[color-mix(in_srgb,var(--ink)_15%,transparent)] text-[color-mix(in_srgb,var(--ink)_40%,transparent)]'
  return <span className={`text-[11px] tracking-[0.15em] uppercase px-2.5 py-1 border ${cls}`}>{label}</span>
}

function PropertyHeader({ unit, progress, kycSessions, escrowTransactions, insurancePolicies, resaleListing }: {
  unit: PortalUnit; progress: ProgressEntry[]; kycSessions: KycSession[]
  escrowTransactions: EscrowTransaction[]; insurancePolicies: InsurancePolicy[]; resaleListing: ResaleListing | null
}) {
  const currentStageIdx = STAGE_ORDER.reduce((acc, s, i) => (progress.some((p) => p.stage === s) ? i : acc), -1)
  const constructionState: 'good' | 'attention' | 'none' = currentStageIdx === STAGE_ORDER.length - 1 ? 'good' : currentStageIdx >= 0 ? 'attention' : 'none'
  const constructionLabel = currentStageIdx >= 0 ? STAGE_LABELS[STAGE_ORDER[currentStageIdx]] : 'Not started'

  const kycDone = kycSessions.some((s) => s.status === 'verified' || s.status === 'completed')
  const kycPending = kycSessions.some((s) => s.status === 'requested' || s.status === 'scheduled')
  const kycState: 'good' | 'attention' | 'none' = kycDone ? 'good' : kycPending ? 'attention' : 'none'

  const escrowHeld = escrowTransactions.some((t) => t.status === 'held')
  const escrowState: 'good' | 'attention' | 'none' = escrowHeld ? 'attention' : escrowTransactions.length ? 'good' : 'none'
  const escrowLabel = escrowHeld ? 'Escrow held' : escrowTransactions.length ? 'Escrow released' : 'No escrow'

  const insuranceActive = insurancePolicies.some((p) => p.status === 'active')

  return (
    <div className="mb-8 border border-[color-mix(in_srgb,var(--ink)_20%,transparent)]">
      <div className="aspect-[3/1] bg-[var(--ink)] overflow-hidden">
        {unit.hero_image
          ? <img src={unit.hero_image} alt={unit.project_name} className="w-full h-full object-cover" />
          : (
            <div className="w-full h-full flex items-center justify-center">
              <span className="font-display text-2xl text-[color-mix(in_srgb,var(--gold-bright)_50%,transparent)]">{unit.project_name}</span>
            </div>
          )}
      </div>
      <div className="p-6 md:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
          <div>
            <div className="text-[12px] tracking-[0.2em] uppercase text-[var(--terra)] mb-1">{unit.unit_label}</div>
            <h1 className="font-display text-3xl mb-1">{unit.project_name}</h1>
            <p className="text-sm text-[color-mix(in_srgb,var(--ink)_60%,transparent)]">{unit.micro_market}</p>
          </div>
          {unit.purchase_price_inr && (
            <div className="text-right">
              <div className="text-[11px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-1">Purchase price</div>
              <div className="font-display text-2xl">₹{fmt(unit.purchase_price_inr / 100000)} L</div>
              {unit.purchase_date && (
                <div className="text-[13px] text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">
                  {new Date(unit.purchase_date).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}
                </div>
              )}
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <StatusChip label={`Construction · ${constructionLabel}`} state={constructionState} />
          <StatusChip label={kycDone ? 'KYC verified' : kycPending ? 'KYC in progress' : 'KYC not started'} state={kycState} />
          <StatusChip label={escrowLabel} state={escrowState} />
          <StatusChip label={insuranceActive ? 'Insured' : 'Not insured'} state={insuranceActive ? 'good' : 'none'} />
          {resaleListing && <StatusChip label={`Resale · ${resaleListing.status.replace('_', ' ')}`} state={resaleListing.status === 'published' ? 'attention' : 'none'} />}
        </div>
      </div>
    </div>
  )
}

const GROUPS = [
  { id: 'care', label: 'Property care', icon: HomeIcon },
  { id: 'paperwork', label: 'Paperwork & compliance', icon: ShieldIcon },
  { id: 'ownership', label: 'Ownership & protection', icon: WalletIcon },
  { id: 'exit', label: 'Exit & repatriation', icon: ArrowExitIcon },
] as const

function GroupNav() {
  // Scrolls itself instead of relying on native #hash navigation — the app's
  // top-level ScrollToTop (App.tsx) already does its own hash-based scrolling
  // on route change, and the two fight each other on a same-page click,
  // leaving the URL hash cleared and the page not actually moving.
  function jumpTo(id: string, e: MouseEvent) {
    e.preventDefault()
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  return (
    <nav className="sticky top-0 z-30 -mx-6 px-6 py-3 mb-8 bg-[color-mix(in_srgb,var(--cream)_92%,transparent)] backdrop-blur border-b border-[color-mix(in_srgb,var(--ink)_15%,transparent)] flex flex-wrap gap-2">
      {GROUPS.map((g) => (
        <a key={g.id} href={`#${g.id}`} onClick={(e) => jumpTo(g.id, e)}
          className="flex items-center gap-1.5 px-3 py-2 text-[12px] tracking-[0.1em] uppercase border border-[color-mix(in_srgb,var(--ink)_25%,transparent)] hover:border-[var(--ink)] hover:bg-[var(--cream-2)] transition-colors">
          <g.icon /> {g.label}
        </a>
      ))}
    </nav>
  )
}

function GroupHeader({ id, label, description, icon: Icon }: { id: string; label: string; description: string; icon: (props: Record<string, never>) => JSX.Element }) {
  return (
    <div id={id} className="scroll-mt-20 flex items-start gap-3 mb-6 pt-2">
      <span className="text-[var(--terra)] mt-0.5"><Icon /></span>
      <div>
        <h2 className="font-display text-2xl mb-1">{label}</h2>
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">{description}</p>
      </div>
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
    nominees: UnitNominee[]; succession: UnitSuccession; poaPowerKeys: string[]
    kycSessions: KycSession[]; escrowTransactions: EscrowTransaction[]
    utilityAccounts: UtilityAccount[]; utilityBills: UtilityBill[]
    societyLiaison: SocietyLiaison; societyVotes: SocietyVote[]
    insurancePolicies: InsurancePolicy[]; insuranceRateBps: Record<InsurancePolicyType, number>
    myReviews: BuyerReview[]
    repatriationTransfers: RepatriationTransfer[]; repatriationCurrentFyTotalUsd: number
    repatriationLimitUsd: number; repatriationCurrentFy: string
    resaleListing: ResaleListing | null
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
  if (loading) return <main className="min-h-[50vh] flex items-center justify-center text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Loading…</main>
  if (notFound || !data) return <main className="min-h-[50vh] flex items-center justify-center text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Property not found.</main>

  const { unit, progress, documents, tenancy, healthSubscription, healthVisits, exitRequests, agreementReview, contracts, esignConfigured, signatureRequests, nominees, succession, poaPowerKeys, kycSessions, escrowTransactions, utilityAccounts, utilityBills, societyLiaison, societyVotes, insurancePolicies, insuranceRateBps, myReviews, repatriationTransfers, repatriationCurrentFyTotalUsd, repatriationLimitUsd, repatriationCurrentFy, resaleListing } = data

  return (
    <main className="max-w-5xl mx-auto px-6 py-14">
      <Link to="/portal" className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] hover:text-[var(--terra)]">← Your properties</Link>

      <div className="mt-4">
        <PropertyHeader
          unit={unit} progress={progress} kycSessions={kycSessions} escrowTransactions={escrowTransactions}
          insurancePolicies={insurancePolicies} resaleListing={resaleListing}
        />
      </div>

      <GroupNav />

      <GroupHeader id="care" icon={HomeIcon} label="Property care" description="The physical side of ownership — construction, documents, upkeep." />
      <div className="grid md:grid-cols-2 gap-6 mb-6">
        <ProgressTimeline progress={progress} />
        <DocumentVault documents={documents} />
      </div>
      <div className="grid md:grid-cols-2 gap-6 mb-6">
        <HealthCheckPanel unitId={unit.id} initialSubscription={healthSubscription} initialVisits={healthVisits} />
        <SocietyLiaisonPanel unitId={unit.id} initialLiaison={societyLiaison} initialVotes={societyVotes} />
      </div>
      <div className="mb-10"><MaintenancePanel unitId={unit.id} /></div>

      <GroupHeader id="paperwork" icon={ShieldIcon} label="Paperwork & compliance" description="Everything that normally needs you standing in an office in India." />
      <div className="grid md:grid-cols-2 gap-6 mb-6">
        <KycPoaTracker unitId={unit.id} initialDocuments={documents} />
        <VideoKycPanel unitId={unit.id} initialSessions={kycSessions} />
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
      <div className="grid md:grid-cols-2 gap-6 mb-6">
        <PoaGeneratorPanel
          unitId={unit.id} poaPowerKeys={poaPowerKeys}
          onGenerated={(c) => setData((d) => d ? { ...d, contracts: [c, ...d.contracts] } : d)}
        />
        <SuccessionPanel unitId={unit.id} initialNominees={nominees} initialSuccession={succession} />
      </div>
      <div className="mb-10"><RiskCheckPanel unitId={unit.id} initialReview={agreementReview} /></div>

      <GroupHeader id="ownership" icon={WalletIcon} label="Ownership & protection" description="Money movement and cover, once the unit is yours." />
      <div className="grid md:grid-cols-2 gap-6 mb-6">
        <EscrowPanel unitId={unit.id} initialTransactions={escrowTransactions} />
        <InsurancePanel unitId={unit.id} initialPolicies={insurancePolicies} rateBps={insuranceRateBps} />
      </div>
      {tenancy && <div className="grid md:grid-cols-2 gap-6 mb-6"><TenancyCard tenancy={tenancy} /></div>}
      <div className="mb-10"><UtilityAutopayPanel unitId={unit.id} initialAccounts={utilityAccounts} initialBills={utilityBills} /></div>

      <GroupHeader id="exit" icon={ArrowExitIcon} label="Exit & repatriation" description="Bringing the money home, or moving on from the unit entirely." />
      <div className="mb-6">
        <RepatriationPanel
          unitId={unit.id} fundingAccountType={unit.funding_account_type} initialTransfers={repatriationTransfers}
          currentFyTotalUsd={repatriationCurrentFyTotalUsd} limitUsd={repatriationLimitUsd} currentFy={repatriationCurrentFy}
        />
      </div>
      <div className="mb-6"><ExitRequestPanel unitId={unit.id} initialRequests={exitRequests} /></div>
      <div className="mb-6"><ResaleListingPanel unitId={unit.id} initialListing={resaleListing} /></div>
      <div className="mb-6"><ReviewPanel unitId={unit.id} initialReviews={myReviews} /></div>
    </main>
  )
}
