// Transparent, rule-based premium calculation — no underwriter, no AI, just
// a disclosed rate card. This is an illustrative model for the portal, not
// a real insurer's quote; see the "not a real policy" note wherever this is
// shown to a buyer. Bundling title+property is priced cheaper than the two
// standalone rates added together, since that's the actual pitch for
// bundling — matches the checklist's "bundled" framing, not just a label.
export const POLICY_RATE_BPS = {
  title: 8,      // 0.08% of coverage
  property: 10,  // 0.10% of coverage
  bundled: 15,   // 0.15% of coverage — cheaper than 8+10 standalone
}

export const MIN_PREMIUM_INR = 2000
export const POLICY_TERM_YEARS = 1

export function calcPremiumInr(policyType, coverageInr) {
  const bps = POLICY_RATE_BPS[policyType] ?? POLICY_RATE_BPS.bundled
  return Math.max(MIN_PREMIUM_INR, Math.round((coverageInr * bps) / 10000))
}

export function policyEndDate(startDate = new Date()) {
  const d = new Date(startDate)
  d.setFullYear(d.getFullYear() + POLICY_TERM_YEARS)
  return d.toISOString().slice(0, 10)
}
