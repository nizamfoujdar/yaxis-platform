export const CURRENCY_META: Record<string, { symbol: string; rate: number; label: string }> = {
  USD: { symbol: '$', rate: 90.2, label: 'US Dollar' },
  GBP: { symbol: '£', rate: 114.6, label: 'British Pound' },
  AED: { symbol: 'AED ', rate: 24.56, label: 'UAE Dirham' },
  SGD: { symbol: 'S$', rate: 66.4, label: 'Singapore Dollar' },
  CAD: { symbol: 'C$', rate: 65.1, label: 'Canadian Dollar' },
  EUR: { symbol: '€', rate: 97.8, label: 'Euro' },
}

const PILLARS = [
  {
    num: '01',
    title: 'Investment Command Center',
    tag: 'DECIDE',
    points: [
      'Currency-adjusted ROI modelling in your home currency',
      'RERA compliance & builder credibility scores per project',
      'Remote KYC & Power-of-Attorney workflow tracker',
    ],
  },
  {
    num: '02',
    title: 'Virtual Due Diligence Suite',
    tag: 'VERIFY',
    points: [
      'Site visits on your behalf — live video walkthroughs',
      'Geo-tagged, timestamped construction progress feeds',
      'Verified legal vault: title, EC, approvals per property',
    ],
  },
  {
    num: '03',
    title: 'Developer Intelligence',
    tag: 'TRUST',
    points: [
      'Live inventory & pricing shared by partner developers',
      'Delivery track-record and litigation-history scorecards',
      'Channel-partner grade access to pre-launch allocations',
    ],
  },
  {
    num: '04',
    title: 'Post-Purchase Concierge',
    tag: 'MANAGE',
    points: [
      'Tenant, rent & maintenance dashboard for NRI landlords',
      'Annual physical property health-check subscriptions',
      'Resale & repatriation assistance when you exit',
    ],
  },
  {
    num: '05',
    title: 'AI Advisory Layer',
    tag: 'ADVISE',
    points: [
      'Goal-matched project shortlists — yield, growth or return home',
      'Sale-agreement risk flags in plain English',
      'FEMA, TDS & repatriation guidance built into every step',
    ],
  },
]

const JOURNEY = [
  { step: 'Discover', desc: 'Goal-matched, RERA-verified shortlists' },
  { step: 'Verify', desc: 'We visit. You watch live. Everything documented.' },
  { step: 'Acquire', desc: 'Remote KYC, PoA & banking-channel compliance' },
  { step: 'Manage', desc: 'Tenancy, rent & upkeep from any time zone' },
  { step: 'Exit', desc: 'Resale, capital-gains & repatriation support' },
]

const TIERS = [
  {
    name: 'Explorer',
    price: 'Free',
    sub: 'For NRI buyers starting the search',
    features: ['Verified project listings', 'ROI calculator & market data', 'Webinars & buying guides'],
    cta: 'Start exploring',
    dark: false,
  },
  {
    name: 'Concierge',
    price: '₹24,000 / yr',
    sub: 'Your eyes, ears & legs in Bengaluru',
    features: [
      'Everything in Explorer',
      'On-ground site visits & live walkthroughs',
      'Legal vault & document verification',
      'Construction progress tracking',
      'Post-purchase property management',
    ],
    cta: 'Book a consultation',
    dark: true,
  },
  {
    name: 'Developer Portal',
    price: 'Custom',
    sub: 'For partner developers & CP networks',
    features: ['Live inventory syndication', 'NRI-qualified lead pipeline', 'Compliance-ready collateral engine'],
    cta: 'Partner with us',
    dark: false,
  },
]

export function fmt(n: number, digits = 0) {
  return n.toLocaleString('en-US', { maximumFractionDigits: digits })
}

// maps project presentation.angle → buyer-facing "goal" framing, matching the
// "goal-matched shortlists — yield, growth or return home" promise above.
export const GOAL_META: Record<string, { label: string; short: string }> = {
  investment: { label: 'Investment · yield-focused', short: 'Investment' },
  luxury: { label: 'End-use · luxury living', short: 'Luxury' },
  plotted: { label: 'Land · plot & build', short: 'Plotted' },
}

export const PROPERTY_TYPE_META: Record<string, string> = {
  apartment: 'Apartment',
  villa: 'Villa',
  plot: 'Plot',
  row_house: 'Row house',
  penthouse: 'Penthouse',
}

// Communication-language options — the trust signal is "we'll call your
// family in the language they're actually comfortable in," not a translated
// UI. Native-script labels are the point: they read as fluency, not a
// generic dropdown.
export const LANGUAGE_OPTIONS = [
  { value: 'English', label: 'English' },
  { value: 'Hindi', label: 'हिन्दी · Hindi' },
  { value: 'Gujarati', label: 'ગુજરાતી · Gujarati' },
  { value: 'Tamil', label: 'தமிழ் · Tamil' },
  { value: 'Telugu', label: 'తెలుగు · Telugu' },
]
