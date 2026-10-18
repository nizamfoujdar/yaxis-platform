import multer from 'multer'
import { q } from '../db/pool.js'
import { MAX_DOCUMENT_BYTES, LINK_TTL_SECONDS, signedDocumentLink } from './privateStorage.js'

// Shared by the admin documents route and the client portal: accepting a
// document upload, and handing out a short-lived link to open one (logged).

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_DOCUMENT_BYTES, files: 1 } })

// Single optional file field "file"; multer's own errors become clean 400s.
export function documentUpload(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (!err) return next()
    const error = err.code === 'LIMIT_FILE_SIZE' ? 'Files can be up to 10 MB.'
      : err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FILE_COUNT' ? 'Upload one file at a time.'
      : 'The upload could not be read.'
    res.status(400).json({ ok: false, error })
  })
}

// Columns safe to return to a client or staff list — never storage_key.
export const DOC_PUBLIC_COLS = `d.id, d.doc_type, d.file_url, d.verified, d.verified_at, d.status, d.reviewer_note,
  d.uploaded_at, d.version, d.file_name, d.mime_type, d.size_bytes, (d.storage_key IS NOT NULL) AS has_file`

// A link to open the document. Stored files get a signed link that expires;
// legacy/public-reference rows return their saved URL. Every open is logged.
export async function issueDocumentLink(doc, req) {
  await q(
    `INSERT INTO document_access_log (document_id, user_id, role, ip) VALUES ($1, $2, $3, $4)`,
    [doc.id, req.user?.sub || null, req.user?.role || null, req.ip || null])
  if (!doc.storage_key) return { url: doc.file_url, expires_in: null }
  const url = await signedDocumentLink({ documentId: doc.id, storageKey: doc.storage_key, fileName: doc.file_name || 'document', mimeType: doc.mime_type })
  return { url, expires_in: LINK_TTL_SECONDS }
}
