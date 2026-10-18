import 'dotenv/config'
import path from 'path'
import express from 'express'
import cors from 'cors'
import { pingDb } from './db/pool.js'
import ratesRouter from './routes/rates.js'
import projectsRouter from './routes/projects.js'
import leadsRouter from './routes/leads.js'
import progressRouter from './routes/progress.js'
import servicesRouter from './routes/services.js'
import landRouter from './routes/land.js'
import jvRouter from './routes/jv.js'
import authRouter from './routes/auth.js'
import eventsRouter from './routes/events.js'
import savedRouter from './routes/saved.js'
import insightsRouter from './routes/insights.js'
import toursRouter from './routes/tours.js'
import developersRouter from './routes/developers.js'
import partnersRouter from './routes/partners.js'
import portalRouter from './routes/portal.js'
import unitsRouter from './routes/units.js'
import documentsRouter from './routes/documents.js'
import tenanciesRouter from './routes/tenancies.js'
import developerPortalRouter from './routes/developerPortal.js'
import allocationsRouter from './routes/allocations.js'
import healthChecksRouter from './routes/healthChecks.js'
import exitRequestsRouter from './routes/exitRequests.js'
import advisorRouter from './routes/advisor.js'
import partnerPortalRouter from './routes/partnerPortal.js'
import subscriptionsRouter from './routes/subscriptions.js'
import staffRouter from './routes/staff.js'
import commissionsRouter from './routes/commissions.js'
import chatRouter from './routes/chat.js'
import landingPagesRouter from './routes/landingPages.js'
import socialRouter from './routes/social.js'
import reportsRouter from './routes/reports.js'
import auditRouter from './routes/audit.js'
import kycSessionsRouter from './routes/kycSessions.js'
import escrowRouter from './routes/escrow.js'
import verificationRequestsRouter from './routes/verificationRequests.js'
import utilityAccountsRouter from './routes/utilityAccounts.js'
import societyVotesRouter from './routes/societyVotes.js'
import insurancePoliciesRouter from './routes/insurancePolicies.js'
import reviewsRouter from './routes/reviews.js'
import repatriationTransfersRouter from './routes/repatriationTransfers.js'
import lenderPartnersRouter from './routes/lenderPartners.js'
import loanMarketplaceRouter from './routes/loanMarketplace.js'
import resaleListingsRouter from './routes/resaleListings.js'
import jobsRouter from './routes/jobs.js'
import filesRouter from './routes/files.js'
import { auditLog } from './middleware/auditLog.js'
import {
  apiLimiter, loginPerIpLimiter, loginPerAccountLimiter, signupLimiter,
  formLimiter, chatLimiter, trackingLimiter, uploadLimiter,
} from './middleware/rateLimit.js'
import { startScheduler } from './lib/scheduler.js'

const app = express()
const PORT = process.env.PORT || 4000

// Behind a load balancer / reverse proxy, req.ip is the proxy's address
// unless Express is told to trust it — and then every visitor would share one
// rate-limit bucket. TRUST_PROXY = number of proxy hops in front of the API
// (usually 1). Leave unset when the API is reached directly.
if (process.env.TRUST_PROXY) {
  const hops = Number(process.env.TRUST_PROXY)
  app.set('trust proxy', Number.isNaN(hops) ? process.env.TRUST_PROXY : hops)
}

app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',') || '*' }))
app.use(express.json())
app.use(auditLog)

// Rate limits — after express.json() because the login limiter keys on the
// submitted email. See middleware/rateLimit.js for the numbers and why.
app.use('/api', apiLimiter)
app.post(['/api/auth/login', '/api/auth/2fa/login'], loginPerIpLimiter, loginPerAccountLimiter)
app.post('/api/auth/signup', signupLimiter)
app.post([
  '/api/leads',
  '/api/tours',
  '/api/services/request',
  '/api/verification-requests',
  '/api/loan-marketplace/inquiries',
  '/api/resale-listings/:id/enquiries',
  '/api/land/intake',
], formLimiter)
app.post('/api/chat/messages', chatLimiter)
app.post(['/api/events', '/api/saved/:projectId'], trackingLimiter)
app.post(['/api/portal/units/:id/documents', '/api/documents'], uploadLimiter)

// Serves project photos uploaded via lib/storage.js's local-disk fallback
// (no-op in production once S3_BUCKET etc. are set — uploads go straight to
// R2/S3 instead and this directory stays empty).
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')))

app.get('/api/health', async (_req, res) => {
  const db = await pingDb()
  res.json({ ok: true, service: 'yaxis-proptech-api', db, ts: new Date().toISOString() })
})

app.use('/api/auth', authRouter)
app.use('/api/rates', ratesRouter)
app.use('/api/projects', projectsRouter)
app.use('/api/leads', leadsRouter)
app.use('/api/progress', progressRouter)
app.use('/api/services', servicesRouter)
app.use('/api/land', landRouter)
app.use('/api/jv', jvRouter)
app.use('/api/events', eventsRouter)
app.use('/api/saved', savedRouter)
app.use('/api/insights', insightsRouter)
app.use('/api/tours', toursRouter)
app.use('/api/developers', developersRouter)
app.use('/api/partners', partnersRouter)
app.use('/api/portal', portalRouter)
app.use('/api/units', unitsRouter)
app.use('/api/documents', documentsRouter)
app.use('/api/tenancies', tenanciesRouter)
app.use('/api/developer-portal', developerPortalRouter)
app.use('/api/allocations', allocationsRouter)
app.use('/api/health-checks', healthChecksRouter)
app.use('/api/exit-requests', exitRequestsRouter)
app.use('/api/advisor', advisorRouter)
app.use('/api/partner-portal', partnerPortalRouter)
app.use('/api/subscriptions', subscriptionsRouter)
app.use('/api/staff', staffRouter)
app.use('/api/commissions', commissionsRouter)
app.use('/api/chat', chatRouter)
app.use('/api/landing-pages', landingPagesRouter)
app.use('/api/social-posts', socialRouter)
app.use('/api/reports', reportsRouter)
app.use('/api/audit-log', auditRouter)
app.use('/api/kyc-sessions', kycSessionsRouter)
app.use('/api/escrow', escrowRouter)
app.use('/api/verification-requests', verificationRequestsRouter)
app.use('/api/utility-accounts', utilityAccountsRouter)
app.use('/api/society-votes', societyVotesRouter)
app.use('/api/insurance-policies', insurancePoliciesRouter)
app.use('/api/reviews', reviewsRouter)
app.use('/api/repatriation-transfers', repatriationTransfersRouter)
app.use('/api/lender-partners', lenderPartnersRouter)
app.use('/api/loan-marketplace', loanMarketplaceRouter)
app.use('/api/resale-listings', resaleListingsRouter)
app.use('/api/jobs', jobsRouter)
// Private document files (local-disk fallback only) — see lib/privateStorage.js
app.use('/api/files', filesRouter)

// central error handler
app.use((err, _req, res, _next) => {
  console.error(err)
  res.status(err.status || 500).json({ ok: false, error: err.message || 'Internal error' })
})

app.listen(PORT, () => {
  console.log(`Y-AXIS Proptech API listening on :${PORT}`)
  startScheduler()
})
