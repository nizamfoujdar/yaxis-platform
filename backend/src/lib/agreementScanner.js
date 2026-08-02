// Rule-based sale-agreement risk screen — keyword/clause-pattern matching,
// not machine learning. Flags language patterns that are commonly problematic
// in Indian real estate sale agreements, in plain English, with a suggestion
// for what to ask about. This is a first-pass screen, not legal advice.

const PATTERNS = [
  {
    id: 'missing_rera',
    label: 'No RERA reference found',
    severity: 'high',
    test: (t) => !/rera/i.test(t),
    explanation: 'The text doesn\'t mention RERA anywhere. A registered project\'s agreement should reference its RERA registration number.',
    advice: 'Ask for the RERA registration number and verify it independently on the state RERA portal before signing.',
  },
  {
    id: 'one_sided_arbitration',
    label: 'Arbitrator appears to be appointed unilaterally',
    severity: 'high',
    test: (t) => /arbitrator[^.]{0,100}\bappoint(ed|ment)?\b[^.]{0,40}\bby\s+the\s+(seller|developer|promoter|builder)\b/i.test(t),
    explanation: 'The clause suggests the seller/developer alone appoints the arbitrator if there\'s a dispute — that tilts any future dispute resolution in their favor.',
    advice: 'Ask for a mutually-agreed arbitrator, or at minimum a panel both sides select from.',
  },
  {
    id: 'unilateral_amendment',
    label: 'Developer may amend terms at sole discretion',
    severity: 'high',
    test: (t) => /\bsole discretion\b[^.]{0,80}(modify|alter|amend|change)/i.test(t) || /(modify|alter|amend)[^.]{0,80}\bsole discretion\b/i.test(t),
    explanation: 'There\'s language allowing the developer to change terms unilaterally, without requiring your consent.',
    advice: 'Ask which specific terms this applies to — plans, specifications, timelines — and try to narrow it or require written buyer consent.',
  },
  {
    id: 'one_sided_indemnity',
    label: 'Indemnity obligation looks one-sided',
    severity: 'medium',
    test: (t) => /(buyer|purchaser|allottee)\s+shall\s+indemnify/i.test(t) && !/(seller|developer|promoter|builder)\s+shall\s+indemnify/i.test(t),
    explanation: 'The buyer is required to indemnify the seller, but there\'s no corresponding indemnity from the seller to the buyer for their own defaults.',
    advice: 'Ask whether a mutual indemnity clause can be added — most standard agreements protect both parties, not just one.',
  },
  {
    id: 'missing_delay_penalty',
    label: 'No clear compensation for delayed possession',
    severity: 'high',
    test: (t) => /possession/i.test(t) && !/(penalty|compensation|interest)[^.]{0,120}delay/i.test(t) && !/delay[^.]{0,120}(penalty|compensation|interest)/i.test(t),
    explanation: 'The agreement discusses possession but doesn\'t appear to specify what you\'re owed if the developer delivers late.',
    advice: 'Under RERA, delayed possession should trigger interest or compensation — ask for this to be spelled out explicitly, with a rate and calculation method.',
  },
  {
    id: 'vague_possession_timeline',
    label: 'Possession timeline uses vague language',
    severity: 'medium',
    test: (t) => /reasonable\s+(time|period)[^.]{0,80}possession/i.test(t) || /possession[^.]{0,80}reasonable\s+(time|period)/i.test(t),
    explanation: '"Reasonable time" isn\'t a fixed date — it leaves the actual delivery timeline open to interpretation.',
    advice: 'Ask for a specific possession date (or quarter), not a phrase like "reasonable time" or "reasonable period".',
  },
  {
    id: 'broad_force_majeure',
    label: 'Force majeure clause may be overly broad',
    severity: 'medium',
    test: (t) => /force majeure[^.]{0,150}(any reason whatsoever|any cause whatsoever|any other reason)/i.test(t),
    explanation: 'A force majeure clause that covers "any reason whatsoever" can be stretched to excuse delays that shouldn\'t really qualify as unforeseeable.',
    advice: 'Ask for force majeure to be limited to a defined list of genuine, unforeseeable events.',
  },
  {
    id: 'forfeiture_clause',
    label: 'Forfeiture clause present',
    severity: 'low',
    test: (t) => /forfeit/i.test(t),
    explanation: 'The agreement includes a forfeiture clause — this is common, but the percentage and the conditions that trigger it are worth checking closely.',
    advice: 'Confirm exactly what percentage of your payment is at risk, and under what conditions it can be forfeited.',
  },
  {
    id: 'carpet_vs_super_built_up',
    label: 'Super built-up area mentioned without carpet area',
    severity: 'medium',
    test: (t) => /super\s*built[- ]?up/i.test(t) && !/carpet\s*area/i.test(t),
    explanation: 'RERA requires pricing to be disclosed on carpet area, not just super built-up area. Only seeing super built-up figures makes it hard to compare value against other listings.',
    advice: 'Ask for the carpet area figure explicitly, and confirm the price is being quoted against it per RERA norms.',
  },
  {
    id: 'uncapped_escalation',
    label: 'Cost escalation clause may be uncapped',
    severity: 'medium',
    test: (t) => /(cost escalation|escalation in cost|additional charges)/i.test(t) && !/(cap|maximum|not exceed|ceiling)/i.test(t),
    explanation: 'There\'s language about additional costs or cost escalation without a visible cap on how much that can add up to.',
    advice: 'Ask for a maximum cap on any escalation clause, stated as a fixed amount or percentage.',
  },
  {
    id: 'missing_refund_terms',
    label: 'No refund terms found',
    severity: 'low',
    test: (t) => !/refund/i.test(t),
    explanation: 'The text doesn\'t appear to address what happens to your payments if you need to exit the agreement.',
    advice: 'Ask what the refund process and timeline look like if you need to cancel — get it in writing, not verbally.',
  },
  {
    id: 'registration_cost_unclear',
    label: 'Stamp duty / registration cost allocation unclear',
    severity: 'low',
    test: (t) => /(stamp duty|registration charges)/i.test(t) && !/(borne by|payable by|shall bear|shall pay)/i.test(t),
    explanation: 'Stamp duty or registration charges are mentioned, but it\'s not clear from the text who is responsible for paying them.',
    advice: 'Confirm in writing who pays stamp duty and registration charges — this is sometimes negotiated separately from the sale price.',
  },
]

export function scanAgreement(text) {
  return PATTERNS
    .filter((p) => p.test(text))
    .map(({ id, label, severity, explanation, advice }) => ({ id, label, severity, explanation, advice }))
}
