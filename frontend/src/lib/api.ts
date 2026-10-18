// Thin API client. In dev, Vite proxies /api → localhost:4000.
// In production, nginx routes /api to the Express service.

import { getReferralCode } from './referral'
import { hasAnalyticsConsent } from './consent'
import { getSessionId } from './session'

export type Rates = Record<string, number>

const FALLBACK_RATES: Rates = {
  USD: 90.2, GBP: 114.6, AED: 24.56, SGD: 66.4, CAD: 65.1, EUR: 97.8,
}

export async function fetchRates(): Promise<{ rates: Rates; source: string }> {
  try {
    const res = await fetch('/api/rates')
    if (!res.ok) throw new Error('bad status')
    const data = await res.json()
    return { rates: data.rates, source: data.source }
  } catch {
    return { rates: FALLBACK_RATES, source: 'client-fallback' }
  }
}

export interface LeadPayload {
  full_name: string
  email: string
  phone?: string
  country?: string
  interest?: string
  message?: string
  source?: string
  preferred_language?: string
}

export async function submitLead(payload: LeadPayload): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, referral_code: getReferralCode(), session_id: getSessionId() }),
    })
    const data = await res.json()
    return data
  } catch {
    return { ok: false, error: 'Network error — please try again.' }
  }
}

// ---------- v2: verticals ----------

export interface Project {
  id: string
  slug: string
  name: string
  micro_market: string
  city: string
  rera_number: string
  rera_verified: boolean
  price_min_inr: number
  price_max_inr: number
  expected_yield: number
  possession_by: string
  summary: string
  presentation: {
    accent?: string
    angle?: string
    tagline?: string
    narrative?: string
    highlights?: string[]
    cta?: { soft?: string; medium?: string; hard?: string }
  }
  configs?: string[]
  area_sqft_min?: number
  area_sqft_max?: number
  amenities?: string[]
  property_type?: string
  lat?: number
  lng?: number
  created_at?: string
  featured?: boolean
  nearby?: { transit?: NearbyItem[]; corporate?: NearbyItem[]; social?: NearbyItem[] }
  developer_name?: string
  developer_id?: string | null
  credibility?: number
  status?: 'active' | 'sold_out' | 'archived' | 'pending_review'
  hero_image_url?: string | null
  gallery_urls?: string[]
  media?: ProjectMedia[]
}

export interface NearbyItem { label: string; time: string }

export type MediaKind = 'hero' | 'gallery' | 'floor_plan' | 'walkthrough' | 'brochure'

export interface ProjectMedia {
  id: string
  kind: MediaKind
  url: string
  caption?: string | null
  sort_order?: number
}

export interface ProjectFilters {
  market?: string
  angle?: string
  config?: string
  propertyType?: string
  developer?: string
  featured?: boolean
  minPrice?: number
  maxPrice?: number
  minYield?: number
  minArea?: number
  maxArea?: number
  rera?: boolean
  sort?: 'newest' | 'price_asc' | 'price_desc' | 'yield_desc' | 'possession_asc' | 'featured' | 'name_asc' | 'name_desc'
  status?: 'active' | 'sold_out' | 'archived' | 'pending_review' | 'all'
}

export async function fetchProjects(filters: ProjectFilters = {}): Promise<Project[]> {
  try {
    const params = new URLSearchParams()
    for (const [k, v] of Object.entries(filters)) {
      if (v !== undefined && v !== '' && v !== false) params.set(k, String(v))
    }
    const qs = params.toString()
    const res = await fetch(`/api/projects${qs ? `?${qs}` : ''}`)
    const data = await res.json()
    return data.projects || []
  } catch { return [] }
}

export async function fetchSimilarProjects(slug: string): Promise<Project[]> {
  try {
    const res = await fetch(`/api/projects/${slug}/similar`)
    const data = await res.json()
    return data.projects || []
  } catch { return [] }
}

export async function fetchProject(slug: string): Promise<Project | null> {
  try {
    const res = await fetch(`/api/projects/${slug}`)
    const data = await res.json()
    if (!data.project) return null
    return { ...data.project, media: data.media || [] }
  } catch { return null }
}

