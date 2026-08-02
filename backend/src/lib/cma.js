// Rule-based comparative market analysis — no external pricing data or LLM involved,
// just transparent arithmetic over comparable listings already in projects.

function midpoint(min, max) {
  if (min != null && max != null) return (Number(min) + Number(max)) / 2
  if (min != null) return Number(min)
  if (max != null) return Number(max)
  return null
}

function pricePerSqft(p) {
  const price = midpoint(p.price_min_inr, p.price_max_inr)
  const area = midpoint(p.area_sqft_min, p.area_sqft_max)
  if (price == null || !area) return null
  return price / area
}

export function buildCMA(subject, comps) {
  const comparables = comps.map((c) => ({
    id: c.id, slug: c.slug, name: c.name, micro_market: c.micro_market,
    price_min_inr: c.price_min_inr, price_max_inr: c.price_max_inr,
    expected_yield: c.expected_yield, rera_verified: c.rera_verified,
    price_per_sqft: pricePerSqft(c),
  }))

  const withPsf = comparables.filter((c) => c.price_per_sqft != null)
  const avgPsf = withPsf.length ? withPsf.reduce((s, c) => s + c.price_per_sqft, 0) / withPsf.length : null
  const psfSorted = withPsf.map((c) => c.price_per_sqft).sort((a, b) => a - b)

  const yieldVals = comparables.filter((c) => c.expected_yield != null).map((c) => Number(c.expected_yield))
  const avgYield = yieldVals.length ? yieldVals.reduce((s, y) => s + y, 0) / yieldVals.length : null

  const subjectPsf = pricePerSqft(subject)
  const subjectYield = subject.expected_yield != null ? Number(subject.expected_yield) : null

  let priceVerdict = null
  if (subjectPsf != null && avgPsf != null) {
    const diffPct = Math.round(((subjectPsf - avgPsf) / avgPsf) * 1000) / 10
    priceVerdict = {
      diff_pct: diffPct,
      summary: diffPct <= -3
        ? `Priced ${Math.abs(diffPct)}% below the comparable average — a competitive entry point.`
        : diffPct >= 3
        ? `Priced ${diffPct}% above the comparable average — positioned at a premium.`
        : 'Priced in line with the comparable average.',
    }
  }

  let yieldVerdict = null
  if (subjectYield != null && avgYield != null) {
    const diffPts = Math.round((subjectYield - avgYield) * 100) / 100
    yieldVerdict = {
      diff_pts: diffPts,
      summary: diffPts >= 0.3
        ? `Expected yield is ${diffPts.toFixed(2)}pp above comparable projects.`
        : diffPts <= -0.3
        ? `Expected yield is ${Math.abs(diffPts).toFixed(2)}pp below comparable projects.`
        : 'Expected yield is in line with comparable projects.',
    }
  }

  return {
    subject_price_per_sqft: subjectPsf,
    subject_expected_yield: subjectYield,
    comparables,
    stats: {
      comp_count: comparables.length,
      avg_price_per_sqft: avgPsf,
      min_price_per_sqft: psfSorted[0] ?? null,
      max_price_per_sqft: psfSorted[psfSorted.length - 1] ?? null,
      avg_yield: avgYield,
    },
    price_verdict: priceVerdict,
    yield_verdict: yieldVerdict,
  }
}
