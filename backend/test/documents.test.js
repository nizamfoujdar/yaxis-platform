import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { startApp, client, createUser, createUnit, q } from './helpers.js'
import { signToken } from '../src/middleware/auth.js'

const UPLOAD_DIR = path.resolve(process.env.PRIVATE_UPLOAD_DIR)
let appCtx, req, owner, stranger, admin, unit

const pdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n')
let jpgWithExif

before(async () => {
  await fs.rm(UPLOAD_DIR, { recursive: true, force: true })
  appCtx = await startApp()
  req = client(appCtx.base)
  owner = await createUser()
  stranger = await createUser()
  admin = await createUser({ role: 'admin' })
  unit = await createUnit(owner.id)
  jpgWithExif = await sharp({ create: { width: 400, height: 300, channels: 3, background: '#ccc' } })
    .jpeg().withExif({ IFD0: { Copyright: 'GPS-TEST-MARKER' } }).toBuffer()
})
after(async () => {
  await appCtx.close()
  await fs.rm(UPLOAD_DIR, { recursive: true, force: true })
})

function form(fields, file, name) {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.append(k, v)
  if (file) fd.append('file', new Blob([file]), name)
  return fd
}
const portalUpload = (token, fields, file, name) => req('POST', `/api/portal/units/${unit.id}/documents`, { token, form: form(fields, file, name) })
const adminUpload = (fields, file, name) => req('POST', '/api/documents', { token: admin.token, form: form({ unit_id: unit.id, ...fields }, file, name) })

describe('client uploads', () => {
  it('accepts a PDF and never exposes the storage key', async () => {
    const res = await portalUpload(owner.token, { doc_type: 'kyc' }, pdf, 'my passport.pdf')
    assert.equal(res.status, 201)
    assert.equal(res.body.document.has_file, true)
    assert.equal(res.body.document.file_name, 'my passport.pdf')
    assert.ok(!('storage_key' in res.body.document))
  })

  it('re-encodes photos and strips their metadata (e.g. GPS)', async () => {
    const res = await portalUpload(owner.token, { doc_type: 'poa' }, jpgWithExif, 'poa.jpeg')
    assert.equal(res.status, 201)
    const { storage_key } = (await q('SELECT storage_key FROM documents WHERE id = $1', [res.body.document.id])).rows[0]
    const file = path.join(UPLOAD_DIR, storage_key)
    const stored = await fs.readFile(file)
    assert.equal((await sharp(stored).metadata()).exif, undefined)
    assert.ok(!stored.includes('GPS-TEST-MARKER'))
    assert.equal((await fs.stat(file)).mode & 0o777, 0o600, 'owner-read-only on disk')
  })

  for (const [label, bytes, name, pattern] of [
    ['an HTML file renamed .pdf', Buffer.from('<html><script>alert(1)</script></html>'), 'evil.pdf', /PDF, JPG or PNG/],
    ['an iPhone HEIC photo', Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypheic'), Buffer.alloc(20)]), 'IMG.HEIC', /HEIC/],
    ['a file over 10 MB', Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(11 * 1024 * 1024)]), 'big.pdf', /10 MB/],
  ]) {
    it(`rejects ${label}`, async () => {
      const res = await portalUpload(owner.token, { doc_type: 'kyc' }, bytes, name)
      assert.equal(res.status, 400)
      assert.match(res.body.error, pattern)
    })
  }

  it('no longer accepts pasted links from clients', async () => {
    const res = await portalUpload(owner.token, { doc_type: 'kyc', file_url: 'https://drive.google.com/x' })
    assert.equal(res.status, 400)
  })

  it("won't let someone upload to another person's unit", async () => {
    const res = await portalUpload(stranger.token, { doc_type: 'kyc' }, pdf, 'x.pdf')
    assert.equal(res.status, 404)
  })
})

