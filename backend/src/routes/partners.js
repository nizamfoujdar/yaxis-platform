import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

function slugifyCode(input) {
  return input.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

// GET /api/partners  (admin/staff only) — includes attributed lead counts
router.get('/', requireAuth('admin', 'staff'), async (_req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT p.id, p.name, p.code, p.contact_email, p.contact_phone, p.active, p.created_at,
              p.owner_user_id, u.email AS owner_email,
              COALESCE(l.n, 0)::int AS lead_count
         FROM partners p
         LEFT JOIN users u ON u.id = p.owner_user_id
         LEFT JOIN (
           SELECT referral_code, COUNT(*) n FROM leads
            WHERE referral_code IS NOT NULL GROUP BY referral_code
         ) l ON l.referral_code = p.code
        ORDER BY p.created_at DESC`)
    res.json({ ok: true, partners: rows })
  } catch (e) { next(e) }
})

// POST /api/partners  { name, code?, contact_email?, contact_phone?, owner_email? }  (admin/staff only)
// owner_email links (or provisions a passwordless account for) the partner's
// own portal login — same claim-on-signup pattern as units→buyers.
router.post('/', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { name, code, contact_email, contact_phone, owner_email } = req.body || {}
    if (!name) return res.status(400).json({ ok: false, error: 'name is required' })
    const finalCode = slugifyCode(code || name)
    if (!finalCode) return res.status(400).json({ ok: false, error: 'Could not derive a referral code from that name' })

    let ownerId = null
    if (owner_email) {
      const normalizedEmail = owner_email.toLowerCase().trim()
      const existing = await q('SELECT id FROM users WHERE email = $1', [normalizedEmail])
      ownerId = existing.rows[0]?.id
      if (!ownerId) {
        const created = await q(
          `INSERT INTO users (email, full_name, role) VALUES ($1,$2,'channel_partner') RETURNING id`,
          [normalizedEmail, name])
        ownerId = created.rows[0].id
      }
    }

    const { rows } = await q(
      `INSERT INTO partners (name, code, contact_email, contact_phone, owner_user_id) VALUES ($1,$2,$3,$4,$5)
       RETURNING id, name, code, contact_email, contact_phone, active, created_at, owner_user_id`,
      [name, finalCode, contact_email || null, contact_phone || null, ownerId])
    res.status(201).json({ ok: true, partner: { ...rows[0], owner_email: owner_email || null, lead_count: 0 } })
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ ok: false, error: 'That referral code is already in use — choose another.' })
    next(e)
  }
})

// POST /api/partners/:id/active  { active }  (admin/staff only)
router.post('/:id/active', requireAuth('admin', 'staff'), async (req, res, next) => {
  try {
    const { active } = req.body || {}
    const { rows } = await q(
      'UPDATE partners SET active = $1 WHERE id = $2 RETURNING id', [!!active, req.params.id])
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Partner not found' })
    res.json({ ok: true })
  } catch (e) { next(e) }
})

export default router
