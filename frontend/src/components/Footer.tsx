import { Link } from 'react-router-dom'

const MICRO_MARKETS = ['Hebbal', 'Whitefield', 'Sarjapur Road', 'Electronic City', 'Yelahanka', 'Devanahalli']
const PROPERTY_TYPES: { label: string; value: string }[] = [
  { label: 'Apartments', value: 'apartment' },
  { label: 'Villas', value: 'villa' },
  { label: 'Plots', value: 'plot' },
]

function FooterCol({ title, ocean, children }: { title: string; ocean: boolean; children: React.ReactNode }) {
  return (
    <div>
      <p className={`text-[12px] tracking-[0.3em] uppercase mb-4 ${ocean ? 'text-[var(--hp-teal-bright)]' : 'text-[var(--gold)]'}`}>{title}</p>
      <div className={`space-y-2.5 text-[15px] ${ocean ? 'text-[color-mix(in_srgb,var(--hp-cream)_65%,transparent)]' : 'text-[color-mix(in_srgb,var(--cream)_65%,transparent)]'}`}>{children}</div>
    </div>
  )
}

// Rendered on every page (via App.tsx's Shell) except the client/admin/partner
// portals — pass ocean on the homepage so it matches that page's Ocean Depths
// palette instead of the site-wide ink/gold/cream chrome. Not a descendant of
// Home's own `.hp` wrapper, so it needs the class applied here directly for
// the --hp-* custom properties to resolve.
export default function Footer({ ocean = false }: { ocean?: boolean }) {
  const link = ocean ? 'hover:text-[var(--hp-teal-bright)] transition-colors' : 'hover:text-[var(--gold-bright)] transition-colors'
  return (
    <footer className={`fade-in ${ocean ? 'hp bg-[var(--hp-navy)] text-[var(--hp-cream)]' : 'bg-[var(--ink)] text-[var(--cream)]'} mt-24`}>
      <div className="max-w-7xl mx-auto px-6 py-16 grid sm:grid-cols-2 md:grid-cols-4 gap-10">
        <div>
          <Link to="/" className="flex items-baseline gap-2 mb-4">
            <span className="font-display font-black text-xl tracking-tight">Y·AXIS</span>
            <span className={`text-[11px] tracking-[0.35em] uppercase font-semibold ${ocean ? 'text-[var(--hp-teal-bright)]' : 'text-[var(--gold)]'}`}>Proptech</span>
          </Link>
          <p className={`text-[15px] leading-relaxed max-w-[220px] ${ocean ? 'text-[color-mix(in_srgb,var(--hp-cream)_60%,transparent)]' : 'text-[color-mix(in_srgb,var(--cream)_60%,transparent)]'}`}>
            The NRI real-estate intelligence platform — verified projects, on-ground due diligence, and lifetime property care, from Bengaluru.
          </p>
        </div>

        <FooterCol title="Micro-markets" ocean={ocean}>
          {MICRO_MARKETS.map((m) => (
            <Link key={m} to={`/projects?market=${encodeURIComponent(m)}`} className={`block ${link}`}>
              {m}
            </Link>
          ))}
        </FooterCol>

        <FooterCol title="Property types" ocean={ocean}>
          {PROPERTY_TYPES.map((t) => (
            <Link key={t.value} to={`/projects?propertyType=${t.value}`} className={`block ${link}`}>
              {t.label}
            </Link>
          ))}
          <Link to="/land" className={`block ${link}`}>Land &amp; JV</Link>
          <Link to="/services" className={`block ${link}`}>Services</Link>
          <Link to="/guides" className={`block ${link}`}>Guides</Link>
          <Link to="/reviews" className={`block ${link}`}>Buyer reviews</Link>
          <Link to="/loan-marketplace" className={`block ${link}`}>Home loan marketplace</Link>
          <Link to="/resale" className={`block ${link}`}>Resale marketplace</Link>
        </FooterCol>

        <FooterCol title="Get in touch" ocean={ocean}>
          <a href="https://wa.me/919999999999" target="_blank" rel="noreferrer" className={`block ${link}`}>
            WhatsApp an advisor
          </a>
          <Link to="/#pricing" className={`block ${link}`}>Book a call</Link>
          <span className="block">Bengaluru, India</span>
          <span className={`block pt-1 text-[14px] ${ocean ? 'text-[color-mix(in_srgb,var(--hp-cream)_45%,transparent)]' : 'text-[color-mix(in_srgb,var(--cream)_45%,transparent)]'}`}>We call and message in English, हिन्दी, ગુજરાતી, தமிழ் &amp; తెలుగు.</span>
        </FooterCol>
      </div>

      <div className={`border-t ${ocean ? 'border-[color-mix(in_srgb,var(--hp-cream)_10%,transparent)]' : 'border-[color-mix(in_srgb,var(--cream)_10%,transparent)]'}`}>
        <div className="max-w-7xl mx-auto px-6 py-6 flex flex-col gap-4">
          <div className={`flex flex-col sm:flex-row items-center justify-between gap-3 text-[14px] ${ocean ? 'text-[color-mix(in_srgb,var(--hp-cream)_45%,transparent)]' : 'text-[color-mix(in_srgb,var(--cream)_45%,transparent)]'}`}>
            <span>© {new Date().getFullYear()} Y-AXIS Proptech. All listings RERA-verified before showcase.</span>
            <span>Every price, yield, and location estimate is indicative — confirm final figures with your advisor.</span>
          </div>
          <div className={`flex flex-wrap items-center gap-x-5 gap-y-2 text-[14px] ${ocean ? 'text-[color-mix(in_srgb,var(--hp-cream)_45%,transparent)]' : 'text-[color-mix(in_srgb,var(--cream)_45%,transparent)]'}`}>
            <Link to="/legal/terms" className={link}>Terms of Service</Link>
            <Link to="/legal/privacy" className={link}>Privacy Policy</Link>
            <button
              onClick={() => window.dispatchEvent(new Event('yaxis-consent-reopen'))}
              className={link}
            >
              Cookie preferences
            </button>
          </div>
        </div>
      </div>
    </footer>
  )
}
