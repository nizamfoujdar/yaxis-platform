const KEY = 'yaxis_referral_code'

// Call once on app load. If the visitor arrived via ?ref=CODE, persist it so it
// survives navigation across the funnel — a channel partner's link should get
// credit even if the lead converts three pages later.
export function captureReferralFromUrl() {
  const code = new URLSearchParams(window.location.search).get('ref')
  if (code) localStorage.setItem(KEY, code.toLowerCase().trim())
}

export function getReferralCode(): string | undefined {
  return localStorage.getItem(KEY) || undefined
}

// Used by campaign landing pages that carry their own referral code server-side
// (not passed via ?ref= in the URL) so leads still get attributed correctly.
export function setReferralCode(code: string) {
  localStorage.setItem(KEY, code.toLowerCase().trim())
}
