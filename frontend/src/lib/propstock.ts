// Propstock API client. Money arrives from the API as strings of paise (minor units) so no
// precision is lost; format it with inr(). Investors and ops use separate stored sessions,
// matching the client/admin split in api.ts.

const INVESTOR_KEY = 'yaxis_investor_token'
const ADMIN_KEY = 'yaxis_admin_token'

export type Who = 'investor' | 'ops'

function tokenFor(who: Who): string | null {
  try { return localStorage.getItem(who === 'investor' ? INVESTOR_KEY : ADMIN_KEY) } catch { return null }
}

export function hasSession(who: Who) {
  return Boolean(tokenFor(who))
}

export function signOut(who: Who) {
  try { localStorage.removeItem(who === 'investor' ? INVESTOR_KEY : ADMIN_KEY) } catch { /* storage blocked */ }
}

export interface ApiResult<T> { ok: boolean; error?: string; code?: string; details?: unknown; data?: T }

export async function call<T = Record<string, unknown>>(
  path: string,
  opts: { method?: string; body?: unknown; who?: Who; idempotencyKey?: string } = {},
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  const token = opts.who ? tokenFor(opts.who) : null
  if (token) headers.Authorization = `Bearer ${token}`
  if (opts.idempotencyKey) headers['Idempotency-Key'] = opts.idempotencyKey
  try {
    const res = await fetch(`/api/propstock${path}`, {
      method: opts.method || (opts.body ? 'POST' : 'GET'), headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    })
    const json = await res.json().catch(() => ({ ok: false, error: `Server returned ${res.status}` }))
    if (res.status === 401 && opts.who) signOut(opts.who)
    if (!json.ok) return { ok: false, error: json.error || 'Request failed', code: json.code, details: json.details }
    return { ok: true, data: json as T }
  } catch {
    return { ok: false, error: 'Could not reach the server. Check that the API is running.' }
  }
}

export async function login(who: Who, email: string, password: string): Promise<ApiResult<null>> {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
    })
    const json = await res.json()
    if (!json.ok) return { ok: false, error: json.error || 'Sign-in failed' }
    if (json.requires2fa) return { ok: false, error: 'This account uses two-factor sign-in. Use the admin console to sign in.' }
    const role = json.user?.role
    if (who === 'investor' && role !== 'investor') return { ok: false, error: 'This is not an investor account.' }
    if (who === 'ops' && !['admin', 'staff'].includes(role)) return { ok: false, error: 'This account has no ops access.' }
    localStorage.setItem(who === 'investor' ? INVESTOR_KEY : ADMIN_KEY, json.token)
    return { ok: true }
  } catch {
    return { ok: false, error: 'Could not reach the server.' }
  }
}

export function storeInvestorToken(token: string) {
  try { localStorage.setItem(INVESTOR_KEY, token) } catch { /* storage blocked */ }
}

