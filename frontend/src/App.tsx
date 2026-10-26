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
import PartnerPortal from './pages/PartnerPortal'
import TermsOfService from './pages/TermsOfService'
import PrivacyPolicy from './pages/PrivacyPolicy'
import FinancialToolsPage from './pages/FinancialToolsPage'
import LandingPage from './pages/LandingPage'
import InvestOfferings from './pages/invest/Offerings'
import InvestOfferingDetail from './pages/invest/OfferingDetail'
import InvestAccount from './pages/invest/Account'
import InvestMarketplace from './pages/invest/Marketplace'
import InvestAuctions from './pages/invest/Auctions'
import PropstockOps from './pages/PropstockOps'
import Footer from './components/Footer'
import CookieConsentBanner from './components/CookieConsentBanner'
import ChatWidget from './components/ChatWidget'
import { captureReferralFromUrl } from './lib/referral'

function ScrollToTop() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    captureReferralFromUrl()
    if (hash) {
      document.querySelector(hash)?.scrollIntoView({ behavior: 'smooth' })
    } else {
      window.scrollTo(0, 0)
    }
  }, [pathname, hash])
  return null
}

function AudienceToggle() {
  const { audience, setAudience } = useApp()
  const opts: { v: Audience; label: string }[] = [
    { v: 'resident', label: 'India' },
    { v: 'nri', label: 'NRI' },
  ]
  return (
    <div className="flex border border-[var(--ink)]/30 text-[11px] tracking-[0.15em] uppercase">
      {opts.map((o) => (
        <button
          key={o.v}
          onClick={() => setAudience(o.v)}
          className={`px-3 py-1.5 transition-colors ${
            audience === o.v ? 'bg-white text-black font-bold' : 'text-[var(--ink)]/60 hover:text-white'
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
  { to: '/invest', label: 'Invest' },
]

function Shell() {
  const { rates } = useApp()
  const [menuOpen, setMenuOpen] = useState(false)
  const { pathname } = useLocation()

  return (
    <div className="grain min-h-screen bg-[var(--cream)] text-[var(--ink)] overflow-x-clip">
      {/* ticker */}
      <div className="bg-[var(--ink)] text-[var(--cream)] text-[11px] tracking-[0.12em] overflow-hidden whitespace-nowrap py-2 border-b border-[var(--gold)]/30">
        <div className="marquee inline-block">
          {[0, 1].map((i) => (
            <span key={i} className="inline-block">
              {Object.entries(CURRENCY_META).map(([c]) => (
                <span key={c} className="mx-6">
                  <span className="text-[var(--gold-bright)]">{c}/INR</span>{' '}
                  <span className="tabular-nums" style={{ unicodeBidi: 'isolate' }}>
                    ₹{rates[c] ?? CURRENCY_META[c].rate}
                  </span>
                </span>
              ))}
              <span className="mx-6 text-[var(--sage)]">● RERA-VERIFIED LISTINGS ONLY</span>
              <span className="mx-6">BENGALURU · DUBAI · SINGAPORE · LONDON · BAY AREA</span>
              <span className="mx-6 text-[var(--gold-bright)]">NRI SHARE OF INDIAN RESIDENTIAL PURCHASES RISING TOWARD 18–20%</span>
            </span>
          ))}
        </div>
      </div>

      {/* nav */}
      <nav className="sticky top-0 z-50 bg-[var(--cream)]/90 backdrop-blur border-b border-[var(--ink)]/15">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-baseline gap-2">
            <span className="font-display font-black text-2xl tracking-tight">Y·AXIS</span>
            <span className="text-[10px] tracking-[0.35em] uppercase text-[var(--gold)] font-semibold">Proptech</span>
          </Link>
          <div className="hidden md:flex items-center gap-7 text-[12px] tracking-[0.15em] uppercase">
            {NAV.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                className={({ isActive }) =>
                  `transition-colors ${isActive ? 'text-[var(--terra)]' : 'hover:text-[var(--terra)]'}`
                }
              >
                {l.label}
              </NavLink>
            ))}
            <AudienceToggle />
            <NavLink to="/portal" className={({ isActive }) => `transition-colors ${isActive ? 'text-[var(--terra)]' : 'hover:text-[var(--terra)]'}`}>
              Client Portal
            </NavLink>
            <Link to="/#pricing" className="px-5 py-2.5 bg-white text-black hover:bg-gray-200 transition-colors font-bold">
              Book a Call
            </Link>
          </div>
          <div className="md:hidden flex items-center gap-3">
            <AudienceToggle />
            <button className="font-display text-2xl" onClick={() => setMenuOpen(!menuOpen)}>
              {menuOpen ? '✕' : '☰'}
            </button>
          </div>
        </div>
        {menuOpen && (
          <div className="md:hidden border-t border-[var(--ink)]/15 px-6 py-4 flex flex-col gap-4 text-sm tracking-[0.15em] uppercase bg-[var(--cream)]">
            {NAV.map((l) => (
              <NavLink key={l.to} to={l.to} onClick={() => setMenuOpen(false)}>{l.label}</NavLink>
            ))}
            <NavLink to="/portal" onClick={() => setMenuOpen(false)}>Client Portal</NavLink>
            <Link to="/#pricing" onClick={() => setMenuOpen(false)}>Book a Call</Link>
          </div>
        )}
      </nav>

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
        <Route path="/guides/:slug" element={<GuideArticle />} />
        <Route path="/advisor" element={<AdvisorPage />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/portal" element={<Portal />} />
        <Route path="/portal/units/:id" element={<PortalUnit />} />
        <Route path="/developer-portal" element={<DeveloperPortal />} />
        <Route path="/partner-portal" element={<PartnerPortal />} />
        <Route path="/invest" element={<InvestOfferings />} />
        <Route path="/invest/offerings/:id" element={<InvestOfferingDetail />} />
        <Route path="/invest/account" element={<InvestAccount />} />
        <Route path="/invest/marketplace" element={<InvestMarketplace />} />
        <Route path="/invest/auctions" element={<InvestAuctions />} />
        <Route path="/propstock-ops" element={<PropstockOps />} />
        <Route path="/legal/terms" element={<TermsOfService />} />
        <Route path="/legal/privacy" element={<PrivacyPolicy />} />
      </Routes>

      {pathname !== '/admin' && pathname !== '/propstock-ops' && pathname !== '/developer-portal' && pathname !== '/partner-portal' && !pathname.startsWith('/portal') && <Footer />}
      <CookieConsentBanner />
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
