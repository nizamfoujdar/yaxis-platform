import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'
import { notifyUnitOwner } from '../lib/notify.js'
import { ESIGN_CONFIGURED, esignProviderName } from '../lib/esign.js'
import { prepareDocument, putPrivateDocument } from '../lib/privateStorage.js'
import { documentUpload, issueDocumentLink, DOC_PUBLIC_COLS } from '../lib/documentAccess.js'

const router = Router()
router.use(requireAuth('admin', 'staff'))

const DOC_LABELS = {
  title_deed: 'Title deed', ec: 'Encumbrance Certificate', sale_agreement: 'Sale agreement',
  approval: 'Approval', poa: 'Power of Attorney', kyc: 'KYC document',
}

const STATUS_VALUES = ['submitted', 'under_review', 'approved', 'rejected']
const STATUS_LABELS = {
  submitted: 'Submitted', under_review: 'Under review', approved: 'Approved', rejected: 'Rejected',
}

// GET /api/documents — every document with unit/project context, for admin management
router.get('/', async (_req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT ${DOC_PUBLIC_COLS}, d.previous_version_id,
              (EXISTS (SELECT 1 FROM documents nxt WHERE nxt.previous_version_id = d.id)) AS superseded,
              un.id AS unit_id, un.unit_label, p.name AS project_name
         FROM documents d
         LEFT JOIN units un ON un.id = d.unit_id
         LEFT JOIN projects p ON p.id = d.project_id
        ORDER BY d.uploaded_at DESC`
    )
    res.json({ ok: true, documents: rows })
  } catch (e) { next(e) }
})

// GET /api/documents/:id/versions — full lineage, oldest first
router.get('/:id/versions', async (req, res, next) => {
  try {
    // walk backward to the root of the chain, then forward via version number
    let current = req.params.id
    const seen = new Set()
    while (true) {
      const { rows } = await q('SELECT id, previous_version_id FROM documents WHERE id = $1', [current])
      if (!rows.length || seen.has(rows[0].id)) break
      seen.add(rows[0].id)
      if (!rows[0].previous_version_id) break
      current = rows[0].previous_version_id
    }
    const { rows } = await q(
      `WITH RECURSIVE chain AS (
         SELECT id, doc_type, file_url, version, previous_version_id, uploaded_at, file_name, (storage_key IS NOT NULL) AS has_file
           FROM documents WHERE id = $1
         UNION ALL
         SELECT d.id, d.doc_type, d.file_url, d.version, d.previous_version_id, d.uploaded_at, d.file_name, (d.storage_key IS NOT NULL)
           FROM documents d JOIN chain c ON d.previous_version_id = c.id
       )
       SELECT * FROM chain ORDER BY version ASC`,
      [current]
    )
    res.json({ ok: true, versions: rows })
  } catch (e) { next(e) }
})

// Identity and authority documents must be uploaded into private storage —
// a pasted share link is exactly the exposure this replaced.
const UPLOAD_ONLY = new Set(['kyc', 'poa', 'sale_agreement', 'title_deed', 'ec'])

// POST /api/documents  multipart: file + unit_id, project_id?, doc_type, verified?
//                      or JSON { ..., file_url } for a public reference (e.g. an approval on a govt site)
// `verified: true` is a shortcut for admin adding an already-approved document —
// it seeds status='approved' directly instead of starting the review workflow.
// Uploading a doc_type that already exists (and isn't itself superseded) for
// this unit creates a new version linked to it, rather than an unrelated row.
router.post('/', documentUpload, async (req, res, next) => {
  try {
    const { unit_id, project_id, doc_type, file_url } = req.body || {}
    const verified = req.body?.verified === true || req.body?.verified === 'true'
    if (!unit_id || !doc_type) return res.status(400).json({ ok: false, error: 'unit_id and doc_type are required' })
    if (!DOC_LABELS[doc_type]) return res.status(400).json({ ok: false, error: 'Unknown document type' })
    if (!req.file && !file_url) return res.status(400).json({ ok: false, error: 'Attach a file' })
    if (!req.file && UPLOAD_ONLY.has(doc_type)) {
      return res.status(400).json({ ok: false, error: `${DOC_LABELS[doc_type]} must be uploaded as a file, not linked` })
    }
    if (!req.file && !/^https:\/\/\S+$/i.test(file_url)) return res.status(400).json({ ok: false, error: 'Links must start with https://' })
    const unit = await q('SELECT id FROM units WHERE id = $1', [unit_id])
    if (!unit.rows.length) return res.status(404).json({ ok: false, error: 'Unit not found' })

    let stored = null
    if (req.file) {
      let prepared
      try { prepared = await prepareDocument({ buffer: req.file.buffer, originalName: req.file.originalname }) }
      catch (e) { return res.status(400).json({ ok: false, error: e.message }) }
      stored = { ...prepared, key: await putPrivateDocument({ prepared, unitId: unit_id }) }
    }
    const status = verified ? 'approved' : 'submitted'

    const existing = await q(
      `SELECT d.id, d.version FROM documents d
        WHERE d.unit_id = $1 AND d.doc_type = $2
          AND NOT EXISTS (SELECT 1 FROM documents nxt WHERE nxt.previous_version_id = d.id)
        ORDER BY d.version DESC LIMIT 1`,
      [unit_id, doc_type]
    )
    const previousVersionId = existing.rows[0]?.id || null
    const nextVersion = existing.rows[0] ? existing.rows[0].version + 1 : 1

    const { rows } = await q(
      `INSERT INTO documents (unit_id, project_id, doc_type, file_url, verified, verified_at, status, version, previous_version_id,
                              storage_key, file_name, mime_type, size_bytes, sha256, uploaded_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
       RETURNING id, doc_type, file_url, verified, verified_at, status, reviewer_note, uploaded_at, version, previous_version_id,
                 file_name, mime_type, size_bytes, (storage_key IS NOT NULL) AS has_file`,
      [unit_id, project_id || null, doc_type, stored ? null : file_url, verified, verified ? new Date() : null, status, nextVersion, previousVersionId,
       stored?.key || null, stored?.fileName || null, stored?.mimeType || null, stored?.sizeBytes || null, stored?.sha256 || null, req.user.sub || null]
    )
    await notifyUnitOwner(unit_id, {
      subject: previousVersionId ? `An updated document is ready in your Y-AXIS portal` : `A new document is ready in your Y-AXIS portal`,
      text: `Hi {{name}},\n\n${previousVersionId ? `An updated version (v${nextVersion})` : 'A new document'} — ${DOC_LABELS[doc_type] || doc_type} — has been added to your property's document vault. Log in to your portal to view it.\n\n— Y-AXIS`,
    })
    res.status(201).json({ ok: true, document: rows[0] })
  } catch (e) { next(e) }
})

