import jwt from 'jsonwebtoken'

const SECRET = process.env.JWT_SECRET || 'dev-only-secret'

export function signToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role, name: user.full_name },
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

// requireAuth() → any logged-in user; requireAuth('admin') / requireAuth('admin','staff')
export function requireAuth(...roles) {
  return (req, res, next) => {
    const header = req.headers.authorization || ''
    const token = header.startsWith('Bearer ') ? header.slice(7) : null
    if (!token) return res.status(401).json({ ok: false, error: 'Login required' })
    try {
      const payload = jwt.verify(token, SECRET)
      if (roles.length && !roles.includes(payload.role)) {
        return res.status(403).json({ ok: false, error: 'Insufficient permissions' })
      }
      req.user = payload
      next()
    } catch {
      return res.status(401).json({ ok: false, error: 'Session expired — log in again' })
    }
  }
}
