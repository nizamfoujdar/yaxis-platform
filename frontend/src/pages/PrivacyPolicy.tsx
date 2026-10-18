import { useEffect } from 'react'
import { Link } from 'react-router-dom'

const SECTIONS = [
  {
    h: '1. Who we are',
    body: 'Y-AXIS Proptech ("we," "us") operates a real-estate intelligence platform for NRI and resident buyers, based in Bengaluru, India. This policy explains what personal data we collect across our website and client, developer, and partner portals, why we collect it, and the choices you have.',
  },
  {
    h: '2. Information we collect',
    body: 'Contact & account data: name, email, phone, country of residence, and password (stored as a salted hash, never in plain text) when you sign up, submit an enquiry, or book a tour. Identity & transaction documents: KYC and Power of Attorney documents you submit through the client portal, and sale-agreement text you paste into the risk-check tool (only a short excerpt is stored — the full text is scanned and discarded). Financial estimates: figures you enter into the ROI calculator or advisor quiz, and — if you subscribe to Concierge membership — your subscription and billing status (we do not store card or bank details ourselves; a payment processor would handle those directly once live billing is enabled). Usage data: pages viewed, properties saved or compared, and referral attribution — collected only if you accept analytics cookies (see §4).',
  },
  {
    h: '3. How we use it',
    body: 'To operate your account and the property/tenancy/document records tied to it; to route your enquiry to the right advisor, developer, or channel partner; to send transactional and lifecycle emails and WhatsApp messages about your enquiry, property, or membership; to improve the Platform based on aggregated usage patterns; and to meet legal and regulatory obligations (for example, retaining KYC records as required for property transactions).',
  },
  {
    h: '4. Cookies & tracking',
    body: 'We use essential cookies/local storage to keep you logged in, remember your session, and track which referral link brought you to the site — these are necessary for the Platform to function and aren\'t optional. We use analytics cookies (page views, saves, comparisons) only if you accept them via the cookie banner; declining means this behavioral data is never sent. You can change your choice at any time from the "Cookie preferences" link in the footer.',
  },
  {
    h: '5. Who we share it with',
    body: 'Developers and channel partners see the contact details and enquiry content of leads specifically attributed to their listing or referral link — not your full account activity. Service providers (email delivery, WhatsApp messaging, and, once live, a payment processor) receive only what\'s needed to deliver that specific service, under contracts requiring them to protect it. We may disclose data if required by law, regulation, or a valid legal process. We do not sell your personal data.',
  },
  {
    h: '6. Data retention',
    body: 'We keep account and transaction data for as long as your account is active and as needed to meet legal/regulatory retention requirements (particularly for KYC and property-transaction records). Pasted sale-agreement text used by the risk-check tool is discarded after scanning — only a short excerpt and the resulting flags are kept for your own reference.',
  },
  {
    h: '7. Your rights',
    body: 'You can request a copy of the personal data we hold about you, ask us to correct inaccurate data, or request deletion of your account and associated data, subject to what we\'re legally required to retain (e.g. KYC records tied to a completed transaction). Email us at the address below and we\'ll respond within a reasonable time.',
  },
  {
    h: '8. International use',
    body: 'Many of our users are NRIs based outside India. Because the Platform and the properties it lists are India-based, your data is processed and stored in India. By using the Platform from abroad, you\'re consenting to that processing.',
  },
  {
    h: '9. Security',
    body: 'We use industry-standard measures — encrypted connections, hashed passwords, and access controls limiting who on our team can see sensitive documents — to protect your data. No system is perfectly secure, and we\'ll notify affected users if we become aware of a breach affecting their data, as required by law.',
  },
  {
    h: '10. Children\'s privacy',
    body: 'The Platform is intended for adults (18+) and isn\'t directed at children. We don\'t knowingly collect data from anyone under 18.',
  },
  {
    h: '11. Changes to this policy',
    body: 'We may update this policy as the Platform evolves. Material changes will be reflected by an updated "last revised" date below.',
  },
]

export default function PrivacyPolicy() {
  useEffect(() => {
    document.title = 'Privacy Policy | Y-AXIS Proptech'
    return () => { document.title = 'Y-AXIS Proptech — NRI Real Estate Intelligence Platform' }
  }, [])

  return (
    <main className="max-w-4xl mx-auto px-6 py-20">
      <p className="text-[12px] tracking-[0.35em] uppercase text-[var(--terra)] mb-4">Legal</p>
      <h1 className="font-display font-light text-4xl md:text-5xl mb-3">Privacy Policy</h1>
      <p className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-14">Last revised 23 July 2026</p>

      <div className="space-y-10">
        {SECTIONS.map((s) => (
          <div key={s.h}>
            <h2 className="font-display text-xl mb-2.5">{s.h}</h2>
            <p className="text-[15px] text-[color-mix(in_srgb,var(--ink)_70%,transparent)] leading-relaxed">{s.body}</p>
          </div>
        ))}
        <div>
          <h2 className="font-display text-xl mb-2.5">12. Contact</h2>
          <p className="text-[15px] text-[color-mix(in_srgb,var(--ink)_70%,transparent)] leading-relaxed">
            To exercise any of the rights above, or with any privacy question, email <a href="mailto:privacy@yaxisproptech.com" className="text-[var(--terra)] hover:underline">privacy@yaxisproptech.com</a>.
            See also our <Link to="/legal/terms" className="text-[var(--terra)] hover:underline">Terms of Service</Link>.
          </p>
        </div>
      </div>
    </main>
  )
}
