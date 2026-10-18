// Nurture sequence sender — manual / one-off runs.
//
// This now runs automatically every day at 9:00 IST inside the API server
// (see src/lib/scheduler.js; status and "Run now" in Admin → Security →
// Scheduled jobs). Use this script for a dry run, or to run it once on a box
// where the scheduler is disabled (DISABLE_SCHEDULER=true). The logic lives in
// src/lib/jobs/lifecycleEmails.js so both paths behave identically.
//
// Usage: node scripts/send-lifecycle-emails.js [--dry-run]

import 'dotenv/config'
import { pool } from '../src/db/pool.js'
import { sendLifecycleEmails } from '../src/lib/jobs/lifecycleEmails.js'

sendLifecycleEmails({ dryRun: process.argv.includes('--dry-run') })
  .then((summary) => { console.log(summary); return pool.end() })
  .catch((e) => { console.error(e); process.exit(1) })