export const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`)

// ---------------------------------------------------------------- formatting

const inrFmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })
const inrFmt2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Formats a paise string as rupees, e.g. "250000000" → "₹25,00,000". */
export function inr(paise: string | number | bigint | null | undefined, exact = false) {
  if (paise === null || paise === undefined || paise === '') return '—'
  const p = BigInt(paise as string)
  const neg = p < 0n
  const abs = neg ? -p : p
  const rupees = Number(abs / 100n) + Number(abs % 100n) / 100
  return `${neg ? '−' : ''}₹${(exact ? inrFmt2 : inrFmt).format(rupees)}`
}

const usdFmt = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Formats cents as dollars, e.g. "104000" → "$1,040.00". */
export function usd(cents: string | number | bigint | null | undefined) {
  if (cents === null || cents === undefined || cents === '') return '—'
  const c = BigInt(cents as string)
  const neg = c < 0n
  const abs = neg ? -c : c
  return `${neg ? '−' : ''}$${usdFmt.format(Number(abs / 100n) + Number(abs % 100n) / 100)}`
}

/** Formats minor units in the given currency (INR paise or USD cents). */
export const money = (minor: string | number | bigint | null | undefined, ccy = 'INR', exact = false) =>
  ccy === 'USD' ? usd(minor) : inr(minor, exact)

export const toPaise = (rupees: string) => {
  const [w, f = ''] = rupees.replace(/[,\s₹]/g, '').split('.')
  if (!/^\d+$/.test(w || '') || !/^\d{0,2}$/.test(f)) return null
  return (BigInt(w) * 100n + BigInt((f + '00').slice(0, 2))).toString()
}

/** Parses a decimal amount (rupees or dollars) into minor units; null if malformed. */
export const toMinor = (amount: string) => toPaise(amount.replace(/\$/g, ''))

export const units = (n: string | number | null | undefined) => (n === null || n === undefined ? '—' : inrFmt.format(Number(n)))

export const shortAddr = (a?: string | null) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : '—')

export const dateTime = (s?: string | null) =>
  s ? new Date(s).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'

export const date = (s?: string | null) =>
  s ? new Date(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'

export async function sha256File(file: File): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export const DOC_LABELS: Record<string, string> = {
  pan: 'PAN card',
  aadhaar_offline_xml_or_digilocker: 'Aadhaar offline XML or DigiLocker',
  address_proof: 'Address proof',
  bank_proof: 'Bank statement or cancelled cheque',
  passport: 'Passport',
  overseas_address_proof: 'Overseas address proof',
  visa_or_residence_permit: 'Visa or residence permit',
  nre_nro_bank_proof: 'NRE / NRO account proof',
  oci_card: 'OCI card',
  tax_residency_certificate: 'Tax residency certificate',
  accreditation_certificate: 'Accredited investor certificate',
}

// ---------------------------------------------------------------- types

export interface Offering {
  id: string; class_id: string; status: string; symbol: string; class_name: string; asset_name: string; city: string | null
  asset_stage: string; spv_name: string; units_offered: string; unit_price_minor: string; min_units: string
  max_units_per_investor: string; allocation_rule: string; units_requested: string; subscribers: string
  lockup_days: number; token_address: string; document_hash: string; total_units: string
  expected_yield: string | null; hero_image: string | null; micro_market: string | null; closes_at: string | null
  ccy: string; trading_mode: 'bulletin' | 'auction'
}

export interface Lot { id: string; qty: string; original_qty: string; cost_minor: string; funding_source: string; acquired_at: string; lockup_until: string | null; source_type: string }

export interface Holding {
  class_id: string; symbol: string; name: string; asset_name: string; city: string | null; token_address: string
  unit_price_minor: string; balance: string; unlocked: string; value_minor: string; trading_frozen: boolean; lots: Lot[]
  ccy: string; trading_mode: 'bulletin' | 'auction'; nav_minor: string | null
}

export interface Me {
  investor: { id: string; full_name: string; email: string; residency: string; fema_status: string; category: string; kyc_status: string; kyc_expires_at: string | null }
  wallet: { address: string; onchain_registered: boolean } | null
  cash: { available: string; held: string }
  cashByCcy: Record<'INR' | 'USD', { available: string; held: string }>
  holdings: Holding[]
  orders: AuctionOrder[]
  subscriptions: { id: string; symbol: string; asset_name: string; units_requested: string; units_allocated: string; amount_minor: string; status: string; offering_status: string; created_at: string }[]
  distributions: { id: string; symbol: string; period_label: string; units: string; gross_minor: string; tds_minor: string; tds_rate_bps: number; net_minor: string; paid_at: string }[]
  movements: { direction: string; amount: string; funding_source: string; bank_ref: string; created_at: string }[]
  kyc: { status: string; decision_note: string | null; created_at: string } | null
  requiredDocuments: string[]
}

export interface Listing {
  id: string; class_id: string; symbol: string; class_name: string; asset_name: string; units: string; price_minor: string
  status: string; rofr_ends_at: string; is_mine: boolean; created_at: string; filled_at: string | null; buyer_investor_id: string | null
}

// ---------------------------------------------------------------- Rail B auctions

export interface AuctionOrder {
  id: string; side: 'buy' | 'sell'; qty: string; limit_price_minor: string; status: string; filled_qty: string; settled_qty: string
  created_at: string; symbol?: string; ccy?: string; auction_no: number; clearing_price_minor: string | null
}

export interface Auction {
  id: string; auction_no: number; status: string; reference_price_minor: string; band_pct: number; ccy: string
  opened_at: string; closes_at: string | null; uncrossed_at: string | null; settled_at: string | null
  clearing_price_minor: string | null; volume: string | null; imbalance: string | null
}

export interface AuctionClass {
  id: string; symbol: string; name: string; ccy: string; nav_minor: string | null; trading_frozen: boolean; asset_name: string
  city: string | null; auction_id: string | null; auction_status: string | null; auction_no: number | null
  closes_at: string | null; last_price: string | null
}

export interface ClassMarket {
  class: { id: string; symbol: string; name: string; ccy: string; nav_minor: string; nav_at: string; trading_frozen: boolean
    freeze_reason: string | null; asset_name: string; city: string | null; total_units: string; token_address: string }
  rules: { bandPct: number; tradeFeeBps: number; minOrderUnits: number }
  current: (Auction & { indicative: { price: string | null; volume: string; imbalance: string; surplusSide: string | null
    buyOrders: number; sellOrders: number } | null }) | null
  last: Auction | null
  history: Auction[]
  myOrders: AuctionOrder[]
}
