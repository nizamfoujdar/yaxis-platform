const KEY = 'yaxis_cookie_consent'

export type ConsentValue = 'accepted' | 'declined'

export function getConsent(): ConsentValue | null {
  const v = localStorage.getItem(KEY)
  return v === 'accepted' || v === 'declined' ? v : null
}

export function setConsent(value: ConsentValue) {
  localStorage.setItem(KEY, value)
  window.dispatchEvent(new Event('yaxis-consent-set'))
}

export function hasAnalyticsConsent(): boolean {
  return getConsent() === 'accepted'
}
