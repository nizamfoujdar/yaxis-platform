import { generateSecret, generateURI, generate, verify } from 'otplib'
import QRCode from 'qrcode'
import crypto from 'crypto'

const ISSUER = 'Y-AXIS Proptech'

export function newSecret() {
  return generateSecret()
}

export function otpauthUri(email, secret) {
  return generateURI({ issuer: ISSUER, label: email, secret })
}

export async function qrDataUrl(otpauth) {
  return QRCode.toDataURL(otpauth)
}

// Exposed for tests/debugging — not used in the verification flow itself.
export async function currentToken(secret) {
  return generate({ secret })
}

export async function verifyTotp(token, secret) {
  if (!token || !secret) return false
  try {
    const result = await verify({ secret, token: String(token).trim() })
    return !!result.valid
  } catch {
    return false
  }
}

export function generateBackupCodes(count = 8) {
  return Array.from({ length: count }, () => crypto.randomBytes(5).toString('hex').toUpperCase())
}
