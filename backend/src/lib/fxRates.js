import { q } from '../db/pool.js'

// Free, no-key live FX source — base INR, so 1 unit of X = 1 / rates[X] INR.
const LIVE_SOURCE = 'https://open.er-api.com/v6/latest/INR'
const TRACKED = ['USD', 'GBP', 'AED', 'SGD', 'CAD', 'EUR']
const STALE_AFTER_MS = 60 * 60 * 1000 // refetch at most once an hour

export async function refreshFxRates() {
  const res = await fetch(LIVE_SOURCE, { signal: AbortSignal.timeout(8000) })
  if (!res.ok) throw new Error(`fx source returned ${res.status}`)
  const data = await res.json()
  if (data.result !== 'success') throw new Error('fx source reported failure')

  const rows = TRACKED
    .filter((c) => typeof data.rates?.[c] === 'number' && data.rates[c] > 0)
    .map((c) => [c, 1 / data.rates[c]])

  for (const [currency, inrRate] of rows) {
    await q(
      `INSERT INTO fx_rates (currency, inr_rate, fetched_at) VALUES ($1, $2, now())
       ON CONFLICT (currency) DO UPDATE SET inr_rate = EXCLUDED.inr_rate, fetched_at = now()`,
      [currency, inrRate]
    )
  }
  return rows.length
}

// Called from the /api/rates route — refreshes in the background when the
// cache is stale so requests never block on the external call, and a slow or
// failing FX source never takes the endpoint down with it.
export async function refreshFxRatesIfStale() {
  try {
    const { rows } = await q('SELECT MIN(fetched_at) AS oldest FROM fx_rates')
    const oldest = rows[0]?.oldest
    if (oldest && Date.now() - new Date(oldest).getTime() < STALE_AFTER_MS) return
    await refreshFxRates()
  } catch (e) {
    console.error('[fxRates] refresh failed:', e.message)
  }
}
