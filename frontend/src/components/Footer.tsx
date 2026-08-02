import { Link } from 'react-router-dom'

const MICRO_MARKETS = ['Hebbal', 'Whitefield', 'Sarjapur Road', 'Electronic City', 'Yelahanka', 'Devanahalli']
const PROPERTY_TYPES: { label: string; value: string }[] = [
  { label: 'Apartments', value: 'apartment' },
  { label: 'Villas', value: 'villa' },
  { label: 'Plots', value: 'plot' },
]

function FooterCol({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-[10px] tracking-[0.3em] uppercase text-[var(--gold)] mb-4">{title}</p>
      <div className="space-y-2.5 text-[13px] text-[var(--cream)]/65">{children}</div>
    </div>
  )
}

export default function Footer() {
  return (
    <footer className="bg-[var(--ink)] text-[var(--cream)] mt-24">
      <div className="max-w-7xl mx-auto px-6 py-16 grid sm:grid-cols-2 md:grid-cols-4 gap-10">
        <div>
          <Link to="/" className="flex items-baseline gap-2 mb-4">
            <span className="font-display font-black text-xl tracking-tight">Y·AXIS</span>
            <span className="text-[9px] tracking-[0.35em] uppercase text-[var(--gold)] font-semibold">Proptech</span>
          </Link>
          <p className="text-[13px] text-[var(--cream)]/60 leading-relaxed max-w-[220px]">
            The NRI real-estate intelligence platform — verified projects, on-ground due diligence, and lifetime property care, from Bengaluru.
          </p>
        </div>

        <FooterCol title="Micro-markets">
          {MICRO_MARKETS.map((m) => (
            <Link key={m} to={`/projects?market=${encodeURIComponent(m)}`} className="block hover:text-[var(--gold-bright)] transition-colors">
              {m}
            </Link>
          ))}
        </FooterCol>

        <FooterCol title="Property types">
          {PROPERTY_TYPES.map((t) => (
            <Link key={t.value} to={`/projects?propertyType=${t.value}`} className="block hover:text-[var(--gold-bright)] transition-colors">
              {t.label}
            </Link>
          ))}
          <Link to="/land" className="block hover:text-[var(--gold-bright)] transition-colors">Land &amp; JV</Link>
          <Link to="/services" className="block hover:text-[var(--gold-bright)] transition-colors">Services</Link>
        </FooterCol>

        <FooterCol title="Get in touch">
          <a href="https://wa.me/919999999999" target="_blank" rel="noreferrer" className="block hover:text-[var(--gold-bright)] transition-colors">
            WhatsApp an advisor
          </a>
          <Link to="/#pricing" className="block hover:text-[var(--gold-bright)] transition-colors">Book a call</Link>
          <span className="block">Bengaluru, India</span>
        </FooterCol>
      </div>

      <div className="border-t border-[var(--cream)]/10">
        <div className="max-w-7xl mx-auto px-6 py-6 flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-[var(--cream)]/45">
            <span>© {new Date().getFullYear()} Y-AXIS Proptech. All listings RERA-verified before showcase.</span>
            <span>Every price, yield, and location estimate is indicative — confirm final figures with your advisor.</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-[var(--cream)]/45">
            <Link to="/legal/terms" className="hover:text-[var(--gold-bright)] transition-colors">Terms of Service</Link>
            <Link to="/legal/privacy" className="hover:text-[var(--gold-bright)] transition-colors">Privacy Policy</Link>
            <button
              onClick={() => window.dispatchEvent(new Event('yaxis-consent-reopen'))}
              className="hover:text-[var(--gold-bright)] transition-colors"
            >
              Cookie preferences
            </button>
          </div>
        </div>
      </div>
    </footer>
  )
}
