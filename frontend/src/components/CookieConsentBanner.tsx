import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getConsent, setConsent } from '../lib/consent'

export default function CookieConsentBanner() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    setVisible(getConsent() === null)
    const onReopen = () => setVisible(true)
    window.addEventListener('yaxis-consent-reopen', onReopen)
    return () => window.removeEventListener('yaxis-consent-reopen', onReopen)
  }, [])

  if (!visible) return null

  function choose(value: 'accepted' | 'declined') {
    setConsent(value)
    setVisible(false)
  }

  return (
    <div className="fixed bottom-0 inset-x-0 z-[100] bg-[var(--ink)] text-[var(--cream)] border-t border-[var(--gold)]/30">
      <div className="max-w-7xl mx-auto px-6 py-5 flex flex-col sm:flex-row items-center gap-4">
        <p className="text-[13px] text-[var(--cream)]/75 leading-relaxed flex-1">
          We use essential cookies to run this site (session, referral tracking) and, only with your consent, analytics cookies to understand
          how listings are browsed. Read our <Link to="/legal/privacy" className="underline hover:text-[var(--gold-bright)]">Privacy Policy</Link>.
        </p>
        <div className="flex gap-3 shrink-0">
          <button
            onClick={() => choose('declined')}
            className="min-h-11 px-5 py-2.5 border border-[var(--cream)]/30 text-[11px] tracking-[0.15em] uppercase hover:border-[var(--cream)] transition-colors"
          >
            Decline non-essential
          </button>
          <button
            onClick={() => choose('accepted')}
            className="min-h-11 px-5 py-2.5 bg-[var(--gold)] text-[var(--ink)] text-[11px] tracking-[0.15em] uppercase hover:bg-[var(--gold-bright)] transition-colors"
          >
            Accept all
          </button>
        </div>
      </div>
    </div>
  )
}
