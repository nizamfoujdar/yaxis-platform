import { randomUUID } from 'crypto'
import { mkdir, writeFile } from 'fs/promises'
import path from 'path'
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'
import sharp from 'sharp'

// Project photo storage. Same log-until-configured shape as billing.js/mailer.js:
// until S3_BUCKET + S3_ACCESS_KEY_ID + S3_SECRET_ACCESS_KEY are set, uploads are
// written to backend/uploads/ and served by this API at /uploads (see server.js)
// — fully demoable, but files live on local disk and vanish on redeploy. Point
// this at Cloudflare R2 (S3-compatible, no egress fees) or AWS S3 to go live;
// no route or Admin.tsx changes needed, just env vars.
const {
  S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY,
  S3_PUBLIC_URL_BASE, S3_FORCE_PATH_STYLE,
} = process.env

const configured = !!(S3_BUCKET && S3_ACCESS_KEY_ID && S3_SECRET_ACCESS_KEY)

const client = configured
  ? new S3Client({
      region: S3_REGION || 'auto',
      endpoint: S3_ENDPOINT || undefined,
      forcePathStyle: S3_FORCE_PATH_STYLE === 'true',
      credentials: { accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY },
    })
  : null

const UPLOAD_ROOT = path.join(process.cwd(), 'uploads')

// Image kinds get resized/re-encoded so a buyer never downloads an unoptimized
// phone photo; PDFs (brochures) pass through untouched. Falls back to the raw
// buffer if sharp can't decode the input, so an odd format never blocks an upload.
const IMAGE_KINDS = new Set(['hero', 'gallery', 'floor_plan', 'walkthrough'])

async function processImage(buffer, mimetype, kind) {
  if (!IMAGE_KINDS.has(kind) || !mimetype?.startsWith('image/')) {
    return { buffer, mimetype, ext: extFromMime(mimetype) }
  }
  try {
    const out = await sharp(buffer)
      .rotate() // respect EXIF orientation before resizing
      .resize({ width: 1600, withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer()
    return { buffer: out, mimetype: 'image/webp', ext: 'webp' }
  } catch (e) {
    console.warn(`[storage] sharp could not process this ${kind} upload (${e.message}) — storing the original file instead`)
    return { buffer, mimetype, ext: extFromMime(mimetype) }
  }
}

function extFromMime(mimetype) {
  const map = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'application/pdf': 'pdf' }
  return map[mimetype] || 'bin'
}

// uploadProjectImage({ buffer, mimetype, projectId, kind }) → { url }
export async function uploadProjectImage({ buffer, mimetype, projectId, kind }) {
  const { buffer: out, mimetype: outMime, ext } = await processImage(buffer, mimetype, kind)
  const key = `projects/${projectId}/${kind}/${randomUUID()}.${ext}`

  if (!configured) {
    console.log('[storage] no S3/R2 configured — saving upload locally to ./uploads (not suitable for production)')
    const filePath = path.join(UPLOAD_ROOT, key)
    await mkdir(path.dirname(filePath), { recursive: true })
    await writeFile(filePath, out)
    return { url: `/uploads/${key}` }
  }

  await client.send(new PutObjectCommand({
    Bucket: S3_BUCKET,
    Key: key,
    Body: out,
    ContentType: outMime,
  }))
  const base = S3_PUBLIC_URL_BASE || `${S3_ENDPOINT}/${S3_BUCKET}`
  return { url: `${base.replace(/\/$/, '')}/${key}` }
}

export const storageConfigured = configured
