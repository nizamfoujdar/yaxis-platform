import bcrypt from 'bcryptjs'
import { ethers } from 'ethers'
import { pool } from '../db/pool.js'
import { withTx, one, many, PropstockError } from './db.js'
import { loadPack, PACK_IDS } from './compliance.js'
import { append } from './evidence.js'
import { requireSandbox } from './sandbox.js'
import { chain, sendOnce, investorRef } from './chain.js'

// Investor identity: registration, KYC cases, custodial wallets and on-chain identity claims.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function register({ email, password, fullName, phone, residency, femaStatus, category = 'retail' }) {
  const pack = loadPack()
  if (!email || !EMAIL_RE.test(email)) throw new PropstockError('Enter a valid email address')
  if (!password || password.length < 10) throw new PropstockError('Password must be at least 10 characters')
  if (!fullName?.trim()) throw new PropstockError('Full name is required')
  if (!residency || !/^[A-Z]{2}$/.test(residency)) throw new PropstockError('Residency must be a 2-letter country code')
  if (!['resident', 'nri', 'oci', 'foreign'].includes(femaStatus)) throw new PropstockError('Choose resident, NRI, OCI or foreign')
  if (femaStatus === 'resident' && residency !== 'IN') throw new PropstockError('Resident Indians must have residency IN')
  if (!['retail', 'accredited'].includes(category)) throw new PropstockError('Category must be retail or accredited')

  return withTx(async (db) => {
    const exists = await one(db, 'SELECT 1 FROM users WHERE email = $1', [email.toLowerCase()])
    if (exists) throw new PropstockError('An account with this email already exists', 409, 'email_taken')
    const hash = await bcrypt.hash(password, 10)
    const user = await one(db,
      `INSERT INTO users (email, full_name, phone, country, role, password_hash)
       VALUES ($1,$2,$3,$4,'investor',$5) RETURNING id, email, full_name, role`,
      [email.toLowerCase(), fullName.trim(), phone || null, residency, hash])
    const investor = await one(db,
      `INSERT INTO ps_identity.investors (user_id, residency, fema_status, category)
       VALUES ($1,$2,$3,$4) RETURNING *`, [user.id, residency, femaStatus, category])
    await append(db, { actor: user.email, action: 'investor.registered', subject: `investor:${investor.id}`,
      payload: { residency, femaStatus, category, pack: pack.version } })
    return { user, investor }
  })
}

export async function investorForUser(db, userId) {
  return one(db, 'SELECT * FROM ps_identity.investors WHERE user_id = $1', [userId])
}

export async function walletOf(db, investorId) {
  return one(db, 'SELECT * FROM ps_identity.wallets WHERE investor_id = $1 ORDER BY created_at LIMIT 1', [investorId])
}

/**
 * KYC documents for an investor: the base set from the first pack that onboards this FEMA
 * status (Rail C for residents, NRIs and OCIs; Rail B for foreign investors), plus proof of
 * accreditation for investors who declare it (Rail B is accredited-only).
 */
export function requiredDocuments(femaStatus, category = 'retail') {
  const packs = PACK_IDS.map((id) => loadPack(id))
  const base = packs.find((p) => p.requiredKycDocuments[femaStatus])?.requiredKycDocuments[femaStatus] || []
  const accreditation = packs.find((p) => p.accreditationDocument)?.accreditationDocument
  return category === 'retail' || !accreditation ? base : [...base, accreditation]
}

/** ISO-3166 numeric code for the on-chain identity, from any pack that knows the country. */
function countryCode(residency) {
  for (const id of PACK_IDS) {
    const code = loadPack(id).countryNumeric[residency]
    if (code) return code
  }
  return null
}

/** Investor submits KYC: document types plus sha256 of each file (files stay off-ledger). */
export async function submitKyc(investorId, documents) {
  requireSandbox('KYC verification')
  return withTx(async (db) => {
    const inv = await one(db, 'SELECT * FROM ps_identity.investors WHERE id = $1 FOR UPDATE', [investorId])
    if (!inv) throw new PropstockError('Investor not found', 404, 'not_found')
    if (inv.kyc_status === 'approved') throw new PropstockError('KYC is already approved', 409, 'kyc_done')
    const required = requiredDocuments(inv.fema_status, inv.category)
    const provided = new Set((documents || []).map((d) => d.type))
    const missing = required.filter((t) => !provided.has(t))
    if (missing.length) throw new PropstockError(`Missing documents: ${missing.join(', ')}`, 400, 'kyc_incomplete', missing)
    for (const d of documents) {
      if (!/^[0-9a-f]{64}$/.test(d.sha256 || '')) throw new PropstockError(`Document ${d.type} needs a sha256 hash`)
    }
    const kc = await one(db,
      `INSERT INTO ps_identity.kyc_cases (investor_id, provider, documents) VALUES ($1,'simulated',$2) RETURNING *`,
      [investorId, JSON.stringify(documents.map((d) => ({ type: d.type, sha256: d.sha256 })))])
    await db.query(`UPDATE ps_identity.investors SET kyc_status = 'submitted' WHERE id = $1`, [investorId])
    await append(db, { actor: `investor:${investorId}`, action: 'kyc.submitted', subject: `kyc:${kc.id}`,
      payload: { documents: documents.map((d) => d.type) } })
    return kc
  })
}