describe('opening documents', () => {
  let doc
  before(async () => { doc = (await portalUpload(owner.token, { doc_type: 'kyc' }, pdf, 'my passport.pdf')).body.document })

  it('is not reachable at any static path', async () => {
    const { storage_key } = (await q('SELECT storage_key FROM documents WHERE id = $1', [doc.id])).rows[0]
    for (const p of [`/private-uploads/${storage_key}`, `/uploads/${storage_key}`, `/api/private-uploads/${storage_key}`]) {
      assert.equal((await req('GET', p)).status, 404, p)
    }
  })

  it('gives the owner a 5-minute link that serves the file with safe headers', async () => {
    const link = await req('GET', `/api/portal/documents/${doc.id}/link`, { token: owner.token })
    assert.equal(link.status, 200)
    assert.equal(link.body.expires_in, 300)
    assert.match(link.body.url, /^\/api\/files\//)
    const payload = JSON.parse(Buffer.from(link.body.url.split('/').pop().split('.')[1], 'base64url'))
    assert.deepEqual(Object.keys(payload).sort(), ['aud', 'd', 'exp', 'iat'], 'token carries only the document id')

    const file = await req('GET', link.body.url)
    assert.equal(file.status, 200)
    assert.ok(file.body.equals(pdf))
    assert.equal(file.headers.get('content-type'), 'application/pdf')
    assert.equal(file.headers.get('x-content-type-options'), 'nosniff')
    assert.match(file.headers.get('cache-control'), /no-store/)
    assert.match(file.headers.get('content-disposition'), /^inline; filename="my passport.pdf"/)
  })

  it('refuses strangers, anonymous requests and tampered or misused links', async () => {
    assert.equal((await req('GET', `/api/portal/documents/${doc.id}/link`, { token: stranger.token })).status, 404)
    assert.equal((await req('GET', `/api/portal/documents/${doc.id}/link`)).status, 401)
    const { url } = (await req('GET', `/api/portal/documents/${doc.id}/link`, { token: owner.token })).body
    const token = url.split('/').pop()
    assert.equal((await req('GET', `/api/files/${token.slice(0, -3)}${token.endsWith('aaa') ? 'bbb' : 'aaa'}`)).status, 404)
    assert.equal((await req('GET', `/api/portal/units/${unit.id}`, { token })).status, 401, 'a file link is not a login token')
  })

  it('refuses a token for an account that does not exist', async () => {
    const ghost = signToken({ id: '00000000-0000-4000-8000-000000000001', email: 'ghost@yaxis-test.com', role: 'buyer', full_name: 'Ghost' })
    assert.equal((await req('GET', `/api/portal/documents/${doc.id}/link`, { token: ghost })).status, 401)
  })

  it('lists documents with has_file and without storage_key', async () => {
    const res = await req('GET', `/api/portal/units/${unit.id}`, { token: owner.token })
    const listed = (res.body.documents || res.body.unit?.documents || []).find((d) => d.id === doc.id)
    assert.ok(listed)
    assert.equal(listed.has_file, true)
    assert.ok(!('storage_key' in listed))
  })

  it('keeps an access log of owner and staff opens', async () => {
    await req('GET', `/api/documents/${doc.id}/link`, { token: admin.token })
    const log = await req('GET', `/api/documents/${doc.id}/access-log`, { token: admin.token })
    const roles = log.body.entries.map((e) => e.role)
    assert.ok(roles.includes('buyer') && roles.includes('admin'), roles.join(','))
    assert.ok([401, 403].includes((await req('GET', `/api/documents/${doc.id}/link`, { token: owner.token })).status), 'clients cannot use the staff endpoint')
  })
})

describe('staff uploads', () => {
  it('refuses identity and title documents as links, and non-https links', async () => {
    assert.equal((await adminUpload({ doc_type: 'title_deed', file_url: 'https://drive.google.com/x' })).status, 400)
    assert.equal((await adminUpload({ doc_type: 'approval', file_url: 'http://insecure.example/x' })).status, 400)
  })

  it('accepts a public approval link', async () => {
    const res = await adminUpload({ doc_type: 'approval', file_url: 'https://rera.karnataka.gov.in/example' })
    assert.equal(res.status, 201)
    assert.equal(res.body.document.has_file, false)
  })

  it('chains a second upload of the same type as a new version', async () => {
    const v1 = await adminUpload({ doc_type: 'title_deed', verified: 'true' }, pdf, 'Title deed.pdf')
    assert.equal(v1.status, 201)
    assert.equal(v1.body.document.status, 'approved')
    const v2 = await adminUpload({ doc_type: 'title_deed' }, pdf, 'Title deed v2.pdf')
    assert.equal(v2.body.document.version, v1.body.document.version + 1)
  })
})
