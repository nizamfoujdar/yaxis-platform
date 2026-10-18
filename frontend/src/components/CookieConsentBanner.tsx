import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getConsent, setConsent } from '../lib/consent'

export default function CookieConsentBanner({ ocean = false }: { ocean?: boolean }) {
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
    <div className={`${ocean ? 'hp bg-[var(--hp-navy)] text-[var(--hp-cream)] border-[color-mix(in_srgb,var(--hp-teal-bright)_30%,transparent)]' : 'bg-[var(--ink)] text-[var(--cream)] border-[color-mix(in_srgb,var(--gold)_30%,transparent)]'} fixed bottom-0 inset-x-0 z-[100] border-t`}>
      <div className="max-w-7xl mx-auto px-6 py-5 flex flex-col sm:flex-row items-center gap-4">
        <p className={`text-[15px] leading-relaxed flex-1 ${ocean ? 'text-[color-mix(in_srgb,var(--hp-cream)_75%,transparent)]' : 'text-[color-mix(in_srgb,var(--cream)_75%,transparent)]'}`}>
          We use essential cookies to run this site (session, referral tracking) and, only with your consent, analytics cookies to understand
          how listings are browsed. Read our{' '}
          <Link to="/legal/privacy" className={`underline ${ocean ? 'hover:text-[var(--hp-teal-bright)]' : 'hover:text-[var(--gold-bright)]'}`}>Privacy Policy</Link>.
        </p>
        <div className="flex gap-3 shrink-0">
          <button
            onClick={() => choose('declined')}
            className={`min-h-11 px-5 py-2.5 border text-[12px] tracking-[0.15em] uppercase transition-colors ${ocean ? 'border-[color-mix(in_srgb,var(--hp-cream)_30%,transparent)] hover:border-[var(--hp-cream)]' : 'border-[color-mix(in_srgb,var(--cream)_30%,transparent)] hover:border-[var(--cream)]'}`}
          >
            Decline non-essential
          </button>
          <button
            onClick={() => choose('accepted')}
            className={`min-h-11 px-5 py-2.5 text-[12px] tracking-[0.15em] uppercase transition-colors ${ocean ? 'bg-[var(--hp-teal-deep)] text-[var(--hp-cream)] hover:bg-[var(--hp-teal)]' : 'bg-[var(--gold)] text-[var(--ink)] hover:bg-[var(--gold-bright)]'}`}
          >
            Accept all
          </button>
        </div>
      </div>
    </div>
  )
}