// GET /api/documents/:id/link — a short-lived link to open the document (logged)
router.get('/:id/link', async (req, res, next) => {
  try {
    const { rows } = await q('SELECT id, file_url, storage_key, file_name, mime_type FROM documents WHERE id = $1', [req.params.id])
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Document not found' })
    res.json({ ok: true, ...(await issueDocumentLink(rows[0], req)) })
  } catch (e) { next(e) }
})

// GET /api/documents/:id/access-log — who opened this document, newest first
router.get('/:id/access-log', async (req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT a.accessed_at, a.role, a.ip, u.full_name, u.email
         FROM document_access_log a LEFT JOIN users u ON u.id = a.user_id
        WHERE a.document_id = $1 ORDER BY a.accessed_at DESC LIMIT 100`, [req.params.id])
    res.json({ ok: true, entries: rows })
  } catch (e) { next(e) }
})

// POST /api/documents/:id/signature-request  { signer_name, signer_email }
// Non-binding — see lib/esign.js. Notifies the buyer to review & "sign" in
// their portal, clearly labeled as a demo signature until a real provider is connected.
router.post('/:id/signature-request', async (req, res, next) => {
  try {
    const { signer_name, signer_email } = req.body || {}
    if (!signer_name || !signer_email) {
      return res.status(400).json({ ok: false, error: 'signer_name and signer_email are required' })
    }
    const doc = await q('SELECT id, unit_id, doc_type FROM documents WHERE id = $1', [req.params.id])
    if (!doc.rows.length) return res.status(404).json({ ok: false, error: 'Document not found' })

    const { rows } = await q(
      `INSERT INTO signature_requests (document_id, unit_id, signer_name, signer_email, provider)
       VALUES ($1,$2,$3,$4,$5) RETURNING id, status, provider, signed_at, created_at`,
      [doc.rows[0].id, doc.rows[0].unit_id, signer_name, signer_email, esignProviderName()]
    )
    await notifyUnitOwner(doc.rows[0].unit_id, {
      subject: `Please review & sign: ${DOC_LABELS[doc.rows[0].doc_type] || doc.rows[0].doc_type}`,
      text: `Hi {{name}},\n\nA document is ready for your signature — ${DOC_LABELS[doc.rows[0].doc_type] || doc.rows[0].doc_type}. Log in to your portal to review and sign.${ESIGN_CONFIGURED ? '' : '\n\nNote: this is a demo signature flow, not a legally binding e-signature — no provider is connected yet.'}\n\n— Y-AXIS`,
    })
    res.status(201).json({ ok: true, request: rows[0] })
  } catch (e) { next(e) }
})

// GET /api/documents/:id/signature-requests
router.get('/:id/signature-requests', async (req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT id, signer_name, signer_email, status, provider, signed_at, created_at
         FROM signature_requests WHERE document_id = $1 ORDER BY created_at DESC`,
      [req.params.id]
    )
    res.json({ ok: true, requests: rows })
  } catch (e) { next(e) }
})

// PATCH /api/documents/:id/status  { status, reviewer_note? }
// Drives the KYC/PoA review workflow: submitted → under_review → approved | rejected.
// `verified` stays in sync so the existing document-vault badge keeps working unchanged.
router.patch('/:id/status', async (req, res, next) => {
  try {
    const { status, reviewer_note } = req.body || {}
    if (!STATUS_VALUES.includes(status)) {
      return res.status(400).json({ ok: false, error: `status must be one of ${STATUS_VALUES.join(', ')}` })
    }
    const approved = status === 'approved'
    const { rows } = await q(
      `UPDATE documents SET status = $1, reviewer_note = $2, verified = $3, verified_at = CASE WHEN $3 THEN now() ELSE NULL END
       WHERE id = $4 RETURNING id, unit_id, doc_type, verified, verified_at, status, reviewer_note`,
      [status, reviewer_note || null, approved, req.params.id]
    )
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Document not found' })
    const doc = rows[0]
    await notifyUnitOwner(doc.unit_id, {
      subject: `Your ${DOC_LABELS[doc.doc_type] || doc.doc_type} is now ${STATUS_LABELS[status]}`,
      text: `Hi {{name}},\n\nYour ${DOC_LABELS[doc.doc_type] || doc.doc_type} has moved to: ${STATUS_LABELS[status]}.${reviewer_note ? `\n\nNote from our team: ${reviewer_note}` : ''}\n\nLog in to your portal to see details.\n\n— Y-AXIS`,
    })
    res.json({ ok: true, document: doc })
  } catch (e) { next(e) }
})

export default router