export async function addProjectMedia(projectId: string, payload: { kind: MediaKind; url: string; caption?: string }): Promise<{ ok: boolean; media?: ProjectMedia; error?: string }> {
  try {
    const res = await fetch(`/api/projects/${projectId}/media`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export async function uploadProjectMedia(projectId: string, kind: MediaKind, file: File, caption?: string): Promise<{ ok: boolean; media?: ProjectMedia; error?: string }> {
  try {
    const fd = new FormData()
    fd.append('file', file)
    fd.append('kind', kind)
    if (caption) fd.append('caption', caption)
    const res = await fetch(`/api/projects/${projectId}/media/upload`, {
      method: 'POST',
      // No Content-Type header — the browser sets multipart/form-data with the right boundary itself.
      headers: { Authorization: `Bearer ${getToken()}` },
      body: fd,
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export async function deleteProjectMedia(projectId: string, mediaId: string): Promise<{ ok: boolean }> {
  try {
    const res = await fetch(`/api/projects/${projectId}/media/${mediaId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${getToken()}` },
    })
    return await res.json()
  } catch { return { ok: false } }
}

export interface ProjectInput {
  name: string
  slug?: string
  micro_market?: string
  city?: string
  developer_id?: string
  rera_number?: string
  rera_verified?: boolean
  price_min_inr?: number
  price_max_inr?: number
  expected_yield?: number
  possession_by?: string
  summary?: string
  status?: 'active' | 'sold_out' | 'archived' | 'pending_review'
  featured?: boolean
  property_type?: string
  configs?: string[]
  area_sqft_min?: number
  area_sqft_max?: number
  amenities?: string[]
  lat?: number
  lng?: number
  presentation?: Project['presentation']
  nearby?: Project['nearby']
}

export async function createProject(payload: ProjectInput): Promise<{ ok: boolean; project?: { id: string; slug: string }; error?: string }> {
  try {
    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export async function updateProject(id: string, payload: ProjectInput): Promise<{ ok: boolean; project?: { id: string; slug: string }; error?: string }> {
  try {
    const res = await fetch(`/api/projects/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export interface Developer {
  id: string
  name: string
  rera_id?: string | null
  credibility?: number | null
  owner_user_id?: string | null
  owner_email?: string | null
  owner_name?: string | null
}

export async function fetchDevelopers(): Promise<Developer[]> {
  try {
    const res = await fetch('/api/developers')
    const data = await res.json()
    return data.developers || []
  } catch { return [] }
}

export async function createDeveloper(payload: { name: string; rera_id?: string; credibility?: number; owner_email?: string; owner_name?: string }): Promise<{ ok: boolean; developer?: Developer; error?: string }> {
  try {
    const res = await fetch('/api/developers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export interface Service {
  id: string
  slug: string
  name: string
  audience: string
  summary: string
}

export async function fetchServices(audience?: string): Promise<Service[]> {
  try {
    const res = await fetch(`/api/services${audience ? `?audience=${audience}` : ''}`)
    const data = await res.json()
    return data.services || []
  } catch { return [] }
}

export async function submitServiceRequest(payload: Record<string, string>): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/services/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export async function submitLandIntake(payload: Record<string, string>): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/land/intake', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

// ---------- admin auth ----------

export function getToken(): string | null {
  return localStorage.getItem('yaxis_admin_token')
}

export async function adminLogin(email: string, password: string): Promise<{ ok: boolean; error?: string; requires2fa?: boolean; pending_token?: string }> {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    const data = await res.json()
    if (data.ok && data.token) {
      localStorage.setItem('yaxis_admin_token', data.token)
      localStorage.setItem('yaxis_admin_name', data.user.name)
    }
    return data
  } catch { return { ok: false, error: 'Network error' } }
}

export async function adminLogin2fa(pendingToken: string, code: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/auth/2fa/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pending_token: pendingToken, code }),
    })
    const data = await res.json()
    if (data.ok && data.token) {
      localStorage.setItem('yaxis_admin_token', data.token)
      localStorage.setItem('yaxis_admin_name', data.user.name)
    }
    return data
  } catch { return { ok: false, error: 'Network error' } }
}

export function adminLogout() {
  localStorage.removeItem('yaxis_admin_token')
  localStorage.removeItem('yaxis_admin_name')
}

async function authedGet(path: string) {
  const res = await fetch(path, { headers: { Authorization: `Bearer ${getToken()}` } })
  if (res.status === 401) { adminLogout(); throw new Error('unauthorized') }
  return res.json()
}

export interface Lead {
  id: string; full_name: string; email: string; phone: string | null
  country: string | null; interest: string | null; message: string | null
  status: string; client_type: string; vertical: string; created_at: string
  score: number; view_count: number; save_count: number; tour_count: number
  duplicate_count: number; assigned_to: string | null; assigned_to_name: string | null
  preferred_language: string | null
  response_due_at: string | null; first_contacted_at: string | null; acknowledged_at: string | null
  overdue: boolean
}

export async function fetchLeads(): Promise<Lead[]> {
  const d = await authedGet('/api/leads')
  return d.leads || []
}

export interface StaffMember {
  id: string; email: string; full_name: string; role: string; created_at: string
}

export async function fetchStaff(): Promise<StaffMember[]> {
  const d = await authedGet('/api/staff')
  return d.staff || []
}

export async function createStaff(payload: { email: string; full_name: string }): Promise<{ ok: boolean; staff?: StaffMember; error?: string }> {
  try {
    const res = await fetch('/api/staff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export async function assignLead(leadId: string, assigned_to: string | null): Promise<{ ok: boolean }> {
  try {
    const res = await fetch(`/api/leads/${leadId}/assign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify({ assigned_to }),
    })
    return await res.json()
  } catch { return { ok: false } }
}

export async function autoAssignLeads(): Promise<{ ok: boolean; assigned?: number; error?: string }> {
  try {
    const res = await fetch('/api/leads/auto-assign', {
      method: 'POST',
      headers: { Authorization: `Bearer ${getToken()}` },
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export interface LeadActivity {
  id: string; type: string; body: string | null; created_by: string | null; created_at: string
}

export async function fetchLeadActivities(leadId: string): Promise<LeadActivity[]> {
  const d = await authedGet(`/api/leads/${leadId}/activities`)
  return d.activities || []
}

export async function addLeadActivity(leadId: string, payload: { type: 'note' | 'call' | 'email'; body: string }): Promise<{ ok: boolean; activity?: LeadActivity; error?: string }> {
  try {
    const res = await fetch(`/api/leads/${leadId}/activities`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export interface LeadTask {
  id: string; title: string; due_date: string | null; status: 'open' | 'done'
  created_at: string; completed_at: string | null; assigned_to_name?: string | null
}

export async function fetchLeadTasks(leadId: string): Promise<LeadTask[]> {
  const d = await authedGet(`/api/leads/${leadId}/tasks`)
  return d.tasks || []
}

export async function createLeadTask(leadId: string, payload: { title: string; due_date?: string }): Promise<{ ok: boolean; task?: LeadTask; error?: string }> {
  try {
    const res = await fetch(`/api/leads/${leadId}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export async function setLeadTaskStatus(leadId: string, taskId: string, status: 'open' | 'done'): Promise<{ ok: boolean }> {
  try {
    const res = await fetch(`/api/leads/${leadId}/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify({ status }),
    })
    return await res.json()
  } catch { return { ok: false } }
}

export interface UpcomingTask extends LeadTask {
  lead_id: string; lead_name: string
}

export async function fetchUpcomingTasks(): Promise<UpcomingTask[]> {
  const d = await authedGet('/api/leads/tasks/upcoming')
  return d.tasks || []
}

export interface JvDeal {
  id: string; locality: string; extent_acres: number; developer_name: string | null
  deal_type: string; stage: string; sharing_ratio: string | null
}

export async function fetchDeals(): Promise<JvDeal[]> {
  const d = await authedGet('/api/jv/deals')
  return d.deals || []
}

export async function moveDealStage(id: string, to_stage: string): Promise<{ ok: boolean }> {
  const res = await fetch(`/api/jv/deals/${id}/stage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
    body: JSON.stringify({ to_stage }),
  })
  return res.json()
}

export async function updateLeadStatus(id: string, status: string): Promise<{ ok: boolean }> {
  const res = await fetch(`/api/leads/${id}/status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
    body: JSON.stringify({ status }),
  })
  return res.json()
}

// ---------- buyer behaviour ----------

export type EventType = 'view' | 'save' | 'unsave' | 'compare_add' | 'compare_remove' | 'contact_click' | 'filter_applied'

// Fire-and-forget behaviour tracking — never blocks or throws into the caller.
// Gated on cookie consent: nothing fires until the visitor accepts analytics.
export function trackEvent(session_id: string, event_type: EventType, project_id?: string, meta?: Record<string, unknown>) {
  if (!hasAnalyticsConsent()) return
  fetch('/api/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ session_id, event_type, project_id, meta }),
  }).catch(() => {})
}

export async function fetchSavedProjects(session_id: string): Promise<Project[]> {
  try {
    const res = await fetch(`/api/saved?session_id=${session_id}`)
    const data = await res.json()
    return data.projects || []
  } catch { return [] }
}

export async function saveProject(session_id: string, project_id: string): Promise<{ ok: boolean }> {
  const res = await fetch(`/api/saved/${project_id}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ session_id }),
  })
  return res.json()
}

export async function unsaveProject(session_id: string, project_id: string): Promise<{ ok: boolean }> {
  const res = await fetch(`/api/saved/${project_id}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ session_id }),
  })
  return res.json()
}

export interface ProjectInsight {
  id: string; slug: string; name: string; micro_market: string
  views: number; saves: number; contact_clicks: number
}

export async function fetchInsights(): Promise<{ projects: ProjectInsight[]; totals: { event_type: string; n: number }[] }> {
  const d = await authedGet('/api/insights')
  return { projects: d.projects || [], totals: d.totals || [] }
}

// ---------- tour scheduling ----------

export interface TourPayload {
  project_id: string
  tour_type: 'in_person' | 'video_chat'
  preferred_date?: string
  preferred_time?: string
  full_name: string
  email: string
  phone?: string
  role?: string
  message?: string
}

export async function submitTour(payload: TourPayload): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/tours', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, referral_code: getReferralCode() }),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error — please try again.' } }
}

// ---------- channel-partner referrals ----------

export interface Partner {
  id: string
  name: string
  code: string
  contact_email?: string | null
  contact_phone?: string | null
  active: boolean
  created_at: string
  lead_count: number
  owner_user_id?: string | null
  owner_email?: string | null
}

export async function fetchPartners(): Promise<Partner[]> {
  try {
    const res = await fetch('/api/partners', { headers: { Authorization: `Bearer ${getToken()}` } })
    const data = await res.json()
    return data.partners || []
  } catch { return [] }
}

export async function createPartner(payload: { name: string; code?: string; contact_email?: string; contact_phone?: string; owner_email?: string }): Promise<{ ok: boolean; partner?: Partner; error?: string }> {
  try {
    const res = await fetch('/api/partners', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export async function setPartnerActive(id: string, active: boolean): Promise<{ ok: boolean }> {
  try {
    const res = await fetch(`/api/partners/${id}/active`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify({ active }),
    })
    return await res.json()
  } catch { return { ok: false } }
}

// ---------- client portal auth ----------
// Separate token/localStorage key from admin so a client and an admin can be
// logged in on the same browser without clobbering each other.

export function getClientToken(): string | null {
  return localStorage.getItem('yaxis_client_token')
}

function storeClientSession(data: { token: string; user: { name: string; email: string } }) {
  localStorage.setItem('yaxis_client_token', data.token)
  localStorage.setItem('yaxis_client_name', data.user.name)
}

export async function clientLogin(email: string, password: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    const data = await res.json()
    if (data.ok) storeClientSession(data)
    return data
  } catch { return { ok: false, error: 'Network error' } }
}

export async function clientSignup(payload: { email: string; password: string; full_name: string; phone?: string; country?: string }): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const data = await res.json()
    if (data.ok) storeClientSession(data)
    return data
  } catch { return { ok: false, error: 'Network error' } }
}

// ---------- password reset (all account types) ----------

async function publicPost(path: string, body: unknown): Promise<any> {
  try {
    const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    return await res.json()
  } catch { return { ok: false, error: 'Network error — check your connection and try again.' } }
}

export function requestPasswordReset(email: string): Promise<{ ok: boolean; message?: string; error?: string }> {
  return publicPost('/api/auth/password/forgot', { email })
}

export function checkPasswordResetToken(token: string): Promise<{ ok: boolean; valid?: boolean; error?: string }> {
  return publicPost('/api/auth/password/reset/check', { token })
}

export function resetPassword(token: string, password: string): Promise<{ ok: boolean; sign_in?: string; error?: string }> {
  return publicPost('/api/auth/password/reset', { token, password })
}

export function clientLogout() {
  localStorage.removeItem('yaxis_client_token')
  localStorage.removeItem('yaxis_client_name')
}

async function portalGet(path: string) {
  const res = await fetch(path, { headers: { Authorization: `Bearer ${getClientToken()}` } })
  if (res.status === 401) { clientLogout(); throw new Error('unauthorized') }
  return res.json()
}

async function portalPost(path: string, body: unknown) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getClientToken()}` },
    body: JSON.stringify(body),
  })
  if (res.status === 401) { clientLogout(); throw new Error('unauthorized') }
  return res.json()
}

// ---------- client portal data ----------

export interface PortalUnit {
  id: string; unit_label: string; purchase_price_inr: number | null; purchase_date: string | null
  project_name: string; project_slug: string; micro_market: string | null; hero_image: string | null
  funding_account_type?: FundingAccountType | null
}

export async function fetchMyUnits(): Promise<PortalUnit[]> {
  const d = await portalGet('/api/portal/units')
  return d.units || []
}

export interface ProgressMediaItem {
  type: 'photo' | 'drone' | 'report'; url: string; geotag?: string | null; taken_at?: string | null
}
export interface ProgressEntry {
  stage: string; pct: number; note: string | null; verified_by: string | null; created_at: string
  media: ProgressMediaItem[]
}
export type DocumentStatus = 'submitted' | 'under_review' | 'approved' | 'rejected'
export interface PortalDocument {
  id: string; doc_type: string; file_url: string | null; verified: boolean; verified_at: string | null
  status: DocumentStatus; reviewer_note: string | null; uploaded_at: string; version?: number
  // Stored in private storage (opened via a short-lived link) vs a saved URL
  has_file?: boolean; file_name?: string | null; mime_type?: string | null; size_bytes?: number | null
}

export type DocumentLinkResult = { ok: boolean; url?: string | null; expires_in?: number | null; error?: string }

// Open a document in a new tab via a link fetched on click. The tab is opened
// synchronously (inside the click) so popup blockers allow it, then pointed at
// the short-lived link once it arrives.
export async function openDocument(getLink: () => Promise<DocumentLinkResult>): Promise<string | null> {
  const win = window.open('', '_blank')
  try {
    const res = await getLink()
    if (!res.ok || !res.url) { win?.close(); return res.error || 'Could not open this document.' }
    if (win) { win.opener = null; win.location.href = res.url } else window.location.href = res.url
    return null
  } catch {
    win?.close()
    return 'Could not open this document.'
  }
}

export const DOCUMENT_ACCEPT = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png'
export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024
export interface Tenancy {
  id: string; tenant_name: string; rent_inr: number | null; lease_start: string | null; lease_end: string | null; status: string
}
export interface MaintenanceRequest {
  id: string; title: string; detail: string | null; status: string; created_at: string; resolved_at: string | null
}
export interface HealthSubscription {
  id: string; status: 'active' | 'cancelled'; started_at: string; cancelled_at: string | null
}
export interface HealthVisit {
  id: string; scheduled_date: string; status: 'scheduled' | 'completed' | 'cancelled'
  findings: string | null; report_url: string | null; completed_at: string | null; created_at: string
}
export type ExitRequestType = 'resale' | 'repatriation'
export type ExitRequestStatus = 'requested' | 'in_progress' | 'completed' | 'cancelled'
export interface ExitRequest {
  id: string; request_type: ExitRequestType; status: ExitRequestStatus
  detail: string | null; target_price_inr: number | null; admin_note: string | null
  created_at: string; updated_at: string
}

export interface PortalSignatureRequest {
  id: string; document_id: string; doc_type: string
  status: 'sent' | 'signed' | 'declined' | 'voided'; provider: string; signed_at: string | null; created_at: string
}
export interface PortalContract {
  id: string; template_key: string; created_at: string
}
export interface UnitNominee {
  id: string; full_name: string; relationship: string; share_pct: string | number | null
  contact_email: string | null; contact_phone: string | null; note: string | null; created_at: string
}
export interface UnitSuccession {
  unit_id: string; will_registered: boolean; registration_note: string | null; updated_at: string | null
}
export type KycSessionStatus = 'requested' | 'scheduled' | 'completed' | 'verified' | 'rejected'
export interface KycSession {
  id: string; method: 'video' | 'biometric'; status: KycSessionStatus; preferred_note: string | null
  scheduled_at: string | null; meeting_link: string | null; verifier_name: string | null; admin_note: string | null
  created_at: string
}
export type EscrowStatus = 'held' | 'released' | 'refunded'
export interface EscrowTransaction {
  id: string; amount_inr: number | string; milestone: string; status: EscrowStatus
  provider: string; charged: boolean; held_at: string; released_at: string | null; release_note: string | null; created_at: string
}
export type UtilityType = 'electricity' | 'water' | 'rwa_maintenance'
export interface UtilityAccount {
  id: string; utility_type: UtilityType; provider_name: string | null; account_number: string | null
  autopay_enabled: boolean; created_at: string
}
export type UtilityBillStatus = 'due' | 'paid' | 'failed'
export interface UtilityBill {
  id: string; utility_account_id: string; amount_inr: number | string; due_date: string | null
  status: UtilityBillStatus; provider: string; charged: boolean; paid_at: string | null; created_at: string
}
export interface SocietyLiaison {
  unit_id: string; status: 'active' | 'cancelled'; started_at: string | null; cancelled_at: string | null
}
export type SocietyVoteInstruction = 'for' | 'against' | 'abstain'
export type SocietyVoteStatus = 'submitted' | 'voted' | 'cancelled'
export interface SocietyVote {
  id: string; agenda_title: string; agenda_detail: string | null; meeting_date: string | null
  buyer_instruction: SocietyVoteInstruction; buyer_note: string | null; status: SocietyVoteStatus
  voted_by: string | null; outcome_note: string | null; created_at: string
}
export type InsurancePolicyType = 'title' | 'property' | 'bundled'
export interface InsurancePolicy {
  id: string; policy_type: InsurancePolicyType; coverage_inr: number | string; premium_inr: number | string
  status: 'active' | 'cancelled' | 'expired'; provider: string; charged: boolean
  start_date: string; end_date: string | null; created_at: string
}
export type ReviewStatus = 'pending' | 'published' | 'rejected'
export interface BuyerReview {
  id: string; reviewer_name: string; reviewer_city: string; reviewer_country: string | null
  rating: number; review_text: string; status: ReviewStatus; admin_note: string | null; created_at: string
}
export interface PublishedReview {
  id: string; reviewer_name: string; reviewer_city: string; reviewer_country: string | null
  rating: number; review_text: string; created_at: string
  project_name: string; project_slug: string; micro_market: string | null
}
export interface RepatriationTransfer {
  id: string; amount_usd: number | string; transfer_date: string; financial_year: string
  purpose: string | null; note: string | null; created_at: string
}
export type ResaleListingStatus = 'pending' | 'published' | 'sold' | 'withdrawn' | 'rejected'
export interface ResaleListing {
  id: string; asking_price_inr: number | string; reason: string | null; available_from: string | null
  description: string; status: ResaleListingStatus; admin_note: string | null; created_at: string; updated_at: string
}

export async function fetchMyUnit(id: string): Promise<{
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
} | null> {
  try {
    const d = await portalGet(`/api/portal/units/${id}`)
    return d.ok ? d : null
  } catch { return null }
}

export async function signRequest(requestId: string): Promise<{ ok: boolean; request?: PortalSignatureRequest; esignConfigured?: boolean; error?: string }> {
  return portalPost(`/api/portal/signature-requests/${requestId}/sign`, {})
}

export async function fetchMyContract(unitId: string, contractId: string): Promise<{ id: string; template_key: string; content: string; created_at: string } | null> {
  try {
    const d = await portalGet(`/api/portal/units/${unitId}/contracts/${contractId}`)
    return d.ok ? d.contract : null
  } catch { return null }
}

// Buyer self-serve draft generation (currently just power_of_attorney — see
// SELF_SERVE_TEMPLATE_KEYS in portal.js; the sale agreement stays admin-only).
export async function generateMyContract(unitId: string, payload: {
  template_key: 'power_of_attorney'; attorney_name: string; attorney_relationship: string
  attorney_address: string; execution_country?: string; powers?: string[]
}): Promise<{ ok: boolean; contract?: PortalContract; error?: string }> {
  return portalPost(`/api/portal/units/${unitId}/contracts`, payload)
}

export async function fetchNominees(unitId: string): Promise<UnitNominee[]> {
  const d = await portalGet(`/api/portal/units/${unitId}/nominees`)
  return d.nominees || []
}

export async function addNominee(unitId: string, payload: {
  full_name: string; relationship: string; share_pct?: number; contact_email?: string; contact_phone?: string; note?: string
}): Promise<{ ok: boolean; nominee?: UnitNominee; error?: string }> {
  return portalPost(`/api/portal/units/${unitId}/nominees`, payload)
}

export async function removeNominee(unitId: string, nomineeId: string): Promise<{ ok: boolean }> {
  const res = await fetch(`/api/portal/units/${unitId}/nominees/${nomineeId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${getClientToken()}` },
  })
  return res.json()
}

export async function updateSuccession(unitId: string, payload: { will_registered: boolean; registration_note?: string }): Promise<{ ok: boolean; succession?: UnitSuccession; error?: string }> {
  const res = await fetch(`/api/portal/units/${unitId}/succession`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getClientToken()}` },
    body: JSON.stringify(payload),
  })
  return res.json()
}

