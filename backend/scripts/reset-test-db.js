// Rebuilds the test database from scratch: database/schema.sql, then every
// migration in order — the same path a brand-new install takes, so the suite
// also proves the migrations still apply cleanly.
//
// Safety: refuses to touch any database whose name doesn't end in "_test".
// Run via `npm test` (or `npm run test:db`), which load test/test.env.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../database')
const url = process.env.DATABASE_URL
if (!url) throw new Error('DATABASE_URL is not set')
const dbName = decodeURIComponent(new URL(url).pathname.slice(1))
if (!/_test$/.test(dbName)) {
  console.error(`Refusing to reset "${dbName}": the test database's name must end in _test.`)
  process.exit(1)
}

// Create the database if it doesn't exist yet (connect to the maintenance db).
const maintenanceUrl = new URL(url)
maintenanceUrl.pathname = '/postgres'
const admin = new pg.Client({ connectionString: maintenanceUrl.toString() })
await admin.connect()
const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName])
if (!exists.rowCount) await admin.query(`CREATE DATABASE "${dbName.replace(/"/g, '""')}"`)
await admin.end()

const client = new pg.Client({ connectionString: url })
await client.connect()
await client.query('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;')
const files = [
  path.join(root, 'schema.sql'),
  ...fs.readdirSync(path.join(root, 'migrations')).filter((f) => f.endsWith('.sql')).sort().map((f) => path.join(root, 'migrations', f)),
]
for (const file of files) {
  try {
    await client.query(fs.readFileSync(file, 'utf8'))
  } catch (e) {
    console.error(`Failed applying ${path.relative(root, file)}: ${e.message}`)
    process.exit(1)
  }
}
await client.end()
console.log(`Test database "${dbName}" rebuilt: schema.sql + ${files.length - 1} migrations.`)
