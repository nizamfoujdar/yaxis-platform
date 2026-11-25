import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import SsoButtons from '../components/SsoButtons'
import {
  adminLogin, adminLogin2fa, adminLogout, getToken,
  fetchLeads, fetchDeals, moveDealStage, updateLeadStatus, fetchInsights,
  fetchProjects, fetchProject, addProjectMedia, uploadProjectMedia, deleteProjectMedia,
  createProject, updateProject, fetchDevelopers, createDeveloper,
  fetchPartners, createPartner, setPartnerActive,
  fetchUnits, createUnit, postProgressUpdate, createDocument, createTenancy,
  fetchDocuments, setDocumentStatus, openDocument, getDocumentLink, fetchDocumentAccessLog, DOCUMENT_ACCEPT, DOCUMENT_MAX_BYTES, fetchAllocations, createAllocation, updateAllocationClaimed,
  fetchHealthVisits, scheduleHealthVisit, updateHealthVisit, fetchExitRequestsAdmin, updateExitRequestStatus,
  fetchSubscriptionsAdmin,
  fetchStaff, createStaff, assignLead, autoAssignLeads, fetchLeadActivities, addLeadActivity,
  fetchLeadTasks, createLeadTask, setLeadTaskStatus, fetchUpcomingTasks,
  requestSignature, generateUnitContract, fetchUnitContracts, fetchUnitContract,
  fetchLeadOffers, createOffer, setOfferStatus,
  fetchCommissions, createCommission, setCommissionStatus,
  type Lead, type JvDeal, type ProjectInsight, type Project, type MediaKind,
  type ProjectInput, type Developer, type NearbyItem, type ProjectMedia, type Partner,
  type AdminUnit, type AdminDocument, type DocumentStatus, type ProgressMediaItem, type Allocation,
  type AdminHealthVisit, type AdminExitRequest, type ExitRequestStatus, type AdminSubscription,
  type StaffMember, type LeadActivity, type LeadTask, type UpcomingTask,
  type AdminContract, type Offer, type OfferParty, type AdminCommission, type CommissionStatus,
  fetchChatConversations, fetchChatThread, replyToChat, closeChatConversation, setChatMode,
  fetchLandingPages, createLandingPage, updateLandingPage,
  fetchSocialPosts, createSocialPost, publishSocialPost,
  type AdminChatConversation, type ChatMessage, type AdminLandingPage, type LandingPageInput, type SocialPost, type SocialPlatform,
  fetchFunnel, fetchCMA, fetchReportFields, runReport, fetchReportDefinitions, saveReportDefinition, deleteReportDefinition,
  type FunnelStage, type CMAResult, type ReportEntity, type ReportFieldDef, type ReportDefinition,
  fetchTwoFaStatus, setupTwoFa, confirmTwoFa, disableTwoFa, fetchAuditLog,
  type TwoFaSetup, type AuditLogEntry,
  fetchJobs, runJobNow, type ScheduledJob,
  fetchKycSessions, updateKycSession, fetchEscrowTransactions, updateEscrowTransaction,
  fetchVerificationRequests, updateVerificationRequest,
  type AdminKycSession, type KycSessionStatus, type AdminEscrowTransaction,
  type VerificationRequest, type VerificationStatus,
  fetchUtilityAccounts, fetchUtilityBills, postUtilityBill, setUtilityBillStatus,
  fetchSocietyVotes, updateSocietyVote, fetchInsurancePolicies, cancelInsurancePolicy,
  type AdminUtilityAccount, type AdminUtilityBill, type AdminSocietyVote, type AdminInsurancePolicy,
  fetchReviewsAdmin, moderateReview,
  type AdminReview, type ReviewStatus,
  fetchRepatriationTransfersAdmin, type AdminRepatriationTransfer,
  fetchLenderPartners, createLenderPartner, updateLenderPartner, type LenderPartner,
  fetchLoanInquiries, updateLoanInquiryStatus, type AdminLoanInquiry,
  fetchResaleListingsAdmin, moderateResaleListing, type AdminResaleListing, type ResaleListingStatus,
  type FundingAccountType,
} from '../lib/api'
import { GOAL_META, PROPERTY_TYPE_META } from '../lib/constants'

const MEDIA_KIND_OPTIONS: MediaKind[] = ['hero', 'gallery', 'floor_plan', 'walkthrough', 'brochure']
const PROPERTY_STATUS_OPTIONS: { value: NonNullable<Project['status']>; label: string }[] = [
  { value: 'active', label: 'Active' },
  { value: 'sold_out', label: 'Sold out' },
  { value: 'archived', label: 'Archived' },
]

