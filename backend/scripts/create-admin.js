// Usage: node scripts/create-admin.js admin@yaxisventures.in "StrongPassword" "Nizam Foujdar"
import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { pool } from '../src/db/pool.js'

const [email, password, name] = process.argv.slice(2)
if (!email || !password) {
  console.error('Usage: node scripts/create-admin.js <email> <password> "<full name>"')
  process.exit(1)
}
if (password.length < 8) {
  console.error('Password must be at least 8 characters.')
  process.exit(1)
}

const hash = await bcrypt.hash(password, 12)
await pool.query(
  `INSERT INTO users (email, full_name, role, tier, password_hash)
   VALUES ($1, $2, 'admin', 'concierge', $3)
   ON CONFLICT (email) DO UPDATE SET password_hash = $3, role = 'admin', full_name = $2`,
  [email.toLowerCase(), name || 'Admin', hash]
)
console.log(`✓ Admin ready: ${email}`)
process.exit(0)
