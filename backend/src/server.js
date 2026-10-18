import 'dotenv/config'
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
import propstockRouter from './routes/propstock.js'
import { auditLog } from './middleware/auditLog.js'

if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  // Signing sessions with the dev fallback secret in production would let anyone mint tokens.
  console.error('JWT_SECRET is required in production')
  process.exit(1)
}

const app = express()
const PORT = process.env.PORT || 4000

app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',') || '*' }))
app.use(express.json())
app.use(auditLog)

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
app.use('/api/propstock', propstockRouter)

// central error handler
app.use((err, _req, res, _next) => {
  console.error(err)
  res.status(err.status || 500).json({ ok: false, error: err.message || 'Internal error' })
})

app.listen(PORT, () => {
  console.log(`Y-AXIS Proptech API listening on :${PORT}`)
})
