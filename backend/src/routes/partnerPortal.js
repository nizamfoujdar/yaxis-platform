import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()
router.use(requireAuth())

async function getMyPartner(ownerId) {
  const { rows } = await q(
    `SELECT id, name, code, contact_email, contact_phone, active, created_at FROM partners WHERE owner_user_id = $1`,
    [ownerId]
  )
  return rows[0] || null
}

// GET /api/partner-portal/me
router.get('/me', async (req, res, next) => {
  try {
    const partner = await getMyPartner(req.user.sub)
    if (!partner) return res.status(404).json({ ok: false, error: 'No partner profile linked to this account' })
    res.json({ ok: true, partner })
  } catch (e) { next(e) }
})

// GET /api/partner-portal/leads — leads attributed to this partner's referral code
router.get('/leads', async (req, res, next) => {
  try {
    const partner = await getMyPartner(req.user.sub)
    if (!partner) return res.status(404).json({ ok: false, error: 'No partner profile linked to this account' })
    const { rows } = await q(
      `SELECT id, full_name, email, interest, status, created_at
         FROM leads WHERE referral_code = $1 ORDER BY created_at DESC`,
      [partner.code]
    )
    res.json({ ok: true, leads: rows })
  } catch (e) { next(e) }
})

// GET /api/partner-portal/allocations — pre-launch unit blocks reserved for this partner
router.get('/allocations', async (req, res, next) => {
  try {
    const partner = await getMyPartner(req.user.sub)
    if (!partner) return res.status(404).json({ ok: false, error: 'No partner profile linked to this account' })
    const { rows } = await q(
      `SELECT a.id, a.units_allocated, a.units_claimed, a.note, a.created_at,
              p.name AS project_name, p.slug AS project_slug
         FROM partner_allocations a JOIN projects p ON p.id = a.project_id
        WHERE a.partner_id = $1 ORDER BY a.created_at DESC`,
      [partner.id]
    )
    res.json({ ok: true, allocations: rows })
  } catch (e) { next(e) }
})

// GET /api/partner-portal/commissions — this partner's own commission ledger
router.get('/commissions', async (req, res, next) => {
  try {
    const partner = await getMyPartner(req.user.sub)
    if (!partner) return res.status(404).json({ ok: false, error: 'No partner profile linked to this account' })
    const { rows } = await q(
      `SELECT c.id, c.sale_price_inr, c.commission_rate_pct, c.commission_amount_inr, c.status, c.created_at, c.paid_at,
              un.unit_label, p.name AS project_name
         FROM commissions c
         JOIN units un ON un.id = c.unit_id
         JOIN projects p ON p.id = un.project_id
        WHERE c.partner_id = $1 ORDER BY c.created_at DESC`,
      [partner.id]
    )
    res.json({ ok: true, commissions: rows })
  } catch (e) { next(e) }
})

export default router
