// Instant-answer FAQ matching for the chat widget — plain keyword rules, not
// an LLM. Anything that doesn't match falls through to a live conversation
// with the team (see ChatWidget.tsx).
export interface FaqEntry {
  id: string
  keywords: string[]
  answer: string
  linkLabel?: string
  linkTo?: string
}

export const FAQ_ENTRIES: FaqEntry[] = [
  {
    id: 'rera',
    keywords: ['rera', 'verified', 'verification', 'genuine', 'real listing'],
    answer: 'Every listing on Y-AXIS carries a RERA number we\'ve checked against the state portal ourselves — not just what the developer told us. Want the step-by-step on how to verify one yourself?',
    linkLabel: 'How to verify a RERA number',
    linkTo: '/guides/verify-rera-number-nri',
  },
  {
    id: 'checklist',
    keywords: ['checklist', 'documents needed', 'what do i need', 'before i buy', 'poa', 'power of attorney'],
    answer: 'We have a full pre-purchase checklist covering Power of Attorney, document sets, and site-visit verification — the most common point of failure for remote buyers is the PoA step specifically.',
    linkLabel: 'See the full checklist',
    linkTo: '/guides/nri-buying-checklist',
  },
  {
    id: 'repatriation',
    keywords: ['repatriat', 'tds', 'fema', 'sell', 'tax', 'send money', 'wire money out'],
    answer: 'Repatriating sale proceeds involves FEMA limits and TDS deducted by the buyer — it\'s more involved than people expect. Here\'s the plain-English walkthrough.',
    linkLabel: 'Read the FEMA/TDS guide',
    linkTo: '/guides/nri-repatriation',
  },
  {
    id: 'pricing',
    keywords: ['price', 'cost', 'membership', 'concierge', 'fee', 'how much'],
    answer: 'Exploring listings, using the calculators, and browsing guides is free. Concierge membership (₹24,000/yr) adds on-ground site visits, document verification and post-purchase property management.',
  },
  {
    id: 'emi',
    keywords: ['emi', 'loan', 'afford', 'mortgage', 'financing', 'down payment'],
    answer: 'We have free calculators for exactly this — EMI, what you can afford, and closing costs, all in your own currency.',
    linkLabel: 'Open the financial tools',
    linkTo: '/financial-tools',
  },
  {
    id: 'yield',
    keywords: ['yield', 'roi', 'return', 'rental income', 'investment'],
    answer: 'You can model rental yield, appreciation and holding period independently, priced in your own currency.',
    linkLabel: 'Open the ROI calculator',
    linkTo: '/calculator',
  },
  {
    id: 'visit',
    keywords: ['site visit', 'walkthrough', 'video call', 'tour', 'see the property'],
    answer: 'Every project supports either an in-person visit or a video walkthrough on a slot in your own time zone — you can request one from any project page.',
  },
]

export function matchFaq(message: string): FaqEntry | null {
  const lower = message.toLowerCase()
  for (const entry of FAQ_ENTRIES) {
    if (entry.keywords.some((k) => lower.includes(k))) return entry
  }
  return null
}

export function wantsHuman(message: string): boolean {
  const lower = message.toLowerCase()
  return ['human', 'agent', 'advisor', 'real person', 'talk to someone', 'representative'].some((k) => lower.includes(k))
}
