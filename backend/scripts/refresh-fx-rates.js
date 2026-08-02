// Live FX rate refresh — optional, for cron (e.g. `0 * * * * cd /path/to/backend && node scripts/refresh-fx-rates.js`).
//
// GET /api/rates already self-refreshes the cache when it's over an hour
// stale, so this script isn't required for correctness — it just lets
// production pre-warm the cache on a schedule instead of on a request.
//
// Usage: node scripts/refresh-fx-rates.js

import 'dotenv/config'
import { pool } from '../src/db/pool.js'
import { refreshFxRates } from '../src/lib/fxRates.js'

refreshFxRates()
  .then((n) => {
    console.log(`Refreshed ${n} currency rate(s).`)
    return pool.end()
  })
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
