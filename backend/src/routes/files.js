import { Router } from 'express'
import { q } from '../db/pool.js'
import { verifyLocalLinkToken, readLocalFile, contentDisposition } from '../lib/privateStorage.js'

// GET /api/files/:token — serves a privately stored document when storage is
// the local-disk fallback. The token is the authorisation: it's issued only by
// the owner/staff link endpoints (which log the access), names one document,
// and expires in minutes. With a private S3/R2 bucket configured, links point
// at the bucket instead and this route always 404s.
const router = Router()

const expired = (res) => res.status(404).type('text/plain').send('This link has expired or is invalid. Go back and open the document again.')

router.get('/:token', async (req, res, next) => {
  try {
    const documentId = verifyLocalLinkToken(req.params.token)
    if (!documentId) return expired(res)
    const { rows } = await q('SELECT storage_key, file_name, mime_type FROM documents WHERE id = $1 AND storage_key IS NOT NULL', [documentId])
    const buffer = rows.length ? await readLocalFile(rows[0].storage_key) : null
    if (!buffer) return expired(res)
    const fileName = rows[0].file_name || 'document'
    res.set({
      'Content-Type': rows[0].mime_type,
      'Content-Disposition': contentDisposition(fileName),
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    })
    res.send(buffer)
  } catch (e) { next(e) }
})

export default router