// Requests a video (or biometric) KYC session in place of a physical KYC visit.
export async function requestKycSession(unitId: string, payload: { method?: 'video' | 'biometric'; preferred_note?: string }): Promise<{ ok: boolean; session?: KycSession; error?: string }> {
  return portalPost(`/api/portal/units/${unitId}/kyc-sessions`, payload)
}

// Places token money into escrow — held until an admin confirms the named milestone.
export async function placeEscrowTransaction(unitId: string, payload: { amount_inr: number; milestone: string }): Promise<{ ok: boolean; transaction?: EscrowTransaction; error?: string }> {
  return portalPost(`/api/portal/units/${unitId}/escrow`, payload)
}

// Registers (or updates) a biller for this unit — one per utility type.
export async function registerUtilityAccount(unitId: string, payload: { utility_type: UtilityType; provider_name?: string; account_number?: string; autopay_enabled?: boolean }): Promise<{ ok: boolean; account?: UtilityAccount; error?: string }> {
  return portalPost(`/api/portal/units/${unitId}/utility-accounts`, payload)
}

export async function setUtilityAutopay(unitId: string, accountId: string, autopay_enabled: boolean): Promise<{ ok: boolean; account?: UtilityAccount; error?: string }> {
  const res = await fetch(`/api/portal/units/${unitId}/utility-accounts/${accountId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getClientToken()}` },
    body: JSON.stringify({ autopay_enabled }),
  })
  return res.json()
}

export async function subscribeSocietyLiaison(unitId: string): Promise<{ ok: boolean; liaison?: SocietyLiaison }> {
  return portalPost(`/api/portal/units/${unitId}/society-liaison`, {})
}

