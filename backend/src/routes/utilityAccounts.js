import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'
import { notifyUnitOwner } from '../lib/notify.js'
import { chargeUtilityBill } from '../lib/billing.js'

const router = Router()
router.use(requireAuth('admin', 'staff'))

// GET /api/utility-accounts?unit_id= — registered billers, optionally scoped to one unit
router.get('/', async (req, res, next) => {
  try {
    const { unit_id } = req.query
    const { rows } = await q(
      `SELECT a.*, un.unit_label, p.name AS project_name, u.full_name AS owner_name, u.email AS owner_email
         FROM utility_accounts a
         JOIN units un ON un.id = a.unit_id
         JOIN projects p ON p.id = un.project_id
         LEFT JOIN users u ON u.id = un.owner_id
        ${unit_id ? 'WHERE a.unit_id = $1' : ''}
        ORDER BY a.created_at DESC`,
      unit_id ? [unit_id] : []
    )
    res.json({ ok: true, accounts: rows })
  } catch (e) { next(e) }
})

// GET /api/utility-accounts/bills?unit_id= — bill history, optionally scoped
router.get('/bills', async (req, res, next) => {
  try {
    const { unit_id } = req.query
    const { rows } = await q(
      `SELECT b.*, a.utility_type, un.unit_label, p.name AS project_name
         FROM utility_bills b
         JOIN utility_accounts a ON a.id = b.utility_account_id
         JOIN units un ON un.id = b.unit_id
         JOIN projects p ON p.id = un.project_id
        ${unit_id ? 'WHERE b.unit_id = $1' : ''}
        ORDER BY b.created_at DESC`,
      unit_id ? [unit_id] : []
    )
    res.json({ ok: true, bills: rows })
  } catch (e) { next(e) }
})

// POST /api/utility-accounts/bills  { unit_id, utility_account_id, amount_inr, due_date? }
// Ops posts a bill on the owner's behalf (they receive it locally/via the
// provider portal, since the buyer usually can't). If autopay is on for
// that account, it's paid immediately through the billing.js scaffold;
// otherwise it sits 'due' until paid manually.
router.post('/bills', async (req, res, next) => {
  try {
    const { unit_id, utility_account_id, amount_inr, due_date } = req.body || {}
    const amount = Number(amount_inr)
    if (!unit_id || !utility_account_id || !amount || amount <= 0) {
      return res.status(400).json({ ok: false, error: 'unit_id, utility_account_id and a positive amount_inr are required' })
    }
    const acct = await q('SELECT utility_type, autopay_enabled FROM utility_accounts WHERE id = $1 AND unit_id = $2', [utility_account_id, unit_id])
    if (!acct.rows.length) return res.status(404).json({ ok: false, error: 'Utility account not found for this unit' })
    const { utility_type, autopay_enabled } = acct.rows[0]

    const owner = await q(
      `SELECT u.email FROM units un LEFT JOIN users u ON u.id = un.owner_id WHERE un.id = $1`, [unit_id]
    )
    const ownerEmail = owner.rows[0]?.email

    let status = 'due', provider = 'log', charged = false, paid_at = null
    if (autopay_enabled && ownerEmail) {
      const charge = await chargeUtilityBill({ email: ownerEmail, amountInr: Math.round(amount), utilityType: utility_type })
      status = 'paid'; provider = charge.provider; charged = charge.charged; paid_at = new Date().toISOString()
    }

    const { rows } = await q(
      `INSERT INTO utility_bills (utility_account_id, unit_id, amount_inr, due_date, status, provider, charged, paid_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [utility_account_id, unit_id, Math.round(amount), due_date || null, status, provider, charged, paid_at]
    )
    const bill = rows[0]

    await notifyUnitOwner(unit_id, {
      subject: status === 'paid' ? `A ${utility_type.replace('_', ' ')} bill was auto-paid` : `A new ${utility_type.replace('_', ' ')} bill is due`,
      text: status === 'paid'
        ? `Hi {{name}},\n\n₹${amount.toLocaleString('en-IN')} for your ${utility_type.replace('_', ' ')} bill was auto-paid on your behalf.\n\n— Y-AXIS`
        : `Hi {{name}},\n\nA new ${utility_type.replace('_', ' ')} bill of ₹${amount.toLocaleString('en-IN')} is due${due_date ? ` by ${due_date}` : ''}. Autopay is off for this account — turn it on in your portal, or pay this one manually.\n\n— Y-AXIS`,
    })
    res.status(201).json({ ok: true, bill })
  } catch (e) { next(e) }
})

// PATCH /api/utility-accounts/bills/:id  { status: 'paid' | 'failed' }
// Manual override — e.g. buyer confirmed they paid a 'due' bill out of
// band, or ops is retrying/writing off a failed autopay attempt.
router.patch('/bills/:id', async (req, res, next) => {
  try {
    const { status } = req.body || {}
    if (!['paid', 'failed'].includes(status)) {
      return res.status(400).json({ ok: false, error: 'status must be paid or failed' })
    }
    const { rows } = await q(
      `UPDATE utility_bills SET status = $1, paid_at = CASE WHEN $1 = 'paid' THEN now() ELSE paid_at END
       WHERE id = $2 RETURNING *`,
      [status, req.params.id]
    )
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Bill not found' })
    res.json({ ok: true, bill: rows[0] })
  } catch (e) { next(e) }
})

export default router
