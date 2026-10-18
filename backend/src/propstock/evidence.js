import { createHash } from 'node:crypto'
import { one, many, canonical } from './db.js'

// Hash-chained evidence log (architecture §9.2, methodology P7). Each record's hash covers the
// previous hash, so editing or deleting any row breaks every hash after it. Written in the
// caller's transaction, so evidence exists exactly when the business change commits.

export const GENESIS = '0'.repeat(64)
const sha256 = (s) => createHash('sha256').update(s).digest('hex')

export function hashRecord(prevHash, { actor, action, subject, payload, at }) {
  return sha256(prevHash + canonical({ actor, action, subject, payload, at }))
}

export async function append(db, { actor, action, subject, payload = {} }) {
  // Serialise appends so two transactions cannot chain onto the same predecessor.
  await db.query(`SELECT pg_advisory_xact_lock(hashtext('ps_compliance.evidence'))`)
  const last = await one(db, 'SELECT hash FROM ps_compliance.evidence ORDER BY seq DESC LIMIT 1')
  const prevHash = last ? last.hash : GENESIS
  const at = new Date().toISOString()
  const clean = JSON.parse(JSON.stringify(payload, (_k, v) => (typeof v === 'bigint' ? v.toString() : v)))
  const hash = hashRecord(prevHash, { actor, action, subject, payload: clean, at })
  const row = await one(db,
    `INSERT INTO ps_compliance.evidence (actor, action, subject, payload, prev_hash, hash, at)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING seq, hash`,
    [actor, action, subject, JSON.stringify(clean), prevHash, hash, at])
  return row
}

/** Recomputes the whole chain. Returns { ok, checked, brokenAt }. */
export async function verifyChain(db) {
  const rows = await many(db, 'SELECT seq, actor, action, subject, payload, prev_hash, hash, at FROM ps_compliance.evidence ORDER BY seq')
  let prev = GENESIS
  for (const r of rows) {
    const at = new Date(r.at).toISOString()
    const expect = hashRecord(prev, { actor: r.actor, action: r.action, subject: r.subject, payload: r.payload, at })
    if (r.prev_hash !== prev || r.hash !== expect) return { ok: false, checked: rows.length, brokenAt: Number(r.seq) }
    prev = r.hash
  }
  return { ok: true, checked: rows.length, brokenAt: null, head: prev }
}

/** Binary Merkle root over hex hashes (duplicate last node on odd levels). */
export function merkleRoot(hashes) {
  if (hashes.length === 0) return GENESIS
  let level = hashes.slice()
  while (level.length > 1) {
    const next = []
    for (let i = 0; i < level.length; i += 2) {
      const right = level[i + 1] ?? level[i]
      next.push(sha256(level[i] + right))
    }
    level = next
  }
  return level[0]
}

export async function recent(db, limit = 50) {
  return many(db,
    'SELECT seq, actor, action, subject, payload, hash, at FROM ps_compliance.evidence ORDER BY seq DESC LIMIT $1', [limit])
}
