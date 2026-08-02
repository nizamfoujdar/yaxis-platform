import { Router } from 'express'
import { q } from '../db/pool.js'
import { refreshFxRatesIfStale } from '../lib/fxRates.js'

const router = Router()

// Fallback used when DB is unavailable (keeps frontend functional in dev)
const FALLBACK = {
  USD: 90.2, GBP: 114.6, AED: 24.56, SGD: 66.4, CAD: 65.1, EUR: 97.8,
}

// GET /api/rates  → { source, fetched_at, rates: { USD: 90.2, ... } }
// Rates are cached in fx_rates and refreshed from a live FX source at most
// once an hour, so this stays fast while staying current.
router.get('/', async (_req, res) => {
  try {
    await refreshFxRatesIfStale()
    const { rows } = await q('SELECT currency, inr_rate, fetched_at FROM fx_rates')
    if (!rows.length) return res.json({ source: 'fallback', rates: FALLBACK })
    const rates = Object.fromEntries(rows.map(r => [r.currency, Number(r.inr_rate)]))
    const fetchedAt = rows.reduce((min, r) => (!min || r.fetched_at < min ? r.fetched_at : min), null)
    res.json({ source: 'live', fetched_at: fetchedAt, rates })
  } catch {
    res.json({ source: 'fallback', rates: FALLBACK })
  }
})

export default router
