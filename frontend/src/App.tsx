import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { AppStateProvider, useApp, type Audience } from './context/AppState'
import { CURRENCY_META } from './lib/constants'
import Home from './pages/Home'
import Projects from './pages/Projects'
import ProjectShowcase from './pages/ProjectShowcase'
import Services from './pages/Services'
import Land from './pages/Land'
import Admin from './pages/Admin'
import CalculatorPage from './pages/CalculatorPage'
import Portal from './pages/Portal'
import PortalUnit from './pages/PortalUnit'
import DeveloperPortal from './pages/DeveloperPortal'
import RepatriationGuide from './pages/RepatriationGuide'
import AdvisorPage from './pages/AdvisorPage'
import GuidesIndex from './pages/GuidesIndex'
import GuideArticle from './pages/GuideArticle'
import ResetPassword from './pages/ResetPassword'
import CountryGuidePage from './pages/CountryGuidePage'
import ReviewsPage from './pages/ReviewsPage'
import LoanMarketplacePage from './pages/LoanMarketplacePage'
import ResaleMarketplacePage from './pages/ResaleMarketplacePage'
import PartnerPortal from './pages/PartnerPortal'
import TermsOfService from './pages/TermsOfService'
import PrivacyPolicy from './pages/PrivacyPolicy'
import FinancialToolsPage from './pages/FinancialToolsPage'
import LandingPage from './pages/LandingPage'
import Footer from './components/Footer'
import CookieConsentBanner from './components/CookieConsentBanner'
import ChatWidget from './components/ChatWidget'
import { captureReferralFromUrl } from './lib/referral'

function ScrollToTop() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    captureReferralFromUrl()
    if (hash) {
      // Only element ids — other fragments (e.g. a reset link's #token=…) aren't selectors.
      let id = hash.slice(1)
      try { id = decodeURIComponent(id) } catch { /* malformed — use as-is */ }
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
    } else {
      window.scrollTo(0, 0)
    }
  }, [pathname, hash])
  return null
}

