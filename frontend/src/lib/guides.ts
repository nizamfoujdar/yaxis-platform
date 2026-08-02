export type GuideBlock =
  | { type: 'p'; text: string }
  | { type: 'step'; number: string; title: string; body: string }
  | { type: 'checklist'; heading: string; items: string[] }
  | { type: 'note'; text: string }

export interface Guide {
  slug: string
  title: string
  dek: string
  metaDescription: string
  blocks: GuideBlock[]
}

export const GUIDES: Guide[] = [
  {
    slug: 'verify-rera-number-nri',
    title: 'How to Verify a RERA Number Before You Wire Money From Abroad',
    dek: 'The RERA number on a listing is the closest thing you have to a paper trail from overseas — here\'s how to actually check it, in under ten minutes.',
    metaDescription: 'A step-by-step guide for NRIs on how to verify a project\'s RERA registration number before buying property in India remotely.',
    blocks: [
      { type: 'p', text: 'If you\'re buying property in India from outside the country, you can\'t walk past the site and see for yourself. The RERA number on a listing is the closest thing you have to a paper trail — and most NRI buyers never actually check it. Here\'s how, in under ten minutes.' },
      { type: 'step', number: '1', title: 'Find the state RERA portal.', body: 'RERA is state-administered, not national — Karnataka\'s registry (K-RERA) is separate from Maharashtra\'s (MahaRERA) or Telangana\'s (TS-RERA). Search "[state name] RERA official portal" rather than trusting a link sent to you directly; fraudulent listings sometimes link to lookalike sites.' },
      { type: 'step', number: '2', title: 'Search the project, not just the developer.', body: 'A developer can be RERA-registered while a specific project is not — phases of a large development are sometimes registered separately, and older or unsold inventory can lapse. Search by the project name and cross-check the registration number against what\'s printed on the brochure or listing.' },
      { type: 'step', number: '3', title: 'Check what the registration actually covers.', body: 'The RERA record shows promised possession date, sanctioned plan, and any complaints filed. A project running years past its promised date with open complaints is a legitimate red flag — even if the registration itself is valid.' },
      { type: 'step', number: '4', title: 'Confirm the number matches, character for character.', body: 'A common low-effort scam is presenting a real developer\'s RERA number on an unrelated or non-existent project. The number on your agreement should match the state portal exactly — copy-paste it rather than typing it by hand.' },
      { type: 'step', number: '5', title: 'Ask who verified it, and how.', body: 'This is the question most brokers can\'t answer well. "We checked the portal" is table stakes. "Here\'s the registration number, here\'s the state portal link, and here\'s our site-visit report with a timestamp" is what verification actually looks like.' },
      { type: 'note', text: 'This is the standard every listing on Y-AXIS is held to before it\'s shown to a buyer — not because we\'re asking you to trust us, but so you don\'t have to.' },
    ],
  },
  {
    slug: 'nri-buying-checklist',
    title: 'The NRI\'s Pre-Purchase Checklist: Buying Property in India Without Flying Home',
    dek: 'Buying property you can\'t physically inspect is a different exercise from buying one down the street. Here\'s what actually needs to happen, roughly in order.',
    metaDescription: 'A complete pre-purchase checklist for NRIs buying residential property in India remotely — before you shortlist, while shortlisting, before you commit, and after you own it.',
    blocks: [
      { type: 'p', text: 'Buying property you can\'t physically inspect is a different exercise from buying one down the street. Here\'s what actually needs to happen, roughly in order.' },
      { type: 'checklist', heading: 'Before you shortlist anything', items: [
        'Decide the currency question first — will you fund this from an NRE/NRO account, and have you confirmed the repatriation rules for this specific transaction type with a CA who handles NRI taxation specifically (not a generalist)?',
        'Set a real budget in your home currency, not rupees — currency movement over a multi-month purchase timeline is a bigger swing than most buyers expect.',
      ] },
      { type: 'checklist', heading: 'While shortlisting', items: [
        'RERA number verified independently (see our RERA verification guide) — not just quoted to you.',
        'Developer track record checked for delivery history and any active litigation, not just marketing materials.',
        'A recent, dated site visit — video, not just photos — from someone who isn\'t the person trying to sell it to you.',
      ] },
      { type: 'checklist', heading: 'Before you commit', items: [
        'Power of Attorney arrangement decided and drafted by a lawyer, not a template — this is the single most common point of failure for remote buyers.',
        'Full document set requested and reviewed: title deed, encumbrance certificate, approved building plan, occupancy certificate (if ready-to-move).',
        'A clear answer on who inspects construction progress on your behalf, and how often, if the project isn\'t complete.',
      ] },
      { type: 'checklist', heading: 'After you own it', items: [
        'A plan for property management if you\'re not planning to occupy it immediately — tenancy, maintenance, and who has a key.',
        'Your CA has the transaction on record before the next tax filing deadline, not after.',
      ] },
      { type: 'note', text: 'Every item above maps to something Y-AXIS already builds into the buying process — the checklist isn\'t aspirational, it\'s what "verified" is supposed to mean.' },
    ],
  },
]

export function getGuide(slug: string): Guide | undefined {
  return GUIDES.find((g) => g.slug === slug)
}