function deriveAddress(index) {
  const phrase = process.env.PROPSTOCK_WALLET_MNEMONIC
  if (!phrase) throw new PropstockError('PROPSTOCK_WALLET_MNEMONIC is not set; custodial wallets cannot be created', 503, 'custody_unavailable')
  return ethers.HDNodeWallet.fromPhrase(phrase, undefined, `m/44'/60'/1'/0/${index}`).address
}

async function ensureWallet(db, investorId) {
  const existing = await walletOf(db, investorId)
  if (existing) return existing
  await db.query(`SELECT pg_advisory_xact_lock(hashtext('ps_identity.wallets'))`)
  const next = await one(db, 'SELECT COALESCE(MAX(hd_index), -1) + 1 AS i FROM ps_identity.wallets')
  const address = deriveAddress(Number(next.i))
  return one(db,
    `INSERT INTO ps_identity.wallets (investor_id, address, hd_index) VALUES ($1,$2,$3) RETURNING *`,
    [investorId, address, next.i])
}

/** Ops decision on a KYC case. Approval creates the custodial wallet and its on-chain identity. */
export async function decideKyc(caseId, { approve, reviewer, note }) {
  requireSandbox('KYC verification')
  const pack = loadPack()
  const { inv, wallet, kc } = await withTx(async (db) => {
    const kc = await one(db, 'SELECT * FROM ps_identity.kyc_cases WHERE id = $1 FOR UPDATE', [caseId])
    if (!kc) throw new PropstockError('KYC case not found', 404, 'not_found')
    if (kc.status !== 'submitted') throw new PropstockError(`KYC case is already ${kc.status}`, 409, 'kyc_decided')
    const status = approve ? 'approved' : 'rejected'
    await db.query(
      `UPDATE ps_identity.kyc_cases SET status = $1, reviewer = $2, decision_note = $3, decided_at = now() WHERE id = $4`,
      [status, reviewer, note || null, caseId])
    const inv = await one(db,
      `UPDATE ps_identity.investors SET kyc_status = $1,
         kyc_expires_at = CASE WHEN $1 = 'approved' THEN now() + make_interval(days => $2) ELSE kyc_expires_at END
       WHERE id = $3 RETURNING *`, [status, pack.kycValidityDays, kc.investor_id])
    const wallet = approve ? await ensureWallet(db, inv.id) : null
    await append(db, { actor: reviewer, action: `kyc.${status}`, subject: `kyc:${caseId}`,
      payload: { investor: inv.id, wallet: wallet?.address, note: note || null } })
    return { inv, wallet, kc }
  })
  if (approve) await syncOnchainIdentity(inv, wallet)
  return { case: { ...kc, status: approve ? 'approved' : 'rejected' }, investor: inv, wallet }
}

/** Registers or refreshes the investor's on-chain identity (country + KYC expiry). */
export async function syncOnchainIdentity(inv, wallet) {
  const c = chain()
  const country = countryCode(inv.residency)
  if (!country) throw new PropstockError(`No ISO numeric code configured for ${inv.residency}`, 500, 'pack_incomplete')
  const expiry = Math.floor(new Date(inv.kyc_expires_at).getTime() / 1000)
  const id = await c.registry.identityOf(wallet.address)
  if (!id.exists) {
    await sendOnce(`identity:register:${wallet.address}`, 'identity.register', wallet.address,
      () => c.registry.registerIdentity(wallet.address, investorRef(inv.id), country, expiry))
  } else {
    await sendOnce(`identity:update:${wallet.address}:${expiry}`, 'identity.update', wallet.address,
      () => c.registry.updateIdentity(wallet.address, country, expiry))
  }
  await pool.query('UPDATE ps_identity.wallets SET onchain_registered = true WHERE id = $1', [wallet.id])
}

export async function kycQueue(db) {
  return many(db,
    `SELECT k.id, k.status, k.documents, k.created_at, i.id AS investor_id, i.residency, i.fema_status,
            u.full_name, u.email
       FROM ps_identity.kyc_cases k
       JOIN ps_identity.investors i ON i.id = k.investor_id
       JOIN users u ON u.id = i.user_id
      ORDER BY (k.status = 'submitted') DESC, k.created_at DESC LIMIT 100`)
}
