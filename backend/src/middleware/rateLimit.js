import { rateLimit, ipKeyGenerator } from 'express-rate-limit'

// Rate limits for the public surface: logins, signup, lead/enquiry forms,
// chat and analytics tracking. Before this there were none — login could be
// brute-forced and every public form could be scripted into the CRM.
//
// IMPORTANT behind a load balancer / reverse proxy: set TRUST_PROXY (see
// server.js and .env.example) or every visitor appears to share the proxy's
// IP and one person tripping a limit locks out everyone.
//
// Counters live in memory (per API instance). Fine for one server; with
// several, switch the `store` to a shared one (e.g. rate-limit-redis) so the
// limits are enforced across all of them rather than per instance.

const minutesLeft = (req) => {
  const reset = req.rateLimit?.resetTime
  return reset ? Math.max(1, Math.ceil((reset.getTime() - Date.now()) / 60000)) : 15
}

const make = ({ windowMs, limit, message, keyGenerator, skip, skipSuccessfulRequests = false }) => rateLimit({
  windowMs,
  limit,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipSuccessfulRequests,
  ...(keyGenerator ? { keyGenerator } : {}),
  ...(skip ? { skip } : {}),
  handler: (req, res) => {
    const mins = minutesLeft(req)
    res.status(429).json({ ok: false, error: message.replace('{mins}', `${mins} minute${mins === 1 ? '' : 's'}`) })
  },
})

const ip = (req) => ipKeyGenerator(req.ip)

// Logins: failed attempts per IP *and* account, so a credential-stuffing run
// against one email is stopped, while a real user who got their password
// right is never counted (skipSuccessfulRequests). A second, looser per-IP
// limit stops one machine spraying many different accounts.
export const loginPerAccountLimiter = make({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `${ip(req)}:${String(req.body?.email || '').toLowerCase().trim()}`,
  message: 'Too many failed sign-in attempts for this account. Try again in {mins}, or ask an admin to reset your password.',
})
export const loginPerIpLimiter = make({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  skipSuccessfulRequests: true,
  message: 'Too many failed sign-in attempts from this network. Try again in {mins}.',
})

export const signupLimiter = make({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  message: 'Too many accounts created from this network. Try again in {mins}.',
})

// One shared bucket across every lead-creating form (enquiry, tour,
// services, verification, loan, resale, land intake), so a script can't get
// ten times the allowance by spreading across forms. Ten in fifteen minutes
// is far more than a real buyer needs.
export const formLimiter = make({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: "We've received several requests from you in a short time. Please try again in {mins} — or reach us on WhatsApp if it's urgent.",
})

export const chatLimiter = make({
  windowMs: 5 * 60 * 1000,
  limit: 30,
  message: "You're sending messages very quickly. Please wait {mins} — we'll see everything you've already sent.",
})

// View/save events feed lead scoring, so flooding them would inflate a
// lead's score. Generous enough that normal browsing never hits it.
export const trackingLimiter = make({
  windowMs: 60 * 1000,
  limit: 120,
  message: 'Too many requests. Try again in {mins}.',
})

// Password reset requests. Per IP, and per target email so nobody can flood
// one person's inbox with reset emails from many IPs.
export const resetRequestPerIpLimiter = make({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  message: 'Too many reset requests. Try again in {mins}.',
})
export const resetRequestPerEmailLimiter = make({
  windowMs: 60 * 60 * 1000,
  limit: 3,
  keyGenerator: (req) => `reset:${String(req.body?.email || '').trim().toLowerCase() || ipKeyGenerator(req.ip)}`,
  message: 'A reset email was already sent recently. Check your inbox (and spam), or try again in {mins}.',
})
// Setting the new password (tokens are unguessable; this just caps noise).
export const resetSubmitLimiter = make({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  message: 'Too many attempts. Try again in {mins}.',
})

// Document uploads (portal KYC/PoA and admin): each is up to 10 MB and is
// processed server-side, so cap the volume one IP can push.
export const uploadLimiter = make({
  windowMs: 60 * 60 * 1000,
  limit: 30,
  message: 'Too many uploads. Try again in {mins}.',
})

// Backstop for the whole API. Admin pages fire several requests per view,
// so this is set well above any real usage.
export const apiLimiter = make({
  windowMs: 60 * 1000,
  limit: 300,
  skip: (req) => req.path === '/health', // load-balancer health checks
  message: 'Too many requests. Try again in {mins}.',
})
