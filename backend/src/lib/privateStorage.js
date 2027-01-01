import { createHash, createHmac, randomUUID } from 'crypto'
import { mkdir, readFile, writeFile } from 'fs/promises'
import path from 'path'
import jwt from 'jsonwebtoken'
import sharp from 'sharp'
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'

// Private storage for client documents — KYC, Power of Attorney, title deeds,
// sale agreements. Deliberately separate from lib/storage.js, which holds
// project photos that are public by design.
//
// Files are never reachable by a guessable or permanent URL. To open one, an
// authorised route (the unit's owner, or staff) asks for a link and gets one
// that expires in LINK_TTL_SECONDS:
//   - S3/R2 (S3_PRIVATE_BUCKET set): a presigned GET on a bucket with no
//     public access. Use a bucket of its own — never the public photo bucket.
//   - otherwise: files sit in backend/private-uploads/ (not served statically,
//     gitignored) and the link is /api/files/<signed token>. The token carries
//     only the document id — no filename or path ends up in URLs, browser
//     history or logs. Fine for dev; on a real server set the bucket, since
//     local disk is lost on redeploy.
const {
  S3_ENDPOINT, S3_REGION, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_FORCE_PATH_STYLE,
  S3_PRIVATE_BUCKET, JWT_SECRET,
} = process.env

export const LINK_TTL_SECONDS = 300
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024

const s3Configured = !!(S3_PRIVATE_BUCKET && S3_ACCESS_KEY_ID && S3_SECRET_ACCESS_KEY)
const client = s3Configured
  ? new S3Client({
      region: S3_REGION || 'auto',
      endpoint: S3_ENDPOINT || undefined,
      forcePathStyle: S3_FORCE_PATH_STYLE === 'true',
      credentials: { accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY },
    })
  : null

// PRIVATE_UPLOAD_DIR overrides the folder (the test suite uses a temp dir).
const LOCAL_ROOT = path.resolve(process.env.PRIVATE_UPLOAD_DIR || path.join(process.cwd(), 'private-uploads'))

// File links are signed with a key derived from JWT_SECRET rather than the
// secret itself, so a file token can never be replayed as a login token.
const LINK_KEY = createHmac('sha256', JWT_SECRET || '').update('yaxis:document-file-links').digest()

// Identify the file from its bytes, not the client-supplied MIME type or
// extension — a renamed .html or .svg must not be stored and served back.
function sniff(buffer) {
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString('latin1') === '%PDF-') return { mime: 'application/pdf', ext: 'pdf' }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' }
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: 'png' }
  if (buffer.length >= 12 && buffer.subarray(4, 8).toString('latin1') === 'ftyp' && /^(heic|heix|mif1|msf1)/.test(buffer.subarray(8, 12).toString('latin1'))) return { heic: true }
  return null
}

// A filename for display and downloads only — never used as a storage path.
function safeName(original, ext) {
  const base = String(original || 'document').replace(/\.[^.]*$/, '').replace(/[^\w .()-]+/g, '_').trim().slice(0, 80) || 'document'
  return `${base}.${ext}`
}

// Validate and prepare an uploaded file. Throws an Error with a
// user-presentable message when the file isn't acceptable.
export async function prepareDocument({ buffer, originalName }) {
  if (!buffer?.length) throw new Error('The file is empty.')
  if (buffer.length > MAX_DOCUMENT_BYTES) throw new Error('Files can be up to 10 MB.')
  const kind = sniff(buffer)
  if (kind?.heic) throw new Error('iPhone HEIC photos aren\'t supported — please export the photo as JPG, or scan the document to PDF.')
  if (!kind) throw new Error('Please upload a PDF, JPG or PNG file.')

  let out = buffer
  if (kind.mime !== 'application/pdf') {
    // Re-encoding drops all metadata — including the GPS location a phone
    // embeds in a photo of a passport — and normalises orientation. Quality
    // stays high so small print on an ID remains legible.
    try {
      out = await sharp(buffer).rotate().resize({ width: 3000, height: 3000, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 90, mozjpeg: true }).toBuffer()
      kind.mime = 'image/jpeg'; kind.ext = 'jpg'
    } catch {
      throw new Error('That image couldn\'t be read. Please try another file, or upload a PDF.')
    }
  }
  return {
    buffer: out,
    mimeType: kind.mime,
    fileName: safeName(originalName, kind.ext),
    sizeBytes: out.length,
    sha256: createHash('sha256').update(out).digest('hex'),
    ext: kind.ext,
  }
}

// Store a prepared document; returns its storage key.
export async function putPrivateDocument({ prepared, unitId }) {
  const key = `documents/${unitId}/${randomUUID()}.${prepared.ext}`
  if (s3Configured) {
    await client.send(new PutObjectCommand({ Bucket: S3_PRIVATE_BUCKET, Key: key, Body: prepared.buffer, ContentType: prepared.mimeType }))
  } else {
    const filePath = localPath(key)
    await mkdir(path.dirname(filePath), { recursive: true })
    await writeFile(filePath, prepared.buffer, { mode: 0o600 })
  }
  return key
}

function localPath(key) {
  const resolved = path.resolve(LOCAL_ROOT, key)
  if (!resolved.startsWith(LOCAL_ROOT + path.sep)) throw new Error('Invalid storage key')
  return resolved
}

export const contentDisposition = (fileName) =>
  `inline; filename="${fileName.replace(/[^\x20-\x7e]|"/g, '_')}"; filename*=UTF-8''${encodeURIComponent(fileName)}`

// A link to open the document, valid for LINK_TTL_SECONDS.
export async function signedDocumentLink({ documentId, storageKey, fileName, mimeType }) {
  if (s3Configured) {
    return getSignedUrl(client, new GetObjectCommand({
      Bucket: S3_PRIVATE_BUCKET, Key: storageKey,
      ResponseContentType: mimeType, ResponseContentDisposition: contentDisposition(fileName),
      ResponseCacheControl: 'private, no-store',
    }), { expiresIn: LINK_TTL_SECONDS })
  }
  const token = jwt.sign({ d: documentId }, LINK_KEY, { expiresIn: LINK_TTL_SECONDS, audience: 'document-file' })
  return `/api/files/${token}`
}

// Local-disk fallback: the document id a link token was issued for, or null
// if the token is bad, expired, or storage is S3 (links point at the bucket).
export function verifyLocalLinkToken(token) {
  if (s3Configured) return null
  try { return jwt.verify(token, LINK_KEY, { audience: 'document-file' }).d || null } catch { return null }
}

export async function readLocalFile(storageKey) {
  try { return await readFile(localPath(storageKey)) } catch { return null }
}

export const privateStorageMode = s3Configured ? 's3' : 'local'
