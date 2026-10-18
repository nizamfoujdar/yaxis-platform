import { useEffect } from 'react'
import { Link } from 'react-router-dom'

const SECTIONS = [
  {
    h: '1. Acceptance of these terms',
    body: 'By creating an account, submitting an enquiry, or otherwise using the Y-AXIS Proptech website and client, developer, or partner portals (together, the "Platform"), you agree to these Terms of Service. If you\'re using the Platform on behalf of a company (a developer or channel partner), you\'re confirming you have authority to bind that company to these terms.',
  },
  {
    h: '2. Who can use the Platform',
    body: 'You must be at least 18 years old and able to form a binding contract under applicable law. Accounts are personal to the individual or entity that created them — don\'t share login credentials, and let us know immediately if you suspect unauthorized access to your account.',
  },
  {
    h: '3. What the Platform is — and isn\'t',
    body: 'Y-AXIS Proptech is a real-estate intelligence and matching platform: we list RERA-verified projects, provide independent due-diligence (site visits, developer track-record checks), and connect NRI and resident buyers with advisors and, where applicable, channel partners and developers. We are not a licensed real-estate broker, a registered investment advisor, a chartered accountant, or a law firm, and nothing on the Platform constitutes brokerage, investment, tax, or legal advice. Property purchases, resale, repatriation, and tax matters should always be reviewed with your own licensed advisors — our guides and calculators are educational starting points, not substitutes for that advice.',
  },
  {
    h: '4. Accuracy of listings and content',
    body: 'We verify RERA registration numbers and developer track records to the standard described on the Platform, and developer-submitted listings go through admin review before going live. Even so, pricing, availability, yield projections, and possession timelines can change after a listing is published — always confirm final figures directly with your advisor before making a purchase decision. We are not liable for developer-supplied information that later proves inaccurate, though we will act promptly to correct or remove listings found to be materially misleading.',
  },
  {
    h: '5. Concierge membership & fees',
    body: 'Concierge membership is offered on an annual subscription basis at the price displayed at the time of purchase. Subscriptions renew automatically at the end of each term unless cancelled beforehand; cancelling stops future renewals but doesn\'t refund the current paid period unless required by law. We\'ll always show the price and billing cycle clearly before you subscribe.',
  },
  {
    h: '6. Developer & channel-partner accounts',
    body: 'Developers submitting listings are responsible for the accuracy of the information and media they upload, and for holding valid RERA registration for anything they submit. Channel partners are responsible for how they represent the Platform to their own clients, and referral/allocation arrangements are governed by the specific terms agreed with your Y-AXIS contact, in addition to these Terms.',
  },
  {
    h: '7. Acceptable use',
    body: 'Don\'t scrape or bulk-extract listings without permission, attempt to bypass account controls, upload fraudulent documents (including fake RERA numbers or falsified KYC/PoA paperwork), or use the Platform to harass other users or misrepresent yourself. We can suspend or terminate accounts that violate this section.',
  },
  {
    h: '8. Intellectual property',
    body: 'The Platform\'s design, guides, calculators, and underlying software are owned by Y-AXIS Proptech or our licensors. Project photos, floor plans, and RERA data belong to their respective developers or public registries and are shown under license or fair use for informational purposes.',
  },
  {
    h: '9. Third-party services',
    body: 'The Platform links to or integrates with third-party services (maps, payment processors, messaging providers) that have their own terms and privacy practices. We aren\'t responsible for those third parties\' conduct, but we choose providers we believe handle your data responsibly.',
  },
  {
    h: '10. Disclaimers & limitation of liability',
    body: 'The Platform is provided "as is." To the maximum extent permitted by law, Y-AXIS Proptech is not liable for indirect, incidental, or consequential damages arising from your use of the Platform, including decisions made based on yield projections, currency conversions, or automated tools like the risk-flag scanner or goal-matched shortlist — these are aids to your own due diligence, not guarantees.',
  },
  {
    h: '11. Termination',
    body: 'You can stop using the Platform and request account deletion at any time (see our Privacy Policy for how). We may suspend or terminate access for violations of these terms, with notice where practical.',
  },
  {
    h: '12. Governing law',
    body: 'These terms are governed by the laws of India. Any disputes will be subject to the exclusive jurisdiction of the courts in Bengaluru, Karnataka, unless otherwise required by applicable consumer-protection law in your jurisdiction.',
  },
  {
    h: '13. Changes to these terms',
    body: 'We may update these Terms from time to time. Material changes will be reflected by an updated "last revised" date below; continued use of the Platform after changes take effect means you accept the revised terms.',
  },
]

export default function TermsOfService() {
  useEffect(() => {
    document.title = 'Terms of Service | Y-AXIS Proptech'
    return () => { document.title = 'Y-AXIS Proptech — NRI Real Estate Intelligence Platform' }
  }, [])

  return (
    <main className="max-w-4xl mx-auto px-6 py-20">
      <p className="text-[12px] tracking-[0.35em] uppercase text-[var(--terra)] mb-4">Legal</p>
      <h1 className="font-display font-light text-4xl md:text-5xl mb-3">Terms of Service</h1>
      <p className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-14">Last revised 23 July 2026</p>

      <div className="space-y-10">
        {SECTIONS.map((s) => (
          <div key={s.h}>
            <h2 className="font-display text-xl mb-2.5">{s.h}</h2>
            <p className="text-[15px] text-[color-mix(in_srgb,var(--ink)_70%,transparent)] leading-relaxed">{s.body}</p>
          </div>
        ))}
        <div>
          <h2 className="font-display text-xl mb-2.5">14. Contact</h2>
          <p className="text-[15px] text-[color-mix(in_srgb,var(--ink)_70%,transparent)] leading-relaxed">
            Questions about these Terms? Reach us at <a href="mailto:legal@yaxisproptech.com" className="text-[var(--terra)] hover:underline">legal@yaxisproptech.com</a>, or
            see our <Link to="/legal/privacy" className="text-[var(--terra)] hover:underline">Privacy Policy</Link> for how we handle your data.
          </p>
        </div>
      </div>
    </main>
  )
}
