// Live FX rate refresh — manual / one-off runs.
//
// Runs automatically every hour inside the API server (src/lib/scheduler.js),
// and GET /api/rates also self-refreshes when the cache is over an hour old.
// Use this script only to refresh by hand or where DISABLE_SCHEDULER=true.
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
