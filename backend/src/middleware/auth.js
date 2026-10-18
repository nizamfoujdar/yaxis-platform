import jwt from 'jsonwebtoken'
import { q } from '../db/pool.js'

// No fallback: a default secret is a public one (it's in the repo), and anyone
// holding it can sign an admin token. Refuse to boot instead of running with
// a forgeable key. Generate one with:
//   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
const SECRET = process.env.JWT_SECRET
if (!SECRET || SECRET.length < 32 || SECRET.startsWith('change-me')) {
  throw new Error('JWT_SECRET is missing, too short (<32 chars), or still the .env.example placeholder — set a random value in backend/.env')
}

// `tv` is the user's token_version at sign-in. Bumping users.token_version
// (password reset) invalidates every token issued before it — see requireAuth.
export function signToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role, name: user.full_name, tv: user.token_version ?? 0 },
    SECRET,
    { expiresIn: '12h' }
  )
}

// Short-lived token issued after a correct password when 2FA is enabled — proves
// the password step passed without granting API access until the code step also passes.
export function signPending2FA(user) {
  return jwt.sign({ sub: user.id, pending2fa: true }, SECRET, { expiresIn: '5m' })
}

export function verifyPending2FA(token) {
  const payload = jwt.verify(token, SECRET)
  if (!payload.pending2fa) throw new Error('Not a pending-2FA token')
  return payload
}

// token_version per user, cached briefly so a signed-in user costs one small
// query per TTL rather than one per request. After a reset this instance
// drops the entry at once; other instances catch up within the TTL.
const TV_TTL_MS = 30_000
const tvCache = new Map()

async function currentTokenVersion(userId) {
  const hit = tvCache.get(userId)
  if (hit && Date.now() - hit.at < TV_TTL_MS) return hit.tv
  const { rows } = await q('SELECT token_version FROM users WHERE id = $1', [userId])
  const tv = rows.length ? rows[0].token_version : null
  tvCache.set(userId, { tv, at: Date.now() })
  return tv
}

export function forgetTokenVersion(userId) {
  tvCache.delete(userId)
}

// requireAuth() → any logged-in user; requireAuth('admin') / requireAuth('admin','staff')
export function requireAuth(...roles) {
  return async (req, res, next) => {
    const header = req.headers.authorization || ''
    const token = header.startsWith('Bearer ') ? header.slice(7) : null
    if (!token) return res.status(401).json({ ok: false, error: 'Login required' })
    let payload
    try {
      payload = jwt.verify(token, SECRET)
    } catch {
      return res.status(401).json({ ok: false, error: 'Session expired — log in again' })
    }
    // A pending-2FA token only proves the password step; it must never count
    // as a session, or requireAuth() routes would skip the code step entirely.
    if (payload.pending2fa || !payload.sub || !payload.role) {
      return res.status(401).json({ ok: false, error: 'Login required' })
    }
    if (roles.length && !roles.includes(payload.role)) {
      return res.status(403).json({ ok: false, error: 'Insufficient permissions' })
    }
    try {
      const tv = await currentTokenVersion(payload.sub)
      // Deleted account, or signed in before a password reset.
      if (tv === null || (payload.tv ?? 0) !== tv) {
        return res.status(401).json({ ok: false, error: 'Session expired — log in again' })
      }
    } catch (e) {
      return next(e)
    }
    req.user = payload
    next()
  }
}