export async function cancelSocietyLiaison(unitId: string): Promise<{ ok: boolean; liaison?: SocietyLiaison | null }> {
  const res = await fetch(`/api/portal/units/${unitId}/society-liaison`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${getClientToken()}` },
  })
  return res.json()
}

export async function submitSocietyVote(unitId: string, payload: { agenda_title: string; agenda_detail?: string; meeting_date?: string; buyer_instruction: SocietyVoteInstruction; buyer_note?: string }): Promise<{ ok: boolean; vote?: SocietyVote; error?: string }> {
  return portalPost(`/api/portal/units/${unitId}/society-votes`, payload)
}

// Binds an insurance policy at the disclosed rate-card premium — see insuranceRateBps on fetchMyUnit.
export async function bindInsurancePolicy(unitId: string, payload: { policy_type: InsurancePolicyType; coverage_inr: number }): Promise<{ ok: boolean; policy?: InsurancePolicy; error?: string }> {
  return portalPost(`/api/portal/units/${unitId}/insurance`, payload)
}

// Verified-buyer review — starts 'pending' until admin publishes it.
export async function submitReview(unitId: string, payload: { rating: number; review_text: string; reviewer_city: string; reviewer_name?: string }): Promise<{ ok: boolean; review?: BuyerReview; error?: string }> {
  return portalPost(`/api/portal/units/${unitId}/reviews`, payload)
}

export async function setFundingAccount(unitId: string, funding_account_type: FundingAccountType): Promise<{ ok: boolean; unit?: { id: string; funding_account_type: FundingAccountType }; error?: string }> {
  const res = await fetch(`/api/portal/units/${unitId}/funding-account`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getClientToken()}` },
    body: JSON.stringify({ funding_account_type }),
  })
  return res.json()
}

// Self-reported — tracks against the FEMA NRO repatriation limit (see repatriationLimitUsd on fetchMyUnit), not a bank record.
export async function logRepatriationTransfer(unitId: string, payload: { amount_usd: number; transfer_date: string; purpose?: string; note?: string }): Promise<{ ok: boolean; transfer?: RepatriationTransfer; error?: string }> {
  return portalPost(`/api/portal/units/${unitId}/repatriation-transfers`, payload)
}

export async function submitResaleListing(unitId: string, payload: { asking_price_inr: number; reason?: string; available_from?: string; description: string }): Promise<{ ok: boolean; listing?: ResaleListing; error?: string }> {
  return portalPost(`/api/portal/units/${unitId}/resale-listing`, payload)
}

export async function withdrawResaleListing(unitId: string): Promise<{ ok: boolean; listing?: { id: string; status: ResaleListingStatus } | null }> {
  const res = await fetch(`/api/portal/units/${unitId}/resale-listing`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${getClientToken()}` },
  })
  return res.json()
}

// ---------- public: home loan marketplace ----------

export interface MatchedLender {
  id: string; bank_name: string; max_ltv_pct: number | string; nre_emi_debit: boolean; nro_emi_debit: boolean; match_reasons: string[]
}

export async function matchLenders(payload: { property_value_inr: number; desired_loan_inr: number; country?: string }): Promise<MatchedLender[]> {
  try {
    const res = await fetch('/api/loan-marketplace/match', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    })
    const d = await res.json()
    return d.lenders || []
  } catch { return [] }
}

export async function submitLoanInquiry(payload: {
  full_name: string; email: string; phone?: string; country?: string
  property_value_inr: number; desired_loan_inr: number; matched_lenders?: string[]
}): Promise<{ ok: boolean; inquiry?: { id: string; created_at: string }; error?: string }> {
  try {
    const res = await fetch('/api/loan-marketplace/inquiries', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

// ---------- public: resale marketplace ----------

export interface PublicResaleListing {
  id: string; asking_price_inr: number | string; available_from: string | null; description: string; created_at: string
  project_name: string; project_slug: string; micro_market: string | null; city: string | null; hero_image: string | null; unit_label: string
}

export async function fetchResaleListings(params?: { micro_market?: string; max_price_inr?: number }): Promise<PublicResaleListing[]> {
  try {
    const qs = new URLSearchParams()
    if (params?.micro_market) qs.set('micro_market', params.micro_market)
    if (params?.max_price_inr) qs.set('max_price_inr', String(params.max_price_inr))
    const res = await fetch(`/api/resale-listings${qs.toString() ? `?${qs}` : ''}`)
    const d = await res.json()
    return d.listings || []
  } catch { return [] }
}

export async function fetchResaleListing(id: string): Promise<PublicResaleListing | null> {
  try {
    const res = await fetch(`/api/resale-listings/${id}`)
    const d = await res.json()
    return d.ok ? d.listing : null
  } catch { return null }
}

export async function submitResaleEnquiry(listingId: string, payload: { full_name: string; email: string; phone?: string; message?: string }): Promise<{ ok: boolean; enquiry?: { id: string; created_at: string }; error?: string }> {
  try {
    const res = await fetch(`/api/resale-listings/${listingId}/enquiries`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

// ---------- public: peer reviews by city ----------

export async function fetchPublishedReviews(params?: { city?: string; project_id?: string }): Promise<PublishedReview[]> {
  try {
    const qs = new URLSearchParams()
    if (params?.city) qs.set('city', params.city)
    if (params?.project_id) qs.set('project_id', params.project_id)
    const res = await fetch(`/api/reviews/published${qs.toString() ? `?${qs}` : ''}`)
    const d = await res.json()
    return d.reviews || []
  } catch { return [] }
}

export async function fetchReviewCities(): Promise<{ city: string; n: number }[]> {
  try {
    const res = await fetch('/api/reviews/published/cities')
    const d = await res.json()
    return d.cities || []
  } catch { return [] }
}

export async function subscribeHealthCheck(unitId: string): Promise<{ ok: boolean; subscription?: HealthSubscription }> {
  return portalPost(`/api/portal/units/${unitId}/health-subscription`, {})
}

export async function cancelHealthCheck(unitId: string): Promise<{ ok: boolean; subscription?: HealthSubscription }> {
  const res = await fetch(`/api/portal/units/${unitId}/health-subscription`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${getClientToken()}` },
  })
  return res.json()
}

export async function submitExitRequest(unitId: string, payload: { request_type: ExitRequestType; detail?: string; target_price_inr?: number }): Promise<{ ok: boolean; request?: ExitRequest; error?: string }> {
  return portalPost(`/api/portal/units/${unitId}/exit-requests`, payload)
}

export async function fetchMyMaintenance(unitId: string): Promise<MaintenanceRequest[]> {
  const d = await portalGet(`/api/portal/units/${unitId}/maintenance`)
  return d.requests || []
}

export async function fileMaintenanceRequest(unitId: string, title: string, detail?: string): Promise<{ ok: boolean; request?: MaintenanceRequest; error?: string }> {
  return portalPost(`/api/portal/units/${unitId}/maintenance`, { title, detail })
}

// Buyer-side submission for the KYC/PoA workflow tracker — uploaded into
// private storage, lands as 'submitted', reviewed by admin.
export async function submitPortalDocument(unitId: string, doc_type: 'kyc' | 'poa', file: File): Promise<{ ok: boolean; document?: PortalDocument; error?: string }> {
  const fd = new FormData()
  fd.append('doc_type', doc_type)
  fd.append('file', file)
  try {
    // No Content-Type header — the browser sets multipart/form-data with the boundary.
    const res = await fetch(`/api/portal/units/${unitId}/documents`, { method: 'POST', headers: { Authorization: `Bearer ${getClientToken()}` }, body: fd })
    if (res.status === 401) { clientLogout(); return { ok: false, error: 'Your session expired — please sign in again.' } }
    return await res.json()
  } catch { return { ok: false, error: 'Upload failed — check your connection and try again.' } }
}

export async function getPortalDocumentLink(id: string): Promise<DocumentLinkResult> {
  try { return await portalGet(`/api/portal/documents/${id}/link`) } catch { return { ok: false } }
}

export interface PortalTour {
  id: string; tour_type: string; preferred_date: string | null; preferred_time: string | null
  status: string; created_at: string; project_name: string | null; project_slug: string | null
}

export async function fetchMyTours(): Promise<PortalTour[]> {
  const d = await portalGet('/api/portal/tours')
  return d.tours || []
}

// ---------- admin: units, documents, tenancies ----------

export type FundingAccountType = 'NRE' | 'NRO' | 'Both'
export interface AdminUnit {
  id: string; unit_label: string; purchase_price_inr: number | null; purchase_date: string | null
  project_id: string; project_name: string
  owner_id: string | null; owner_name: string | null; owner_email: string | null
  funding_account_type?: FundingAccountType | null
}

export async function fetchUnits(): Promise<AdminUnit[]> {
  const d = await authedGet('/api/units')
  return d.units || []
}

