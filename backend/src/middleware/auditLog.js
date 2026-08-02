import { q } from '../db/pool.js'

const SKIP_METHODS = new Set(['GET', 'OPTIONS', 'HEAD'])
const REDACT_KEYS = new Set(['password', 'password_hash', 'token', 'pending_token', 'code'])
const META_MAX_CHARS = 2000

function safeMeta(body) {
  if (!body || typeof body !== 'object') return {}
  const clone = {}
  for (const [k, v] of Object.entries(body)) {
    if (REDACT_KEYS.has(k)) continue
    clone[k] = v
  }
  let json = JSON.stringify(clone)
  if (json.length > META_MAX_CHARS) json = json.slice(0, META_MAX_CHARS) + '…"'
  try { return JSON.parse(json) } catch { return {} }
}

// Registered globally in server.js, before the routers. Reads req.user lazily on
// the response 'finish' event — by then requireAuth() (which runs per-route,
// later in the chain) has already populated it, so no per-route wiring is needed
// to get a complete audit trail of admin/staff actions.
export function auditLog(req, res, next) {
  if (!SKIP_METHODS.has(req.method)) {
    res.on('finish', () => {
      const user = req.user
      if (!user || !['admin', 'staff'].includes(user.role)) return
      q(
        `INSERT INTO audit_log (actor_email, actor_name, actor_role, method, path, status_code, meta)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [user.email, user.name || null, user.role, req.method, req.originalUrl, res.statusCode, JSON.stringify(safeMeta(req.body))]
      ).catch((e) => console.error('[audit] failed to log action:', e.message))
    })
  }
  next()
}
