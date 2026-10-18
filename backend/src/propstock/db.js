import { pool } from '../db/pool.js'

// Runs fn(client) inside one transaction. Every money or register change in Propstock goes
// through here, so ledger postings, evidence and business rows commit or roll back together.
export async function withTx(fn) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await fn(client)
    await client.query('COMMIT')
    return result
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {})
    throw e
  } finally {
    client.release()
  }
}

export async function one(db, text, params) {
  const { rows } = await db.query(text, params)
  return rows[0] || null
}

export async function many(db, text, params) {
  const { rows } = await db.query(text, params)
  return rows
}

// Domain errors carry an HTTP status so routes can map them without guessing.
export class PropstockError extends Error {
  constructor(message, status = 400, code = 'bad_request', details) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}

export const toBig = (v) => (typeof v === 'bigint' ? v : BigInt(v ?? 0))

// Deterministic JSON (sorted keys) for hashing.
export function canonical(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(typeof value === 'bigint' ? value.toString() : value)
  }
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort()
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`
}