function AudienceToggle({ ocean = false }: { ocean?: boolean }) {
  const { audience, setAudience } = useApp()
  const opts: { v: Audience; label: string }[] = [
    { v: 'resident', label: 'India' },
    { v: 'nri', label: 'NRI' },
  ]
  return (
    <div className={`flex border text-[12px] tracking-[0.15em] uppercase ${ocean ? 'border-[color-mix(in_srgb,var(--hp-surface-text)_30%,transparent)]' : 'border-[color-mix(in_srgb,var(--ink)_30%,transparent)]'}`}>
      {opts.map((o) => (
        <button
          key={o.v}
          onClick={() => setAudience(o.v)}
          className={`px-3 py-1.5 transition-colors ${
            audience === o.v
              ? ocean ? 'bg-[var(--hp-teal-deep)] text-[var(--hp-cream)]' : 'bg-[var(--ink)] text-[var(--gold-bright)]'
              : ocean ? 'text-[color-mix(in_srgb,var(--hp-surface-text)_60%,transparent)] hover:text-[var(--hp-surface-text)]' : 'text-[color-mix(in_srgb,var(--ink)_60%,transparent)] hover:text-[var(--ink)]'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

const NAV = [
  { to: '/projects', label: 'Projects' },
  { to: '/services', label: 'Services' },
  { to: '/land', label: 'Land & JV' },
]

function Shell() {
  const { rates } = useApp()
  const [menuOpen, setMenuOpen] = useState(false)
  const { pathname } = useLocation()
  // Floating/rounded nav is homepage-only per the current redesign scope —
  // every other route keeps the original flat sticky bar untouched.
  const isHome = pathname === '/'

  // Homepage-only: scroll to the feature map directly rather than via the URL
  // hash, which ScrollToTop also reacts to (the two fight on a same-page click).
  const jumpToFeatures = (e: React.MouseEvent) => {
    e.preventDefault()
    setMenuOpen(false)
    document.getElementById('features')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const navLinkCls = ({ isActive }: { isActive: boolean }) =>
    `transition-colors ${isActive ? (isHome ? 'text-[var(--hp-accent-on-surface)]' : 'text-[var(--terra)]') : (isHome ? 'hover:text-[var(--hp-accent-on-surface)]' : 'hover:text-[var(--terra)]')}`

  const navInner = (
    <>
      <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-baseline gap-2">
          <span className="font-display font-black text-2xl tracking-tight">Y·AXIS</span>
          <span className={`text-[11px] tracking-[0.35em] uppercase font-semibold ${isHome ? 'text-[var(--hp-accent-on-surface)]' : 'text-[var(--gold-deep)]'}`}>Proptech</span>
        </Link>
        <div className={`hidden md:flex items-center gap-7 ${isHome ? 'text-[14px] font-medium' : 'text-[12px] tracking-[0.15em] uppercase'}`}>
          {isHome && <a href="#features" onClick={jumpToFeatures} className="hover:text-[var(--hp-accent-on-surface)] transition-colors">Features</a>}
          {NAV.map((l) => (
            <NavLink key={l.to} to={l.to} className={navLinkCls}>
              {l.label}
            </NavLink>
          ))}
          <AudienceToggle ocean={isHome} />
          <NavLink to="/portal" className={navLinkCls}>
            Client Portal
          </NavLink>
          <Link
            to="/#pricing"
            className={`px-5 py-2.5 transition ${isHome ? 'bg-[var(--hp-teal)] text-[var(--hp-ink)] text-[13px] font-semibold tracking-[0.06em] uppercase hover:brightness-95' : 'bg-[var(--ink)] text-[var(--gold-bright)] hover:bg-[var(--ink-3)]'}`}
          >
            Book a Call
          </Link>
        </div>
        <div className="md:hidden flex items-center gap-3">
          <AudienceToggle ocean={isHome} />
          <button className="font-display text-2xl" onClick={() => setMenuOpen(!menuOpen)}>
            {menuOpen ? '✕' : '☰'}
          </button>
        </div>
      </div>
      {menuOpen && (
        <div className={`md:hidden border-t px-6 py-4 flex flex-col gap-4 text-sm tracking-[0.15em] uppercase ${isHome ? 'bg-[var(--hp-surface)] border-[color-mix(in_srgb,var(--hp-surface-text)_10%,transparent)]' : 'bg-[var(--cream)] border-[color-mix(in_srgb,var(--ink)_15%,transparent)]'}`}>
          {isHome && <a href="#features" onClick={jumpToFeatures}>Features</a>}
          {NAV.map((l) => (
            <NavLink key={l.to} to={l.to} onClick={() => setMenuOpen(false)}>{l.label}</NavLink>
          ))}
          <NavLink to="/portal" onClick={() => setMenuOpen(false)}>Client Portal</NavLink>
          <Link to="/#pricing" onClick={() => setMenuOpen(false)}>Book a Call</Link>
        </div>
      )}
    </>
  )

  return (
    <div className={`${isHome ? 'bg-white' : 'grain bg-[var(--cream)]'} min-h-screen text-[var(--ink)] overflow-x-clip`}>
      {/* film grain suits the LV leather theme, not the homepage's crisp white research look */}
      {/* ticker — keyed on the theme boundary (not every route) so it fades in
          only when crossing between homepage and site-wide chrome */}
      <div key={isHome ? 'ticker-home' : 'ticker-site'} className={`fade-in ${isHome ? 'hp bg-[var(--hp-navy)] text-[var(--hp-cream)] border-[color-mix(in_srgb,var(--hp-teal-bright)_30%,transparent)]' : 'bg-[var(--ink)] text-[var(--cream)] border-[color-mix(in_srgb,var(--gold)_30%,transparent)]'} text-[12px] tracking-[0.12em] overflow-hidden whitespace-nowrap py-2 border-b`}>
        <div className="marquee inline-block">
          {[0, 1].map((i) => (
            <span key={i} className="inline-block">
              {Object.entries(CURRENCY_META).map(([c]) => (
                <span key={c} className="mx-6">
                  <span className={isHome ? 'text-[var(--hp-teal-bright)]' : 'text-[var(--gold-bright)]'}>{c}/INR</span> ₹{rates[c] ?? CURRENCY_META[c].rate}
                </span>
              ))}
              <span className={`mx-6 ${isHome ? 'text-[var(--hp-seafoam)]' : 'text-[var(--sage)]'}`}>● RERA-VERIFIED LISTINGS ONLY</span>
              <span className="mx-6">BENGALURU · DUBAI · SINGAPORE · LONDON · BAY AREA</span>
              <span className={isHome ? 'text-[var(--hp-teal-bright)] mx-6' : 'text-[var(--gold-bright)] mx-6'}>NRI SHARE OF INDIAN RESIDENTIAL PURCHASES RISING TOWARD 18–20%</span>
            </span>
          ))}
        </div>
      </div>

      {/* nav — each branch already remounts when isHome flips, so a plain
          entrance fade is enough to soften the pill↔bar swap */}
      {isHome ? (
        <div className="hp sticky top-0 z-50 fade-in">
          {/* Homepage header: flat, full-width, hairline rule — research-publisher style */}
          <nav className="bg-[color-mix(in_srgb,var(--hp-surface)_96%,transparent)] backdrop-blur border-b border-[var(--hp-rule)] text-[var(--hp-surface-text)]">
            {navInner}
          </nav>
        </div>
      ) : (
        <nav className="sticky top-0 z-50 bg-[color-mix(in_srgb,var(--cream)_90%,transparent)] backdrop-blur border-b border-[color-mix(in_srgb,var(--ink)_15%,transparent)] fade-in">
          {navInner}
        </nav>
      )}

      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/projects" element={<Projects />} />
        <Route path="/projects/:slug" element={<ProjectShowcase />} />
        <Route path="/services" element={<Services />} />
        <Route path="/land" element={<Land />} />
        <Route path="/calculator" element={<CalculatorPage />} />
        <Route path="/financial-tools" element={<FinancialToolsPage />} />
        <Route path="/lp/:slug" element={<LandingPage />} />
        <Route path="/guides" element={<GuidesIndex />} />
        <Route path="/guides/nri-repatriation" element={<RepatriationGuide />} />
        <Route path="/guides/dtaa-poa-by-country" element={<CountryGuidePage />} />
        <Route path="/guides/:slug" element={<GuideArticle />} />
        <Route path="/reviews" element={<ReviewsPage />} />
        <Route path="/loan-marketplace" element={<LoanMarketplacePage />} />
        <Route path="/resale" element={<ResaleMarketplacePage />} />
        <Route path="/advisor" element={<AdvisorPage />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/portal" element={<Portal />} />
        <Route path="/portal/units/:id" element={<PortalUnit />} />
        <Route path="/developer-portal" element={<DeveloperPortal />} />
        <Route path="/partner-portal" element={<PartnerPortal />} />
        <Route path="/legal/terms" element={<TermsOfService />} />
        <Route path="/legal/privacy" element={<PrivacyPolicy />} />
        <Route path="/reset-password" element={<ResetPassword />} />
      </Routes>

      {pathname !== '/admin' && pathname !== '/developer-portal' && pathname !== '/partner-portal' && !pathname.startsWith('/portal') &&
        <Footer key={isHome ? 'footer-home' : 'footer-site'} ocean={isHome} />}
      <CookieConsentBanner ocean={isHome} />
      <ChatWidget />
    </div>
  )
}

export default function App() {
  return (
    <AppStateProvider>
      <BrowserRouter>
        <ScrollToTop />
        <Shell />
      </BrowserRouter>
    </AppStateProvider>
  )
}
