// Transparent repatriation-limit math — no bank integration, this just
// tracks a running total against the limit that actually applies.
//
// Important distinction shown to the buyer wherever this is used: the
// $250,000/year "LRS" limit applies to RESIDENT Indians remitting money
// abroad. An NRI repatriating property sale proceeds from an NRO account
// operates under a different FEMA provision — USD 1,000,000 per financial
// year, across all their assets in India, not per property. Conflating the
// two is a common and costly mistake, so this tool tracks the correct one.
export const NRO_REPATRIATION_LIMIT_USD = 1000000

// Indian financial year runs 1 April – 31 March, labeled by the calendar
// year it starts in (e.g. 15 June 2026 falls in FY "2026-27").
export function financialYearOf(dateStr) {
  const d = new Date(dateStr)
  const year = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1
  return `${year}-${String((year + 1) % 100).padStart(2, '0')}`
}

export function currentFinancialYear() {
  return financialYearOf(new Date())
}
