import pg from 'pg'

const { Pool } = pg
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
})

// fail-soft: API boots even if PG is down; endpoints report clearly
export async function pingDb() {
  try {
    await pool.query('SELECT 1')
    return 'connected'
  } catch {
    return 'unavailable'
  }
}

export async function q(text, params) {
  return pool.query(text, params)
}