function slugify(name: string) {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

const STAGES = ['sourcing', 'title_dd', 'feasibility', 'term_sheet', 'agreement']
const STAGE_LABELS: Record<string, string> = {
  sourcing: 'Sourcing', title_dd: 'Title DD', feasibility: 'Feasibility',
  term_sheet: 'Term sheet', agreement: 'Agreement',
}

const STATUS_ORDER = ['new', 'contacted', 'qualified', 'closed']
const STATUS_META: Record<string, { label: string; dot: string }> = {
  new: { label: 'New', dot: 'var(--sage)' },
  contacted: { label: 'Contacted', dot: 'var(--gold)' },
  qualified: { label: 'Qualified', dot: 'var(--terra)' },
  closed: { label: 'Closed', dot: 'var(--ink)' },
}

function Login({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [pendingToken, setPendingToken] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit() {
    setBusy(true); setErr('')
    const res = await adminLogin(email, password)
    setBusy(false)
    if (res.ok && res.requires2fa && res.pending_token) { setPendingToken(res.pending_token); return }
    if (res.ok) onDone()
    else setErr(res.error || 'Login failed')
  }

  async function submitCode() {
    setBusy(true); setErr('')
    const res = await adminLogin2fa(pendingToken, code)
    setBusy(false)
    if (res.ok) onDone()
    else setErr(res.error || 'Invalid code')
  }

  if (pendingToken) {
    return (
      <main className="min-h-[70vh] flex items-center justify-center px-6">
        <div className="w-full max-w-sm border border-[var(--ink)] p-10 bg-[var(--cream)]">
          <div className="text-[12px] tracking-[0.3em] uppercase text-[var(--terra)] mb-2">Y-AXIS Team</div>
          <h1 className="font-display text-3xl mb-3">Verification code</h1>
          <p className="text-sm text-[color-mix(in_srgb,var(--ink)_60%,transparent)] mb-6">Enter the 6-digit code from your authenticator app, or a backup code.</p>
          <input
            className="w-full border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-3 text-sm mb-6 tracking-[0.3em] text-center focus:outline-none focus:border-[var(--ink)]"
            placeholder="000000" value={code}
            onChange={(e) => setCode(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submitCode()}
          />
          {err && <p className="text-[var(--terra)] text-xs mb-4">{err}</p>}
          <button
            onClick={submitCode} disabled={busy || !code.trim()}
            className="w-full py-3.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.25em] uppercase disabled:opacity-50"
          >
            {busy ? 'Verifying…' : 'Verify'}
          </button>
          <button
            onClick={() => { setPendingToken(''); setCode(''); setErr('') }}
            className="w-full mt-3 text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)]"
          >
            ← Back
          </button>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-[70vh] flex items-center justify-center px-6">
      <div className="w-full max-w-sm border border-[var(--ink)] p-10 bg-[var(--cream)]">
        <div className="text-[12px] tracking-[0.3em] uppercase text-[var(--terra)] mb-2">Y-AXIS Team</div>
        <h1 className="font-display text-3xl mb-8">Admin sign in</h1>
        <input
          className="w-full border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-3 text-sm mb-4 focus:outline-none focus:border-[var(--ink)]"
          placeholder="Email" type="email" value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <input
          className="w-full border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-3 text-sm mb-6 focus:outline-none focus:border-[var(--ink)]"
          placeholder="Password" type="password" value={password}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
        />
        <Link to="/reset-password" state={{ email }} className="block -mt-4 mb-6 text-right text-xs text-[var(--terra)] underline">Forgot password?</Link>
        {err && <p className="text-[var(--terra)] text-xs mb-4">{err}</p>}
        <button
          onClick={submit} disabled={busy}
          className="w-full py-3.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.25em] uppercase disabled:opacity-50"
        >
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        <SsoButtons />
      </div>
    </main>
  )
}

// ---------- analytics helpers ----------

function startOfWeek(d: Date) {
  const x = new Date(d)
  const day = x.getDay()
  const diff = (day + 6) % 7 // days since Monday
  x.setDate(x.getDate() - diff)
  x.setHours(0, 0, 0, 0)
  return x
}

function weeklyBuckets(leads: Lead[], count: number) {
  const thisWeekStart = startOfWeek(new Date())
  const weeks = Array.from({ length: count }, (_, i) => {
    const start = new Date(thisWeekStart)
    start.setDate(start.getDate() - (count - 1 - i) * 7)
    const end = new Date(start)
    end.setDate(end.getDate() + 7)
    return {
      key: start.toISOString(), start, end, count: 0,
      label: start.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
    }
  })
  for (const l of leads) {
    const t = new Date(l.created_at)
    const bucket = weeks.find((w) => t >= w.start && t < w.end)
    if (bucket) bucket.count++
  }
  return weeks
}

function countBy(leads: Lead[], key: 'status' | 'vertical', labels?: Record<string, string>) {
  const counts = new Map<string, number>()
  for (const l of leads) {
    const v = (l[key] as string) || 'unknown'
    counts.set(v, (counts.get(v) || 0) + 1)
  }
  return [...counts.entries()]
    .map(([k, count]) => ({ key: k, label: labels?.[k] || k.replace(/_/g, ' '), count }))
    .sort((a, b) => b.count - a.count)
}

// ---------- small chart primitives ----------

function StatTile({ value, label, tone, onClick }: { value: string; label: string; tone?: 'alert'; onClick?: () => void }) {
  const body = (
    <>
      <div className={`font-display text-3xl ${tone === 'alert' ? 'text-[var(--terra)]' : ''}`}>{value}</div>
      <div className={`text-[14px] tracking-wide mt-1 ${tone === 'alert' ? 'text-[var(--terra)]' : 'text-[color-mix(in_srgb,var(--ink)_60%,transparent)]'}`}>{label}</div>
    </>
  )
  return onClick
    ? <button onClick={onClick} className="bg-[var(--cream)] p-5 text-left hover:bg-[var(--cream-2)] transition-colors">{body}</button>
    : <div className="bg-[var(--cream)] p-5">{body}</div>
}

// "Overdue" = still 'new', nobody has logged a call/email, and the response
// deadline set at intake has passed. Shown on every lead row so it can't be
// missed the way the pipeline backlog was before.
function ResponseBadge({ lead }: { lead: Lead }) {
  if (lead.overdue && lead.response_due_at) {
    return <div className="text-[12px] text-[var(--terra)] mt-0.5">● Overdue · was due {new Date(lead.response_due_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>
  }
  if (lead.status === 'new' && !lead.first_contacted_at && lead.response_due_at) {
    return <div className="text-[12px] text-[var(--gold-deep)] mt-0.5">Reply by {new Date(lead.response_due_at).toLocaleString('en-IN', { hour: '2-digit', minute: '2-digit' })}</div>
  }
  return null
}

function WeeklyTrendChart({ leads }: { leads: Lead[] }) {
  const weeks = useMemo(() => weeklyBuckets(leads, 8), [leads])
  const max = Math.max(1, ...weeks.map((w) => w.count))
  const peak = weeks.reduce((a, b) => (b.count > a.count ? b : a), weeks[0])
  const W = 400, BASE_Y = 108, TOP = 14
  const slot = W / weeks.length
  const barW = slot * 0.5

  return (
    <svg
      viewBox={`0 0 ${W} 140`} className="w-full h-36" role="img"
      aria-label={`Weekly lead volume over the last ${weeks.length} weeks. Highest week was ${peak.label} with ${peak.count} lead${peak.count === 1 ? '' : 's'}.`}
    >
      <line x1="0" y1={BASE_Y} x2={W} y2={BASE_Y} stroke="var(--ink)" strokeOpacity="0.15" />
      {weeks.map((w, i) => {
        const h = (w.count / max) * (BASE_Y - TOP)
        const x = i * slot + (slot - barW) / 2
        const y = BASE_Y - h
        const isCurrent = i === weeks.length - 1
        return (
          <g key={w.key}>
            <rect x={x} y={y} width={barW} height={h} rx="1.5" fill="var(--ink)" fillOpacity={isCurrent ? 1 : 0.5} />
            {w.count > 0 && (
              <text x={x + barW / 2} y={y - 5} textAnchor="middle" fontSize="10" fill="var(--ink)" fillOpacity="0.7">
                {w.count}
              </text>
            )}
            <text x={x + barW / 2} y={BASE_Y + 14} textAnchor="middle" fontSize="8.5" fill="var(--ink)" fillOpacity="0.45">
              {w.label}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

function BreakdownBars({
  items, colorFor, emptyLabel,
}: {
  items: { key: string; label: string; count: number }[]
  colorFor?: (key: string) => string
  emptyLabel: string
}) {
  if (!items.length) {
    return <p className="text-[color-mix(in_srgb,var(--ink)_40%,transparent)] text-sm py-6 text-center">{emptyLabel}</p>
  }
  const total = items.reduce((s, i) => s + i.count, 0) || 1
  const max = Math.max(1, ...items.map((i) => i.count))
  return (
    <div className="space-y-3.5">
      {items.map((i) => (
        <div key={i.key}>
          <div className="flex justify-between items-baseline gap-3 text-[14px] mb-1.5">
            <span className="capitalize tracking-[0.06em] text-[color-mix(in_srgb,var(--ink)_75%,transparent)] truncate">{i.label}</span>
            <span className="text-[color-mix(in_srgb,var(--ink)_45%,transparent)] whitespace-nowrap tabular-nums">
              {i.count} · {Math.round((i.count / total) * 100)}%
            </span>
          </div>
          <div className="h-1.5 bg-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
            <div
              className="h-full transition-[width] duration-300"
              style={{ width: `${(i.count / max) * 100}%`, background: colorFor ? colorFor(i.key) : 'var(--ink)' }}
            />
          </div>
        </div>
      ))}
    </div>
  )
}

function Panel({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
      <h3 className="font-display text-lg mb-0.5">{title}</h3>
      <p className="text-[14px] text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-5">{subtitle}</p>
      {children}
    </div>
  )
}

function StatusSelect({ lead, onChange, busy }: { lead: Lead; onChange: (id: string, status: string) => void; busy: boolean }) {
  const meta = STATUS_META[lead.status] || STATUS_META.new
  return (
    <label className="inline-flex items-center gap-1.5 border border-[color-mix(in_srgb,var(--ink)_25%,transparent)] pl-2.5 pr-1.5 py-1.5 cursor-pointer hover:border-[color-mix(in_srgb,var(--ink)_50%,transparent)] transition-colors">
      <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: meta.dot }} aria-hidden />
      <select
        value={lead.status}
        disabled={busy}
        onChange={(e) => onChange(lead.id, e.target.value)}
        aria-label={`Status for ${lead.full_name}`}
        className="bg-transparent text-[12px] tracking-[0.14em] uppercase text-[var(--ink)] focus:outline-none cursor-pointer disabled:opacity-40 disabled:cursor-wait"
      >
        {STATUS_ORDER.map((s) => (
          <option key={s} value={s}>{STATUS_META[s].label}</option>
        ))}
      </select>
    </label>
  )
}

function ScoreBadge({ score }: { score: number }) {
  const tier = score >= 60 ? { label: 'Hot', cls: 'border-[color-mix(in_srgb,var(--terra)_50%,transparent)] text-[var(--terra)]' }
    : score >= 30 ? { label: 'Warm', cls: 'border-[color-mix(in_srgb,var(--gold)_60%,transparent)] text-[var(--gold-deep)]' }
    : { label: 'Cold', cls: 'border-[color-mix(in_srgb,var(--ink)_20%,transparent)] text-[color-mix(in_srgb,var(--ink)_45%,transparent)]' }
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-1 text-[12px] tracking-[0.1em] uppercase border ${tier.cls}`}>
      {tier.label} · {score}
    </span>
  )
}

function StaffPanel({ staff, onStaffAdded }: { staff: StaffMember[]; onStaffAdded: (s: StaffMember) => void }) {
  const [form, setForm] = useState({ email: '', full_name: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function handleAdd() {
    if (!form.email.trim() || !form.full_name.trim()) { setErr('Name and email are required.'); return }
    setBusy(true); setErr('')
    const res = await createStaff({ email: form.email.trim(), full_name: form.full_name.trim() })
    setBusy(false)
    if (res.ok && res.staff) {
      onStaffAdded(res.staff)
      setForm({ email: '', full_name: '' })
    } else {
      setErr(res.error || 'Could not add this team member.')
    }
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-3">
        <input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} placeholder="Full name" className="flex-1 min-w-[140px] border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-3 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
        <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="Email" type="email" className="flex-1 min-w-[160px] border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-3 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
        <button onClick={handleAdd} disabled={busy} className="px-4 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.15em] uppercase disabled:opacity-40 shrink-0">
          + Add
        </button>
      </div>
      {err && <p className="text-[var(--terra)] text-xs mb-3">{err}</p>}
      {staff.length ? (
        <ul className="text-sm text-[color-mix(in_srgb,var(--ink)_70%,transparent)] space-y-1">
          {staff.map((s) => (
            <li key={s.id} className="flex justify-between">
              <span>{s.full_name}</span>
              <span className="text-[color-mix(in_srgb,var(--ink)_45%,transparent)]">{s.role}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No team members yet — add one above to start assigning leads.</p>
      )}
    </div>
  )
}

const ACTIVITY_TYPE_LABELS: Record<string, string> = {
  note: 'Note', call: 'Call', email: 'Email', status_change: 'Status change', assignment: 'Assignment', system: 'System',
}

function LeadDetailPanel({ lead, onClose }: { lead: Lead; onClose: () => void }) {
  const [activities, setActivities] = useState<LeadActivity[]>([])
  const [tasks, setTasks] = useState<LeadTask[]>([])
  const [loading, setLoading] = useState(true)
  const [noteForm, setNoteForm] = useState<{ type: 'note' | 'call' | 'email'; body: string }>({ type: 'note', body: '' })
  const [taskForm, setTaskForm] = useState({ title: '', due_date: '' })
  const [busy, setBusy] = useState(false)
  const [offers, setOffers] = useState<Offer[]>([])
  const [offerForm, setOfferForm] = useState<{ party: OfferParty; price_cr: string; note: string }>({ party: 'buyer', price_cr: '', note: '' })
  const [offerBusy, setOfferBusy] = useState(false)

  async function load() {
    const [a, t, o] = await Promise.all([fetchLeadActivities(lead.id), fetchLeadTasks(lead.id), fetchLeadOffers(lead.id)])
    setActivities(a); setTasks(t); setOffers(o); setLoading(false)
  }
  useEffect(() => { load() }, [lead.id])

  async function submitOffer() {
    if (!offerForm.price_cr) return
    setOfferBusy(true)
    const res = await createOffer(lead.id, {
      party: offerForm.party, price_inr: Math.round(Number(offerForm.price_cr) * 10000000), note: offerForm.note.trim() || undefined,
    })
    setOfferBusy(false)
    if (res.ok && res.offer) {
      setOffers((o) => [...o.map((x) => x.status === 'proposed' ? { ...x, status: 'countered' as const } : x), res.offer!])
      setOfferForm({ party: 'buyer', price_cr: '', note: '' })
    }
  }

  async function advanceOffer(offer: Offer, status: 'accepted' | 'rejected' | 'withdrawn') {
    const res = await setOfferStatus(lead.id, offer.id, status)
    if (res.ok) setOffers((o) => o.map((x) => x.id === offer.id ? { ...x, status } : x))
  }

  async function submitNote() {
    if (!noteForm.body.trim()) return
    setBusy(true)
    const res = await addLeadActivity(lead.id, { type: noteForm.type, body: noteForm.body.trim() })
    setBusy(false)
    if (res.ok && res.activity) {
      setActivities((a) => [res.activity!, ...a])
      setNoteForm({ type: 'note', body: '' })
    }
  }

  async function submitTask() {
    if (!taskForm.title.trim()) return
    setBusy(true)
    const res = await createLeadTask(lead.id, { title: taskForm.title.trim(), due_date: taskForm.due_date || undefined })
    setBusy(false)
    if (res.ok && res.task) {
      setTasks((t) => [...t, res.task!])
      setTaskForm({ title: '', due_date: '' })
    }
  }

  async function toggleTask(task: LeadTask) {
    const next = task.status === 'open' ? 'done' : 'open'
    setTasks((t) => t.map((x) => x.id === task.id ? { ...x, status: next } : x))
    const res = await setLeadTaskStatus(lead.id, task.id, next)
    if (!res.ok) setTasks((t) => t.map((x) => x.id === task.id ? { ...x, status: task.status } : x))
  }

  return (
    <section className="border border-[var(--ink)] p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h3 className="font-display text-lg">{lead.full_name}</h3>
          <p className="text-[14px] text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">{lead.email}{lead.phone ? ` · ${lead.phone}` : ''} · Interest: {lead.interest || '—'}</p>
          {lead.preferred_language && lead.preferred_language !== 'English' && (
            <p className="text-[12px] tracking-[0.1em] uppercase text-[var(--terra)] mt-1">Call in {lead.preferred_language}</p>
          )}
          {lead.message && <p className="text-[15px] text-[color-mix(in_srgb,var(--ink)_65%,transparent)] mt-2 max-w-2xl">{lead.message}</p>}
        </div>
        <button onClick={onClose} className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] hover:text-[var(--terra)]">Close</button>
      </div>

      {loading ? <p className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Loading…</p> : (
        <div className="grid md:grid-cols-2 gap-8">
          <div>
            <h4 className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-4">Activity timeline</h4>
            <div className="flex gap-2 mb-3">
              <select value={noteForm.type} onChange={(e) => setNoteForm({ ...noteForm, type: e.target.value as typeof noteForm.type })}
                className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-2 py-2.5 text-xs focus:outline-none focus:border-[var(--ink)]">
                <option value="note">Note</option>
                <option value="call">Call</option>
                <option value="email">Email</option>
              </select>
              <input value={noteForm.body} onChange={(e) => setNoteForm({ ...noteForm, body: e.target.value })}
                placeholder="Log a note or call…" className="flex-1 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-3 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
              <button onClick={submitNote} disabled={busy} className="px-4 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.15em] uppercase disabled:opacity-40 shrink-0">Add</button>
            </div>
            {activities.length ? (
              <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                {activities.map((a) => (
                  <div key={a.id} className="text-sm border-l-2 border-[color-mix(in_srgb,var(--ink)_15%,transparent)] pl-3">
                    <div className="flex items-center gap-2 text-[14px] text-[color-mix(in_srgb,var(--ink)_45%,transparent)] mb-0.5">
                      <span>{ACTIVITY_TYPE_LABELS[a.type] || a.type}</span>
                      <span>·</span>
                      <span>{new Date(a.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span>
                      {a.created_by && <><span>·</span><span>{a.created_by}</span></>}
                    </div>
                    {a.body && <p className="text-[color-mix(in_srgb,var(--ink)_75%,transparent)]">{a.body}</p>}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No activity logged yet.</p>
            )}
          </div>

          <div>
            <h4 className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-4">Follow-up tasks</h4>
            <div className="flex gap-2 mb-3">
              <input value={taskForm.title} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
                placeholder="Task title" className="flex-1 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-3 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
              <input value={taskForm.due_date} onChange={(e) => setTaskForm({ ...taskForm, due_date: e.target.value })}
                type="date" className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-3 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
              <button onClick={submitTask} disabled={busy} className="px-4 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.15em] uppercase disabled:opacity-40 shrink-0">Add</button>
            </div>
            {tasks.length ? (
              <div className="space-y-2">
                {tasks.map((t) => (
                  <label key={t.id} className={`flex items-center gap-3 text-sm py-1.5 cursor-pointer ${t.status === 'done' ? 'text-[color-mix(in_srgb,var(--ink)_40%,transparent)] line-through' : ''}`}>
                    <input type="checkbox" checked={t.status === 'done'} onChange={() => toggleTask(t)} />
                    <span className="flex-1">{t.title}</span>
                    {t.due_date && <span className="text-[14px] text-[color-mix(in_srgb,var(--ink)_45%,transparent)]">{new Date(t.due_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>}
                  </label>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No follow-up tasks yet.</p>
            )}
          </div>
        </div>
      )}

      {!loading && (
        <div className="mt-8 pt-6 border-t border-[color-mix(in_srgb,var(--ink)_15%,transparent)]">
          <h4 className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-4">Offers & negotiation</h4>
          <div className="flex flex-wrap gap-2 mb-4">
            <select value={offerForm.party} onChange={(e) => setOfferForm({ ...offerForm, party: e.target.value as OfferParty })}
              className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-2 py-2.5 text-xs focus:outline-none focus:border-[var(--ink)]">
              <option value="buyer">Buyer offer</option>
              <option value="seller">Seller counter</option>
            </select>
            <input value={offerForm.price_cr} onChange={(e) => setOfferForm({ ...offerForm, price_cr: e.target.value })}
              placeholder="Price (₹ Cr)" type="number" step="0.01" className="w-32 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-3 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
            <input value={offerForm.note} onChange={(e) => setOfferForm({ ...offerForm, note: e.target.value })}
              placeholder="Note (optional)" className="flex-1 min-w-[160px] border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-3 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]" />
            <button onClick={submitOffer} disabled={offerBusy} className="px-4 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.15em] uppercase disabled:opacity-40">
              {offerBusy ? 'Adding…' : 'Add round'}
            </button>
          </div>
          {offers.length ? (
            <div className="divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
              {offers.map((o) => (
                <div key={o.id} className="py-2.5 flex items-center justify-between gap-4 text-sm">
                  <div>
                    <span className="text-[color-mix(in_srgb,var(--ink)_45%,transparent)]">Round {o.round} · {o.party} ·</span> ₹{(Number(o.price_inr) / 10000000).toFixed(2)} Cr
                    {o.note && <span className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)]"> — {o.note}</span>}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">{o.status}</span>
                    {o.status === 'proposed' && (
                      <>
                        <button onClick={() => advanceOffer(o, 'accepted')} className="text-[12px] tracking-[0.15em] uppercase text-[var(--sage)] hover:underline">Accept</button>
                        <button onClick={() => advanceOffer(o, 'rejected')} className="text-[12px] tracking-[0.15em] uppercase text-[var(--terra)] hover:underline">Reject</button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No offers logged yet.</p>
          )}
        </div>
      )}
    </section>
  )
}

function LeadsSkeleton() {
  return (
    <div className="space-y-8 animate-pulse">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-[color-mix(in_srgb,var(--ink)_15%,transparent)] border border-[color-mix(in_srgb,var(--ink)_15%,transparent)]">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="bg-[var(--cream)] p-5">
            <div className="h-7 w-14 bg-[color-mix(in_srgb,var(--ink)_10%,transparent)] mb-2" />
            <div className="h-2.5 w-20 bg-[color-mix(in_srgb,var(--ink)_10%,transparent)]" />
          </div>
        ))}
      </div>
      <div className="grid md:grid-cols-2 gap-6">
        {[0, 1].map((i) => (
          <div key={i} className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6 h-48">
            <div className="h-4 w-32 bg-[color-mix(in_srgb,var(--ink)_10%,transparent)] mb-6" />
            <div className="h-24 bg-[color-mix(in_srgb,var(--ink)_5%,transparent)]" />
          </div>
        ))}
      </div>
    </div>
  )
}

export default function Admin() {
  const [authed, setAuthed] = useState(!!getToken())
  const [tab, setTab] = useState<'leads' | 'deals' | 'insights' | 'properties' | 'partners' | 'units' | 'memberships' | 'verification' | 'reviews' | 'lending' | 'resale' | 'marketing' | 'analytics' | 'security'>('leads')
  const [leads, setLeads] = useState<Lead[]>([])
  const [deals, setDeals] = useState<JvDeal[]>([])
  const [insights, setInsights] = useState<ProjectInsight[]>([])
  const [insightTotals, setInsightTotals] = useState<{ event_type: string; n: number }[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [pendingStatus, setPendingStatus] = useState<string | null>(null)
  const [staff, setStaff] = useState<StaffMember[]>([])
  const [upcomingTasks, setUpcomingTasks] = useState<UpcomingTask[]>([])
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null)
  const [autoAssigning, setAutoAssigning] = useState(false)

  const [search, setSearch] = useState('')
  const [clientTypeFilter, setClientTypeFilter] = useState<'all' | 'nri' | 'domestic'>('all')
  const [verticalFilter, setVerticalFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [overdueOnly, setOverdueOnly] = useState(false)

  async function load() {
    try {
      setErr('')
      const [l, d, i, s, t] = await Promise.all([fetchLeads(), fetchDeals(), fetchInsights(), fetchStaff(), fetchUpcomingTasks()])
      setLeads(l); setDeals(d); setInsights(i.projects); setInsightTotals(i.totals); setStaff(s); setUpcomingTasks(t)
    } catch {
      setAuthed(false)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { if (authed) { setLoading(true); load() } }, [authed])

  async function handleStatusChange(id: string, status: string) {
    const prev = leads
    setPendingStatus(id)
    setLeads((ls) => ls.map((l) => (l.id === id ? { ...l, status } : l)))
    const res = await updateLeadStatus(id, status)
    if (!res.ok) setLeads(prev)
    setPendingStatus(null)
  }

  async function handleAssign(id: string, assignedTo: string) {
    const prev = leads
    const owner = staff.find((s) => s.id === assignedTo)
    setLeads((ls) => ls.map((l) => (l.id === id ? { ...l, assigned_to: assignedTo || null, assigned_to_name: owner?.full_name || null } : l)))
    const res = await assignLead(id, assignedTo || null)
    if (!res.ok) setLeads(prev)
  }

  async function handleAutoAssign() {
    setAutoAssigning(true)
    const res = await autoAssignLeads()
    setAutoAssigning(false)
    if (res.ok) load()
  }

  const verticals = useMemo(
    () => [...new Set(leads.map((l) => l.vertical).filter(Boolean))].sort(),
    [leads]
  )

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase()
    return leads.filter((l) => {
      if (clientTypeFilter !== 'all' && l.client_type !== clientTypeFilter) return false
      if (verticalFilter !== 'all' && l.vertical !== verticalFilter) return false
      if (statusFilter !== 'all' && l.status !== statusFilter) return false
      if (overdueOnly && !l.overdue) return false
      if (q && !`${l.full_name} ${l.email} ${l.country || ''}`.toLowerCase().includes(q)) return false
      return true
    })
  }, [leads, search, clientTypeFilter, verticalFilter, statusFilter, overdueOnly])

  const selectedLead = useMemo(() => leads.find((l) => l.id === selectedLeadId) || null, [leads, selectedLeadId])

  const stats = useMemo(() => {
    const total = leads.length
    const weekAgo = Date.now() - 7 * 24 * 3600 * 1000
    const newThisWeek = leads.filter((l) => new Date(l.created_at).getTime() >= weekAgo).length
    const nriShare = total ? Math.round((leads.filter((l) => l.client_type === 'nri').length / total) * 100) : 0
    const converted = leads.filter((l) => l.status === 'qualified' || l.status === 'closed').length
    const conversionRate = total ? Math.round((converted / total) * 100) : 0
    const overdue = leads.filter((l) => l.overdue).length
    // Median, not mean — one lead answered a week late shouldn't hide that
    // most were answered in an hour (or vice versa).
    const responseHours = leads
      .filter((l) => l.first_contacted_at)
      .map((l) => (new Date(l.first_contacted_at!).getTime() - new Date(l.created_at).getTime()) / 3600000)
      .sort((a, b) => a - b)
    const medianResponse = responseHours.length ? responseHours[Math.floor(responseHours.length / 2)] : null
    return { total, newThisWeek, nriShare, conversionRate, overdue, medianResponse }
  }, [leads])

  const statusBreakdown = useMemo(
    () => STATUS_ORDER.map((s) => ({
      key: s, label: STATUS_META[s].label,
      count: leads.filter((l) => l.status === s).length,
    })).filter((s) => s.count > 0 || leads.length === 0),
    [leads]
  )
  const verticalBreakdown = useMemo(() => countBy(leads, 'vertical'), [leads])

  const dealsByStage = useMemo(
    () => STAGES.map((s) => ({ stage: s, count: deals.filter((d) => d.stage === s).length })),
    [deals]
  )

  if (!authed) return <Login onDone={() => setAuthed(true)} />

  return (
    <main className="max-w-7xl mx-auto px-6 py-14">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-10">
        <div>
          <p className="text-[12px] tracking-[0.35em] uppercase text-[var(--terra)] mb-2">Y-AXIS Command</p>
          <h1 className="font-display font-light text-4xl">
            Welcome, <em className="font-medium">{localStorage.getItem('yaxis_admin_name') || 'Admin'}</em>
          </h1>
        </div>
        <button
          onClick={() => { adminLogout(); setAuthed(false) }}
          className="min-h-11 px-5 py-2.5 border border-[var(--ink)] text-[12px] tracking-[0.2em] uppercase hover:bg-[var(--ink)] hover:text-[var(--cream)] transition-colors"
        >
          Sign out
        </button>
      </div>

      {/* 14 tabs at full width run to ~1560px — wider than almost any phone or
          tablet and even some desktop windows. -mx-6 bleeds the scroll area to
          the page edges (so a cut-off next tab peeks as a scroll affordance)
          while px-6 keeps the first tab aligned with the rest of the page. */}
      <div className="overflow-x-auto -mx-6 px-6 mb-10">
        <div className="flex gap-px bg-[color-mix(in_srgb,var(--ink)_20%,transparent)] border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] w-fit text-[12px] tracking-[0.2em] uppercase">
          {(['leads', 'deals', 'insights', 'properties', 'partners', 'units', 'memberships', 'verification', 'reviews', 'lending', 'resale', 'marketing', 'analytics', 'security'] as const).map((t) => (
            <button
              key={t} onClick={() => setTab(t)}
              className={`shrink-0 min-h-11 px-4 sm:px-6 py-3 whitespace-nowrap ${tab === t ? 'bg-[var(--ink)] text-[var(--gold-bright)]' : 'bg-[var(--cream)]'}`}
            >
              {t === 'leads' ? `Leads · ${leads.length}` : t === 'deals' ? `JD/JV pipeline · ${deals.length}` : t === 'insights' ? 'Buyer insights' : t === 'properties' ? 'Properties' : t === 'partners' ? 'Partners' : t === 'units' ? 'Client Portal' : t === 'memberships' ? 'Memberships' : t === 'verification' ? 'Verification' : t === 'reviews' ? 'Reviews' : t === 'lending' ? 'Lending' : t === 'resale' ? 'Resale' : t === 'marketing' ? 'Marketing' : t === 'analytics' ? 'Analytics' : 'Security'}
            </button>
          ))}
        </div>
      </div>

      {err && <p className="text-[var(--terra)] text-sm mb-6">{err}</p>}

      {tab === 'leads' && (
        loading ? <LeadsSkeleton /> : (
        <div className="space-y-10">
          {/* overview */}
          <section>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-px bg-[color-mix(in_srgb,var(--ink)_15%,transparent)] border border-[color-mix(in_srgb,var(--ink)_15%,transparent)]">
              <StatTile value={String(stats.total)} label="Total leads" />
              <StatTile value={String(stats.newThisWeek)} label="New this week" />
              <StatTile
                value={String(stats.overdue)}
                label={overdueOnly ? 'Overdue · showing only these' : 'Overdue for first reply'}
                tone={stats.overdue > 0 ? 'alert' : undefined}
                onClick={stats.overdue > 0 || overdueOnly ? () => setOverdueOnly((v) => !v) : undefined}
              />
              <StatTile
                value={stats.medianResponse === null ? '—' : stats.medianResponse < 1 ? `${Math.max(1, Math.round(stats.medianResponse * 60))}m` : `${stats.medianResponse.toFixed(1)}h`}
                label="Median first response"
              />
              <StatTile value={`${stats.nriShare}%`} label="NRI share" />
              <StatTile value={`${stats.conversionRate}%`} label="Qualified + closed" />
            </div>
          </section>

          {/* team, routing & follow-ups */}
          <section className="grid md:grid-cols-2 gap-6">
            <Panel title="Team & routing" subtitle="Staff accounts and lead assignment">
              <StaffPanel staff={staff} onStaffAdded={(s) => setStaff((prev) => [...prev, s].sort((a, b) => a.full_name.localeCompare(b.full_name)))} />
              <button
                onClick={handleAutoAssign} disabled={autoAssigning || !staff.length}
                className="mt-4 min-h-11 px-5 py-2.5 border border-[color-mix(in_srgb,var(--ink)_25%,transparent)] text-[12px] tracking-[0.15em] uppercase hover:border-[var(--ink)] disabled:opacity-40"
              >
                {autoAssigning ? 'Assigning…' : 'Auto-assign unassigned leads'}
              </button>
            </Panel>
            <Panel title="Upcoming follow-ups" subtitle="Open tasks due within 7 days, across every lead">
              {upcomingTasks.length ? (
                <div className="divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
                  {upcomingTasks.map((t) => (
                    <button
                      key={t.id} onClick={() => setSelectedLeadId(t.lead_id)}
                      className="w-full py-2.5 flex items-center justify-between text-sm text-left hover:text-[var(--terra)]"
                    >
                      <span>{t.title} <span className="text-[color-mix(in_srgb,var(--ink)_45%,transparent)]">— {t.lead_name}</span></span>
                      <span className="text-[14px] text-[color-mix(in_srgb,var(--ink)_50%,transparent)] shrink-0 ml-3">
                        {t.due_date ? new Date(t.due_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : 'No date'}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">Nothing due in the next 7 days.</p>
              )}
            </Panel>
          </section>

          {/* analytics */}
          <section className="grid md:grid-cols-2 gap-6">
            <Panel title="Lead volume" subtitle="Weekly, last 8 weeks — all-time overview">
              <WeeklyTrendChart leads={leads} />
            </Panel>
            <Panel title="Pipeline status" subtitle="Every lead, by current stage">
              <BreakdownBars
                items={statusBreakdown}
                colorFor={(k) => STATUS_META[k]?.dot || 'var(--ink)'}
                emptyLabel="No leads yet."
              />
            </Panel>
            <Panel title="By vertical" subtitle="Where leads are entering the funnel">
              <BreakdownBars items={verticalBreakdown} emptyLabel="No leads yet." />
            </Panel>
            <Panel title="NRI vs. domestic" subtitle="Client-type split, all-time">
              <BreakdownBars
                items={[
                  { key: 'nri', label: 'NRI', count: leads.filter((l) => l.client_type === 'nri').length },
                  { key: 'domestic', label: 'Domestic', count: leads.filter((l) => l.client_type === 'domestic').length },
                ]}
                colorFor={(k) => (k === 'nri' ? 'var(--terra)' : 'var(--sage)')}
                emptyLabel="No leads yet."
              />
            </Panel>
          </section>

          {/* filters */}
          <section className="flex flex-wrap items-center gap-3">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, country…"
              className="min-h-11 flex-1 min-w-[200px] border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]"
            />
            <select
              value={clientTypeFilter}
              onChange={(e) => setClientTypeFilter(e.target.value as typeof clientTypeFilter)}
              className="min-h-11 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-3 py-2.5 text-[12px] tracking-[0.1em] uppercase focus:outline-none focus:border-[var(--ink)]"
            >
              <option value="all">All client types</option>
              <option value="nri">NRI</option>
              <option value="domestic">Domestic</option>
            </select>
            <select
              value={verticalFilter}
              onChange={(e) => setVerticalFilter(e.target.value)}
              className="min-h-11 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-3 py-2.5 text-[12px] tracking-[0.1em] uppercase focus:outline-none focus:border-[var(--ink)]"
            >
              <option value="all">All verticals</option>
              {verticals.map((v) => <option key={v} value={v}>{v.replace(/_/g, ' ')}</option>)}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-11 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-3 py-2.5 text-[12px] tracking-[0.1em] uppercase focus:outline-none focus:border-[var(--ink)]"
            >
              <option value="all">All statuses</option>
              {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_META[s].label}</option>)}
            </select>
          </section>

          <p className="text-[14px] text-[color-mix(in_srgb,var(--ink)_45%,transparent)] -mt-6">
            Showing {filteredLeads.length} of {leads.length} leads
          </p>

          {selectedLead && <LeadDetailPanel lead={selectedLead} onClose={() => setSelectedLeadId(null)} />}

          {/* desktop table */}
          <div className="hidden md:block overflow-x-auto border border-[color-mix(in_srgb,var(--ink)_20%,transparent)]">
            <table className="w-full text-[15px]">
              <thead>
                <tr className="bg-[var(--ink)] text-[var(--cream)] text-left text-[12px] tracking-[0.2em] uppercase">
                  {['When', 'Name', 'Contact', 'Type', 'Score', 'Owner', 'Interest', 'Status'].map((h) => (
                    <th key={h} className="px-4 py-3 font-normal">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredLeads.map((l) => (
                  <tr key={l.id} className="border-t border-[color-mix(in_srgb,var(--ink)_10%,transparent)] align-top hover:bg-[var(--cream-2)]">
                    <td className="px-4 py-3 whitespace-nowrap text-[color-mix(in_srgb,var(--ink)_60%,transparent)]">
                      {new Date(l.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                      <ResponseBadge lead={l} />
                    </td>
                    <td className="px-4 py-3 font-medium">
                      <button onClick={() => setSelectedLeadId(l.id)} className="hover:text-[var(--terra)] hover:underline text-left">{l.full_name}</button>
                      <div className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">{l.country || ''}</div>
                      {l.duplicate_count > 0 && (
                        <div className="text-[12px] text-[var(--gold-deep)] mt-0.5">⚠ {l.duplicate_count + 1} enquiries from this email</div>
                      )}
                    </td>
                    <td className="px-4 py-3">{l.email}<div className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">{l.phone || ''}</div></td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-1 text-[12px] tracking-[0.15em] uppercase ${l.client_type === 'nri' ? 'bg-[var(--ink)] text-[var(--gold-bright)]' : 'border border-[color-mix(in_srgb,var(--ink)_30%,transparent)]'}`}>
                        {l.client_type}
                      </span>
                    </td>
                    <td className="px-4 py-3"><ScoreBadge score={l.score} /></td>
                    <td className="px-4 py-3">
                      <select
                        value={l.assigned_to || ''}
                        onChange={(e) => handleAssign(l.id, e.target.value)}
                        className="bg-transparent text-[14px] text-[color-mix(in_srgb,var(--ink)_75%,transparent)] focus:outline-none border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] px-2 py-1.5"
                      >
                        <option value="">Unassigned</option>
                        {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-[color-mix(in_srgb,var(--ink)_70%,transparent)]">{l.interest || '—'}</td>
                    <td className="px-4 py-3">
                      <StatusSelect lead={l} onChange={handleStatusChange} busy={pendingStatus === l.id} />
                    </td>
                  </tr>
                ))}
                {!filteredLeads.length && (
                  <tr><td colSpan={8} className="px-4 py-10 text-center text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">
                    {leads.length ? 'No leads match these filters.' : 'No leads yet.'}
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>

          {/* mobile card list */}
          <div className="md:hidden space-y-4">
            {filteredLeads.map((l) => (
              <div key={l.id} className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-5">
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div>
                    <button onClick={() => setSelectedLeadId(l.id)} className="font-medium hover:text-[var(--terra)] hover:underline text-left">{l.full_name}</button>
                    <div className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)] text-sm">{l.country || '—'}</div>
                    <ResponseBadge lead={l} />
                  </div>
                  <span className={`shrink-0 px-2 py-1 text-[12px] tracking-[0.15em] uppercase ${l.client_type === 'nri' ? 'bg-[var(--ink)] text-[var(--gold-bright)]' : 'border border-[color-mix(in_srgb,var(--ink)_30%,transparent)]'}`}>
                    {l.client_type}
                  </span>
                </div>
                <div className="text-sm text-[color-mix(in_srgb,var(--ink)_70%,transparent)] mb-1">{l.email}</div>
                {l.phone && <div className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-3">{l.phone}</div>}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-[color-mix(in_srgb,var(--ink)_55%,transparent)] mb-3">
                  <span>{l.vertical?.replace('_', ' ')}</span>
                  <span>{l.interest || '—'}</span>
                  <span>{new Date(l.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
                  <ScoreBadge score={l.score} />
                  {l.assigned_to_name && <span>Owner: {l.assigned_to_name}</span>}
                </div>
                {l.message && <p className="text-sm text-[color-mix(in_srgb,var(--ink)_60%,transparent)] mb-4">{l.message}</p>}
                <StatusSelect lead={l} onChange={handleStatusChange} busy={pendingStatus === l.id} />
              </div>
            ))}
            {!filteredLeads.length && (
              <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-10 text-center text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">
                {leads.length ? 'No leads match these filters.' : 'No leads yet.'}
              </div>
            )}
          </div>
        </div>
        )
      )}

      {tab === 'deals' && (
        loading ? <LeadsSkeleton /> : (
        <div className="space-y-8">
          <div className="grid grid-cols-3 md:grid-cols-5 gap-px bg-[color-mix(in_srgb,var(--ink)_15%,transparent)] border border-[color-mix(in_srgb,var(--ink)_15%,transparent)]">
            {dealsByStage.map((s) => (
              <StatTile key={s.stage} value={String(s.count)} label={STAGE_LABELS[s.stage]} />
            ))}
          </div>

          <div className="space-y-4">
            {deals.map((d) => {
              const idx = STAGES.indexOf(d.stage)
              return (
                <div key={d.id} className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
                  <div className="flex flex-wrap justify-between gap-3 mb-5">
                    <div>
                      <span className="font-display text-xl">{d.locality}</span>
                      <span className="text-[color-mix(in_srgb,var(--ink)_60%,transparent)] text-sm"> · {d.extent_acres} acres · {d.deal_type?.toUpperCase()}</span>
                      {d.developer_name && <span className="text-[color-mix(in_srgb,var(--ink)_60%,transparent)] text-sm"> · {d.developer_name}</span>}
                    </div>
                    {d.sharing_ratio && <span className="text-sm font-display text-[var(--terra)]">{d.sharing_ratio}</span>}
                  </div>
                  <div className="grid grid-cols-3 sm:flex gap-px bg-[color-mix(in_srgb,var(--ink)_15%,transparent)] border border-[color-mix(in_srgb,var(--ink)_15%,transparent)]">
                    {STAGES.map((s, i) => (
                      <button
                        key={s}
                        onClick={async () => { await moveDealStage(d.id, s); load() }}
                        className={`min-h-11 flex-1 flex items-center justify-center text-center px-1 py-2.5 text-[12px] tracking-[0.1em] sm:tracking-[0.15em] uppercase transition-colors ${
                          i <= idx ? 'bg-[var(--ink)] text-[var(--gold-bright)]' : 'bg-[var(--cream)] hover:bg-[var(--cream-2)]'
                        }`}
                      >
                        {STAGE_LABELS[s]}
                      </button>
                    ))}
                  </div>
                </div>
              )
            })}
            {!deals.length && (
              <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-10 text-center text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">
                No JD/JV deals in the pipeline yet. Deals appear here once created from land-bank matches.
              </div>
            )}
          </div>
        </div>
        )
      )}

      {tab === 'insights' && (
        loading ? <LeadsSkeleton /> : (
        <InsightsTab insights={insights} totals={insightTotals} />
        )
      )}

      {tab === 'properties' && <PropertiesTab />}

      {tab === 'partners' && (
        <div className="space-y-14">
          <PartnersTab />
          <AllocationsSection />
          <CommissionsSection />
        </div>
      )}
      {tab === 'units' && <UnitsTab />}
      {tab === 'memberships' && <MembershipsTab />}
      {tab === 'verification' && <VerificationRequestsTab />}
      {tab === 'reviews' && <ReviewsTab />}
      {tab === 'lending' && <LendingTab />}
      {tab === 'resale' && <ResaleAdminTab />}
      {tab === 'marketing' && <MarketingTab />}
      {tab === 'analytics' && <AnalyticsTab />}
      {tab === 'security' && <SecurityTab />}
    </main>
  )
}

function eventTotal(totals: { event_type: string; n: number }[], type: string) {
  return totals.find((t) => t.event_type === type)?.n || 0
}

function InsightsTab({ insights, totals }: { insights: ProjectInsight[]; totals: { event_type: string; n: number }[] }) {
  const views = eventTotal(totals, 'view')
  const saves = eventTotal(totals, 'save')
  const clicks = eventTotal(totals, 'contact_click')
  const ctr = views ? Math.round((clicks / views) * 100) : 0

  const topViewed = useMemo(
    () => [...insights].sort((a, b) => b.views - a.views).slice(0, 6)
      .map((p) => ({ key: p.id, label: p.name, count: p.views })),
    [insights]
  )
  const topSaved = useMemo(
    () => [...insights].sort((a, b) => b.saves - a.saves).slice(0, 6)
      .map((p) => ({ key: p.id, label: p.name, count: p.saves })),
    [insights]
  )

  return (
    <div className="space-y-10">
      <section>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-[color-mix(in_srgb,var(--ink)_15%,transparent)] border border-[color-mix(in_srgb,var(--ink)_15%,transparent)]">
          <StatTile value={String(views)} label="Project views (30d)" />
          <StatTile value={String(saves)} label="Saves (30d)" />
          <StatTile value={String(clicks)} label="Contact clicks (30d)" />
          <StatTile value={`${ctr}%`} label="View → contact rate" />
        </div>
      </section>

      <section className="grid md:grid-cols-2 gap-6">
        <Panel title="Most viewed" subtitle="Last 30 days, by project">
          <BreakdownBars items={topViewed} emptyLabel="No views yet." />
        </Panel>
        <Panel title="Most saved" subtitle="All-time shortlist count, by project">
          <BreakdownBars items={topSaved} colorFor={() => 'var(--terra)'} emptyLabel="No saves yet." />
        </Panel>
      </section>

      <section className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] overflow-x-auto">
        <table className="w-full text-[15px]">
          <thead>
            <tr className="bg-[var(--ink)] text-[var(--cream)] text-left text-[12px] tracking-[0.2em] uppercase">
              {['Project', 'Micro-market', 'Views', 'Saves', 'Contact clicks'].map((h) => (
                <th key={h} className="px-4 py-3 font-normal">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {insights.map((p) => (
              <tr key={p.id} className="border-t border-[color-mix(in_srgb,var(--ink)_10%,transparent)] hover:bg-[var(--cream-2)]">
                <td className="px-4 py-3 font-medium">{p.name}</td>
                <td className="px-4 py-3 text-[color-mix(in_srgb,var(--ink)_70%,transparent)]">{p.micro_market}</td>
                <td className="px-4 py-3 tabular-nums">{p.views}</td>
                <td className="px-4 py-3 tabular-nums">{p.saves}</td>
                <td className="px-4 py-3 tabular-nums">{p.contact_clicks}</td>
              </tr>
            ))}
            {!insights.length && (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">No project activity yet.</td></tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  )
}

const inputCls = "w-full min-h-11 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]"

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-1.5">{label}</label>
      {children}
      {hint && <p className="text-[12px] text-[color-mix(in_srgb,var(--ink)_35%,transparent)] mt-1">{hint}</p>}
    </div>
  )
}

function TagInput({ label, values, onChange, placeholder }: {
  label: string; values: string[]; onChange: (v: string[]) => void; placeholder?: string
}) {
  const [draft, setDraft] = useState('')
  function add() {
    const v = draft.trim()
    if (v && !values.includes(v)) onChange([...values, v])
    setDraft('')
  }
  return (
    <Field label={label}>
      <div className="flex flex-wrap gap-2 mb-2">
        {values.map((v) => (
          <span key={v} className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-[color-mix(in_srgb,var(--ink)_25%,transparent)] text-[14px]">
            {v}
            <button type="button" onClick={() => onChange(values.filter((x) => x !== v))} aria-label={`Remove ${v}`} className="text-[var(--terra)] leading-none">×</button>
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <input
          value={draft} onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }}
          placeholder={placeholder} className={inputCls}
        />
        <button type="button" onClick={add} className="min-h-11 px-4 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] text-[12px] tracking-[0.15em] uppercase hover:border-[var(--ink)] shrink-0">
          Add
        </button>
      </div>
    </Field>
  )
}

function NearbyListInput({ label, items, onChange }: { label: string; items: NearbyItem[]; onChange: (v: NearbyItem[]) => void }) {
  const [labelDraft, setLabelDraft] = useState('')
  const [timeDraft, setTimeDraft] = useState('')
  function add() {
    if (!labelDraft.trim() || !timeDraft.trim()) return
    onChange([...items, { label: labelDraft.trim(), time: timeDraft.trim() }])
    setLabelDraft(''); setTimeDraft('')
  }
  return (
    <Field label={label}>
      <div className="space-y-1.5 mb-2">
        {items.map((it, i) => (
          <div key={`${it.label}-${i}`} className="flex items-center justify-between gap-2 border border-[color-mix(in_srgb,var(--ink)_15%,transparent)] px-3 py-1.5 text-[15px]">
            <span>{it.label} — {it.time}</span>
            <button type="button" onClick={() => onChange(items.filter((_, idx) => idx !== i))} className="text-[var(--terra)] text-[12px] tracking-[0.15em] uppercase shrink-0">
              Remove
            </button>
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <input value={labelDraft} onChange={(e) => setLabelDraft(e.target.value)} placeholder="e.g. Kempegowda Airport" className={inputCls} />
        <input value={timeDraft} onChange={(e) => setTimeDraft(e.target.value)} placeholder="e.g. 25 min" className={`${inputCls} w-32 shrink-0`} />
        <button type="button" onClick={add} className="min-h-11 px-4 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] text-[12px] tracking-[0.15em] uppercase hover:border-[var(--ink)] shrink-0">
          Add
        </button>
      </div>
    </Field>
  )
}

function PropertyMediaEditor({ media, onAdd, onUpload, onRemove }: {
  media: ProjectMedia[]
  onAdd: (kind: MediaKind, url: string, caption: string) => Promise<{ ok: boolean; error?: string } | undefined>
  onUpload: (kind: MediaKind, file: File, caption: string) => Promise<{ ok: boolean; error?: string } | undefined>
  onRemove: (mediaId: string) => void
}) {
  const [kind, setKind] = useState<MediaKind>('hero')
  const [url, setUrl] = useState('')
  const [caption, setCaption] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  async function handleUploadFile(file: File) {
    setBusy(true); setErr('')
    const res = await onUpload(kind, file, caption)
    setBusy(false)
    if (fileInputRef.current) fileInputRef.current.value = ''
    if (res?.ok) setCaption('')
    else setErr(res?.error || 'Could not upload that file — try again.')
  }

  async function handleAddUrl() {
    if (!url) return
    setBusy(true); setErr('')
    const res = await onAdd(kind, url, caption)
    setBusy(false)
    if (res?.ok) { setUrl(''); setCaption('') }
    else setErr(res?.error || 'Could not add image — check the URL and try again.')
  }

  return (
    <div className="space-y-5">
      <div className="grid sm:grid-cols-[140px_1fr] gap-3 items-end">
        <Field label="Kind">
          <select value={kind} onChange={(e) => setKind(e.target.value as MediaKind)} className={inputCls}>
            {MEDIA_KIND_OPTIONS.map((k) => <option key={k} value={k}>{k.replace('_', ' ')}</option>)}
          </select>
        </Field>
        <Field label="Caption (optional)">
          <input value={caption} onChange={(e) => setCaption(e.target.value)} className={inputCls} />
        </Field>
      </div>

      <div className="grid sm:grid-cols-[1fr_auto] gap-3 items-end">
        <div>
          <input
            ref={fileInputRef} type="file" accept="image/*,.pdf"
            onChange={(e) => e.target.files?.[0] && handleUploadFile(e.target.files[0])}
            className="hidden" id="media-file-input"
          />
          <label
            htmlFor="media-file-input"
            className={`flex min-h-11 items-center justify-center border border-dashed border-[color-mix(in_srgb,var(--ink)_35%,transparent)] px-6 py-2.5 text-[12px] tracking-[0.2em] uppercase cursor-pointer hover:border-[var(--ink)] transition-colors ${busy ? 'opacity-40 pointer-events-none' : ''}`}
          >
            {busy ? 'Uploading…' : 'Upload a photo'}
          </label>
        </div>
      </div>

      <div className="grid sm:grid-cols-[1fr_auto] gap-3 items-end">
        <Field label="— or paste an image already hosted elsewhere —">
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" className={inputCls} />
        </Field>
        <button
          onClick={handleAddUrl} disabled={!url || busy}
          className="min-h-11 px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
        >
          {busy ? 'Adding…' : 'Add URL'}
        </button>
      </div>
      {err && <p className="text-[var(--terra)] text-sm">{err}</p>}
      {!media.length ? (
        <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-8 text-center text-[color-mix(in_srgb,var(--ink)_50%,transparent)] text-sm">
          No images yet. Add a hero image above — it appears on cards and the gallery automatically.
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-4">
          {media.map((m) => (
            <div key={m.id} className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)]">
              <img src={m.url} alt={m.caption || ''} className="w-full h-40 object-cover bg-[var(--cream-2)]" />
              <div className="p-3 flex items-center justify-between gap-2">
                <span className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">{m.kind.replace('_', ' ')}</span>
                <button onClick={() => onRemove(m.id)} className="text-[12px] tracking-[0.15em] uppercase text-[var(--terra)] hover:underline">
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

interface PropertyFormState {
  name: string; slug: string; micro_market: string; city: string; developer_id: string
  rera_number: string; rera_verified: boolean
  price_min_cr: string; price_max_cr: string; expected_yield: string; possession_by: string
  summary: string; status: NonNullable<Project['status']>; featured: boolean
  property_type: string; configs: string[]; area_sqft_min: string; area_sqft_max: string
  amenities: string[]; lat: string; lng: string
  accent: string; angle: string; tagline: string; narrative: string; highlights: string[]
  cta_soft: string; cta_medium: string; cta_hard: string
  nearby_transit: NearbyItem[]; nearby_corporate: NearbyItem[]; nearby_social: NearbyItem[]
}

const EMPTY_PROPERTY_FORM: PropertyFormState = {
  name: '', slug: '', micro_market: '', city: 'Bengaluru', developer_id: '',
  rera_number: '', rera_verified: false,
  price_min_cr: '', price_max_cr: '', expected_yield: '', possession_by: '',
  summary: '', status: 'active', featured: false,
  property_type: 'apartment', configs: [], area_sqft_min: '', area_sqft_max: '',
  amenities: [], lat: '', lng: '',
  accent: '#a9803f', angle: 'investment', tagline: '', narrative: '', highlights: [],
  cta_soft: '', cta_medium: '', cta_hard: '',
  nearby_transit: [], nearby_corporate: [], nearby_social: [],
}

function projectToFormState(p: Project): PropertyFormState {
  return {
    name: p.name, slug: p.slug, micro_market: p.micro_market || '', city: p.city || 'Bengaluru',
    developer_id: p.developer_id || '',
    rera_number: p.rera_number || '', rera_verified: !!p.rera_verified,
    price_min_cr: p.price_min_inr != null ? String(Number(p.price_min_inr) / 10000000) : '',
    price_max_cr: p.price_max_inr != null ? String(Number(p.price_max_inr) / 10000000) : '',
    expected_yield: p.expected_yield != null ? String(p.expected_yield) : '',
    possession_by: p.possession_by ? p.possession_by.slice(0, 10) : '',
    summary: p.summary || '', status: p.status || 'active', featured: !!p.featured,
    property_type: p.property_type || 'apartment', configs: p.configs || [],
    area_sqft_min: p.area_sqft_min != null ? String(p.area_sqft_min) : '',
    area_sqft_max: p.area_sqft_max != null ? String(p.area_sqft_max) : '',
    amenities: p.amenities || [], lat: p.lat != null ? String(p.lat) : '', lng: p.lng != null ? String(p.lng) : '',
    accent: p.presentation?.accent || '#a9803f', angle: p.presentation?.angle || 'investment',
    tagline: p.presentation?.tagline || '', narrative: p.presentation?.narrative || '',
    highlights: p.presentation?.highlights || [],
    cta_soft: p.presentation?.cta?.soft || '', cta_medium: p.presentation?.cta?.medium || '', cta_hard: p.presentation?.cta?.hard || '',
    nearby_transit: p.nearby?.transit || [], nearby_corporate: p.nearby?.corporate || [], nearby_social: p.nearby?.social || [],
  }
}

function formStateToPayload(f: PropertyFormState): ProjectInput {
  return {
    name: f.name.trim(),
    slug: f.slug.trim() || undefined,
    micro_market: f.micro_market || undefined,
    city: f.city || undefined,
    developer_id: f.developer_id || undefined,
    rera_number: f.rera_number || undefined,
    rera_verified: f.rera_verified,
    price_min_inr: f.price_min_cr ? Math.round(Number(f.price_min_cr) * 10000000) : undefined,
    price_max_inr: f.price_max_cr ? Math.round(Number(f.price_max_cr) * 10000000) : undefined,
    expected_yield: f.expected_yield ? Number(f.expected_yield) : undefined,
    possession_by: f.possession_by || undefined,
    summary: f.summary || undefined,
    status: f.status,
    featured: f.featured,
    property_type: f.property_type || undefined,
    configs: f.configs,
    area_sqft_min: f.area_sqft_min ? Number(f.area_sqft_min) : undefined,
    area_sqft_max: f.area_sqft_max ? Number(f.area_sqft_max) : undefined,
    amenities: f.amenities,
    lat: f.lat ? Number(f.lat) : undefined,
    lng: f.lng ? Number(f.lng) : undefined,
    presentation: {
      accent: f.accent || undefined,
      angle: f.angle || undefined,
      tagline: f.tagline || undefined,
      narrative: f.narrative || undefined,
      highlights: f.highlights,
      cta: { soft: f.cta_soft || undefined, medium: f.cta_medium || undefined, hard: f.cta_hard || undefined },
    },
    nearby: {
      transit: f.nearby_transit,
      corporate: f.nearby_corporate,
      social: f.nearby_social,
    },
  }
}

function PropertyForm({ projectId, developers, onDeveloperCreated, onClose }: {
  projectId: string | null; developers: Developer[]
  onDeveloperCreated: (d: Developer) => void; onClose: () => void
}) {
  const [currentId, setCurrentId] = useState<string | null>(projectId)
  const [form, setForm] = useState<PropertyFormState>(EMPTY_PROPERTY_FORM)
  const [mediaList, setMediaList] = useState<ProjectMedia[]>([])
  const [loading, setLoading] = useState(!!projectId)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [slugTouched, setSlugTouched] = useState(!!projectId)
  const [showNewDeveloper, setShowNewDeveloper] = useState(false)
  const [newDevName, setNewDevName] = useState('')
  const [newDevCredibility, setNewDevCredibility] = useState('')
  const [newDevOwnerEmail, setNewDevOwnerEmail] = useState('')

  useEffect(() => {
    if (!currentId) { setLoading(false); return }
    setLoading(true)
    fetchProject(currentId).then((p) => {
      if (p) { setForm(projectToFormState(p)); setMediaList(p.media || []) }
      setLoading(false)
    })
  }, [currentId])

  function set<K extends keyof PropertyFormState>(key: K, value: PropertyFormState[K]) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  function handleNameChange(v: string) {
    set('name', v)
    if (!slugTouched) set('slug', slugify(v))
  }

  async function handleAddDeveloper() {
    if (!newDevName.trim()) return
    const res = await createDeveloper({
      name: newDevName.trim(),
      credibility: newDevCredibility ? Number(newDevCredibility) : undefined,
      owner_email: newDevOwnerEmail.trim() || undefined,
      owner_name: newDevName.trim(),
    })
    if (res.ok && res.developer) {
      onDeveloperCreated(res.developer)
      set('developer_id', res.developer.id)
      setShowNewDeveloper(false); setNewDevName(''); setNewDevCredibility(''); setNewDevOwnerEmail('')
    }
  }

  async function handleSave() {
    if (!form.name.trim()) { setErr('Name is required.'); return }
    setSaving(true); setErr(''); setSuccessMsg('')
    const payload = formStateToPayload(form)
    const res = currentId ? await updateProject(currentId, payload) : await createProject(payload)
    setSaving(false)
    if (res.ok && res.project) {
      if (!currentId) {
        setCurrentId(res.project.id)
        setSlugTouched(true)
        setSuccessMsg('Property created — add photos below, or close to return to the list.')
      } else {
        setSuccessMsg('Saved.')
      }
    } else {
      setErr(res.error || 'Could not save this property.')
    }
  }

  async function addImage(kind: MediaKind, url: string, caption: string) {
    if (!currentId || !url) return
    const res = await addProjectMedia(currentId, { kind, url, caption: caption || undefined })
    if (res.ok && res.media) setMediaList((m) => [...m, res.media!])
    return res
  }

  async function uploadImage(kind: MediaKind, file: File, caption: string) {
    if (!currentId) return
    const res = await uploadProjectMedia(currentId, kind, file, caption || undefined)
    if (res.ok && res.media) setMediaList((m) => [...m, res.media!])
    return res
  }

  async function removeImage(mediaId: string) {
    if (!currentId) return
    const prev = mediaList
    setMediaList((m) => m.filter((x) => x.id !== mediaId))
    const res = await deleteProjectMedia(currentId, mediaId)
    if (!res.ok) setMediaList(prev)
  }

  if (loading) return <p className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Loading…</p>

  return (
    <div className="space-y-8 max-w-4xl">
      <div className="flex items-center justify-between gap-4">
        <button onClick={onClose} className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_60%,transparent)] hover:text-[var(--ink)]">
          ← All properties
        </button>
        {currentId && (
          <a href={`/projects/${form.slug}`} target="_blank" rel="noreferrer" className="text-[12px] tracking-[0.15em] uppercase text-[var(--terra)] hover:underline">
            View live ↗
          </a>
        )}
      </div>

      <h2 className="font-display text-3xl">{currentId ? `Edit ${form.name || 'property'}` : 'Add a property'}</h2>

      <section className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6 space-y-4">
        <h3 className="font-display text-lg mb-1">Basics</h3>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Name *">
            <input value={form.name} onChange={(e) => handleNameChange(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Slug" hint={`/projects/${form.slug || '…'}`}>
            <input value={form.slug} onChange={(e) => { setSlugTouched(true); set('slug', e.target.value) }} className={inputCls} />
          </Field>
          <Field label="Micro-market">
            <input value={form.micro_market} onChange={(e) => set('micro_market', e.target.value)} className={inputCls} placeholder="e.g. Whitefield" />
          </Field>
          <Field label="City">
            <input value={form.city} onChange={(e) => set('city', e.target.value)} className={inputCls} />
          </Field>
          <Field label="Property type">
            <select value={form.property_type} onChange={(e) => set('property_type', e.target.value)} className={inputCls}>
              {Object.entries(PROPERTY_TYPE_META).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
          <Field label="Status">
            <select value={form.status} onChange={(e) => set('status', e.target.value as PropertyFormState['status'])} className={inputCls}>
              {PROPERTY_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Field>
        </div>

        <Field label="Developer">
          <div className="flex flex-wrap gap-2 items-center">
            <select value={form.developer_id} onChange={(e) => set('developer_id', e.target.value)} className={`${inputCls} flex-1 min-w-[200px]`}>
              <option value="">— None —</option>
              {developers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <button type="button" onClick={() => setShowNewDeveloper((v) => !v)} className="min-h-11 px-4 border border-[color-mix(in_srgb,var(--ink)_25%,transparent)] text-[12px] tracking-[0.15em] uppercase hover:border-[var(--ink)] shrink-0">
              + New
            </button>
          </div>
          {showNewDeveloper && (
            <div className="flex flex-wrap gap-2 mt-2">
              <input value={newDevName} onChange={(e) => setNewDevName(e.target.value)} placeholder="Developer name" className={`${inputCls} flex-1 min-w-[160px]`} />
              <input value={newDevCredibility} onChange={(e) => setNewDevCredibility(e.target.value)} placeholder="Credibility (0–10)" className={`${inputCls} w-40 shrink-0`} />
              <input value={newDevOwnerEmail} onChange={(e) => setNewDevOwnerEmail(e.target.value)} placeholder="Portal login email (optional)" type="email" className={`${inputCls} flex-1 min-w-[200px]`} />
              <button type="button" onClick={handleAddDeveloper} className="min-h-11 px-4 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.15em] uppercase shrink-0">
                Add
              </button>
            </div>
          )}
        </Field>

        <label className="flex items-center gap-2 text-[15px]">
          <input type="checkbox" checked={form.featured} onChange={(e) => set('featured', e.target.checked)} className="accent-[var(--ink)]" />
          Featured listing
        </label>

        <Field label="Summary">
          <textarea value={form.summary} onChange={(e) => set('summary', e.target.value)} rows={2} className={inputCls} />
        </Field>
      </section>

      <section className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6 space-y-4">
        <h3 className="font-display text-lg mb-1">Pricing &amp; specs</h3>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Price min (₹ Cr)"><input value={form.price_min_cr} onChange={(e) => set('price_min_cr', e.target.value)} className={inputCls} placeholder="e.g. 1.15" /></Field>
          <Field label="Price max (₹ Cr)"><input value={form.price_max_cr} onChange={(e) => set('price_max_cr', e.target.value)} className={inputCls} placeholder="e.g. 2.40" /></Field>
          <Field label="Expected yield (%)"><input value={form.expected_yield} onChange={(e) => set('expected_yield', e.target.value)} className={inputCls} placeholder="e.g. 4.8" /></Field>
          <Field label="Possession by"><input type="date" value={form.possession_by} onChange={(e) => set('possession_by', e.target.value)} className={inputCls} /></Field>
          <Field label="Area min (sq ft)"><input value={form.area_sqft_min} onChange={(e) => set('area_sqft_min', e.target.value)} className={inputCls} /></Field>
          <Field label="Area max (sq ft)"><input value={form.area_sqft_max} onChange={(e) => set('area_sqft_max', e.target.value)} className={inputCls} /></Field>
        </div>
        <TagInput label="Configurations" values={form.configs} onChange={(v) => set('configs', v)} placeholder="e.g. 2 BHK, Plot…" />
        <TagInput label="Amenities" values={form.amenities} onChange={(v) => set('amenities', v)} placeholder="e.g. Clubhouse" />
      </section>

      <section className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6 space-y-4">
        <h3 className="font-display text-lg mb-1">Presentation</h3>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Accent color">
            <div className="flex items-center gap-2">
              <input
                type="color" value={/^#[0-9a-f]{6}$/i.test(form.accent) ? form.accent : '#a9803f'}
                onChange={(e) => set('accent', e.target.value)} className="w-11 h-11 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] shrink-0"
              />
              <input value={form.accent} onChange={(e) => set('accent', e.target.value)} className={inputCls} />
            </div>
          </Field>
          <Field label="Buying goal">
            <select value={form.angle} onChange={(e) => set('angle', e.target.value)} className={inputCls}>
              {Object.entries(GOAL_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Tagline"><input value={form.tagline} onChange={(e) => set('tagline', e.target.value)} className={inputCls} placeholder="e.g. Wake up to the water" /></Field>
        <Field label="Narrative"><textarea value={form.narrative} onChange={(e) => set('narrative', e.target.value)} rows={3} className={inputCls} /></Field>
        <TagInput label="Highlights" values={form.highlights} onChange={(v) => set('highlights', v)} placeholder="e.g. Lakefront decks" />
        <div className="grid sm:grid-cols-3 gap-4">
          <Field label="CTA · soft"><input value={form.cta_soft} onChange={(e) => set('cta_soft', e.target.value)} className={inputCls} placeholder="Download the dossier" /></Field>
          <Field label="CTA · medium"><input value={form.cta_medium} onChange={(e) => set('cta_medium', e.target.value)} className={inputCls} placeholder="WhatsApp an advisor" /></Field>
          <Field label="CTA · hard"><input value={form.cta_hard} onChange={(e) => set('cta_hard', e.target.value)} className={inputCls} placeholder="Book a site visit" /></Field>
        </div>
      </section>

      <section className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6 space-y-4">
        <h3 className="font-display text-lg mb-1">Trust &amp; location</h3>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="RERA number"><input value={form.rera_number} onChange={(e) => set('rera_number', e.target.value)} className={inputCls} /></Field>
          <div className="flex items-end pb-2.5">
            <label className="flex items-center gap-2 text-[15px]">
              <input type="checkbox" checked={form.rera_verified} onChange={(e) => set('rera_verified', e.target.checked)} className="accent-[var(--ink)]" />
              RERA verified
            </label>
          </div>
          <Field label="Latitude"><input value={form.lat} onChange={(e) => set('lat', e.target.value)} className={inputCls} placeholder="e.g. 13.0358" /></Field>
          <Field label="Longitude"><input value={form.lng} onChange={(e) => set('lng', e.target.value)} className={inputCls} placeholder="e.g. 77.5970" /></Field>
        </div>
      </section>

      <details className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
        <summary className="font-display text-lg cursor-pointer">Location intelligence (optional)</summary>
        <div className="space-y-5 mt-5">
          <NearbyListInput label="Transit & travel" items={form.nearby_transit} onChange={(v) => set('nearby_transit', v)} />
          <NearbyListInput label="Corporate proximity" items={form.nearby_corporate} onChange={(v) => set('nearby_corporate', v)} />
          <NearbyListInput label="Social infrastructure" items={form.nearby_social} onChange={(v) => set('nearby_social', v)} />
        </div>
      </details>

      {currentId ? (
        <section className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
          <h3 className="font-display text-lg mb-5">Photos</h3>
          <PropertyMediaEditor media={mediaList} onAdd={addImage} onUpload={uploadImage} onRemove={removeImage} />
        </section>
      ) : (
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_45%,transparent)]">Save the property to start adding photos.</p>
      )}

      {err && <p className="text-[var(--terra)] text-sm">{err}</p>}
      {successMsg && <p className="text-[var(--sage)] text-sm">{successMsg}</p>}

      <div className="flex gap-3 pb-8">
        <button
          onClick={handleSave} disabled={saving || !form.name.trim()}
          className="min-h-11 px-8 py-3 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {saving ? 'Saving…' : currentId ? 'Save changes' : 'Create property'}
        </button>
        <button onClick={onClose} className="min-h-11 px-6 py-3 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] text-[12px] tracking-[0.2em] uppercase hover:border-[var(--ink)]">
          {currentId ? 'Done' : 'Cancel'}
        </button>
      </div>
    </div>
  )
}

function PropertiesTab() {
  const [projects, setProjects] = useState<Project[]>([])
  const [developers, setDevelopers] = useState<Developer[]>([])
  const [loading, setLoading] = useState(true)
  const [editingId, setEditingId] = useState<string | null | 'new'>(null)
  const [approvingId, setApprovingId] = useState<string | null>(null)

  async function load() {
    setLoading(true)
    const [p, d] = await Promise.all([fetchProjects({ status: 'all' }), fetchDevelopers()])
    setProjects(p); setDevelopers(d); setLoading(false)
  }
  useEffect(() => { load() }, [])

  // Refetches the full project (every field, not just what's shown in this
  // table) before resaving with status flipped — a partial payload would
  // null out fields like developer_id that aren't in this table's row data.
  async function approveProject(id: string) {
    setApprovingId(id)
    const p = await fetchProject(id)
    if (p) {
      const payload = formStateToPayload({ ...projectToFormState(p), status: 'active' })
      await updateProject(id, payload)
      await load()
    }
    setApprovingId(null)
  }

  if (editingId !== null) {
    return (
      <PropertyForm
        projectId={editingId === 'new' ? null : editingId}
        developers={developers}
        onDeveloperCreated={(d) => setDevelopers((ds) => [...ds, d].sort((a, b) => a.name.localeCompare(b.name)))}
        onClose={() => { setEditingId(null); load() }}
      />
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_60%,transparent)]">All properties — active, sold out, and archived.</p>
        <button
          onClick={() => setEditingId('new')}
          className="min-h-11 px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase hover:bg-[var(--ink-3)] transition-colors"
        >
          + Add property
        </button>
      </div>

      {loading ? (
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Loading…</p>
      ) : (
        <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] overflow-x-auto">
          <table className="w-full text-[15px]">
            <thead>
              <tr className="bg-[var(--ink)] text-[var(--cream)] text-left text-[12px] tracking-[0.2em] uppercase">
                {['Name', 'Market', 'Type', 'Price', 'Status', 'Featured', ''].map((h) => (
                  <th key={h} className="px-4 py-3 font-normal">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => (
                <tr key={p.id} className="border-t border-[color-mix(in_srgb,var(--ink)_10%,transparent)] hover:bg-[var(--cream-2)]">
                  <td className="px-4 py-3 font-medium">{p.name}</td>
                  <td className="px-4 py-3 text-[color-mix(in_srgb,var(--ink)_70%,transparent)]">{p.micro_market || '—'}</td>
                  <td className="px-4 py-3 text-[color-mix(in_srgb,var(--ink)_70%,transparent)]">{p.property_type ? (PROPERTY_TYPE_META[p.property_type] || p.property_type) : '—'}</td>
                  <td className="px-4 py-3 tabular-nums whitespace-nowrap">
                    {p.price_min_inr && p.price_max_inr
                      ? `₹${(Number(p.price_min_inr) / 10000000).toFixed(2)}–${(Number(p.price_max_inr) / 10000000).toFixed(2)} Cr`
                      : '—'}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-1 text-[12px] tracking-[0.15em] uppercase border ${
                      p.status === 'archived' ? 'border-[color-mix(in_srgb,var(--ink)_15%,transparent)] text-[color-mix(in_srgb,var(--ink)_40%,transparent)]'
                        : p.status === 'pending_review' ? 'border-[color-mix(in_srgb,var(--gold)_60%,transparent)] text-[var(--gold-deep)]' : 'border-[color-mix(in_srgb,var(--ink)_25%,transparent)]'
                    }`}>
                      {p.status === 'sold_out' ? 'Sold out' : p.status === 'archived' ? 'Archived' : p.status === 'pending_review' ? 'Pending review' : 'Active'}
                    </span>
                  </td>
                  <td className="px-4 py-3">{p.featured ? '★' : '—'}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    {p.status === 'pending_review' && (
                      <button
                        onClick={() => approveProject(p.id)} disabled={approvingId === p.id}
                        className="text-[12px] tracking-[0.15em] uppercase text-[var(--sage)] hover:underline disabled:opacity-40 mr-4"
                      >
                        {approvingId === p.id ? 'Approving…' : 'Approve'}
                      </button>
                    )}
                    <button onClick={() => setEditingId(p.id)} className="text-[12px] tracking-[0.15em] uppercase text-[var(--terra)] hover:underline">
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
              {!projects.length && (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">No properties yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function PartnersTab() {
  const [partners, setPartners] = useState<Partner[]>([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState({ name: '', code: '', contact_email: '', contact_phone: '', owner_email: '' })
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')
  const [copiedCode, setCopiedCode] = useState('')

  async function load() {
    setLoading(true)
    setPartners(await fetchPartners())
    setLoading(false)
  }
  useEffect(() => { load() }, [])

  async function handleAdd() {
    if (!form.name.trim()) { setErr('Name is required.'); return }
    setSaving(true); setErr('')
    const res = await createPartner({
      name: form.name.trim(),
      code: form.code.trim() || undefined,
      contact_email: form.contact_email.trim() || undefined,
      contact_phone: form.contact_phone.trim() || undefined,
      owner_email: form.owner_email.trim() || undefined,
    })
    setSaving(false)
    if (res.ok && res.partner) {
      setPartners((p) => [res.partner!, ...p])
      setForm({ name: '', code: '', contact_email: '', contact_phone: '', owner_email: '' })
    } else {
      setErr(res.error || 'Could not add this partner.')
    }
  }

  async function toggleActive(partner: Partner) {
    setPartners((p) => p.map((x) => x.id === partner.id ? { ...x, active: !x.active } : x))
    const res = await setPartnerActive(partner.id, !partner.active)
    if (!res.ok) setPartners((p) => p.map((x) => x.id === partner.id ? { ...x, active: partner.active } : x))
  }

  function referralLink(code: string) {
    return `${window.location.origin}/?ref=${code}`
  }

  async function copyLink(code: string) {
    await navigator.clipboard.writeText(referralLink(code))
    setCopiedCode(code)
    setTimeout(() => setCopiedCode(''), 1500)
  }

  const totalAttributed = partners.reduce((sum, p) => sum + p.lead_count, 0)

  return (
    <div className="space-y-8">
      <p className="text-sm text-[color-mix(in_srgb,var(--ink)_60%,transparent)] max-w-2xl">
        Give each channel partner a trackable link — <code className="text-[var(--terra)]">{window.location.origin}/?ref=their-code</code> —
        so referrals route into the CRM instead of by phone call. The code is remembered in the visitor's browser
        across the whole site, so credit applies even if they convert on a different page later.
      </p>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-[color-mix(in_srgb,var(--ink)_15%,transparent)] border border-[color-mix(in_srgb,var(--ink)_15%,transparent)]">
        <StatTile value={String(partners.length)} label="Partners" />
        <StatTile value={String(partners.filter((p) => p.active).length)} label="Active" />
        <StatTile value={String(totalAttributed)} label="Attributed leads" />
        <StatTile value={partners.length ? String(Math.max(...partners.map((p) => p.lead_count))) : '0'} label="Top partner leads" />
      </div>

      <section className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
        <h3 className="font-display text-lg mb-5">Add a partner</h3>
        <div className="grid sm:grid-cols-2 gap-4 mb-4">
          <Field label="Name *">
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} placeholder="e.g. Ramesh Realty Associates" />
          </Field>
          <Field label="Custom code (optional)" hint="Leave blank to auto-generate from the name">
            <input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className={inputCls} placeholder="e.g. ramesh" />
          </Field>
          <Field label="Contact email">
            <input value={form.contact_email} onChange={(e) => setForm({ ...form, contact_email: e.target.value })} className={inputCls} type="email" />
          </Field>
          <Field label="Contact phone">
            <input value={form.contact_phone} onChange={(e) => setForm({ ...form, contact_phone: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Portal login email (optional)" hint="Lets this partner see their own attributed leads">
            <input value={form.owner_email} onChange={(e) => setForm({ ...form, owner_email: e.target.value })} className={inputCls} type="email" />
          </Field>
        </div>
        {err && <p className="text-[var(--terra)] text-sm mb-4">{err}</p>}
        <button
          onClick={handleAdd} disabled={saving || !form.name.trim()}
          className="min-h-11 px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {saving ? 'Adding…' : 'Add partner'}
        </button>
      </section>

      {loading ? (
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Loading…</p>
      ) : (
        <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] overflow-x-auto">
          <table className="w-full text-[15px]">
            <thead>
              <tr className="bg-[var(--ink)] text-[var(--cream)] text-left text-[12px] tracking-[0.2em] uppercase">
                {['Partner', 'Referral link', 'Leads', 'Status', ''].map((h) => (
                  <th key={h} className="px-4 py-3 font-normal">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {partners.map((p) => (
                <tr key={p.id} className="border-t border-[color-mix(in_srgb,var(--ink)_10%,transparent)] hover:bg-[var(--cream-2)]">
                  <td className="px-4 py-3 font-medium">
                    {p.name}
                    {(p.contact_email || p.contact_phone) && (
                      <div className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)] text-[14px]">{p.contact_email || p.contact_phone}</div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <button onClick={() => copyLink(p.code)} className="text-[color-mix(in_srgb,var(--ink)_70%,transparent)] hover:text-[var(--terra)] text-left">
                      {copiedCode === p.code ? 'Copied ✓' : `?ref=${p.code}`}
                    </button>
                  </td>
                  <td className="px-4 py-3 tabular-nums">{p.lead_count}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-1 text-[12px] tracking-[0.15em] uppercase border ${p.active ? 'border-[color-mix(in_srgb,var(--sage)_60%,transparent)]' : 'border-[color-mix(in_srgb,var(--ink)_15%,transparent)] text-[color-mix(in_srgb,var(--ink)_40%,transparent)]'}`}>
                      {p.active ? 'Active' : 'Paused'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => toggleActive(p)} className="text-[12px] tracking-[0.15em] uppercase text-[var(--terra)] hover:underline">
                      {p.active ? 'Pause' : 'Reactivate'}
                    </button>
                  </td>
                </tr>
              ))}
              {!partners.length && (
                <tr><td colSpan={5} className="px-4 py-10 text-center text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">No partners yet — add the first one above.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function AllocationsSection() {
  const [allocations, setAllocations] = useState<Allocation[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [partners, setPartners] = useState<Partner[]>([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState({ project_id: '', partner_id: '', units_allocated: '', note: '' })
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  async function load() {
    setLoading(true)
    const [a, p, pt] = await Promise.all([fetchAllocations(), fetchProjects({ status: 'all' }), fetchPartners()])
    setAllocations(a); setProjects(p); setPartners(pt); setLoading(false)
  }
  useEffect(() => { load() }, [])

  async function handleAdd() {
    if (!form.project_id || !form.partner_id || !form.units_allocated) {
      setErr('Project, partner and unit count are required.'); return
    }
    setSaving(true); setErr('')
    const res = await createAllocation({
      project_id: form.project_id, partner_id: form.partner_id,
      units_allocated: Number(form.units_allocated), note: form.note.trim() || undefined,
    })
    setSaving(false)
    if (res.ok) {
      setForm({ project_id: '', partner_id: '', units_allocated: '', note: '' })
      load()
    } else {
      setErr(res.error || 'Could not save this allocation.')
    }
  }

  async function bumpClaimed(a: Allocation, delta: number) {
    const next = Math.max(0, Math.min(a.units_allocated, a.units_claimed + delta))
    if (next === a.units_claimed) return
    setAllocations((list) => list.map((x) => x.id === a.id ? { ...x, units_claimed: next } : x))
    const res = await updateAllocationClaimed(a.id, next)
    if (!res.ok) setAllocations((list) => list.map((x) => x.id === a.id ? { ...x, units_claimed: a.units_claimed } : x))
  }

  return (
    <div className="space-y-8">
      <div>
        <h3 className="font-display text-lg mb-1">Pre-launch allocations</h3>
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_60%,transparent)] max-w-2xl">
          Reserve a block of units in an upcoming project for a channel partner to sell into their own network
          before the listing goes fully public.
        </p>
      </div>

      <section className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
        <h4 className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-4">Reserve units</h4>
        <div className="grid sm:grid-cols-2 gap-4 mb-4">
          <Field label="Project *">
            <select value={form.project_id} onChange={(e) => setForm({ ...form, project_id: e.target.value })} className={inputCls}>
              <option value="">Select a project…</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}{p.status === 'pending_review' ? ' (pending review)' : ''}</option>)}
            </select>
          </Field>
          <Field label="Partner *">
            <select value={form.partner_id} onChange={(e) => setForm({ ...form, partner_id: e.target.value })} className={inputCls}>
              <option value="">Select a partner…</option>
              {partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <Field label="Units allocated *">
            <input value={form.units_allocated} onChange={(e) => setForm({ ...form, units_allocated: e.target.value })} type="number" min="1" className={inputCls} />
          </Field>
          <Field label="Note (optional)">
            <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className={inputCls} placeholder="e.g. Q3 pre-launch push" />
          </Field>
        </div>
        {err && <p className="text-[var(--terra)] text-sm mb-4">{err}</p>}
        <button
          onClick={handleAdd} disabled={saving}
          className="min-h-11 px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40"
        >
          {saving ? 'Saving…' : 'Reserve units'}
        </button>
      </section>

      {loading ? (
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Loading…</p>
      ) : (
        <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] overflow-x-auto">
          <table className="w-full text-[15px]">
            <thead>
              <tr className="bg-[var(--ink)] text-[var(--cream)] text-left text-[12px] tracking-[0.2em] uppercase">
                {['Project', 'Partner', 'Claimed / Allocated', 'Note', ''].map((h) => (
                  <th key={h} className="px-4 py-3 font-normal">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {allocations.map((a) => (
                <tr key={a.id} className="border-t border-[color-mix(in_srgb,var(--ink)_10%,transparent)] hover:bg-[var(--cream-2)]">
                  <td className="px-4 py-3 font-medium">{a.project_name}</td>
                  <td className="px-4 py-3">{a.partner_name}</td>
                  <td className="px-4 py-3 tabular-nums">{a.units_claimed} / {a.units_allocated}</td>
                  <td className="px-4 py-3 text-[color-mix(in_srgb,var(--ink)_60%,transparent)]">{a.note || '—'}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button onClick={() => bumpClaimed(a, -1)} disabled={a.units_claimed <= 0} className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)] hover:text-[var(--terra)] disabled:opacity-30 px-1.5">−</button>
                    <button onClick={() => bumpClaimed(a, 1)} disabled={a.units_claimed >= a.units_allocated} className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)] hover:text-[var(--terra)] disabled:opacity-30 px-1.5">+</button>
                  </td>
                </tr>
              ))}
              {!allocations.length && (
                <tr><td colSpan={5} className="px-4 py-10 text-center text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">No allocations yet — reserve the first block above.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

const COMMISSION_STATUS_ACTIONS: Record<CommissionStatus, { next: CommissionStatus; label: string }[]> = {
  pending: [{ next: 'approved', label: 'Approve' }],
  approved: [{ next: 'paid', label: 'Mark paid' }],
  paid: [],
}

function CommissionsSection() {
  const [commissions, setCommissions] = useState<AdminCommission[]>([])
  const [units, setUnits] = useState<AdminUnit[]>([])
  const [partners, setPartners] = useState<Partner[]>([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState({ unit_id: '', partner_id: '', sale_price_cr: '', commission_rate_pct: '', note: '' })
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  async function load() {
    setLoading(true)
    const [c, u, p] = await Promise.all([fetchCommissions(), fetchUnits(), fetchPartners()])
    setCommissions(c); setUnits(u); setPartners(p); setLoading(false)
  }
  useEffect(() => { load() }, [])

  async function handleAdd() {
    if (!form.unit_id || !form.partner_id || !form.sale_price_cr || !form.commission_rate_pct) {
      setErr('Unit, partner, sale price and commission rate are required.'); return
    }
    setSaving(true); setErr('')
    const res = await createCommission({
      unit_id: form.unit_id, partner_id: form.partner_id,
      sale_price_inr: Math.round(Number(form.sale_price_cr) * 10000000),
      commission_rate_pct: Number(form.commission_rate_pct),
      note: form.note.trim() || undefined,
    })
    setSaving(false)
    if (res.ok) {
      setForm({ unit_id: '', partner_id: '', sale_price_cr: '', commission_rate_pct: '', note: '' })
      load()
    } else {
      setErr(res.error || 'Could not record this commission.')
    }
  }

  async function advance(c: AdminCommission, status: CommissionStatus) {
    setCommissions((list) => list.map((x) => x.id === c.id ? { ...x, status } : x))
    const res = await setCommissionStatus(c.id, status)
    if (!res.ok) load()
  }

  return (
    <div className="space-y-8">
      <div>
        <h3 className="font-display text-lg mb-1">Commissions</h3>
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_60%,transparent)] max-w-2xl">
          Record a partner's commission on a closed sale — computed automatically from the sale price and rate — then track it through approval and payout.
        </p>
      </div>

      <section className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
        <h4 className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-4">Record a commission</h4>
        <div className="grid sm:grid-cols-2 gap-4 mb-4">
          <Field label="Unit *">
            <select value={form.unit_id} onChange={(e) => setForm({ ...form, unit_id: e.target.value })} className={inputCls}>
              <option value="">Select a unit…</option>
              {units.map((u) => <option key={u.id} value={u.id}>{u.unit_label} · {u.project_name}</option>)}
            </select>
          </Field>
          <Field label="Partner *">
            <select value={form.partner_id} onChange={(e) => setForm({ ...form, partner_id: e.target.value })} className={inputCls}>
              <option value="">Select a partner…</option>
              {partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <Field label="Sale price (₹ Cr) *">
            <input value={form.sale_price_cr} onChange={(e) => setForm({ ...form, sale_price_cr: e.target.value })} type="number" step="0.01" className={inputCls} />
          </Field>
          <Field label="Commission rate (%) *">
            <input value={form.commission_rate_pct} onChange={(e) => setForm({ ...form, commission_rate_pct: e.target.value })} type="number" step="0.1" className={inputCls} />
          </Field>
          <Field label="Note (optional)">
            <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className={inputCls} />
          </Field>
        </div>
        {form.sale_price_cr && form.commission_rate_pct && (
          <p className="text-sm text-[color-mix(in_srgb,var(--ink)_60%,transparent)] mb-4">
            = ₹{(Number(form.sale_price_cr) * 10000000 * (Number(form.commission_rate_pct) / 100)).toLocaleString('en-IN')} commission
          </p>
        )}
        {err && <p className="text-[var(--terra)] text-sm mb-4">{err}</p>}
        <button onClick={handleAdd} disabled={saving} className="min-h-11 px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40">
          {saving ? 'Saving…' : 'Record commission'}
        </button>
      </section>

      {loading ? (
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Loading…</p>
      ) : (
        <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] overflow-x-auto">
          <table className="w-full text-[15px]">
            <thead>
              <tr className="bg-[var(--ink)] text-[var(--cream)] text-left text-[12px] tracking-[0.2em] uppercase">
                {['Partner', 'Unit', 'Sale price', 'Rate', 'Commission', 'Status', ''].map((h) => (
                  <th key={h} className="px-4 py-3 font-normal">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {commissions.map((c) => (
                <tr key={c.id} className="border-t border-[color-mix(in_srgb,var(--ink)_10%,transparent)] hover:bg-[var(--cream-2)]">
                  <td className="px-4 py-3 font-medium">{c.partner_name}</td>
                  <td className="px-4 py-3">{c.unit_label} · {c.project_name}</td>
                  <td className="px-4 py-3 tabular-nums">₹{(Number(c.sale_price_inr) / 10000000).toFixed(2)} Cr</td>
                  <td className="px-4 py-3 tabular-nums">{c.commission_rate_pct}%</td>
                  <td className="px-4 py-3 tabular-nums">₹{Number(c.commission_amount_inr).toLocaleString('en-IN')}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-1 text-[12px] tracking-[0.15em] uppercase border ${c.status === 'paid' ? 'border-[color-mix(in_srgb,var(--sage)_60%,transparent)] text-[var(--sage)]' : c.status === 'approved' ? 'border-[color-mix(in_srgb,var(--gold)_60%,transparent)] text-[var(--gold-deep)]' : 'border-[color-mix(in_srgb,var(--ink)_20%,transparent)] text-[color-mix(in_srgb,var(--ink)_50%,transparent)]'}`}>
                      {c.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    {COMMISSION_STATUS_ACTIONS[c.status].map((a) => (
                      <button key={a.next} onClick={() => advance(c, a.next)} className="text-[12px] tracking-[0.15em] uppercase text-[var(--terra)] hover:underline">
                        {a.label}
                      </button>
                    ))}
                  </td>
                </tr>
              ))}
              {!commissions.length && (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">No commissions recorded yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

const STAGE_OPTIONS = ['foundation', 'structure', 'mep', 'finishes'] as const
const DOC_TYPE_OPTIONS = ['title_deed', 'ec', 'sale_agreement', 'approval', 'poa', 'kyc'] as const
const DOC_TYPE_LABELS: Record<string, string> = {
  title_deed: 'Title deed', ec: 'Encumbrance Certificate', sale_agreement: 'Sale agreement',
  approval: 'Approval', poa: 'Power of Attorney', kyc: 'KYC document',
}
const STATUS_LABELS_ADMIN: Record<string, string> = {
  submitted: 'Submitted', under_review: 'Under review', approved: 'Approved', rejected: 'Rejected',
}

function UnitsTab() {
  const [units, setUnits] = useState<AdminUnit[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<AdminUnit | null>(null)

  const [form, setForm] = useState({ project_id: '', unit_label: '', owner_email: '', owner_name: '', purchase_price_cr: '', purchase_date: '', funding_account_type: '' as '' | FundingAccountType })
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  async function load() {
    setLoading(true)
    const [u, p] = await Promise.all([fetchUnits(), fetchProjects()])
    setUnits(u); setProjects(p)
    setLoading(false)
  }
  useEffect(() => { load() }, [])

  async function handleAssign() {
    if (!form.project_id || !form.unit_label.trim() || !form.owner_email.trim() || !form.owner_name.trim()) {
      setErr('Project, unit label, owner name and owner email are required.'); return
    }
    setSaving(true); setErr('')
    const res = await createUnit({
      project_id: form.project_id,
      unit_label: form.unit_label.trim(),
      owner_email: form.owner_email.trim(),
      owner_name: form.owner_name.trim(),
      purchase_price_inr: form.purchase_price_cr ? Math.round(Number(form.purchase_price_cr) * 10000000) : undefined,
      purchase_date: form.purchase_date || undefined,
      funding_account_type: form.funding_account_type || undefined,
    })
    setSaving(false)
    if (res.ok) {
      setForm({ project_id: '', unit_label: '', owner_email: '', owner_name: '', purchase_price_cr: '', purchase_date: '', funding_account_type: '' })
      load()
    } else {
      setErr(res.error || 'Could not create this unit.')
    }
  }

  return (
    <div className="space-y-8">
      <p className="text-sm text-[color-mix(in_srgb,var(--ink)_60%,transparent)] max-w-2xl">
        Once a sale closes, assign the unit to the buyer's email here — it appears in their client portal automatically,
        whether they've signed up yet or not. From there you can post construction updates, upload documents and manage
        tenancy for that unit.
      </p>

      <section className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
        <h3 className="font-display text-lg mb-5">Assign a unit to a buyer</h3>
        <div className="grid sm:grid-cols-2 gap-4 mb-4">
          <Field label="Project *">
            <select value={form.project_id} onChange={(e) => setForm({ ...form, project_id: e.target.value })} className={inputCls}>
              <option value="">Select a project…</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <Field label="Unit label *" hint="e.g. B-1404">
            <input value={form.unit_label} onChange={(e) => setForm({ ...form, unit_label: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Owner name *">
            <input value={form.owner_name} onChange={(e) => setForm({ ...form, owner_name: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Owner email *" hint="They'll claim this account when they sign up with this email">
            <input value={form.owner_email} onChange={(e) => setForm({ ...form, owner_email: e.target.value })} className={inputCls} type="email" />
          </Field>
          <Field label="Purchase price (₹ Cr)">
            <input value={form.purchase_price_cr} onChange={(e) => setForm({ ...form, purchase_price_cr: e.target.value })} className={inputCls} type="number" step="0.01" />
          </Field>
          <Field label="Purchase date">
            <input value={form.purchase_date} onChange={(e) => setForm({ ...form, purchase_date: e.target.value })} className={inputCls} type="date" />
          </Field>
          <Field label="Funding account" hint="Which account funded the purchase — matters for repatriation later">
            <select value={form.funding_account_type} onChange={(e) => setForm({ ...form, funding_account_type: e.target.value as '' | FundingAccountType })} className={inputCls}>
              <option value="">Not set / ask buyer</option>
              <option value="NRE">NRE</option>
              <option value="NRO">NRO</option>
              <option value="Both">Both</option>
            </select>
          </Field>
        </div>
        {err && <p className="text-[var(--terra)] text-sm mb-4">{err}</p>}
        <button
          onClick={handleAssign} disabled={saving}
          className="min-h-11 px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {saving ? 'Assigning…' : 'Assign unit'}
        </button>
      </section>

      {loading ? (
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Loading…</p>
      ) : (
        <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] overflow-x-auto">
          <table className="w-full text-[15px]">
            <thead>
              <tr className="bg-[var(--ink)] text-[var(--cream)] text-left text-[12px] tracking-[0.2em] uppercase">
                {['Unit', 'Project', 'Owner', ''].map((h) => (
                  <th key={h} className="px-4 py-3 font-normal">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {units.map((u) => (
                <tr key={u.id} className="border-t border-[color-mix(in_srgb,var(--ink)_10%,transparent)] hover:bg-[var(--cream-2)]">
                  <td className="px-4 py-3 font-medium">{u.unit_label}</td>
                  <td className="px-4 py-3">{u.project_name}</td>
                  <td className="px-4 py-3">
                    {u.owner_name}
                    <div className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)] text-[14px]">{u.owner_email}</div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => setSelected(u)} className="text-[12px] tracking-[0.15em] uppercase text-[var(--terra)] hover:underline">
                      Manage
                    </button>
                  </td>
                </tr>
              ))}
              {!units.length && (
                <tr><td colSpan={4} className="px-4 py-10 text-center text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">No units assigned yet — assign the first one above.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {selected && <UnitManagePanel unit={selected} onClose={() => setSelected(null)} />}
    </div>
  )
}

const KYC_STATUS_ACTIONS: Record<string, { next: DocumentStatus; label: string }[]> = {
  submitted: [{ next: 'under_review', label: 'Move to review' }, { next: 'rejected', label: 'Reject' }],
  under_review: [{ next: 'approved', label: 'Approve' }, { next: 'rejected', label: 'Reject' }],
  approved: [],
  rejected: [],
}
const EXIT_TYPE_LABELS_ADMIN: Record<string, string> = { resale: 'Resale', repatriation: 'Repatriation' }
const EXIT_STATUS_LABELS_ADMIN: Record<string, string> = {
  requested: 'Requested', in_progress: 'In progress', completed: 'Completed', cancelled: 'Cancelled',
}
const EXIT_STATUS_ACTIONS: Record<string, { next: ExitRequestStatus; label: string }[]> = {
  requested: [{ next: 'in_progress', label: 'Start' }, { next: 'cancelled', label: 'Cancel' }],
  in_progress: [{ next: 'completed', label: 'Complete' }, { next: 'cancelled', label: 'Cancel' }],
  completed: [],
  cancelled: [],
}
const UTILITY_TYPE_LABELS_ADMIN: Record<string, string> = {
  electricity: 'Electricity', water: 'Water', rwa_maintenance: 'RWA / society maintenance',
}
const KYC_SESSION_STATUS_LABELS_ADMIN: Record<string, string> = {
  requested: 'Requested', scheduled: 'Scheduled', completed: 'Completed', verified: 'Verified', rejected: 'Rejected',
}
const KYC_SESSION_ACTIONS: Record<string, { next: KycSessionStatus; label: string }[]> = {
  requested: [{ next: 'scheduled', label: 'Schedule' }],
  scheduled: [{ next: 'verified', label: 'Mark verified' }, { next: 'rejected', label: 'Reject' }],
  completed: [{ next: 'verified', label: 'Mark verified' }, { next: 'rejected', label: 'Reject' }],
  verified: [],
  rejected: [{ next: 'scheduled', label: 'Reschedule' }],
}

// Only public references may be saved as a link; identity and title
// documents must be uploaded into private storage (enforced server-side too).
const LINKABLE_DOC_TYPES = new Set(['approval'])

// Opens a document via a short-lived link (logged), with its access history on demand.
function AdminDocLink({ doc, children }: { doc: AdminDocument; children: React.ReactNode }) {
  const [err, setErr] = useState('')
  const [log, setLog] = useState<Awaited<ReturnType<typeof fetchDocumentAccessLog>> | null>(null)
  async function toggleLog() {
    if (log) { setLog(null); return }
    setLog(await fetchDocumentAccessLog(doc.id))
  }
  return (
    <span>
      <button type="button" onClick={async () => setErr((await openDocument(() => getDocumentLink(doc.id))) || '')} className="text-left hover:text-[var(--terra)] underline-offset-2 hover:underline">
        {children}
      </button>
      {doc.has_file && (
        <button type="button" onClick={toggleLog} className="ml-2 text-[12px] text-[color-mix(in_srgb,var(--ink)_50%,transparent)] hover:underline">
          {log ? 'Hide access' : 'Who opened it'}
        </button>
      )}
      {err && <span className="block text-[13px] text-[var(--terra)]">{err}</span>}
      {log && (
        <span className="block mt-1 text-[12px] text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">
          {log.length ? log.slice(0, 8).map((e, i) => (
            <span key={i} className="block">{new Date(e.accessed_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {e.full_name || e.email || 'Unknown'} ({e.role === 'admin' || e.role === 'staff' ? e.role : 'owner'})</span>
          )) : 'Not opened yet.'}
        </span>
      )}
    </span>
  )
}

function UnitManagePanel({ unit, onClose }: { unit: AdminUnit; onClose: () => void }) {
  const [progressForm, setProgressForm] = useState({ stage: 'foundation', pct: '', note: '', verified_by: '' })
  const [mediaItems, setMediaItems] = useState<{ type: 'photo' | 'drone' | 'report'; url: string; geotag: string }[]>([])
  const [docForm, setDocForm] = useState({ doc_type: 'title_deed', file_url: '', verified: false })
  const [docFile, setDocFile] = useState<File | null>(null)
  const [docInputKey, setDocInputKey] = useState(0)
  const [tenancyForm, setTenancyForm] = useState({ tenant_name: '', rent_inr: '', lease_start: '', lease_end: '' })
  const [status, setStatus] = useState('')
  const [kycDocs, setKycDocs] = useState<AdminDocument[]>([])
  const [reviewBusy, setReviewBusy] = useState<string | null>(null)
  const [visits, setVisits] = useState<AdminHealthVisit[]>([])
  const [visitDate, setVisitDate] = useState('')
  const [exitRequests, setExitRequests] = useState<AdminExitRequest[]>([])
  const [exitBusy, setExitBusy] = useState<string | null>(null)
  const [unitDocs, setUnitDocs] = useState<AdminDocument[]>([])
  const [sigBusy, setSigBusy] = useState<string | null>(null)
  const [sigSentFor, setSigSentFor] = useState<Set<string>>(new Set())
  const [contracts, setContracts] = useState<AdminContract[]>([])
  const [generatingContract, setGeneratingContract] = useState(false)
  const [viewingContract, setViewingContract] = useState<{ id: string; content: string } | null>(null)
  const [kycSessions, setKycSessions] = useState<AdminKycSession[]>([])
  const [kycBusy, setKycBusy] = useState<string | null>(null)
  const [escrowTxns, setEscrowTxns] = useState<AdminEscrowTransaction[]>([])
  const [escrowBusy, setEscrowBusy] = useState<string | null>(null)
  const [utilityAccountsAdmin, setUtilityAccountsAdmin] = useState<AdminUtilityAccount[]>([])
  const [utilityBills, setUtilityBills] = useState<AdminUtilityBill[]>([])
  const [billForm, setBillForm] = useState({ utility_account_id: '', amount_inr: '', due_date: '' })
  const [billBusy, setBillBusy] = useState(false)
  const [societyVotesAdmin, setSocietyVotesAdmin] = useState<AdminSocietyVote[]>([])
  const [voteBusyId, setVoteBusyId] = useState<string | null>(null)
  const [insurancePoliciesAdmin, setInsurancePoliciesAdmin] = useState<AdminInsurancePolicy[]>([])
  const [policyBusyId, setPolicyBusyId] = useState<string | null>(null)
  const [repatriationTransfersAdmin, setRepatriationTransfersAdmin] = useState<AdminRepatriationTransfer[]>([])
  const [repatriationLimitAdmin, setRepatriationLimitAdmin] = useState(1000000)

  async function loadRepatriation() {
    const { transfers, limitUsd } = await fetchRepatriationTransfersAdmin(unit.id)
    setRepatriationTransfersAdmin(transfers)
    setRepatriationLimitAdmin(limitUsd)
  }

  async function loadKycSessions() {
    setKycSessions(await fetchKycSessions(unit.id))
  }
  async function loadEscrow() {
    setEscrowTxns(await fetchEscrowTransactions(unit.id))
  }
  async function loadUtility() {
    const [accts, bills] = await Promise.all([fetchUtilityAccounts(unit.id), fetchUtilityBills(unit.id)])
    setUtilityAccountsAdmin(accts)
    setUtilityBills(bills)
  }
  async function loadSocietyVotes() {
    setSocietyVotesAdmin(await fetchSocietyVotes(unit.id))
  }
  async function loadInsurance() {
    setInsurancePoliciesAdmin(await fetchInsurancePolicies(unit.id))
  }

  async function loadKycDocs() {
    const all = await fetchDocuments()
    const forUnit = all.filter((d) => d.unit_id === unit.id)
    setKycDocs(forUnit.filter((d) => d.doc_type === 'kyc' || d.doc_type === 'poa'))
    setUnitDocs(forUnit.filter((d) => !d.superseded))
  }
  async function loadVisits() {
    setVisits(await fetchHealthVisits(unit.id))
  }
  async function loadExitRequests() {
    const all = await fetchExitRequestsAdmin()
    setExitRequests(all.filter((r) => r.unit_id === unit.id))
  }
  async function loadContracts() {
    setContracts(await fetchUnitContracts(unit.id))
  }
  useEffect(() => { loadKycDocs(); loadVisits(); loadExitRequests(); loadContracts(); loadKycSessions(); loadEscrow(); loadUtility(); loadSocietyVotes(); loadInsurance(); loadRepatriation() }, [])

  async function handleRequestSignature(doc: AdminDocument) {
    if (!unit.owner_email || !unit.owner_name) { setStatus('This unit has no linked buyer to request a signature from.'); return }
    setSigBusy(doc.id)
    const res = await requestSignature(doc.id, { signer_name: unit.owner_name, signer_email: unit.owner_email })
    setSigBusy(null)
    if (res.ok) {
      setSigSentFor((s) => new Set(s).add(doc.id))
      setStatus('Signature request sent — buyer notified by email.')
    } else {
      setStatus(res.error || 'Could not send signature request.')
    }
  }

  async function handleGenerateContract() {
    setGeneratingContract(true)
    const res = await generateUnitContract(unit.id, 'sale_agreement')
    setGeneratingContract(false)
    if (res.ok && res.contract) {
      setContracts((c) => [res.contract!, ...c])
      setStatus('Contract draft generated.')
    } else {
      setStatus(res.error || 'Could not generate this contract.')
    }
  }

  async function viewContract(contractId: string) {
    if (viewingContract?.id === contractId) { setViewingContract(null); return }
    const c = await fetchUnitContract(unit.id, contractId)
    setViewingContract(c ? { id: c.id, content: c.content } : null)
  }

  async function scheduleVisit() {
    if (!visitDate) { setStatus('Pick a date for the visit.'); return }
    const res = await scheduleHealthVisit({ unit_id: unit.id, scheduled_date: visitDate })
    setStatus(res.ok ? 'Visit scheduled — buyer notified by email.' : (res.error || 'Could not schedule visit.'))
    if (res.ok) { setVisitDate(''); loadVisits() }
  }

  async function completeVisit(visit: AdminHealthVisit) {
    const findings = window.prompt('Findings for this visit (shown to the buyer):') || undefined
    const res = await updateHealthVisit(visit.id, { status: 'completed', findings })
    if (res.ok) loadVisits()
  }

  async function advanceExitRequest(r: AdminExitRequest, status: ExitRequestStatus) {
    let admin_note: string | undefined
    if (status === 'completed' || status === 'cancelled') {
      admin_note = window.prompt('Note for the buyer (optional):') || undefined
    }
    setExitBusy(r.id)
    const res = await updateExitRequestStatus(r.id, status, admin_note)
    setExitBusy(null)
    if (res.ok && res.request) {
      const updated = res.request
      setExitRequests((list) => list.map((x) => x.id === r.id ? { ...x, status: updated.status, admin_note: updated.admin_note } : x))
    }
  }

  async function advanceKycSession(s: AdminKycSession, next: KycSessionStatus) {
    let scheduled_at: string | undefined, meeting_link: string | undefined, verifier_name: string | undefined, admin_note: string | undefined
    if (next === 'scheduled') {
      const dt = window.prompt('Date & time for this call (e.g. 2026-09-10 14:00):', s.scheduled_at ? new Date(s.scheduled_at).toISOString().slice(0, 16).replace('T', ' ') : '')
      if (dt === null) return
      scheduled_at = dt ? new Date(dt).toISOString() : undefined
      meeting_link = window.prompt('Meeting link:', s.meeting_link || '') || undefined
      verifier_name = window.prompt('Who is conducting it? (optional)', s.verifier_name || '') || undefined
    } else if (next === 'rejected') {
      admin_note = window.prompt('Why wasn\'t this verified? (shown to the buyer)') || undefined
    }
    setKycBusy(s.id)
    const res = await updateKycSession(s.id, { status: next, scheduled_at, meeting_link, verifier_name, admin_note })
    setKycBusy(null)
    if (res.ok && res.session) setKycSessions((list) => list.map((x) => x.id === s.id ? res.session! : x))
  }

  async function resolveEscrow(t: AdminEscrowTransaction, status: 'released' | 'refunded') {
    const release_note = window.prompt(status === 'released' ? 'Note confirming the milestone (shown to the buyer):' : 'Reason for refund (shown to the buyer):') || undefined
    setEscrowBusy(t.id)
    const res = await updateEscrowTransaction(t.id, { status, release_note })
    setEscrowBusy(null)
    if (res.ok && res.transaction) setEscrowTxns((list) => list.map((x) => x.id === t.id ? res.transaction! : x))
  }

  async function postBill() {
    if (!billForm.utility_account_id || !billForm.amount_inr) { setStatus('Pick a biller and enter an amount.'); return }
    setBillBusy(true)
    const res = await postUtilityBill({
      unit_id: unit.id, utility_account_id: billForm.utility_account_id,
      amount_inr: Number(billForm.amount_inr), due_date: billForm.due_date || undefined,
    })
    setBillBusy(false)
    if (res.ok && res.bill) {
      setUtilityBills((b) => [res.bill!, ...b])
      setBillForm({ utility_account_id: '', amount_inr: '', due_date: '' })
      setStatus(res.bill.status === 'paid' ? 'Bill posted and auto-paid — buyer notified.' : 'Bill posted as due — buyer notified.')
    } else {
      setStatus(res.error || 'Could not post this bill.')
    }
  }

  async function markBill(id: string, status: 'paid' | 'failed') {
    const res = await setUtilityBillStatus(id, status)
    if (res.ok && res.bill) setUtilityBills((b) => b.map((x) => x.id === id ? res.bill! : x))
  }

  async function advanceVote(v: AdminSocietyVote, status: 'voted' | 'cancelled') {
    let voted_by: string | undefined, outcome_note: string | undefined
    if (status === 'voted') {
      voted_by = window.prompt('Who cast this vote?') || undefined
      outcome_note = window.prompt('Outcome (shown to the buyer, optional):') || undefined
    }
    setVoteBusyId(v.id)
    const res = await updateSocietyVote(v.id, { status, voted_by, outcome_note })
    setVoteBusyId(null)
    if (res.ok && res.vote) setSocietyVotesAdmin((list) => list.map((x) => x.id === v.id ? res.vote! : x))
  }

  async function cancelPolicy(p: AdminInsurancePolicy) {
    setPolicyBusyId(p.id)
    const res = await cancelInsurancePolicy(p.id)
    setPolicyBusyId(null)
    if (res.ok && res.policy) setInsurancePoliciesAdmin((list) => list.map((x) => x.id === p.id ? res.policy! : x))
  }

  async function advanceStatus(doc: AdminDocument, next: DocumentStatus) {
    let reviewer_note: string | undefined
    if (next === 'rejected') {
      const note = window.prompt('Reason for rejection (shown to the buyer):')
      if (note === null) return
      reviewer_note = note || undefined
    }
    setReviewBusy(doc.id)
    const res = await setDocumentStatus(doc.id, next, reviewer_note)
    setReviewBusy(null)
    if (res.ok && res.document) {
      const updated = res.document
      setKycDocs((docs) => docs.map((d) => d.id === doc.id ? { ...d, status: updated.status, reviewer_note: updated.reviewer_note, verified: updated.verified } : d))
    }
  }

  async function submitProgress() {
    if (!progressForm.pct) { setStatus('Enter a completion percentage.'); return }
    const media: ProgressMediaItem[] = mediaItems
      .filter((m) => m.url.trim())
      .map((m) => ({ type: m.type, url: m.url.trim(), geotag: m.geotag.trim() || undefined, taken_at: new Date().toISOString() }))
    const res = await postProgressUpdate({
      unit_id: unit.id, project_id: unit.project_id, stage: progressForm.stage,
      pct: Number(progressForm.pct), note: progressForm.note || undefined, verified_by: progressForm.verified_by || undefined,
      media: media.length ? media : undefined,
    })
    setStatus(res.ok ? 'Progress update posted — buyer notified by email.' : (res.error || 'Could not post update.'))
    if (res.ok) { setProgressForm({ stage: 'foundation', pct: '', note: '', verified_by: '' }); setMediaItems([]) }
  }

  async function submitDocument() {
    const linkAllowed = LINKABLE_DOC_TYPES.has(docForm.doc_type)
    if (!docFile && !(linkAllowed && docForm.file_url.trim())) { setStatus(linkAllowed ? 'Choose a file or enter an https:// link.' : 'Choose a file to upload.'); return }
    if (docFile && docFile.size > DOCUMENT_MAX_BYTES) { setStatus('Files can be up to 10 MB.'); return }
    setStatus('Uploading…')
    const res = await createDocument({
      unit_id: unit.id, doc_type: docForm.doc_type, verified: docForm.verified,
      ...(docFile ? { file: docFile } : { file_url: docForm.file_url.trim() }),
    })
    setStatus(res.ok ? 'Document added — buyer notified by email.' : (res.error || 'Could not add document.'))
    if (res.ok) { setDocForm({ doc_type: 'title_deed', file_url: '', verified: false }); setDocFile(null); setDocInputKey((k) => k + 1); loadKycDocs() }
  }

  async function submitTenancy() {
    if (!tenancyForm.tenant_name.trim()) { setStatus('Enter a tenant name.'); return }
    const res = await createTenancy({
      unit_id: unit.id, tenant_name: tenancyForm.tenant_name.trim(),
      rent_inr: tenancyForm.rent_inr ? Number(tenancyForm.rent_inr) : undefined,
      lease_start: tenancyForm.lease_start || undefined, lease_end: tenancyForm.lease_end || undefined,
    })
    setStatus(res.ok ? 'Tenancy saved.' : (res.error || 'Could not save tenancy.'))
    if (res.ok) setTenancyForm({ tenant_name: '', rent_inr: '', lease_start: '', lease_end: '' })
  }

  return (
    <section className="border border-[var(--ink)] p-6">
      <div className="flex items-center justify-between mb-6">
        <h3 className="font-display text-lg">Manage {unit.unit_label} · {unit.project_name}</h3>
        <button onClick={onClose} className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] hover:text-[var(--terra)]">Close</button>
      </div>
      {status && <p className="text-sm text-[var(--terra)] mb-5">{status}</p>}

      <div className="grid md:grid-cols-3 gap-6">
        <div>
          <h4 className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-3">Post progress update</h4>
          <div className="space-y-3">
            <select value={progressForm.stage} onChange={(e) => setProgressForm({ ...progressForm, stage: e.target.value })} className={inputCls}>
              {STAGE_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <input value={progressForm.pct} onChange={(e) => setProgressForm({ ...progressForm, pct: e.target.value })} placeholder="% complete" type="number" min="0" max="100" className={inputCls} />
            <input value={progressForm.note} onChange={(e) => setProgressForm({ ...progressForm, note: e.target.value })} placeholder="Note (optional)" className={inputCls} />
            <input value={progressForm.verified_by} onChange={(e) => setProgressForm({ ...progressForm, verified_by: e.target.value })} placeholder="Verified by (optional)" className={inputCls} />

            <div className="space-y-2 pt-1">
              {mediaItems.map((m, i) => (
                <div key={i} className="flex gap-1.5 items-center">
                  <select
                    value={m.type}
                    onChange={(e) => setMediaItems((items) => items.map((it, idx) => idx === i ? { ...it, type: e.target.value as typeof m.type } : it))}
                    className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-2 py-2.5 text-xs focus:outline-none focus:border-[var(--ink)]"
                  >
                    <option value="photo">Photo</option>
                    <option value="drone">Drone</option>
                    <option value="report">Report</option>
                  </select>
                  <input
                    value={m.url}
                    onChange={(e) => setMediaItems((items) => items.map((it, idx) => idx === i ? { ...it, url: e.target.value } : it))}
                    placeholder="URL" className="flex-1 min-w-0 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-2 py-2.5 text-xs focus:outline-none focus:border-[var(--ink)]"
                  />
                  {m.type !== 'report' && (
                    <input
                      value={m.geotag}
                      onChange={(e) => setMediaItems((items) => items.map((it, idx) => idx === i ? { ...it, geotag: e.target.value } : it))}
                      placeholder="Geotag" className="w-20 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-2 py-2.5 text-xs focus:outline-none focus:border-[var(--ink)]"
                    />
                  )}
                  <button onClick={() => setMediaItems((items) => items.filter((_, idx) => idx !== i))} className="text-[color-mix(in_srgb,var(--ink)_40%,transparent)] hover:text-[var(--terra)] px-1">✕</button>
                </div>
              ))}
              <button
                onClick={() => setMediaItems((items) => [...items, { type: 'photo', url: '', geotag: '' }])}
                className="text-[12px] tracking-[0.15em] uppercase text-[var(--terra)] hover:underline"
              >
                + Add photo / drone / report
              </button>
            </div>

            <button onClick={submitProgress} className="w-full min-h-11 px-4 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase">Post update</button>
          </div>
        </div>

        <div>
          <h4 className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-3">Add document</h4>
          <div className="space-y-3">
            <select value={docForm.doc_type} onChange={(e) => setDocForm({ ...docForm, doc_type: e.target.value })} className={inputCls}>
              {DOC_TYPE_OPTIONS.map((d) => <option key={d} value={d}>{DOC_TYPE_LABELS[d]}</option>)}
            </select>
            <input key={docInputKey} type="file" accept={DOCUMENT_ACCEPT} onChange={(e) => setDocFile(e.target.files?.[0] || null)} aria-label="Document file"
              className="block w-full text-sm file:mr-3 file:px-3 file:py-2 file:border file:border-[color-mix(in_srgb,var(--ink)_30%,transparent)] file:bg-transparent file:text-[12px] file:tracking-[0.15em] file:uppercase" />
            {LINKABLE_DOC_TYPES.has(docForm.doc_type) && !docFile && (
              <input value={docForm.file_url} onChange={(e) => setDocForm({ ...docForm, file_url: e.target.value })} placeholder="…or a public https:// link" className={inputCls} />
            )}
            <p className="text-[13px] text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">PDF, JPG or PNG up to 10 MB, stored privately.</p>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={docForm.verified} onChange={(e) => setDocForm({ ...docForm, verified: e.target.checked })} />
              Mark as verified
            </label>
            <button onClick={submitDocument} className="w-full min-h-11 px-4 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase">Add document</button>
          </div>
        </div>

        <div>
          <h4 className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-3">Set tenancy</h4>
          <div className="space-y-3">
            <input value={tenancyForm.tenant_name} onChange={(e) => setTenancyForm({ ...tenancyForm, tenant_name: e.target.value })} placeholder="Tenant name" className={inputCls} />
            <input value={tenancyForm.rent_inr} onChange={(e) => setTenancyForm({ ...tenancyForm, rent_inr: e.target.value })} placeholder="Monthly rent (₹)" type="number" className={inputCls} />
            <input value={tenancyForm.lease_start} onChange={(e) => setTenancyForm({ ...tenancyForm, lease_start: e.target.value })} type="date" className={inputCls} />
            <input value={tenancyForm.lease_end} onChange={(e) => setTenancyForm({ ...tenancyForm, lease_end: e.target.value })} type="date" className={inputCls} />
            <button onClick={submitTenancy} className="w-full min-h-11 px-4 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase">Save tenancy</button>
          </div>
        </div>
      </div>

      <div className="mt-8 pt-6 border-t border-[color-mix(in_srgb,var(--ink)_15%,transparent)]">
        <h4 className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-4">KYC & PoA review</h4>
        {kycDocs.length ? (
          <div className="divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
            {kycDocs.map((d) => (
              <div key={d.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                <div>
                  <AdminDocLink doc={d}>{DOC_TYPE_LABELS[d.doc_type] || d.doc_type}</AdminDocLink>
                  <span className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)]"> · {STATUS_LABELS_ADMIN[d.status]}</span>
                  {d.status === 'rejected' && d.reviewer_note && <div className="text-[14px] text-[var(--terra)] mt-0.5">{d.reviewer_note}</div>}
                </div>
                <div className="flex gap-3 shrink-0">
                  {KYC_STATUS_ACTIONS[d.status]?.map((a) => (
                    <button
                      key={a.next} disabled={reviewBusy === d.id}
                      onClick={() => advanceStatus(d, a.next)}
                      className="text-[12px] tracking-[0.15em] uppercase text-[var(--terra)] hover:underline disabled:opacity-40"
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No KYC or PoA documents submitted for this unit yet.</p>
        )}
      </div>

      <div className="mt-8 pt-6 border-t border-[color-mix(in_srgb,var(--ink)_15%,transparent)] grid md:grid-cols-2 gap-8">
        <div>
          <h4 className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-4">Health-check visits</h4>
          <div className="flex gap-2 mb-4">
            <input value={visitDate} onChange={(e) => setVisitDate(e.target.value)} type="date" className={`${inputCls} flex-1`} />
            <button onClick={scheduleVisit} className="px-4 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase shrink-0">Schedule</button>
          </div>
          {visits.length ? (
            <div className="divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
              {visits.map((v) => (
                <div key={v.id} className="py-2.5 flex items-center justify-between gap-4 text-sm">
                  <div>
                    <span>{new Date(v.scheduled_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                    <span className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)]"> · {v.status}</span>
                  </div>
                  {v.status === 'scheduled' && (
                    <button onClick={() => completeVisit(v)} className="text-[12px] tracking-[0.15em] uppercase text-[var(--terra)] hover:underline shrink-0">
                      Mark complete
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No visits scheduled — this unit may not be subscribed.</p>
          )}
        </div>

        <div>
          <h4 className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-4">Resale & repatriation requests</h4>
          {exitRequests.length ? (
            <div className="divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
              {exitRequests.map((r) => (
                <div key={r.id} className="py-2.5 text-sm">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <span className="font-medium">{EXIT_TYPE_LABELS_ADMIN[r.request_type]}</span>
                      <span className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)]"> · {EXIT_STATUS_LABELS_ADMIN[r.status]}</span>
                    </div>
                    <div className="flex gap-3 shrink-0">
                      {EXIT_STATUS_ACTIONS[r.status]?.map((a) => (
                        <button
                          key={a.next} disabled={exitBusy === r.id}
                          onClick={() => advanceExitRequest(r, a.next)}
                          className="text-[12px] tracking-[0.15em] uppercase text-[var(--terra)] hover:underline disabled:opacity-40"
                        >
                          {a.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {r.detail && <div className="text-[14px] text-[color-mix(in_srgb,var(--ink)_55%,transparent)] mt-0.5">{r.detail}</div>}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No resale or repatriation requests for this unit.</p>
          )}
        </div>
      </div>

      <div className="mt-8 pt-6 border-t border-[color-mix(in_srgb,var(--ink)_15%,transparent)] grid md:grid-cols-2 gap-8">
        <div>
          <h4 className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-4">Documents & signatures</h4>
          {unitDocs.length ? (
            <div className="divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
              {unitDocs.map((d) => (
                <div key={d.id} className="py-2.5 flex items-center justify-between gap-4 text-sm">
                  <div>
                    <AdminDocLink doc={d}>{DOC_TYPE_LABELS[d.doc_type] || d.doc_type}{d.version && d.version > 1 ? ` · v${d.version}` : ''}</AdminDocLink>
                  </div>
                  {sigSentFor.has(d.id) ? (
                    <span className="text-[14px] text-[var(--sage)] shrink-0">Signature requested</span>
                  ) : (
                    <button
                      onClick={() => handleRequestSignature(d)} disabled={sigBusy === d.id}
                      className="text-[12px] tracking-[0.15em] uppercase text-[var(--terra)] hover:underline disabled:opacity-40 shrink-0"
                    >
                      {sigBusy === d.id ? 'Sending…' : 'Request signature'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No documents uploaded for this unit yet.</p>
          )}
          <p className="text-[14px] text-[color-mix(in_srgb,var(--ink)_40%,transparent)] mt-3">Demo signature flow — not legally binding until a real e-signature provider is connected.</p>
        </div>

        <div>
          <h4 className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-4">Contracts</h4>
          <button
            onClick={handleGenerateContract} disabled={generatingContract}
            className="mb-4 px-4 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40"
          >
            {generatingContract ? 'Generating…' : 'Generate sale agreement draft'}
          </button>
          {contracts.length ? (
            <div className="divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
              {contracts.map((c) => (
                <div key={c.id}>
                  <button onClick={() => viewContract(c.id)} className="w-full flex items-center justify-between py-2.5 text-sm hover:text-[var(--terra)] text-left">
                    <span>{c.template_key.replace(/_/g, ' ')}</span>
                    <span className="text-[14px] text-[color-mix(in_srgb,var(--ink)_45%,transparent)]">{new Date(c.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
                  </button>
                  {viewingContract?.id === c.id && (
                    <pre className="whitespace-pre-wrap text-[11.5px] text-[color-mix(in_srgb,var(--ink)_70%,transparent)] leading-relaxed bg-[var(--cream-2)] p-4 max-h-80 overflow-y-auto mb-3">{viewingContract.content}</pre>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No contracts generated for this unit yet.</p>
          )}
        </div>
      </div>

      <div className="mt-8 pt-6 border-t border-[color-mix(in_srgb,var(--ink)_15%,transparent)] grid md:grid-cols-2 gap-8">
        <div>
          <h4 className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-4">Video KYC sessions</h4>
          {kycSessions.length ? (
            <div className="divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
              {kycSessions.map((s) => (
                <div key={s.id} className="py-2.5 text-sm">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <span className="capitalize">{s.method} KYC</span>
                      <span className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)]"> · {KYC_SESSION_STATUS_LABELS_ADMIN[s.status]}</span>
                      {s.scheduled_at && <div className="text-[14px] text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">{new Date(s.scheduled_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</div>}
                    </div>
                    <div className="flex gap-3 shrink-0">
                      {KYC_SESSION_ACTIONS[s.status]?.map((a) => (
                        <button key={a.next} disabled={kycBusy === s.id} onClick={() => advanceKycSession(s, a.next)}
                          className="text-[12px] tracking-[0.15em] uppercase text-[var(--terra)] hover:underline disabled:opacity-40">
                          {a.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {s.preferred_note && <div className="text-[14px] text-[color-mix(in_srgb,var(--ink)_55%,transparent)] mt-0.5">Buyer noted: {s.preferred_note}</div>}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No KYC sessions requested for this unit.</p>
          )}
        </div>

        <div>
          <h4 className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-4">Escrow / token money</h4>
          {escrowTxns.length ? (
            <div className="divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
              {escrowTxns.map((t) => (
                <div key={t.id} className="py-2.5 text-sm">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <span className="font-medium">₹{Number(t.amount_inr).toLocaleString('en-IN')}</span>
                      <span className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)]"> · {t.status}</span>
                    </div>
                    {t.status === 'held' && (
                      <div className="flex gap-3 shrink-0">
                        <button disabled={escrowBusy === t.id} onClick={() => resolveEscrow(t, 'released')} className="text-[12px] tracking-[0.15em] uppercase text-[var(--terra)] hover:underline disabled:opacity-40">Release</button>
                        <button disabled={escrowBusy === t.id} onClick={() => resolveEscrow(t, 'refunded')} className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] hover:text-[var(--terra)] disabled:opacity-40">Refund</button>
                      </div>
                    )}
                  </div>
                  <div className="text-[14px] text-[color-mix(in_srgb,var(--ink)_55%,transparent)] mt-0.5">Releases when: {t.milestone}</div>
                  {t.release_note && <div className="text-[14px] text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mt-0.5">{t.release_note}</div>}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No token money placed into escrow for this unit.</p>
          )}
          {escrowTxns.some((t) => !t.charged) && <p className="text-[14px] text-[color-mix(in_srgb,var(--ink)_40%,transparent)] mt-3">No live payment provider configured — see billing.js.</p>}
        </div>
      </div>

      <div className="mt-8 pt-6 border-t border-[color-mix(in_srgb,var(--ink)_15%,transparent)]">
        <h4 className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-4">Utility & society maintenance bills</h4>
        {utilityAccountsAdmin.length ? (
          <div className="flex flex-wrap items-end gap-3 mb-4">
            <select value={billForm.utility_account_id} onChange={(e) => setBillForm({ ...billForm, utility_account_id: e.target.value })} className={inputCls}>
              <option value="">Select a registered biller…</option>
              {utilityAccountsAdmin.map((a) => (
                <option key={a.id} value={a.id}>{UTILITY_TYPE_LABELS_ADMIN[a.utility_type]}{a.autopay_enabled ? ' (autopay on)' : ' (autopay off)'}</option>
              ))}
            </select>
            <input value={billForm.amount_inr} onChange={(e) => setBillForm({ ...billForm, amount_inr: e.target.value })} placeholder="Amount ₹" type="number" min="0" className={`${inputCls} w-32`} />
            <input value={billForm.due_date} onChange={(e) => setBillForm({ ...billForm, due_date: e.target.value })} type="date" className={inputCls} />
            <button onClick={postBill} disabled={billBusy} className="px-4 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40 shrink-0">
              {billBusy ? 'Posting…' : 'Post bill'}
            </button>
          </div>
        ) : (
          <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)] mb-4">No billers registered by this buyer yet.</p>
        )}
        {utilityBills.length ? (
          <div className="divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
            {utilityBills.map((b) => (
              <div key={b.id} className="py-2.5 flex items-center justify-between gap-4 text-sm">
                <div>
                  <span>{UTILITY_TYPE_LABELS_ADMIN[b.utility_type]}</span>
                  <span className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)]"> · ₹{Number(b.amount_inr).toLocaleString('en-IN')} · {b.status}</span>
                </div>
                {b.status === 'due' && (
                  <div className="flex gap-3 shrink-0">
                    <button onClick={() => markBill(b.id, 'paid')} className="text-[12px] tracking-[0.15em] uppercase text-[var(--terra)] hover:underline">Mark paid</button>
                    <button onClick={() => markBill(b.id, 'failed')} className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] hover:text-[var(--terra)]">Mark failed</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No bills posted for this unit yet.</p>
        )}
      </div>

      <div className="mt-8 pt-6 border-t border-[color-mix(in_srgb,var(--ink)_15%,transparent)] grid md:grid-cols-2 gap-8">
        <div>
          <h4 className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-4">Society voting proxy</h4>
          {societyVotesAdmin.length ? (
            <div className="divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
              {societyVotesAdmin.map((v) => (
                <div key={v.id} className="py-2.5 text-sm">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <span className="font-medium">{v.agenda_title}</span>
                      <span className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)]"> · {v.buyer_instruction} · {v.status}</span>
                    </div>
                    {v.status === 'submitted' && (
                      <div className="flex gap-3 shrink-0">
                        <button disabled={voteBusyId === v.id} onClick={() => advanceVote(v, 'voted')} className="text-[12px] tracking-[0.15em] uppercase text-[var(--terra)] hover:underline disabled:opacity-40">Mark voted</button>
                        <button disabled={voteBusyId === v.id} onClick={() => advanceVote(v, 'cancelled')} className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] hover:text-[var(--terra)] disabled:opacity-40">Cancel</button>
                      </div>
                    )}
                  </div>
                  {v.buyer_note && <div className="text-[14px] text-[color-mix(in_srgb,var(--ink)_55%,transparent)] mt-0.5">{v.buyer_note}</div>}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No voting instructions for this unit.</p>
          )}
        </div>

        <div>
          <h4 className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-4">Insurance policies</h4>
          {insurancePoliciesAdmin.length ? (
            <div className="divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
              {insurancePoliciesAdmin.map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between gap-4 text-sm">
                  <div>
                    <span className="capitalize">{p.policy_type}</span>
                    <span className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)]"> · ₹{(Number(p.coverage_inr) / 10000000).toFixed(2)} Cr · {p.status}</span>
                  </div>
                  {p.status === 'active' && (
                    <button disabled={policyBusyId === p.id} onClick={() => cancelPolicy(p)} className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] hover:text-[var(--terra)] disabled:opacity-40 shrink-0">Cancel</button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No policies bound for this unit.</p>
          )}
        </div>
      </div>

      <div className="mt-8 pt-6 border-t border-[color-mix(in_srgb,var(--ink)_15%,transparent)]">
        <h4 className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-4">
          Repatriation transfers {unit.funding_account_type && <span className="normal-case text-[color-mix(in_srgb,var(--ink)_40%,transparent)]">· funded via {unit.funding_account_type}</span>}
        </h4>
        {repatriationTransfersAdmin.length ? (
          <>
            <div className="divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)] mb-3">
              {repatriationTransfersAdmin.map((t) => (
                <div key={t.id} className="py-2.5 flex items-center justify-between gap-4 text-sm">
                  <div>
                    <span className="font-medium">${Number(t.amount_usd).toLocaleString('en-US')}</span>
                    {t.purpose && <span className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)]"> · {t.purpose}</span>}
                  </div>
                  <span className="text-[14px] text-[color-mix(in_srgb,var(--ink)_45%,transparent)]">{new Date(t.transfer_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} · FY {t.financial_year}</span>
                </div>
              ))}
            </div>
            <p className="text-[14px] text-[color-mix(in_srgb,var(--ink)_40%,transparent)]">Self-reported by the buyer — not a bank record. FEMA NRO limit: ${repatriationLimitAdmin.toLocaleString('en-US')}/financial year.</p>
          </>
        ) : (
          <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No repatriation transfers logged for this unit.</p>
        )}
      </div>
    </section>
  )
}

function MembershipsTab() {
  const [subs, setSubs] = useState<AdminSubscription[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => { fetchSubscriptionsAdmin().then((s) => { setSubs(s); setLoading(false) }) }, [])

  const active = subs.filter((s) => s.status === 'active')
  const logOnly = subs.some((s) => s.provider === 'log')

  return (
    <div className="space-y-8">
      <p className="text-sm text-[color-mix(in_srgb,var(--ink)_60%,transparent)] max-w-2xl">
        Concierge membership status. {logOnly && 'No live payment provider is configured — these are logged, not charged. See backend/src/lib/billing.js to wire up Razorpay or Stripe.'}
      </p>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-px bg-[color-mix(in_srgb,var(--ink)_15%,transparent)] border border-[color-mix(in_srgb,var(--ink)_15%,transparent)]">
        <StatTile value={String(subs.length)} label="Total memberships" />
        <StatTile value={String(active.length)} label="Active" />
        <StatTile value={`₹${(active.length * 24000).toLocaleString('en-IN')}`} label="Simulated ARR" />
      </div>

      {loading ? (
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Loading…</p>
      ) : (
        <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] overflow-x-auto">
          <table className="w-full text-[15px]">
            <thead>
              <tr className="bg-[var(--ink)] text-[var(--cream)] text-left text-[12px] tracking-[0.2em] uppercase">
                {['Member', 'Amount', 'Provider', 'Status', 'Started'].map((h) => (
                  <th key={h} className="px-4 py-3 font-normal">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {subs.map((s) => (
                <tr key={s.id} className="border-t border-[color-mix(in_srgb,var(--ink)_10%,transparent)] hover:bg-[var(--cream-2)]">
                  <td className="px-4 py-3 font-medium">
                    {s.user_name}
                    <div className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)] text-[14px]">{s.user_email}</div>
                  </td>
                  <td className="px-4 py-3 tabular-nums">₹{s.amount_inr.toLocaleString('en-IN')}</td>
                  <td className="px-4 py-3 text-[color-mix(in_srgb,var(--ink)_60%,transparent)]">{s.provider}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-1 text-[12px] tracking-[0.15em] uppercase border ${s.status === 'active' ? 'border-[color-mix(in_srgb,var(--sage)_60%,transparent)] text-[var(--sage)]' : 'border-[color-mix(in_srgb,var(--ink)_15%,transparent)] text-[color-mix(in_srgb,var(--ink)_40%,transparent)]'}`}>
                      {s.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[color-mix(in_srgb,var(--ink)_60%,transparent)]">{new Date(s.started_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                </tr>
              ))}
              {!subs.length && (
                <tr><td colSpan={5} className="px-4 py-10 text-center text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">No memberships yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

const VERIFY_STATUS_LABELS: Record<VerificationStatus, string> = {
  requested: 'Requested', assigned: 'Assigned', in_progress: 'In progress', completed: 'Completed', cancelled: 'Cancelled',
}
const VERIFY_ITEM_LABELS: Record<string, string> = {
  title_rera: 'Title & RERA registration', site_condition: 'Site condition, dated video walkthrough',
  developer_reputation: 'Developer track record & litigation check', construction_stage: 'Construction stage matches claims',
}

function VerificationRequestsTab() {
  const [requests, setRequests] = useState<VerificationRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<VerificationRequest | null>(null)
  const [form, setForm] = useState({ verifier_name: '', report_url: '', findings: '', admin_note: '' })
  const [busy, setBusy] = useState(false)

  async function load() {
    setLoading(true)
    setRequests(await fetchVerificationRequests())
    setLoading(false)
  }
  useEffect(() => { load() }, [])

  function openRow(r: VerificationRequest) {
    setSelected(r)
    setForm({ verifier_name: r.verifier_name || '', report_url: r.report_url || '', findings: r.findings || '', admin_note: r.admin_note || '' })
  }

  async function setStatus(id: string, status: VerificationStatus) {
    const res = await updateVerificationRequest(id, { status })
    if (res.ok && res.request) {
      setRequests((rs) => rs.map((r) => r.id === id ? res.request! : r))
      if (selected?.id === id) setSelected(res.request)
    }
  }

  async function saveDetails() {
    if (!selected) return
    setBusy(true)
    const res = await updateVerificationRequest(selected.id, {
      verifier_name: form.verifier_name.trim() || undefined,
      report_url: form.report_url.trim() || undefined,
      findings: form.findings.trim() || undefined,
      admin_note: form.admin_note.trim() || undefined,
      status: selected.status === 'requested' ? 'assigned' : undefined,
    })
    setBusy(false)
    if (res.ok && res.request) {
      setRequests((rs) => rs.map((r) => r.id === selected.id ? res.request! : r))
      setSelected(res.request)
    }
  }

  return (
    <div className="space-y-8">
      <p className="text-sm text-[color-mix(in_srgb,var(--ink)_60%,transparent)] max-w-2xl">
        Independent verification requests — a verifier with no stake in the sale checks what the buyer asked for. Assign someone, then attach a report once it's done.
      </p>

      {loading ? (
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Loading…</p>
      ) : (
        <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] overflow-x-auto">
          <table className="w-full text-[15px]">
            <thead>
              <tr className="bg-[var(--ink)] text-[var(--cream)] text-left text-[12px] tracking-[0.2em] uppercase">
                {['Requester', 'Project', 'What to verify', 'Status', ''].map((h) => (
                  <th key={h} className="px-4 py-3 font-normal">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {requests.map((r) => (
                <tr key={r.id} className="border-t border-[color-mix(in_srgb,var(--ink)_10%,transparent)] hover:bg-[var(--cream-2)]">
                  <td className="px-4 py-3 font-medium">
                    {r.full_name}
                    <div className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)] text-[14px]">{r.email}</div>
                  </td>
                  <td className="px-4 py-3">{r.project_name}</td>
                  <td className="px-4 py-3 text-[color-mix(in_srgb,var(--ink)_60%,transparent)]">{r.what_to_verify.map((k) => VERIFY_ITEM_LABELS[k] || k).join(', ') || '—'}</td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-1 text-[12px] tracking-[0.15em] uppercase border border-[color-mix(in_srgb,var(--ink)_15%,transparent)] text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">
                      {VERIFY_STATUS_LABELS[r.status]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => openRow(r)} className="text-[12px] tracking-[0.15em] uppercase text-[var(--terra)] hover:underline">Manage</button>
                  </td>
                </tr>
              ))}
              {!requests.length && (
                <tr><td colSpan={5} className="px-4 py-10 text-center text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">No verification requests yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
          <div className="flex items-center justify-between mb-5">
            <h3 className="font-display text-lg">{selected.full_name} — {selected.project_name}</h3>
            <button onClick={() => setSelected(null)} className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_40%,transparent)] hover:text-[var(--terra)]">Close</button>
          </div>

          <div className="flex flex-wrap gap-2 mb-6">
            {(['assigned', 'in_progress', 'completed', 'cancelled'] as VerificationStatus[]).map((s) => (
              <button key={s} onClick={() => setStatus(selected.id, s)}
                className={`px-4 py-2 text-[12px] tracking-[0.15em] uppercase border transition-colors ${selected.status === s ? 'bg-[var(--ink)] text-[var(--gold-bright)] border-[var(--ink)]' : 'border-[color-mix(in_srgb,var(--ink)_30%,transparent)] hover:border-[var(--ink)]'}`}>
                {VERIFY_STATUS_LABELS[s]}
              </button>
            ))}
          </div>

          <div className="grid sm:grid-cols-2 gap-4 mb-4">
            <Field label="Verifier name" hint="Shown to the buyer as who did the check">
              <input value={form.verifier_name} onChange={(e) => setForm({ ...form, verifier_name: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Report URL">
              <input value={form.report_url} onChange={(e) => setForm({ ...form, report_url: e.target.value })} className={inputCls} />
            </Field>
          </div>
          <Field label="Findings" hint="Shown to the buyer">
            <textarea value={form.findings} onChange={(e) => setForm({ ...form, findings: e.target.value })} rows={3} className={inputCls} />
          </Field>
          <div className="mt-4">
            <Field label="Internal note" hint="Not shown to the buyer">
              <textarea value={form.admin_note} onChange={(e) => setForm({ ...form, admin_note: e.target.value })} rows={2} className={inputCls} />
            </Field>
          </div>

          <button onClick={saveDetails} disabled={busy} className="mt-5 min-h-11 px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40">
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      )}
    </div>
  )
}

const REVIEW_STATUS_TABS: (ReviewStatus | 'all')[] = ['pending', 'published', 'rejected', 'all']
const REVIEW_STATUS_LABELS_ADMIN: Record<string, string> = { pending: 'Pending', published: 'Published', rejected: 'Rejected', all: 'All' }

function ReviewsTab() {
  const [statusFilter, setStatusFilter] = useState<ReviewStatus | 'all'>('pending')
  const [reviews, setReviews] = useState<AdminReview[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)

  async function load() {
    setLoading(true)
    setReviews(await fetchReviewsAdmin(statusFilter === 'all' ? undefined : { status: statusFilter }))
    setLoading(false)
  }
  useEffect(() => { load() }, [statusFilter])

  async function moderate(r: AdminReview, status: 'published' | 'rejected') {
    let admin_note: string | undefined
    if (status === 'rejected') admin_note = window.prompt('Reason for rejecting (internal only, optional):') || undefined
    setBusyId(r.id)
    const res = await moderateReview(r.id, { status, admin_note })
    setBusyId(null)
    if (res.ok) setReviews((list) => list.filter((x) => x.id !== r.id || statusFilter === 'all'))
    if (res.ok && res.review && statusFilter === 'all') setReviews((list) => list.map((x) => x.id === r.id ? res.review! : x))
  }

  return (
    <div className="space-y-8">
      <p className="text-sm text-[color-mix(in_srgb,var(--ink)_60%,transparent)] max-w-2xl">
        Peer reviews from verified buyers, segmented by city of residence. Nothing appears on the public Reviews page or a project page until you publish it here.
      </p>

      <div className="flex gap-2 flex-wrap">
        {REVIEW_STATUS_TABS.map((s) => (
          <button key={s} onClick={() => setStatusFilter(s)}
            className={`px-4 py-2.5 text-[12px] tracking-[0.15em] uppercase border transition-colors ${statusFilter === s ? 'bg-[var(--ink)] text-[var(--gold-bright)] border-[var(--ink)]' : 'border-[color-mix(in_srgb,var(--ink)_30%,transparent)] hover:border-[var(--ink)]'}`}>
            {REVIEW_STATUS_LABELS_ADMIN[s]}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Loading…</p>
      ) : reviews.length ? (
        <div className="space-y-4">
          {reviews.map((r) => (
            <div key={r.id} className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-5">
              <div className="flex items-start justify-between gap-4 mb-2">
                <div>
                  <span className="text-[var(--terra)]">{'★'.repeat(r.rating)}<span className="text-[color-mix(in_srgb,var(--ink)_20%,transparent)]">{'★'.repeat(5 - r.rating)}</span></span>
                  <span className="text-sm ml-3 font-medium">{r.reviewer_name}</span>
                  <span className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]"> · {r.reviewer_city} · {r.project_name} ({r.unit_label})</span>
                </div>
                {r.status === 'pending' && (
                  <div className="flex gap-3 shrink-0">
                    <button disabled={busyId === r.id} onClick={() => moderate(r, 'published')} className="text-[12px] tracking-[0.15em] uppercase text-[var(--terra)] hover:underline disabled:opacity-40">Publish</button>
                    <button disabled={busyId === r.id} onClick={() => moderate(r, 'rejected')} className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] hover:text-[var(--terra)] disabled:opacity-40">Reject</button>
                  </div>
                )}
              </div>
              <p className="text-sm text-[color-mix(in_srgb,var(--ink)_70%,transparent)] leading-relaxed">{r.review_text}</p>
              {r.admin_note && <p className="text-[14px] text-[color-mix(in_srgb,var(--ink)_40%,transparent)] mt-2">Internal note: {r.admin_note}</p>}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No {statusFilter === 'all' ? '' : statusFilter} reviews.</p>
      )}
    </div>
  )
}

function LendingTab() {
  const [lenders, setLenders] = useState<LenderPartner[]>([])
  const [inquiries, setInquiries] = useState<AdminLoanInquiry[]>([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState({ bank_name: '', countries_served: '', max_ltv_pct: '', nre_emi_debit: true, nro_emi_debit: false, min_loan_inr: '', max_loan_inr: '', notes: '' })
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  async function load() {
    setLoading(true)
    const [l, i] = await Promise.all([fetchLenderPartners(), fetchLoanInquiries()])
    setLenders(l); setInquiries(i); setLoading(false)
  }
  useEffect(() => { load() }, [])

  async function addLender() {
    if (!form.bank_name.trim() || !form.max_ltv_pct) { setErr('Bank name and max LTV are required.'); return }
    setSaving(true); setErr('')
    const res = await createLenderPartner({
      bank_name: form.bank_name.trim(),
      countries_served: form.countries_served.split(',').map((c) => c.trim()).filter(Boolean),
      max_ltv_pct: Number(form.max_ltv_pct), nre_emi_debit: form.nre_emi_debit, nro_emi_debit: form.nro_emi_debit,
      min_loan_inr: form.min_loan_inr ? Number(form.min_loan_inr) : undefined,
      max_loan_inr: form.max_loan_inr ? Number(form.max_loan_inr) : undefined,
      notes: form.notes.trim() || undefined,
    })
    setSaving(false)
    if (res.ok && res.lender) {
      setLenders((l) => [...l, res.lender!])
      setForm({ bank_name: '', countries_served: '', max_ltv_pct: '', nre_emi_debit: true, nro_emi_debit: false, min_loan_inr: '', max_loan_inr: '', notes: '' })
    } else {
      setErr(res.error || 'Could not add this lender.')
    }
  }

  async function toggleActive(l: LenderPartner) {
    const res = await updateLenderPartner(l.id, { active: !l.active })
    if (res.ok && res.lender) setLenders((list) => list.map((x) => x.id === l.id ? res.lender! : x))
  }

  async function setInquiryStatus(id: string, status: 'new' | 'contacted' | 'closed') {
    const res = await updateLoanInquiryStatus(id, status)
    if (res.ok && res.inquiry) setInquiries((list) => list.map((x) => x.id === id ? res.inquiry! : x))
  }

  if (loading) return <p className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Loading…</p>

  return (
    <div className="space-y-10">
      <section>
        <h3 className="font-display text-lg mb-4">Lender partners</h3>
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_60%,transparent)] max-w-2xl mb-5">
          Matched transparently against a buyer's LTV need and country of residence — no live lender API, this routes inquiries to your team.
        </p>
        <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6 mb-6">
          <div className="grid sm:grid-cols-3 gap-4 mb-4">
            <Field label="Bank name *"><input value={form.bank_name} onChange={(e) => setForm({ ...form, bank_name: e.target.value })} className={inputCls} /></Field>
            <Field label="Countries served" hint="Comma-separated"><input value={form.countries_served} onChange={(e) => setForm({ ...form, countries_served: e.target.value })} className={inputCls} placeholder="United States, UAE" /></Field>
            <Field label="Max LTV % *"><input value={form.max_ltv_pct} onChange={(e) => setForm({ ...form, max_ltv_pct: e.target.value })} type="number" className={inputCls} /></Field>
            <Field label="Min loan (₹)"><input value={form.min_loan_inr} onChange={(e) => setForm({ ...form, min_loan_inr: e.target.value })} type="number" className={inputCls} /></Field>
            <Field label="Max loan (₹)"><input value={form.max_loan_inr} onChange={(e) => setForm({ ...form, max_loan_inr: e.target.value })} type="number" className={inputCls} /></Field>
            <Field label="Notes"><input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className={inputCls} /></Field>
          </div>
          <div className="flex gap-5 mb-4">
            <label className="flex items-center gap-2 text-sm cursor-pointer"><input type="checkbox" checked={form.nre_emi_debit} onChange={(e) => setForm({ ...form, nre_emi_debit: e.target.checked })} /> NRE EMI debit</label>
            <label className="flex items-center gap-2 text-sm cursor-pointer"><input type="checkbox" checked={form.nro_emi_debit} onChange={(e) => setForm({ ...form, nro_emi_debit: e.target.checked })} /> NRO EMI debit</label>
          </div>
          {err && <p className="text-[var(--terra)] text-sm mb-3">{err}</p>}
          <button onClick={addLender} disabled={saving} className="min-h-11 px-6 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40">
            {saving ? 'Adding…' : 'Add lender'}
          </button>
        </div>

        <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
          {lenders.map((l) => (
            <div key={l.id} className="p-4 flex items-center justify-between gap-4 text-sm">
              <div>
                <span className="font-medium">{l.bank_name}</span>
                <span className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)]"> · up to {l.max_ltv_pct}% LTV · {l.countries_served.join(', ') || 'any country'}</span>
              </div>
              <button onClick={() => toggleActive(l)} className={`text-[12px] tracking-[0.15em] uppercase ${l.active ? 'text-[var(--sage)]' : 'text-[color-mix(in_srgb,var(--ink)_40%,transparent)]'} hover:underline`}>
                {l.active ? 'Active' : 'Inactive'}
              </button>
            </div>
          ))}
          {!lenders.length && <p className="p-4 text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No lender partners added yet.</p>}
        </div>
      </section>

      <section>
        <h3 className="font-display text-lg mb-4">Loan inquiries</h3>
        <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] divide-y divide-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
          {inquiries.map((i) => (
            <div key={i.id} className="p-4 text-sm">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <span className="font-medium">{i.full_name}</span>
                  <span className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)]"> · {i.email} · ₹{Number(i.desired_loan_inr).toLocaleString('en-IN')} against ₹{Number(i.property_value_inr).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex gap-3 shrink-0">
                  {i.status === 'new' && <button onClick={() => setInquiryStatus(i.id, 'contacted')} className="text-[12px] tracking-[0.15em] uppercase text-[var(--terra)] hover:underline">Mark contacted</button>}
                  {i.status !== 'closed' && <button onClick={() => setInquiryStatus(i.id, 'closed')} className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] hover:text-[var(--terra)]">Close</button>}
                  {i.status === 'closed' && <span className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_40%,transparent)]">Closed</span>}
                </div>
              </div>
              {i.matched_lenders.length > 0 && <div className="text-[14px] text-[color-mix(in_srgb,var(--ink)_45%,transparent)] mt-1">Matched: {i.matched_lenders.join(', ')}</div>}
            </div>
          ))}
          {!inquiries.length && <p className="p-4 text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No loan inquiries yet.</p>}
        </div>
      </section>
    </div>
  )
}

const RESALE_STATUS_TABS: (ResaleListingStatus | 'all')[] = ['pending', 'published', 'sold', 'withdrawn', 'rejected', 'all']
const RESALE_STATUS_ACTIONS: Record<string, { next: 'published' | 'sold' | 'withdrawn' | 'rejected'; label: string }[]> = {
  pending: [{ next: 'published', label: 'Publish' }, { next: 'rejected', label: 'Reject' }],
  published: [{ next: 'sold', label: 'Mark sold' }, { next: 'withdrawn', label: 'Withdraw' }],
  sold: [], withdrawn: [], rejected: [],
}

function ResaleAdminTab() {
  const [statusFilter, setStatusFilter] = useState<ResaleListingStatus | 'all'>('pending')
  const [listings, setListings] = useState<AdminResaleListing[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)

  async function load() {
    setLoading(true)
    setListings(await fetchResaleListingsAdmin(statusFilter === 'all' ? undefined : statusFilter))
    setLoading(false)
  }
  useEffect(() => { load() }, [statusFilter])

  async function moderate(l: AdminResaleListing, status: 'published' | 'sold' | 'withdrawn' | 'rejected') {
    let admin_note: string | undefined
    if (status === 'rejected') admin_note = window.prompt('Reason for rejecting (shown to the buyer):') || undefined
    setBusyId(l.id)
    const res = await moderateResaleListing(l.id, { status, admin_note })
    setBusyId(null)
    if (res.ok) setListings((list) => list.filter((x) => x.id !== l.id || statusFilter === 'all'))
    if (res.ok && res.listing && statusFilter === 'all') setListings((list) => list.map((x) => x.id === l.id ? res.listing! : x))
  }

  return (
    <div className="space-y-8">
      <p className="text-sm text-[color-mix(in_srgb,var(--ink)_60%,transparent)] max-w-2xl">
        Resale listings from NRI owners — nothing appears on the public resale marketplace until you publish it here.
      </p>

      <div className="flex gap-2 flex-wrap">
        {RESALE_STATUS_TABS.map((s) => (
          <button key={s} onClick={() => setStatusFilter(s)}
            className={`px-4 py-2.5 text-[12px] tracking-[0.15em] uppercase border transition-colors ${statusFilter === s ? 'bg-[var(--ink)] text-[var(--gold-bright)] border-[var(--ink)]' : 'border-[color-mix(in_srgb,var(--ink)_30%,transparent)] hover:border-[var(--ink)]'}`}>
            {s}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Loading…</p>
      ) : listings.length ? (
        <div className="space-y-4">
          {listings.map((l) => (
            <div key={l.id} className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-5">
              <div className="flex items-start justify-between gap-4 mb-2">
                <div>
                  <span className="font-display text-lg">₹{(Number(l.asking_price_inr) / 10000000).toFixed(2)} Cr</span>
                  <span className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)] ml-3">{l.project_name} ({l.unit_label}) · {l.owner_name}</span>
                </div>
                <div className="flex gap-3 shrink-0">
                  {RESALE_STATUS_ACTIONS[l.status]?.map((a) => (
                    <button key={a.next} disabled={busyId === l.id} onClick={() => moderate(l, a.next)}
                      className="text-[12px] tracking-[0.15em] uppercase text-[var(--terra)] hover:underline disabled:opacity-40">
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>
              <p className="text-sm text-[color-mix(in_srgb,var(--ink)_70%,transparent)] leading-relaxed">{l.description}</p>
              {l.reason && <p className="text-[14px] text-[color-mix(in_srgb,var(--ink)_45%,transparent)] mt-1">Reason given: {l.reason}</p>}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">No {statusFilter === 'all' ? '' : statusFilter} listings.</p>
      )}
    </div>
  )
}

function MarketingTab() {
  return (
    <div className="space-y-14">
      <ChatInboxSection />
      <LandingPagesSection />
      <SocialPostsSection />
    </div>
  )
}

// What a concierge reply did, in words, for the team reading the thread.
function describeAction(a: { tool: string; [k: string]: unknown }) {
  switch (a.tool) {
    case 'save_contact': return a.created ? 'Created a lead' : 'Updated the lead'
    case 'request_tour': return `Requested a tour${a.project ? ` of ${a.project}` : ''}`
    case 'handoff_to_team': return `Handed off${a.reason ? `: ${a.reason}` : ''}`
    default: return a.tool
  }
}

function ChatInboxSection() {
  const [conversations, setConversations] = useState<AdminChatConversation[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [reply, setReply] = useState('')
  const [busy, setBusy] = useState(false)
  const [modeErr, setModeErr] = useState('')

  async function load() {
    const c = await fetchChatConversations()
    setConversations(c)
    setLoading(false)
  }

  async function refreshThread(id: string) {
    const { messages: m } = await fetchChatThread(id)
    setMessages(m)
  }

  // Concierge chats move on their own, so keep the inbox and open thread fresh.
  useEffect(() => {
    load()
    const t = setInterval(() => { load(); if (selectedId) refreshThread(selectedId) }, 10_000)
    return () => clearInterval(t)
  }, [selectedId])

  async function openThread(id: string) {
    setSelectedId(id)
    setModeErr('')
    await refreshThread(id)
  }

  async function submitReply() {
    if (!selectedId || !reply.trim()) return
    setBusy(true)
    const res = await replyToChat(selectedId, reply.trim())
    setBusy(false)
    if (res.ok && res.message) {
      setMessages((m) => [...m, res.message!])
      setReply('')
      load()
    }
  }

  async function changeMode(mode: 'ai' | 'human') {
    if (!selectedId) return
    setModeErr('')
    const res = await setChatMode(selectedId, mode)
    if (!res.ok) setModeErr(res.error || 'Could not change mode')
    load()
  }

  async function closeThread() {
    if (!selectedId) return
    await closeChatConversation(selectedId)
    setSelectedId(null)
    load()
  }

  const selected = conversations.find((c) => c.id === selectedId) || null
  // With the team and the last word isn't staff's — includes handoffs, where the
  // last message is the AI saying a person will reply.
  const needsReply = (c: AdminChatConversation) => c.mode === 'human' && !!c.last_sender && c.last_sender !== 'staff'
  const muted = 'text-[color-mix(in_srgb,var(--ink)_50%,transparent)]'
  const badge = 'text-[10px] tracking-[0.12em] uppercase px-1.5 py-px border'

  return (
    <section>
      <h2 className="font-display text-xl mb-1">Live chat</h2>
      <p className={`text-sm mb-4 ${muted}`}>The AI concierge answers new chats when it's configured. It hands a chat to you when the visitor asks for a person or needs something only the team can do, and replying here takes over from it.</p>
      {loading ? (
        <p className={`text-sm ${muted}`}>Loading…</p>
      ) : (
        <div className="grid md:grid-cols-[320px_1fr] gap-px bg-[color-mix(in_srgb,var(--ink)_15%,transparent)] border border-[color-mix(in_srgb,var(--ink)_15%,transparent)]">
          <div className="bg-[var(--cream)] max-h-[520px] overflow-y-auto">
            {conversations.map((c) => (
              <button
                key={c.id} onClick={() => openThread(c.id)}
                className={`w-full text-left px-4 py-3 border-b border-[color-mix(in_srgb,var(--ink)_10%,transparent)] ${selectedId === c.id ? 'bg-[var(--cream-2)]' : 'hover:bg-[color-mix(in_srgb,var(--cream-2)_60%,transparent)]'}`}
              >
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium truncate">{c.visitor_name || c.visitor_email || `Visitor ${c.session_id.slice(0, 8)}`}</span>
                  {c.mode === 'ai' && <span className={`${badge} border-[color-mix(in_srgb,var(--ink)_30%,transparent)]`}>AI</span>}
                  {needsReply(c) && <span className={`${badge} border-[var(--terra)] text-[var(--terra)]`}>Needs reply</span>}
                  {c.lead_id && <span className={`${badge} border-[color-mix(in_srgb,var(--ink)_30%,transparent)]`}>Lead</span>}
                </div>
                <div className={`text-[14px] truncate ${muted}`}>{c.last_message || '—'}</div>
              </button>
            ))}
            {!conversations.length && <p className={`px-4 py-10 text-center text-sm ${muted}`}>No open conversations.</p>}
          </div>
          <div className="bg-[var(--cream)] p-4 flex flex-col min-h-[320px]">
            {selected ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium">{selected.visitor_name || selected.visitor_email || 'Visitor'}</div>
                    <div className={`text-[13px] ${muted}`}>
                      {[selected.visitor_email, selected.visitor_phone, selected.page_path && `from ${selected.page_path}`].filter(Boolean).join(' · ') || 'No contact details yet'}
                    </div>
                    {selected.mode === 'human' && selected.handoff_reason && (
                      <div className="text-[13px] text-[var(--terra)] mt-0.5">With the team: {selected.handoff_reason}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    {selected.mode === 'ai'
                      ? <button onClick={() => changeMode('human')} className="text-[12px] tracking-[0.15em] uppercase underline">Take over</button>
                      : <button onClick={() => changeMode('ai')} className="text-[12px] tracking-[0.15em] uppercase underline">Hand back to AI</button>}
                    <button onClick={closeThread} className="text-[12px] tracking-[0.15em] uppercase text-[var(--terra)]">Close thread</button>
                  </div>
                </div>
                {modeErr && <p className="text-[13px] text-[var(--terra)] mb-2">{modeErr}</p>}
                <div className="flex-1 overflow-y-auto space-y-2 mb-3">
                  {messages.map((m) => (
                    <div key={m.id} className={`flex flex-col ${m.sender === 'visitor' ? 'items-start' : 'items-end'}`}>
                      <span className={`text-[11px] mb-0.5 ${muted}`}>
                        {m.sender === 'visitor' ? 'Visitor' : m.sender === 'ai' ? `AI concierge${m.meta?.model ? ` · ${m.meta.model}` : ''}` : m.sender === 'staff' ? (m.staff_name || 'Staff') : 'Automated'}
                      </span>
                      <div className={`max-w-[80%] px-3 py-2 text-[15px] whitespace-pre-line ${m.sender === 'visitor' ? 'bg-[var(--cream-2)]' : m.sender === 'staff' ? 'bg-[var(--ink)] text-[var(--cream)]' : 'border border-[color-mix(in_srgb,var(--ink)_25%,transparent)]'}`}>
                        {m.body}
                      </div>
                      {!!m.meta?.actions?.length && (
                        <span className="text-[11px] mt-0.5 text-[var(--terra)]">{m.meta.actions.map(describeAction).join(' · ')}</span>
                      )}
                    </div>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input value={reply} onChange={(e) => setReply(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submitReply()} placeholder={selected.mode === 'ai' ? 'Reply (takes over from the AI)…' : 'Reply…'} className={inputCls} />
                  <button onClick={submitReply} disabled={busy || !reply.trim()} className="px-4 py-2 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.15em] uppercase disabled:opacity-40 shrink-0">Send</button>
                </div>
              </>
            ) : (
              <p className={`text-sm m-auto ${muted}`}>Select a conversation.</p>
            )}
          </div>
        </div>
      )}
    </section>
  )
}

function LandingPagesSection() {
  const [pages, setPages] = useState<AdminLandingPage[]>([])
  const [loading, setLoading] = useState(true)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<LandingPageInput>({ headline: '', subheadline: '', slug: '', cta_label: 'Request a call', default_interest: 'explorer', referral_code: '', active: true })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function load() {
    const p = await fetchLandingPages()
    setPages(p)
    setLoading(false)
  }
  useEffect(() => { load() }, [])

  function edit(p: AdminLandingPage) {
    setEditingId(p.id)
    setForm({ headline: p.headline, subheadline: p.subheadline || '', slug: p.slug, active: p.active, referral_code: p.referral_code || '' })
  }

  function resetForm() {
    setEditingId(null)
    setForm({ headline: '', subheadline: '', slug: '', cta_label: 'Request a call', default_interest: 'explorer', referral_code: '', active: true })
  }

  async function submit() {
    if (!form.headline.trim()) return
    setBusy(true); setErr('')
    const res = editingId ? await updateLandingPage(editingId, form) : await createLandingPage(form)
    setBusy(false)
    if (res.ok) { resetForm(); load() } else setErr(res.error || 'Failed to save')
  }

  return (
    <section>
      <h2 className="font-display text-xl mb-4">Landing pages</h2>
      <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] overflow-x-auto mb-6">
        <table className="w-full text-[15px]">
          <thead>
            <tr className="bg-[var(--ink)] text-[var(--cream)] text-left text-[12px] tracking-[0.2em] uppercase">
              {['Headline', 'URL', 'Views', 'Status', ''].map((h) => <th key={h} className="px-4 py-3 font-normal">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {pages.map((p) => (
              <tr key={p.id} className="border-t border-[color-mix(in_srgb,var(--ink)_10%,transparent)] hover:bg-[var(--cream-2)]">
                <td className="px-4 py-3 font-medium">{p.headline}</td>
                <td className="px-4 py-3 text-[var(--terra)]"><a href={`/lp/${p.slug}`} target="_blank" rel="noreferrer">/lp/{p.slug}</a></td>
                <td className="px-4 py-3 tabular-nums">{p.view_count}</td>
                <td className="px-4 py-3">
                  <span className={`px-2 py-1 text-[12px] tracking-[0.15em] uppercase border ${p.active ? 'border-[color-mix(in_srgb,var(--sage)_60%,transparent)] text-[var(--sage)]' : 'border-[color-mix(in_srgb,var(--ink)_15%,transparent)] text-[color-mix(in_srgb,var(--ink)_40%,transparent)]'}`}>
                    {p.active ? 'active' : 'inactive'}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <button onClick={() => edit(p)} className="text-[12px] tracking-[0.15em] uppercase text-[var(--terra)]">Edit</button>
                </td>
              </tr>
            ))}
            {!loading && !pages.length && <tr><td colSpan={5} className="px-4 py-10 text-center text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">No landing pages yet.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6 max-w-2xl space-y-4">
        <h3 className="text-sm font-medium">{editingId ? 'Edit page' : 'New page'}</h3>
        <Field label="Headline"><input value={form.headline} onChange={(e) => setForm({ ...form, headline: e.target.value })} className={inputCls} /></Field>
        <Field label="Subheadline"><input value={form.subheadline || ''} onChange={(e) => setForm({ ...form, subheadline: e.target.value })} className={inputCls} /></Field>
        <Field label="Slug" hint="Leave blank to auto-generate from headline"><input value={form.slug || ''} onChange={(e) => setForm({ ...form, slug: e.target.value })} className={inputCls} placeholder="e.g. whitefield-launch" /></Field>
        <Field label="Referral code" hint="Optional — auto-attributes leads from this page"><input value={form.referral_code || ''} onChange={(e) => setForm({ ...form, referral_code: e.target.value })} className={inputCls} /></Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.active ?? true} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
          Active
        </label>
        {err && <p className="text-[var(--terra)] text-sm">{err}</p>}
        <div className="flex gap-3">
          <button onClick={submit} disabled={busy || !form.headline.trim()} className="px-5 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.15em] uppercase disabled:opacity-40">
            {editingId ? 'Save changes' : 'Create page'}
          </button>
          {editingId && <button onClick={resetForm} className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Cancel</button>}
        </div>
      </div>
    </section>
  )
}

function SocialPostsSection() {
  const [posts, setPosts] = useState<SocialPost[]>([])
  const [configured, setConfigured] = useState(false)
  const [loading, setLoading] = useState(true)
  const [platforms, setPlatforms] = useState<SocialPlatform[]>(['twitter'])
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)

  async function load() {
    const { posts: p, configured: c } = await fetchSocialPosts()
    setPosts(p); setConfigured(c); setLoading(false)
  }
  useEffect(() => { load() }, [])

  function togglePlatform(p: SocialPlatform) {
    setPlatforms((prev) => prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p])
  }

  async function submit() {
    if (!body.trim() || !platforms.length) return
    setBusy(true)
    const res = await createSocialPost({ platforms, body: body.trim() })
    setBusy(false)
    if (res.ok) { setBody(''); load() }
  }

  async function publish(id: string) {
    setBusy(true)
    await publishSocialPost(id)
    setBusy(false)
    load()
  }

  const ALL_PLATFORMS: SocialPlatform[] = ['twitter', 'linkedin', 'facebook', 'instagram']

  return (
    <section>
      <h2 className="font-display text-xl mb-4">Social posts</h2>
      <p className="text-sm text-[color-mix(in_srgb,var(--ink)_60%,transparent)] max-w-2xl mb-6">
        New listing approvals auto-draft a post here. {!configured && 'No live social provider is configured — publishing is logged, not posted. See backend/src/lib/socialPost.js to wire up a real provider.'}
      </p>

      <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6 max-w-2xl space-y-4 mb-8">
        <div className="flex gap-2 flex-wrap">
          {ALL_PLATFORMS.map((p) => (
            <button key={p} onClick={() => togglePlatform(p)} className={`px-3 py-1.5 text-[12px] tracking-[0.1em] uppercase border ${platforms.includes(p) ? 'bg-[var(--ink)] text-[var(--gold-bright)] border-[var(--ink)]' : 'border-[color-mix(in_srgb,var(--ink)_30%,transparent)]'}`}>
              {p}
            </button>
          ))}
        </div>
        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={3} className={inputCls} placeholder="Post copy…" />
        <button onClick={submit} disabled={busy || !body.trim() || !platforms.length} className="px-5 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.15em] uppercase disabled:opacity-40">
          Save draft
        </button>
      </div>

      {loading ? (
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Loading…</p>
      ) : (
        <div className="space-y-3">
          {posts.map((p) => (
            <div key={p.id} className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-4 flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  {p.source === 'auto' && <span className="px-2 py-0.5 text-[12px] tracking-[0.15em] uppercase border border-[color-mix(in_srgb,var(--gold)_60%,transparent)] text-[var(--gold-deep)]">Auto</span>}
                  <span className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">{p.platforms.join(', ')}</span>
                </div>
                <p className="text-sm">{p.body}</p>
                {p.related_project_name && <p className="text-[14px] text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mt-1">Re: {p.related_project_name}</p>}
              </div>
              <div className="shrink-0 text-right">
                <span className={`block mb-2 px-2 py-1 text-[12px] tracking-[0.15em] uppercase border ${p.status === 'posted' ? 'border-[color-mix(in_srgb,var(--sage)_60%,transparent)] text-[var(--sage)]' : 'border-[color-mix(in_srgb,var(--ink)_15%,transparent)] text-[color-mix(in_srgb,var(--ink)_40%,transparent)]'}`}>
                  {p.status}
                </span>
                {p.status === 'draft' && (
                  <button onClick={() => publish(p.id)} disabled={busy} className="text-[12px] tracking-[0.15em] uppercase text-[var(--terra)] disabled:opacity-40">Publish</button>
                )}
              </div>
            </div>
          ))}
          {!posts.length && <p className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">No posts yet.</p>}
        </div>
      )}
    </section>
  )
}

function AnalyticsTab() {
  return (
    <div className="space-y-14">
      <FunnelSection />
      <CMASection />
      <ReportBuilderSection />
    </div>
  )
}

function FunnelSection() {
  const [stages, setStages] = useState<FunnelStage[]>([])
  const [windowDays, setWindowDays] = useState(30)
  const [loading, setLoading] = useState(true)

  useEffect(() => { fetchFunnel().then((f) => { setStages(f.stages); setWindowDays(f.window_days); setLoading(false) }) }, [])

  const top = stages[0]?.count || 0

  return (
    <section>
      <h2 className="font-display text-xl mb-1">Conversion funnel</h2>
      <p className="text-[14px] text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-6">Session-level browsing behavior, last {windowDays} days.</p>
      {loading ? (
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Loading…</p>
      ) : !top ? (
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">No browsing activity in this window yet.</p>
      ) : (
        <div className="space-y-4 max-w-2xl">
          {stages.map((s, i) => {
            const pctOfTop = Math.round((s.count / top) * 100)
            const prev = stages[i - 1]
            const pctOfPrev = prev && prev.count ? Math.round((s.count / prev.count) * 100) : null
            return (
              <div key={s.key}>
                <div className="flex justify-between items-baseline gap-3 text-[14px] mb-1.5">
                  <span className="tracking-[0.06em] text-[color-mix(in_srgb,var(--ink)_75%,transparent)]">{s.label}</span>
                  <span className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)] tabular-nums whitespace-nowrap">
                    {s.count}{i > 0 && pctOfPrev != null && <span className="text-[color-mix(in_srgb,var(--ink)_35%,transparent)]"> · {pctOfPrev}% of prior stage</span>}
                  </span>
                </div>
                <div className="h-6 bg-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
                  <div
                    className="h-full bg-[var(--ink)] transition-[width] duration-300 flex items-center justify-end pr-2"
                    style={{ width: `${Math.max(pctOfTop, 3)}%` }}
                  >
                    <span className="text-[12px] text-[var(--gold-bright)] tabular-nums">{pctOfTop}%</span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

function fmtInr(n: number | string | null | undefined) {
  if (n == null) return '—'
  const v = Number(n)
  if (!Number.isFinite(v)) return '—'
  return `₹${Math.round(v).toLocaleString('en-IN')}`
}

function CMASection() {
  const [projects, setProjects] = useState<Project[]>([])
  const [selectedSlug, setSelectedSlug] = useState('')
  const [cma, setCma] = useState<CMAResult | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => { fetchProjects({ status: 'all' }).then(setProjects) }, [])

  async function loadCMA(slug: string) {
    setSelectedSlug(slug)
    setCma(null)
    if (!slug) return
    setLoading(true)
    const res = await fetchCMA(slug)
    setCma(res)
    setLoading(false)
  }

  return (
    <section>
      <h2 className="font-display text-xl mb-4">Comparative market analysis</h2>
      <select value={selectedSlug} onChange={(e) => loadCMA(e.target.value)} className={`${inputCls} max-w-md mb-6`}>
        <option value="">Select a listing…</option>
        {projects.map((p) => (
          <option key={p.id} value={p.slug}>{p.name} — {p.micro_market}</option>
        ))}
      </select>

      {loading && <p className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Analyzing…</p>}

      {cma && (
        <div className="space-y-6">
          {cma.fallback === 'city_wide' && (
            <p className="text-[14px] text-[var(--gold-deep)]">Not enough listings in the same micro-market — comparing against the wider city instead.</p>
          )}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-[color-mix(in_srgb,var(--ink)_15%,transparent)] border border-[color-mix(in_srgb,var(--ink)_15%,transparent)]">
            <StatTile value={fmtInr(cma.subject_price_per_sqft)} label="Subject ₹/sqft" />
            <StatTile value={fmtInr(cma.stats.avg_price_per_sqft)} label="Comp avg ₹/sqft" />
            <StatTile value={cma.subject_expected_yield != null ? `${cma.subject_expected_yield}%` : '—'} label="Subject yield" />
            <StatTile value={cma.stats.avg_yield != null ? `${cma.stats.avg_yield.toFixed(2)}%` : '—'} label="Comp avg yield" />
          </div>

          <div className="space-y-2">
            {cma.price_verdict && <p className="text-sm">{cma.price_verdict.summary}</p>}
            {cma.yield_verdict && <p className="text-sm">{cma.yield_verdict.summary}</p>}
            {!cma.price_verdict && !cma.yield_verdict && (
              <p className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Not enough comparable data to generate a verdict.</p>
            )}
          </div>

          <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] overflow-x-auto">
            <table className="w-full text-[15px]">
              <thead>
                <tr className="bg-[var(--ink)] text-[var(--cream)] text-left text-[12px] tracking-[0.2em] uppercase">
                  {['Comparable', 'Micro-market', 'Price range', '₹/sqft', 'Yield', 'RERA'].map((h) => <th key={h} className="px-4 py-3 font-normal">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {cma.comparables.map((c) => (
                  <tr key={c.id} className="border-t border-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
                    <td className="px-4 py-3 font-medium">{c.name}</td>
                    <td className="px-4 py-3 text-[color-mix(in_srgb,var(--ink)_60%,transparent)]">{c.micro_market}</td>
                    <td className="px-4 py-3 tabular-nums whitespace-nowrap">{fmtInr(c.price_min_inr)} – {fmtInr(c.price_max_inr)}</td>
                    <td className="px-4 py-3 tabular-nums">{fmtInr(c.price_per_sqft)}</td>
                    <td className="px-4 py-3 tabular-nums">{c.expected_yield != null ? `${c.expected_yield}%` : '—'}</td>
                    <td className="px-4 py-3">{c.rera_verified ? '✓' : '—'}</td>
                  </tr>
                ))}
                {!cma.comparables.length && <tr><td colSpan={6} className="px-4 py-10 text-center text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">No comparable listings found.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  )
}

function ReportBuilderSection() {
  const [fieldDefs, setFieldDefs] = useState<Record<ReportEntity, ReportFieldDef> | null>(null)
  const [entity, setEntity] = useState<ReportEntity>('leads')
  const [filters, setFilters] = useState<Record<string, string>>({})
  const [columns, setColumns] = useState<string[]>([])
  const [rows, setRows] = useState<Record<string, unknown>[]>([])
  const [resultColumns, setResultColumns] = useState<string[]>([])
  const [resultEntity, setResultEntity] = useState<ReportEntity>('leads')
  const [running, setRunning] = useState(false)
  const [reportName, setReportName] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState<ReportDefinition[]>([])
  const [err, setErr] = useState('')

  useEffect(() => {
    fetchReportFields().then((f) => {
      setFieldDefs(f)
      setColumns(f.leads?.columns.map((c) => c.key) || [])
    })
    fetchReportDefinitions().then(setSaved)
  }, [])

  function switchEntity(e: ReportEntity) {
    setEntity(e)
    setFilters({})
    setColumns(fieldDefs?.[e]?.columns.map((c) => c.key) || [])
  }

  function toggleColumn(key: string) {
    setColumns((prev) => prev.includes(key) ? prev.filter((c) => c !== key) : [...prev, key])
  }

  async function run() {
    if (!columns.length) { setErr('Select at least one column.'); return }
    setRunning(true); setErr('')
    const activeFilters = Object.fromEntries(Object.entries(filters).filter(([, v]) => v.trim() !== ''))
    const res = await runReport({ entity, filters: activeFilters, columns })
    setRunning(false)
    if (res.ok) { setRows(res.rows || []); setResultColumns(res.columns || []); setResultEntity(entity) }
    else setErr(res.error || 'Could not run report')
  }

  async function save() {
    if (!reportName.trim() || !columns.length) return
    setSaving(true)
    const activeFilters = Object.fromEntries(Object.entries(filters).filter(([, v]) => v.trim() !== ''))
    const res = await saveReportDefinition({ name: reportName.trim(), entity, filters: activeFilters, columns })
    setSaving(false)
    if (res.ok && res.definition) { setSaved((s) => [res.definition!, ...s]); setReportName('') }
  }

  function loadDefinition(d: ReportDefinition) {
    setEntity(d.entity)
    setFilters(d.filters || {})
    setColumns(d.columns)
  }

  async function removeDefinition(id: string) {
    await deleteReportDefinition(id)
    setSaved((s) => s.filter((d) => d.id !== id))
  }

  function exportCsv() {
    if (!rows.length) return
    const header = resultColumns.join(',')
    const body = rows.map((r) => resultColumns.map((c) => {
      const v = r[c]
      const s = v == null ? '' : String(v)
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
    }).join(',')).join('\n')
    const blob = new Blob([header + '\n' + body], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = `${entity}-report.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const def = fieldDefs?.[entity]
  const resultDef = fieldDefs?.[resultEntity]

  return (
    <section>
      <h2 className="font-display text-xl mb-4">Custom report builder</h2>

      <div className="flex gap-2 mb-6">
        {(['leads', 'deals', 'projects'] as ReportEntity[]).map((e) => (
          <button
            key={e} onClick={() => switchEntity(e)}
            className={`px-4 py-2 text-[12px] tracking-[0.15em] uppercase border capitalize ${entity === e ? 'bg-[var(--ink)] text-[var(--gold-bright)] border-[var(--ink)]' : 'border-[color-mix(in_srgb,var(--ink)_30%,transparent)]'}`}
          >
            {e}
          </button>
        ))}
      </div>

      {def && (
        <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6 mb-6 space-y-5">
          <div>
            <div className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-2">Filters (optional)</div>
            <div className="flex flex-wrap gap-2">
              {def.filters.map((f) => (
                <input
                  key={f}
                  value={filters[f] || ''}
                  onChange={(e) => setFilters({ ...filters, [f]: e.target.value })}
                  placeholder={f.replace(/_/g, ' ')}
                  type={f === 'date_from' || f === 'date_to' ? 'date' : 'text'}
                  className={`${inputCls} flex-1 min-w-[150px]`}
                />
              ))}
            </div>
          </div>

          <div>
            <div className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-2">Columns</div>
            <div className="flex flex-wrap gap-3">
              {def.columns.map((c) => (
                <label key={c.key} className="flex items-center gap-1.5 text-sm">
                  <input type="checkbox" checked={columns.includes(c.key)} onChange={() => toggleColumn(c.key)} />
                  {c.label}
                </label>
              ))}
            </div>
          </div>

          {err && <p className="text-[var(--terra)] text-sm">{err}</p>}

          <div className="flex flex-wrap items-center gap-3">
            <button onClick={run} disabled={running} className="px-5 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.15em] uppercase disabled:opacity-40">
              {running ? 'Running…' : 'Run report'}
            </button>
            <input value={reportName} onChange={(e) => setReportName(e.target.value)} placeholder="Name to save this report…" className={`${inputCls} max-w-[220px]`} />
            <button onClick={save} disabled={saving || !reportName.trim()} className="px-4 py-2.5 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] text-[12px] tracking-[0.15em] uppercase disabled:opacity-40">
              Save
            </button>
            {!!rows.length && (
              <button onClick={exportCsv} className="px-4 py-2.5 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] text-[12px] tracking-[0.15em] uppercase">
                Export CSV
              </button>
            )}
          </div>
        </div>
      )}

      {!!saved.length && (
        <div className="mb-8">
          <div className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-2">Saved reports</div>
          <ul className="space-y-1">
            {saved.map((d) => (
              <li key={d.id} className="flex items-center justify-between text-sm border-b border-[color-mix(in_srgb,var(--ink)_10%,transparent)] py-2">
                <span>{d.name} <span className="text-[color-mix(in_srgb,var(--ink)_40%,transparent)] text-[14px] capitalize">· {d.entity}</span></span>
                <span className="flex gap-3">
                  <button onClick={() => loadDefinition(d)} className="text-[12px] tracking-[0.15em] uppercase text-[var(--terra)]">Load</button>
                  <button onClick={() => removeDefinition(d.id)} className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_40%,transparent)]">Delete</button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!!resultColumns.length && (
        <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] overflow-x-auto">
          <table className="w-full text-[15px]">
            <thead>
              <tr className="bg-[var(--ink)] text-[var(--cream)] text-left text-[12px] tracking-[0.2em] uppercase">
                {resultColumns.map((c) => <th key={c} className="px-4 py-3 font-normal whitespace-nowrap">{resultDef?.columns.find((x) => x.key === c)?.label || c}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-t border-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
                  {resultColumns.map((c) => <td key={c} className="px-4 py-3 whitespace-nowrap">{String(r[c] ?? '—')}</td>)}
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={resultColumns.length} className="px-4 py-10 text-center text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">No rows matched.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function SecurityTab() {
  return (
    <div className="space-y-14">
      <ScheduledJobsSection />
      <TwoFactorSection />
      <AuditLogSection />
    </div>
  )
}

// Background jobs used to depend on cron lines nobody had set up — the
// nurture sequence had sent 0 emails and nothing showed it. This makes
// "did it actually run, and did it work" visible at a glance.
const CRON_LABEL: Record<string, string> = {
  '*/15 * * * *': 'Every 15 minutes',
  '5 * * * *': 'Hourly',
  '0 9 * * *': 'Daily, 9:00 IST',
}

function ScheduledJobsSection() {
  const [jobs, setJobs] = useState<ScheduledJob[]>([])
  const [loading, setLoading] = useState(true)
  const [running, setRunning] = useState<string | null>(null)
  const [err, setErr] = useState('')

  async function load() {
    setJobs(await fetchJobs())
    setLoading(false)
  }
  useEffect(() => { load() }, [])

  async function runNow(name: string) {
    setRunning(name); setErr('')
    const res = await runJobNow(name)
    if (!res.ok) setErr(res.error || 'The job failed — see its last run below.')
    await load()
    setRunning(null)
  }

  const fmt = (d: string) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  const tone = (s?: string) => s === 'ok' ? 'text-[var(--sage)]' : s === 'error' ? 'text-[var(--terra)]' : 'text-[color-mix(in_srgb,var(--ink)_50%,transparent)]'

  return (
    <section>
      <h2 className="font-display text-xl mb-1">Scheduled jobs</h2>
      <p className="text-[14px] text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-6">
        Background work the platform runs on its own. If a job shows an error or hasn't run when it should have, it isn't happening.
      </p>
      {err && <p className="text-[var(--terra)] text-sm mb-4">{err}</p>}
      {loading ? (
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Loading…</p>
      ) : (
        <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] divide-y divide-[color-mix(in_srgb,var(--ink)_12%,transparent)]">
          {jobs.map((j) => (
            <div key={j.name} className="p-5 grid md:grid-cols-[1fr_auto] gap-4 items-start">
              <div>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 mb-1">
                  <span className="font-display text-lg">{j.label}</span>
                  <span className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">
                    {CRON_LABEL[j.schedule] || j.schedule}{!j.enabled && ' · disabled on this server'}
                  </span>
                </div>
                <p className="text-[14px] text-[color-mix(in_srgb,var(--ink)_60%,transparent)] mb-2">{j.description}</p>
                {j.last_run ? (
                  <p className="text-[14px]">
                    <span className={`uppercase tracking-[0.1em] text-[12px] ${tone(j.last_run.status)}`}>● {j.last_run.status}</span>
                    <span className="text-[color-mix(in_srgb,var(--ink)_60%,transparent)]"> · {fmt(j.last_run.started_at)}{j.last_run.trigger === 'manual' ? ' (run manually)' : ''}</span>
                    {j.last_run.detail && <span className="text-[color-mix(in_srgb,var(--ink)_60%,transparent)]"> — {j.last_run.detail}</span>}
                  </p>
                ) : (
                  <p className="text-[14px] text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Hasn't run yet.</p>
                )}
              </div>
              <button
                onClick={() => runNow(j.name)} disabled={running !== null}
                className="min-h-11 px-5 py-2.5 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] text-[12px] tracking-[0.15em] uppercase hover:border-[var(--ink)] disabled:opacity-40 whitespace-nowrap"
              >
                {running === j.name ? 'Running…' : 'Run now'}
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

function TwoFactorSection() {
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [setup, setSetup] = useState<TwoFaSetup | null>(null)
  const [code, setCode] = useState('')
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null)
  const [disableCode, setDisableCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => { fetchTwoFaStatus().then((r) => setEnabled(r.enabled)) }, [])

  async function startSetup() {
    setBusy(true); setErr('')
    const res = await setupTwoFa()
    setBusy(false)
    if (res.ok && res.secret && res.otpauth && res.qr_data_url) {
      setSetup({ secret: res.secret, otpauth: res.otpauth, qr_data_url: res.qr_data_url })
    } else setErr(res.error || 'Could not start setup')
  }

  async function confirm() {
    setBusy(true); setErr('')
    const res = await confirmTwoFa(code)
    setBusy(false)
    if (res.ok && res.backup_codes) {
      setBackupCodes(res.backup_codes)
      setEnabled(true)
      setSetup(null)
      setCode('')
    } else setErr(res.error || 'Invalid code')
  }

  async function disable() {
    setBusy(true); setErr('')
    const res = await disableTwoFa(disableCode)
    setBusy(false)
    if (res.ok) { setEnabled(false); setDisableCode(''); setBackupCodes(null) }
    else setErr(res.error || 'Invalid code')
  }

  return (
    <section>
      <h2 className="font-display text-xl mb-1">Two-factor authentication</h2>
      <p className="text-[14px] text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-6">Protects your own sign-in with a code from an authenticator app — Google Authenticator, Authy, 1Password…</p>

      {enabled === null ? (
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Loading…</p>
      ) : backupCodes ? (
        <div className="border border-[color-mix(in_srgb,var(--sage)_50%,transparent)] p-6 max-w-md space-y-3">
          <p className="text-sm">Two-factor authentication is now enabled. Save these one-time backup codes somewhere safe — each works once if you lose access to your authenticator app.</p>
          <div className="grid grid-cols-2 gap-2 font-mono text-sm bg-[var(--cream-2)] p-4">
            {backupCodes.map((c) => <span key={c}>{c}</span>)}
          </div>
          <button onClick={() => setBackupCodes(null)} className="text-[12px] tracking-[0.15em] uppercase text-[var(--terra)]">Done</button>
        </div>
      ) : enabled ? (
        <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6 max-w-md space-y-4">
          <p className="text-sm text-[var(--sage)]">✓ Two-factor authentication is enabled on your account.</p>
          <Field label="Enter a current code to disable">
            <input value={disableCode} onChange={(e) => setDisableCode(e.target.value)} className={inputCls} placeholder="000000" />
          </Field>
          {err && <p className="text-[var(--terra)] text-sm">{err}</p>}
          <button
            onClick={disable} disabled={busy || !disableCode.trim()}
            className="px-5 py-2.5 border border-[color-mix(in_srgb,var(--terra)_50%,transparent)] text-[var(--terra)] text-[12px] tracking-[0.15em] uppercase disabled:opacity-40"
          >
            Disable 2FA
          </button>
        </div>
      ) : setup ? (
        <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6 max-w-md space-y-4">
          <p className="text-sm">Scan this QR code with your authenticator app, then enter the 6-digit code it generates.</p>
          <img src={setup.qr_data_url} alt="Two-factor authentication QR code" className="w-40 h-40 border border-[color-mix(in_srgb,var(--ink)_10%,transparent)]" />
          <p className="text-[14px] text-[color-mix(in_srgb,var(--ink)_50%,transparent)] font-mono break-all">Can't scan? Enter manually: {setup.secret}</p>
          <Field label="6-digit code">
            <input value={code} onChange={(e) => setCode(e.target.value)} className={inputCls} placeholder="000000" />
          </Field>
          {err && <p className="text-[var(--terra)] text-sm">{err}</p>}
          <div className="flex gap-3">
            <button
              onClick={confirm} disabled={busy || !code.trim()}
              className="px-5 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.15em] uppercase disabled:opacity-40"
            >
              Confirm & enable
            </button>
            <button onClick={() => { setSetup(null); setErr('') }} className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Cancel</button>
          </div>
        </div>
      ) : (
        <button onClick={startSetup} disabled={busy} className="px-5 py-2.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.15em] uppercase disabled:opacity-40">
          Enable two-factor authentication
        </button>
      )}
    </section>
  )
}

function AuditLogSection() {
  const [entries, setEntries] = useState<AuditLogEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [actorFilter, setActorFilter] = useState('')

  async function load(actor?: string) {
    setLoading(true)
    const rows = await fetchAuditLog({ actor: actor || undefined })
    setEntries(rows)
    setLoading(false)
  }
  useEffect(() => { load() }, [])

  return (
    <section>
      <h2 className="font-display text-xl mb-1">Admin action audit log</h2>
      <p className="text-[14px] text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-6">Every mutating action taken by an admin or staff member, most recent first.</p>

      <div className="flex gap-2 mb-4">
        <input
          value={actorFilter} onChange={(e) => setActorFilter(e.target.value)}
          placeholder="Filter by actor email…"
          onKeyDown={(e) => e.key === 'Enter' && load(actorFilter)}
          className={`${inputCls} max-w-xs`}
        />
        <button onClick={() => load(actorFilter)} className="px-4 py-2.5 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] text-[12px] tracking-[0.15em] uppercase">Filter</button>
      </div>

      {loading ? (
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Loading…</p>
      ) : (
        <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] overflow-x-auto">
          <table className="w-full text-[15px]">
            <thead>
              <tr className="bg-[var(--ink)] text-[var(--cream)] text-left text-[12px] tracking-[0.2em] uppercase">
                {['When', 'Actor', 'Role', 'Method', 'Path', 'Status'].map((h) => <th key={h} className="px-4 py-3 font-normal">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id} className="border-t border-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
                  <td className="px-4 py-3 text-[color-mix(in_srgb,var(--ink)_60%,transparent)] whitespace-nowrap">{new Date(e.created_at).toLocaleString('en-IN')}</td>
                  <td className="px-4 py-3 font-medium">{e.actor_name || e.actor_email}</td>
                  <td className="px-4 py-3 text-[color-mix(in_srgb,var(--ink)_50%,transparent)] capitalize">{e.actor_role}</td>
                  <td className="px-4 py-3 tabular-nums">{e.method}</td>
                  <td className="px-4 py-3 font-mono text-[14px]">{e.path}</td>
                  <td className={`px-4 py-3 tabular-nums ${e.status_code >= 400 ? 'text-[var(--terra)]' : 'text-[color-mix(in_srgb,var(--ink)_70%,transparent)]'}`}>{e.status_code}</td>
                </tr>
              ))}
              {!entries.length && <tr><td colSpan={6} className="px-4 py-10 text-center text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">No actions logged yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