export async function createUnit(payload: {
  project_id: string; unit_label: string; owner_email: string; owner_name: string
  purchase_price_inr?: number; purchase_date?: string; funding_account_type?: FundingAccountType
}): Promise<{ ok: boolean; unit?: AdminUnit; error?: string }> {
  try {
    const res = await fetch('/api/units', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export async function postProgressUpdate(payload: {
  unit_id: string; project_id?: string; stage: string; pct: number; note?: string; verified_by?: string
  media?: ProgressMediaItem[]
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export interface AdminDocument extends PortalDocument {
  unit_id: string; unit_label: string; project_name: string; superseded?: boolean; previous_version_id?: string | null
}

export async function fetchDocuments(): Promise<AdminDocument[]> {
  const d = await authedGet('/api/documents')
  return d.documents || []
}

// Upload a file into private storage, or (for public references only) save a link.
export async function createDocument(payload: { unit_id: string; doc_type: string; file?: File | null; file_url?: string; verified?: boolean }): Promise<{ ok: boolean; error?: string }> {
  try {
    let init: RequestInit
    if (payload.file) {
      const fd = new FormData()
      fd.append('unit_id', payload.unit_id)
      fd.append('doc_type', payload.doc_type)
      fd.append('verified', String(!!payload.verified))
      fd.append('file', payload.file)
      init = { method: 'POST', headers: { Authorization: `Bearer ${getToken()}` }, body: fd }
    } else {
      init = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
        body: JSON.stringify({ unit_id: payload.unit_id, doc_type: payload.doc_type, file_url: payload.file_url, verified: !!payload.verified }),
      }
    }
    const res = await fetch('/api/documents', init)
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export async function getDocumentLink(id: string): Promise<DocumentLinkResult> {
  try { return await authedGet(`/api/documents/${id}/link`) } catch { return { ok: false } }
}

export interface DocumentAccessEntry { accessed_at: string; role: string | null; ip: string | null; full_name: string | null; email: string | null }
export async function fetchDocumentAccessLog(id: string): Promise<DocumentAccessEntry[]> {
  try { const d = await authedGet(`/api/documents/${id}/access-log`); return d.entries || [] } catch { return [] }
}

export async function setDocumentStatus(id: string, status: DocumentStatus, reviewer_note?: string): Promise<{ ok: boolean; document?: AdminDocument; error?: string }> {
  try {
    const res = await fetch(`/api/documents/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify({ status, reviewer_note }),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export interface AdminTenancy extends Tenancy {
  unit_id: string; unit_label: string; project_name: string
}

export async function fetchTenancies(): Promise<AdminTenancy[]> {
  const d = await authedGet('/api/tenancies')
  return d.tenancies || []
}

export async function createTenancy(payload: {
  unit_id: string; tenant_name: string; rent_inr?: number; lease_start?: string; lease_end?: string; status?: string
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/tenancies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

// ---------- developer self-service portal ----------
// Separate token/localStorage key from both admin and client so all three can
// be logged in on the same browser without clobbering each other.

export function getDeveloperToken(): string | null {
  return localStorage.getItem('yaxis_developer_token')
}

function storeDeveloperSession(data: { token: string; user: { name: string; email: string } }) {
  localStorage.setItem('yaxis_developer_token', data.token)
  localStorage.setItem('yaxis_developer_name', data.user.name)
}

export async function developerLogin(email: string, password: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    const data = await res.json()
    if (data.ok) storeDeveloperSession(data)
    return data
  } catch { return { ok: false, error: 'Network error' } }
}

// Only claims an account an admin already provisioned via createDeveloper's
// owner_email — brand-new emails land as role='buyer', not developer_partner.
export async function developerSignup(payload: { email: string; password: string; full_name: string }): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const data = await res.json()
    if (data.ok) storeDeveloperSession(data)
    return data
  } catch { return { ok: false, error: 'Network error' } }
}

export function developerLogout() {
  localStorage.removeItem('yaxis_developer_token')
  localStorage.removeItem('yaxis_developer_name')
}

async function developerGet(path: string) {
  const res = await fetch(path, { headers: { Authorization: `Bearer ${getDeveloperToken()}` } })
  if (res.status === 401) { developerLogout(); throw new Error('unauthorized') }
  return res.json()
}

async function developerPost(path: string, body: unknown, method: 'POST' | 'PATCH' = 'POST') {
  const res = await fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getDeveloperToken()}` },
    body: JSON.stringify(body),
  })
  if (res.status === 401) { developerLogout(); throw new Error('unauthorized') }
  return res.json()
}

export async function fetchMyDeveloperProfile(): Promise<Developer | null> {
  try {
    const d = await developerGet('/api/developer-portal/me')
    return d.ok ? d.developer : null
  } catch { return null }
}

export interface DeveloperProject {
  id: string; slug: string; name: string; micro_market: string | null; city: string | null
  status: string; price_min_inr: number | null; price_max_inr: number | null
  expected_yield: number | null; possession_by: string | null; property_type: string | null; created_at: string
}

export async function fetchMyDeveloperProjects(): Promise<DeveloperProject[]> {
  const d = await developerGet('/api/developer-portal/projects')
  return d.projects || []
}

export interface DeveloperProjectInput {
  name: string; micro_market?: string; city?: string; price_min_inr?: number; price_max_inr?: number
  expected_yield?: number; possession_by?: string; summary?: string; property_type?: string
}

export async function submitDeveloperProject(payload: DeveloperProjectInput): Promise<{ ok: boolean; project?: { id: string; slug: string; status: string }; error?: string }> {
  return developerPost('/api/developer-portal/projects', payload)
}

export async function updateDeveloperProject(id: string, payload: DeveloperProjectInput): Promise<{ ok: boolean; project?: { id: string; slug: string; status: string }; error?: string }> {
  return developerPost(`/api/developer-portal/projects/${id}`, payload, 'PATCH')
}

export interface DeveloperLead {
  id: string; full_name: string; email: string; phone: string | null; country: string | null
  interest: string | null; status: string; created_at: string
}

export async function fetchMyDeveloperLeads(): Promise<DeveloperLead[]> {
  const d = await developerGet('/api/developer-portal/leads')
  return d.leads || []
}

// ---------- admin: pre-launch allocations ----------

export interface Allocation {
  id: string; units_allocated: number; units_claimed: number; note: string | null; created_at: string
  project_id: string; project_name: string; partner_id: string; partner_name: string
}

export async function fetchAllocations(): Promise<Allocation[]> {
  const d = await authedGet('/api/allocations')
  return d.allocations || []
}

export async function createAllocation(payload: { project_id: string; partner_id: string; units_allocated: number; note?: string }): Promise<{ ok: boolean; allocation?: Allocation; error?: string }> {
  try {
    const res = await fetch('/api/allocations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export async function updateAllocationClaimed(id: string, units_claimed: number): Promise<{ ok: boolean }> {
  try {
    const res = await fetch(`/api/allocations/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify({ units_claimed }),
    })
    return await res.json()
  } catch { return { ok: false } }
}

// ---------- admin: health-check subscriptions ----------

export interface AdminHealthSubscription {
  id: string; status: string; started_at: string
  unit_id: string; unit_label: string; project_name: string; owner_name: string | null; owner_email: string | null
}

export async function fetchHealthSubscriptions(): Promise<AdminHealthSubscription[]> {
  const d = await authedGet('/api/health-checks/subscriptions')
  return d.subscriptions || []
}

export interface AdminHealthVisit extends HealthVisit {
  unit_id: string; unit_label: string; project_name: string
}

export async function fetchHealthVisits(unitId?: string): Promise<AdminHealthVisit[]> {
  const d = await authedGet(`/api/health-checks/visits${unitId ? `?unit_id=${unitId}` : ''}`)
  return d.visits || []
}

export async function scheduleHealthVisit(payload: { unit_id: string; scheduled_date: string }): Promise<{ ok: boolean; visit?: AdminHealthVisit; error?: string }> {
  try {
    const res = await fetch('/api/health-checks/visits', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export async function updateHealthVisit(id: string, payload: { status: 'scheduled' | 'completed' | 'cancelled'; findings?: string; report_url?: string }): Promise<{ ok: boolean; visit?: AdminHealthVisit; error?: string }> {
  try {
    const res = await fetch(`/api/health-checks/visits/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

// ---------- admin: resale & repatriation requests ----------

export interface AdminExitRequest extends ExitRequest {
  unit_id: string; unit_label: string; project_name: string; owner_name: string | null; owner_email: string | null
}

export async function fetchExitRequestsAdmin(): Promise<AdminExitRequest[]> {
  const d = await authedGet('/api/exit-requests')
  return d.requests || []
}

export async function updateExitRequestStatus(id: string, status: ExitRequestStatus, admin_note?: string): Promise<{ ok: boolean; request?: AdminExitRequest; error?: string }> {
  try {
    const res = await fetch(`/api/exit-requests/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify({ status, admin_note }),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

// ---------- admin: video/biometric KYC sessions ----------

export interface AdminKycSession extends KycSession {
  unit_id: string; unit_label: string; project_name: string; owner_name: string | null; owner_email: string | null
}

export async function fetchKycSessions(unitId?: string): Promise<AdminKycSession[]> {
  const d = await authedGet(`/api/kyc-sessions${unitId ? `?unit_id=${unitId}` : ''}`)
  return d.sessions || []
}

export async function updateKycSession(id: string, payload: { status: KycSessionStatus; scheduled_at?: string; meeting_link?: string; verifier_name?: string; admin_note?: string }): Promise<{ ok: boolean; session?: AdminKycSession; error?: string }> {
  try {
    const res = await fetch(`/api/kyc-sessions/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

// ---------- admin: escrow / token money ----------

export interface AdminEscrowTransaction extends EscrowTransaction {
  unit_id: string; unit_label: string; project_name: string; owner_name: string | null; owner_email: string | null
}

export async function fetchEscrowTransactions(unitId?: string): Promise<AdminEscrowTransaction[]> {
  const d = await authedGet(`/api/escrow${unitId ? `?unit_id=${unitId}` : ''}`)
  return d.transactions || []
}

export async function updateEscrowTransaction(id: string, payload: { status: 'released' | 'refunded'; release_note?: string }): Promise<{ ok: boolean; transaction?: AdminEscrowTransaction; error?: string }> {
  try {
    const res = await fetch(`/api/escrow/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

// ---------- admin: utility & society maintenance auto-pay ----------

export interface AdminUtilityAccount extends UtilityAccount {
  unit_id: string; unit_label: string; project_name: string; owner_name: string | null; owner_email: string | null
}
export interface AdminUtilityBill extends UtilityBill {
  unit_id: string; utility_type: UtilityType; unit_label: string; project_name: string
}

export async function fetchUtilityAccounts(unitId?: string): Promise<AdminUtilityAccount[]> {
  const d = await authedGet(`/api/utility-accounts${unitId ? `?unit_id=${unitId}` : ''}`)
  return d.accounts || []
}

export async function fetchUtilityBills(unitId?: string): Promise<AdminUtilityBill[]> {
  const d = await authedGet(`/api/utility-accounts/bills${unitId ? `?unit_id=${unitId}` : ''}`)
  return d.bills || []
}

export async function postUtilityBill(payload: { unit_id: string; utility_account_id: string; amount_inr: number; due_date?: string }): Promise<{ ok: boolean; bill?: AdminUtilityBill; error?: string }> {
  try {
    const res = await fetch('/api/utility-accounts/bills', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export async function setUtilityBillStatus(id: string, status: 'paid' | 'failed'): Promise<{ ok: boolean; bill?: AdminUtilityBill; error?: string }> {
  try {
    const res = await fetch(`/api/utility-accounts/bills/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify({ status }),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

// ---------- admin: RWA/society liaison & voting proxy ----------

export interface AdminSocietyLiaisonSubscription {
  unit_id: string; status: 'active' | 'cancelled'; started_at: string
  unit_label: string; project_name: string; owner_name: string | null; owner_email: string | null
}
export interface AdminSocietyVote extends SocietyVote {
  unit_id: string; unit_label: string; project_name: string; owner_name: string | null; owner_email: string | null
}

export async function fetchSocietyLiaisonSubscriptions(): Promise<AdminSocietyLiaisonSubscription[]> {
  const d = await authedGet('/api/society-votes/liaison-subscriptions')
  return d.subscriptions || []
}

export async function fetchSocietyVotes(unitId?: string): Promise<AdminSocietyVote[]> {
  const d = await authedGet(`/api/society-votes${unitId ? `?unit_id=${unitId}` : ''}`)
  return d.votes || []
}

export async function updateSocietyVote(id: string, payload: { status: 'voted' | 'cancelled'; voted_by?: string; outcome_note?: string }): Promise<{ ok: boolean; vote?: AdminSocietyVote; error?: string }> {
  try {
    const res = await fetch(`/api/society-votes/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

// ---------- admin: bundled property/title insurance ----------

export interface AdminInsurancePolicy extends InsurancePolicy {
  unit_id: string; unit_label: string; project_name: string; owner_name: string | null; owner_email: string | null
}

export async function fetchInsurancePolicies(unitId?: string): Promise<AdminInsurancePolicy[]> {
  const d = await authedGet(`/api/insurance-policies${unitId ? `?unit_id=${unitId}` : ''}`)
  return d.policies || []
}

export async function cancelInsurancePolicy(id: string): Promise<{ ok: boolean; policy?: AdminInsurancePolicy; error?: string }> {
  try {
    const res = await fetch(`/api/insurance-policies/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify({ status: 'cancelled' }),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

// ---------- admin: peer review moderation ----------

export interface AdminReview extends BuyerReview {
  unit_id: string; project_id: string; project_name: string; unit_label: string
}

export async function fetchReviewsAdmin(params?: { status?: ReviewStatus; project_id?: string }): Promise<AdminReview[]> {
  const qs = new URLSearchParams()
  if (params?.status) qs.set('status', params.status)
  if (params?.project_id) qs.set('project_id', params.project_id)
  const d = await authedGet(`/api/reviews${qs.toString() ? `?${qs}` : ''}`)
  return d.reviews || []
}

export async function moderateReview(id: string, payload: { status: 'published' | 'rejected'; admin_note?: string }): Promise<{ ok: boolean; review?: AdminReview; error?: string }> {
  try {
    const res = await fetch(`/api/reviews/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

// ---------- admin: repatriation tracker visibility ----------

export interface AdminRepatriationTransfer extends RepatriationTransfer {
  unit_id: string; unit_label: string; project_name: string; owner_name: string | null; owner_email: string | null
}

export async function fetchRepatriationTransfersAdmin(unitId?: string): Promise<{ transfers: AdminRepatriationTransfer[]; limitUsd: number }> {
  const d = await authedGet(`/api/repatriation-transfers${unitId ? `?unit_id=${unitId}` : ''}`)
  return { transfers: d.transfers || [], limitUsd: d.limitUsd || 1000000 }
}

// ---------- admin: lender partners & loan inquiries ----------

export interface LenderPartner {
  id: string; bank_name: string; countries_served: string[]; max_ltv_pct: number | string
  nre_emi_debit: boolean; nro_emi_debit: boolean; min_loan_inr: number | string | null; max_loan_inr: number | string | null
  notes: string | null; active: boolean; created_at: string
}

export async function fetchLenderPartners(): Promise<LenderPartner[]> {
  const d = await authedGet('/api/lender-partners')
  return d.lenders || []
}

export async function createLenderPartner(payload: {
  bank_name: string; countries_served: string[]; max_ltv_pct: number
  nre_emi_debit?: boolean; nro_emi_debit?: boolean; min_loan_inr?: number; max_loan_inr?: number; notes?: string
}): Promise<{ ok: boolean; lender?: LenderPartner; error?: string }> {
  try {
    const res = await fetch('/api/lender-partners', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` }, body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export async function updateLenderPartner(id: string, payload: Partial<{ active: boolean; bank_name: string; countries_served: string[]; max_ltv_pct: number; nre_emi_debit: boolean; nro_emi_debit: boolean; min_loan_inr: number; max_loan_inr: number; notes: string }>): Promise<{ ok: boolean; lender?: LenderPartner; error?: string }> {
  try {
    const res = await fetch(`/api/lender-partners/${id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` }, body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export interface AdminLoanInquiry {
  id: string; full_name: string; email: string; phone: string | null; country: string | null
  property_value_inr: number | string; desired_loan_inr: number | string; matched_lenders: string[]
  status: 'new' | 'contacted' | 'closed'; created_at: string
}

export async function fetchLoanInquiries(): Promise<AdminLoanInquiry[]> {
  const d = await authedGet('/api/loan-marketplace/inquiries')
  return d.inquiries || []
}

export async function updateLoanInquiryStatus(id: string, status: 'new' | 'contacted' | 'closed'): Promise<{ ok: boolean; inquiry?: AdminLoanInquiry; error?: string }> {
  try {
    const res = await fetch(`/api/loan-marketplace/inquiries/${id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` }, body: JSON.stringify({ status }),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

// ---------- admin: resale marketplace moderation ----------

export interface AdminResaleListing extends ResaleListing {
  unit_id: string; unit_label: string; project_name: string; owner_name: string | null; owner_email: string | null
}

export async function fetchResaleListingsAdmin(status?: ResaleListingStatus): Promise<AdminResaleListing[]> {
  const d = await authedGet(`/api/resale-listings/admin/all${status ? `?status=${status}` : ''}`)
  return d.listings || []
}

export async function moderateResaleListing(id: string, payload: { status: 'published' | 'sold' | 'withdrawn' | 'rejected'; admin_note?: string }): Promise<{ ok: boolean; listing?: AdminResaleListing; error?: string }> {
  try {
    const res = await fetch(`/api/resale-listings/admin/${id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` }, body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

// ---------- independent second-opinion verification ----------

export type VerificationStatus = 'requested' | 'assigned' | 'in_progress' | 'completed' | 'cancelled'
export interface VerificationRequest {
  id: string; project_id: string; full_name: string; email: string; phone: string | null
  what_to_verify: string[]; message: string | null; status: VerificationStatus
  verifier_name: string | null; report_url: string | null; findings: string | null; admin_note: string | null
  created_at: string; updated_at: string; project_name?: string; project_slug?: string
}

export async function submitVerificationRequest(payload: {
  project_id: string; full_name: string; email: string; phone?: string; what_to_verify: string[]; message?: string
}): Promise<{ ok: boolean; request?: { id: string; created_at: string }; error?: string }> {
  try {
    const res = await fetch('/api/verification-requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export async function fetchVerificationRequests(): Promise<VerificationRequest[]> {
  const d = await authedGet('/api/verification-requests')
  return d.requests || []
}

export async function updateVerificationRequest(id: string, payload: { status?: VerificationStatus; verifier_name?: string; report_url?: string; findings?: string; admin_note?: string }): Promise<{ ok: boolean; request?: VerificationRequest; error?: string }> {
  try {
    const res = await fetch(`/api/verification-requests/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

// ---------- goal-matched shortlist advisor ----------

export type AdvisorGoal = 'investment' | 'luxury' | 'plotted'
export type AdvisorTimeline = 'ready' | 'new_launch' | 'under_construction' | 'any'

export interface ShortlistedProject extends Project {
  match_reasons: string[]
}

export async function fetchShortlist(payload: {
  goal: AdvisorGoal; budget_min_cr?: number; budget_max_cr?: number; timeline?: AdvisorTimeline
}): Promise<{ ok: boolean; projects: ShortlistedProject[]; error?: string }> {
  try {
    const res = await fetch('/api/advisor/shortlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const data = await res.json()
    return { ok: !!data.ok, projects: data.projects || [], error: data.error }
  } catch { return { ok: false, projects: [], error: 'Network error' } }
}

// ---------- sale-agreement risk flags ----------

export type RiskSeverity = 'high' | 'medium' | 'low'
export interface RiskFlag {
  id: string; label: string; severity: RiskSeverity; explanation: string; advice: string
}
export interface AgreementReview {
  id: string; flags: RiskFlag[]; flag_count: number; created_at: string
}

export async function submitAgreementReview(unitId: string, text: string): Promise<{ ok: boolean; review?: AgreementReview; error?: string }> {
  return portalPost(`/api/portal/units/${unitId}/agreement-review`, { text })
}

// ---------- partner self-service portal ----------
// Separate token/localStorage key from admin/client/developer so all four can
// be logged in on the same browser without clobbering each other.

export function getPartnerToken(): string | null {
  return localStorage.getItem('yaxis_partner_token')
}

function storePartnerSession(data: { token: string; user: { name: string; email: string } }) {
  localStorage.setItem('yaxis_partner_token', data.token)
  localStorage.setItem('yaxis_partner_name', data.user.name)
}

export async function partnerLogin(email: string, password: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    const data = await res.json()
    if (data.ok) storePartnerSession(data)
    return data
  } catch { return { ok: false, error: 'Network error' } }
}

// Only claims an account an admin already provisioned via createPartner's
// owner_email — brand-new emails land as role='buyer', not channel_partner.
export async function partnerSignup(payload: { email: string; password: string; full_name: string }): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const data = await res.json()
    if (data.ok) storePartnerSession(data)
    return data
  } catch { return { ok: false, error: 'Network error' } }
}

export function partnerLogout() {
  localStorage.removeItem('yaxis_partner_token')
  localStorage.removeItem('yaxis_partner_name')
}

async function partnerGet(path: string) {
  const res = await fetch(path, { headers: { Authorization: `Bearer ${getPartnerToken()}` } })
  if (res.status === 401) { partnerLogout(); throw new Error('unauthorized') }
  return res.json()
}

export async function fetchMyPartnerProfile(): Promise<Partner | null> {
  try {
    const d = await partnerGet('/api/partner-portal/me')
    return d.ok ? d.partner : null
  } catch { return null }
}

export interface PartnerLead {
  id: string; full_name: string; email: string; interest: string | null; status: string; created_at: string
}

export async function fetchMyPartnerLeads(): Promise<PartnerLead[]> {
  const d = await partnerGet('/api/partner-portal/leads')
  return d.leads || []
}

export interface PartnerAllocation {
  id: string; units_allocated: number; units_claimed: number; note: string | null; created_at: string
  project_name: string; project_slug: string
}

export async function fetchMyPartnerAllocations(): Promise<PartnerAllocation[]> {
  const d = await partnerGet('/api/partner-portal/allocations')
  return d.allocations || []
}

// ---------- Concierge membership (billing scaffold — see backend/src/lib/billing.js) ----------

export interface Subscription {
  id: string; tier: string; status: 'active' | 'cancelled'; amount_inr: number; provider: string
  started_at: string; renews_at: string | null; cancelled_at: string | null
}

export async function fetchMySubscription(): Promise<Subscription | null> {
  try {
    const d = await portalGet('/api/portal/subscription')
    return d.ok ? d.subscription : null
  } catch { return null }
}

export async function subscribeConcierge(): Promise<{ ok: boolean; subscription?: Subscription; charged?: boolean }> {
  return portalPost('/api/portal/subscription', {})
}

export async function cancelConcierge(): Promise<{ ok: boolean; subscription?: Subscription }> {
  const res = await fetch('/api/portal/subscription', {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${getClientToken()}` },
  })
  return res.json()
}

export interface AdminSubscription extends Subscription {
  user_name: string; user_email: string
}

export async function fetchSubscriptionsAdmin(): Promise<AdminSubscription[]> {
  const d = await authedGet('/api/subscriptions')
  return d.subscriptions || []
}

// ---------- document versioning + e-signature (admin) ----------

export interface DocumentVersion {
  id: string; doc_type: string; file_url: string; version: number; previous_version_id: string | null; uploaded_at: string
}

export async function fetchDocumentVersions(docId: string): Promise<DocumentVersion[]> {
  const d = await authedGet(`/api/documents/${docId}/versions`)
  return d.versions || []
}

export interface AdminSignatureRequest {
  id: string; signer_name: string; signer_email: string
  status: 'sent' | 'signed' | 'declined' | 'voided'; provider: string; signed_at: string | null; created_at: string
}

export async function requestSignature(docId: string, payload: { signer_name: string; signer_email: string }): Promise<{ ok: boolean; request?: AdminSignatureRequest; error?: string }> {
  try {
    const res = await fetch(`/api/documents/${docId}/signature-request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export async function fetchSignatureRequests(docId: string): Promise<AdminSignatureRequest[]> {
  const d = await authedGet(`/api/documents/${docId}/signature-requests`)
  return d.requests || []
}

// ---------- contract generation (admin) ----------

export type ContractTemplateKey = 'sale_agreement'
export interface AdminContract {
  id: string; template_key: string; created_at: string
}

export async function generateUnitContract(unitId: string, template_key: ContractTemplateKey): Promise<{ ok: boolean; contract?: AdminContract; error?: string }> {
  try {
    const res = await fetch(`/api/units/${unitId}/contracts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify({ template_key }),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export async function fetchUnitContracts(unitId: string): Promise<AdminContract[]> {
  const d = await authedGet(`/api/units/${unitId}/contracts`)
  return d.contracts || []
}

export async function fetchUnitContract(unitId: string, contractId: string): Promise<{ id: string; template_key: string; content: string; created_at: string } | null> {
  const d = await authedGet(`/api/units/${unitId}/contracts/${contractId}`)
  return d.ok ? d.contract : null
}

// ---------- offers / negotiation tracking (admin) ----------

export type OfferParty = 'buyer' | 'seller'
export type OfferStatus = 'proposed' | 'countered' | 'accepted' | 'rejected' | 'withdrawn'
export interface Offer {
  id: string; round: number; party: OfferParty; price_inr: number; status: OfferStatus
  note: string | null; created_by: string | null; created_at: string; project_name?: string | null
}

export async function fetchLeadOffers(leadId: string): Promise<Offer[]> {
  const d = await authedGet(`/api/leads/${leadId}/offers`)
  return d.offers || []
}

export async function createOffer(leadId: string, payload: { project_id?: string; party: OfferParty; price_inr: number; note?: string }): Promise<{ ok: boolean; offer?: Offer; error?: string }> {
  try {
    const res = await fetch(`/api/leads/${leadId}/offers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export async function setOfferStatus(leadId: string, offerId: string, status: 'accepted' | 'rejected' | 'withdrawn'): Promise<{ ok: boolean; offer?: Offer; error?: string }> {
  try {
    const res = await fetch(`/api/leads/${leadId}/offers/${offerId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify({ status }),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

// ---------- commissions ----------

export type CommissionStatus = 'pending' | 'approved' | 'paid'
export interface AdminCommission {
  id: string; sale_price_inr: number; commission_rate_pct: number; commission_amount_inr: number
  status: CommissionStatus; note: string | null; created_at: string; paid_at: string | null
  partner_id: string; partner_name: string; unit_id: string; unit_label: string; project_name: string
}

export async function fetchCommissions(): Promise<AdminCommission[]> {
  const d = await authedGet('/api/commissions')
  return d.commissions || []
}

export async function createCommission(payload: { partner_id: string; unit_id: string; sale_price_inr: number; commission_rate_pct: number; note?: string }): Promise<{ ok: boolean; commission?: AdminCommission; error?: string }> {
  try {
    const res = await fetch('/api/commissions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export async function setCommissionStatus(id: string, status: CommissionStatus): Promise<{ ok: boolean }> {
  try {
    const res = await fetch(`/api/commissions/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify({ status }),
    })
    return await res.json()
  } catch { return { ok: false } }
}

export interface PartnerCommission {
  id: string; sale_price_inr: number; commission_rate_pct: number; commission_amount_inr: number
  status: CommissionStatus; created_at: string; paid_at: string | null; unit_label: string; project_name: string
}

export async function fetchMyPartnerCommissions(): Promise<PartnerCommission[]> {
  const d = await partnerGet('/api/partner-portal/commissions')
  return d.commissions || []
}

// ---------- live chat ----------

export type ChatSender = 'visitor' | 'staff' | 'bot' | 'ai'
export type ChatMode = 'ai' | 'human'
export interface ChatMessage {
  id: string; sender: ChatSender; body: string; staff_name: string | null; created_at: string
  meta?: { model?: string; actions?: { tool: string; [k: string]: unknown }[]; error?: string } | null
}

export async function fetchChatConfig(): Promise<{ ai: boolean }> {
  try {
    const res = await fetch('/api/chat/config')
    const d = await res.json()
    return { ai: !!d.ai }
  } catch { return { ai: false } }
}

export async function sendChatMessage(payload: { session_id: string; body: string; visitor_name?: string; visitor_email?: string; page?: string }): Promise<{ ok: boolean; conversation_id?: string; message?: ChatMessage; replies?: ChatMessage[]; mode?: ChatMode; error?: string }> {
  try {
    const res = await fetch('/api/chat/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export async function fetchMyChatThread(sessionId: string): Promise<{ conversation: { id: string; status: string; mode: ChatMode } | null; messages: ChatMessage[] }> {
  try {
    const res = await fetch(`/api/chat/conversations/session/${sessionId}`)
    const d = await res.json()
    return { conversation: d.conversation || null, messages: d.messages || [] }
  } catch { return { conversation: null, messages: [] } }
}

export interface AdminChatConversation {
  id: string; session_id: string; visitor_name: string | null; visitor_email: string | null; visitor_phone: string | null
  status: 'open' | 'closed'; created_at: string; last_message: string | null; last_activity: string | null
  last_sender?: ChatSender | null
  mode: ChatMode; lead_id: string | null; page_path: string | null; handoff_reason: string | null; handoff_at: string | null
}

export async function fetchChatConversations(): Promise<AdminChatConversation[]> {
  const d = await authedGet('/api/chat/conversations')
  return d.conversations || []
}

export async function fetchChatThread(id: string): Promise<{ conversation: AdminChatConversation | null; messages: ChatMessage[] }> {
  const d = await authedGet(`/api/chat/conversations/${id}`)
  return { conversation: d.ok ? d.conversation : null, messages: d.messages || [] }
}

export async function replyToChat(id: string, body: string): Promise<{ ok: boolean; message?: ChatMessage }> {
  try {
    const res = await fetch(`/api/chat/conversations/${id}/reply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify({ body }),
    })
    return await res.json()
  } catch { return { ok: false } }
}

export async function closeChatConversation(id: string): Promise<{ ok: boolean }> {
  try {
    const res = await fetch(`/api/chat/conversations/${id}/close`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${getToken()}` },
    })
    return await res.json()
  } catch { return { ok: false } }
}

export async function setChatMode(id: string, mode: ChatMode): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`/api/chat/conversations/${id}/mode`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify({ mode }),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

// ---------- landing page builder ----------

export interface AdminLandingPage {
  id: string; slug: string; headline: string; subheadline: string | null
  active: boolean; view_count: number; referral_code: string | null; created_at: string
}

export async function fetchLandingPages(): Promise<AdminLandingPage[]> {
  const d = await authedGet('/api/landing-pages')
  return d.pages || []
}

export interface LandingPageInput {
  slug?: string; headline: string; subheadline?: string; hero_image_url?: string; body?: string
  cta_label?: string; default_interest?: string; referral_code?: string; active?: boolean
}

export async function createLandingPage(payload: LandingPageInput): Promise<{ ok: boolean; page?: AdminLandingPage; error?: string }> {
  try {
    const res = await fetch('/api/landing-pages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export async function updateLandingPage(id: string, payload: LandingPageInput): Promise<{ ok: boolean; page?: AdminLandingPage; error?: string }> {
  try {
    const res = await fetch(`/api/landing-pages/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export interface PublicLandingPage {
  id: string; slug: string; headline: string; subheadline: string | null; hero_image_url: string | null
  body: string | null; cta_label: string; default_interest: string; referral_code: string | null
}

export async function fetchLandingPage(slug: string): Promise<PublicLandingPage | null> {
  try {
    const res = await fetch(`/api/landing-pages/${slug}`)
    const d = await res.json()
    return d.ok ? d.page : null
  } catch { return null }
}

// ---------- social posts ----------

export type SocialPlatform = 'twitter' | 'linkedin' | 'facebook' | 'instagram'
export interface SocialPost {
  id: string; platforms: SocialPlatform[]; body: string; status: 'draft' | 'posted'
  source: string; posted_at: string | null; created_by: string | null; created_at: string; related_project_name?: string | null
}

export async function fetchSocialPosts(): Promise<{ posts: SocialPost[]; configured: boolean }> {
  const d = await authedGet('/api/social-posts')
  return { posts: d.posts || [], configured: !!d.configured }
}

export async function createSocialPost(payload: { platforms: SocialPlatform[]; body: string }): Promise<{ ok: boolean; post?: SocialPost; error?: string }> {
  try {
    const res = await fetch('/api/social-posts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export async function publishSocialPost(id: string): Promise<{ ok: boolean; post?: SocialPost; error?: string }> {
  try {
    const res = await fetch(`/api/social-posts/${id}/publish`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${getToken()}` },
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

// ---------- analytics: conversion funnel ----------

export interface FunnelStage { key: string; label: string; count: number }

export async function fetchFunnel(): Promise<{ window_days: number; stages: FunnelStage[] }> {
  const d = await authedGet('/api/insights/funnel')
  return { window_days: d.window_days || 30, stages: d.stages || [] }
}

// ---------- analytics: comparative market analysis ----------

export interface CMAComparable {
  id: string; slug: string; name: string; micro_market: string | null
  price_min_inr: number | null; price_max_inr: number | null
  expected_yield: number | null; rera_verified: boolean; price_per_sqft: number | null
}

export interface CMAResult {
  ok: boolean
  subject: { id: string; slug: string; name: string; micro_market: string | null; property_type: string | null }
  fallback: string | null
  subject_price_per_sqft: number | null
  subject_expected_yield: number | null
  comparables: CMAComparable[]
  stats: { comp_count: number; avg_price_per_sqft: number | null; min_price_per_sqft: number | null; max_price_per_sqft: number | null; avg_yield: number | null }
  price_verdict: { diff_pct: number; summary: string } | null
  yield_verdict: { diff_pts: number; summary: string } | null
}

export async function fetchCMA(slug: string): Promise<CMAResult | null> {
  const d = await authedGet(`/api/projects/${slug}/cma`)
  return d.ok ? d : null
}

// ---------- analytics: custom report builder ----------

export type ReportEntity = 'leads' | 'deals' | 'projects'
export interface ReportFieldDef { columns: { key: string; label: string }[]; filters: string[] }

export async function fetchReportFields(): Promise<Record<ReportEntity, ReportFieldDef>> {
  const d = await authedGet('/api/reports/fields')
  return d.fields || {}
}

export async function runReport(payload: { entity: ReportEntity; filters: Record<string, string>; columns: string[] }): Promise<{ ok: boolean; columns?: string[]; rows?: Record<string, unknown>[]; error?: string }> {
  try {
    const res = await fetch('/api/reports/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export interface ReportDefinition {
  id: string; name: string; entity: ReportEntity; filters: Record<string, string>; columns: string[]
  created_by: string | null; created_at: string
}

export async function fetchReportDefinitions(): Promise<ReportDefinition[]> {
  const d = await authedGet('/api/reports/definitions')
  return d.definitions || []
}

export async function saveReportDefinition(payload: { name: string; entity: ReportEntity; filters: Record<string, string>; columns: string[] }): Promise<{ ok: boolean; definition?: ReportDefinition; error?: string }> {
  try {
    const res = await fetch('/api/reports/definitions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export async function deleteReportDefinition(id: string): Promise<{ ok: boolean }> {
  try {
    const res = await fetch(`/api/reports/definitions/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${getToken()}` },
    })
    return await res.json()
  } catch { return { ok: false } }
}

// ---------- two-factor authentication ----------

export async function fetchTwoFaStatus(): Promise<{ enabled: boolean }> {
  const d = await authedGet('/api/auth/2fa/status')
  return { enabled: !!d.enabled }
}

export interface TwoFaSetup { secret: string; otpauth: string; qr_data_url: string }

export async function setupTwoFa(): Promise<{ ok: boolean; secret?: string; otpauth?: string; qr_data_url?: string; error?: string }> {
  try {
    const res = await fetch('/api/auth/2fa/setup', { method: 'POST', headers: { Authorization: `Bearer ${getToken()}` } })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export async function confirmTwoFa(code: string): Promise<{ ok: boolean; backup_codes?: string[]; error?: string }> {
  try {
    const res = await fetch('/api/auth/2fa/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify({ code }),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

export async function disableTwoFa(code: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/auth/2fa/disable', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify({ code }),
    })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}

// ---------- SSO ----------

export async function fetchSsoProviders(): Promise<string[]> {
  try {
    const res = await fetch('/api/auth/sso/providers')
    const d = await res.json()
    return d.providers || []
  } catch { return [] }
}

// ---------- admin action audit log ----------

export interface AuditLogEntry {
  id: string; actor_email: string; actor_name: string | null; actor_role: string
  method: string; path: string; status_code: number; meta: Record<string, unknown>; created_at: string
}

export async function fetchAuditLog(filters: { actor?: string; method?: string; path?: string } = {}): Promise<AuditLogEntry[]> {
  const params = new URLSearchParams()
  for (const [k, v] of Object.entries(filters)) if (v) params.set(k, v)
  const qs = params.toString()
  const d = await authedGet(`/api/audit-log${qs ? `?${qs}` : ''}`)
  return d.entries || []
}

// ---------- Scheduled jobs (admin) ----------
export interface JobRun {
  job: string; trigger: 'schedule' | 'manual'; status: 'running' | 'ok' | 'error' | 'skipped'
  detail: string | null; started_at: string; finished_at: string | null
}
export interface ScheduledJob {
  name: string; label: string; description: string; schedule: string; timezone: string
  enabled: boolean; last_run: JobRun | null
}

export async function fetchJobs(): Promise<ScheduledJob[]> {
  const d = await authedGet('/api/jobs')
  return d.jobs || []
}

export async function runJobNow(name: string): Promise<{ ok: boolean; run?: JobRun; error?: string }> {
  try {
    const res = await fetch(`/api/jobs/${name}/run`, { method: 'POST', headers: { Authorization: `Bearer ${getToken()}` } })
    return await res.json()
  } catch { return { ok: false, error: 'Network error' } }
}
