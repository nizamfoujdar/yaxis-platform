import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'
import { notifyUnitOwner } from '../lib/notify.js'

const router = Router()
router.use(requireAuth('admin', 'staff'))

// GET /api/escrow?unit_id= — every escrow transaction, optionally scoped to one unit
router.get('/', async (req, res, next) => {
  try {
    const { unit_id } = req.query
    const { rows } = await q(
      `SELECT e.*, un.unit_label, p.name AS project_name, u.full_name AS owner_name, u.email AS owner_email
         FROM escrow_transactions e
         JOIN units un ON un.id = e.unit_id
         JOIN projects p ON p.id = un.project_id
         LEFT JOIN users u ON u.id = un.owner_id
        ${unit_id ? 'WHERE e.unit_id = $1' : ''}
        ORDER BY e.created_at DESC`,
      unit_id ? [unit_id] : []
    )
    res.json({ ok: true, transactions: rows })
  } catch (e) { next(e) }
})

// PATCH /api/escrow/:id  { status: 'released' | 'refunded', release_note? }
// Release/refund is always a manual admin decision — never automated, even
// once a real payment gateway is behind chargeEscrow — because "the
// milestone is verified" is a judgment call, not something to fire on a
// database trigger.
router.patch('/:id', async (req, res, next) => {
  try {
    const { status, release_note } = req.body || {}
    if (!['released', 'refunded'].includes(status)) {
      return res.status(400).json({ ok: false, error: 'status must be released or refunded' })
    }
    const existing = await q('SELECT status FROM escrow_transactions WHERE id = $1', [req.params.id])
    if (!existing.rows.length) return res.status(404).json({ ok: false, error: 'Transaction not found' })
    if (existing.rows[0].status !== 'held') {
      return res.status(400).json({ ok: false, error: `This transaction is already ${existing.rows[0].status}.` })
    }
    const { rows } = await q(
      `UPDATE escrow_transactions SET status = $1, release_note = $2, released_at = now()
       WHERE id = $3 RETURNING *`,
      [status, release_note || null, req.params.id]
    )
    const txn = rows[0]
    await notifyUnitOwner(txn.unit_id, {
      subject: status === 'released' ? `Escrow funds released` : `Escrow funds refunded`,
      text: status === 'released'
        ? `Hi {{name}},\n\n₹${Number(txn.amount_inr).toLocaleString('en-IN')} held in escrow for "${txn.milestone}" has been released.${release_note ? ` Note: ${release_note}` : ''}\n\n— Y-AXIS`
        : `Hi {{name}},\n\n₹${Number(txn.amount_inr).toLocaleString('en-IN')} held in escrow for "${txn.milestone}" has been refunded to you.${release_note ? ` Note: ${release_note}` : ''}\n\n— Y-AXIS`,
    })
    res.json({ ok: true, transaction: txn })
  } catch (e) { next(e) }
})

export default router
