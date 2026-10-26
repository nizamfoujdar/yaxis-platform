import { createHash } from 'node:crypto'
import { withTx, one, many, PropstockError, toBig } from './db.js'
import { loadPack, packForRail } from './compliance.js'
import { append, merkleRoot } from './evidence.js'
import { deployClassSuite } from './chain.js'

// Asset origination and the stage-gate lifecycle (methodology §3).

export const GATES = [
  { gate: 0, name: 'Eligibility and rail selection', approver: 'Investment committee + compliance' },
  { gate: 1, name: 'Due diligence sign-off', approver: 'Counsel title opinion, valuers' },
  { gate: 2, name: 'Legal structuring', approver: 'External counsel + trustee' },
  { gate: 3, name: 'Token design review', approver: 'Compliance, contract lead, counsel, trustee' },
  { gate: 4, name: 'Audit and go-live', approver: 'CISO + CTO + compliance' },
  { gate: 5, name: 'Allotment approval', approver: 'Trustee' },
]

// Phase 1 checklist (methodology §3, Phase 1 table).
const DD_TEMPLATE = [
  ['Legal title', '30-year title search and title opinion'],
  ['Legal title', 'Encumbrance certificate (30 years)'],
  ['Legal title', 'Litigation search: civil, NCLT, RERA, revenue'],
  ['Legal title', 'Approvals: building plan, OC/CC, fire, environment'],
  ['Regulatory', 'RERA registration and compliance'],
  ['Regulatory', 'FEMA eligibility of the asset'],
  ['Technical', 'Structural and MEP audit'],
  ['Commercial', 'Lease audit, rent roll and tenant credit'],
  ['Valuation', 'Two independent registered valuations'],
  ['Tax', 'Property tax, GST and stamp duty clearance'],
  ['KYC', 'Seller and sponsor KYC, UBO and sanctions'],
]

const STATUS_BY_GATE = ['dd', 'structuring', 'design', 'build', 'live', 'live']

export async function createAsset({ projectId, name, city, spvName, spvCin, assetStage, rail = 'C_PRIVATE', actor }) {
  if (!name?.trim() || !spvName?.trim()) throw new PropstockError('Asset name and SPV name are required')
  if (!['completed_leased', 'completed_vacant', 'under_construction'].includes(assetStage)) {
    throw new PropstockError('Choose the asset stage')
  }
  // Rail A (SM REIT units) routes to an exchange and is not originated here.
  if (!['C_PRIVATE', 'B_IFSC'].includes(rail)) throw new PropstockError('Rail must be C_PRIVATE or B_IFSC')
  // Rule R7: under-construction assets go to Rail C only.
  if (rail === 'B_IFSC' && assetStage === 'under_construction') {
    throw new PropstockError('Under-construction assets can only be offered on Rail C (private placement)', 400, 'rail_ineligible')
  }
  return withTx(async (db) => {
    if (projectId) {
      const p = await one(db, 'SELECT id FROM projects WHERE id = $1', [projectId])
      if (!p) throw new PropstockError('Project not found', 404, 'not_found')
    }
    const asset = await one(db,
      `INSERT INTO ps_origination.assets (project_id, name, city, spv_name, spv_cin, rail, asset_stage)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [projectId || null, name.trim(), city || null, spvName.trim(), spvCin || null, rail, assetStage])
    for (const [ws, item] of DD_TEMPLATE) {
      await db.query('INSERT INTO ps_origination.dd_items (asset_id, workstream, item) VALUES ($1,$2,$3)', [asset.id, ws, item])
    }
    await append(db, { actor, action: 'asset.created', subject: `asset:${asset.id}`, payload: { name, spvName, assetStage, rail } })
    return asset
  })
}

export async function updateDdItem(itemId, { status, evidenceText, actor }) {
  if (!['open', 'done', 'waived'].includes(status)) throw new PropstockError('Invalid status')
  return withTx(async (db) => {
    const evidenceHash = evidenceText ? createHash('sha256').update(evidenceText).digest('hex') : null
    const item = await one(db,
      `UPDATE ps_origination.dd_items SET status = $1, evidence_hash = COALESCE($2, evidence_hash), signed_by = $3, updated_at = now()
       WHERE id = $4 RETURNING *`, [status, evidenceHash, actor, itemId])
    if (!item) throw new PropstockError('Checklist item not found', 404, 'not_found')
    await append(db, { actor, action: 'dd.updated', subject: `asset:${item.asset_id}`, payload: { item: item.item, status, evidenceHash } })
    return item
  })
}

export async function approveGate(assetId, { gate, actor, note }) {
  const g = Number(gate)
  if (!GATES.find((x) => x.gate === g) || g > 4) throw new PropstockError('Gates 0–4 are approved here; gate 5 is approved when an offering is allotted')
  return withTx(async (db) => {
    const asset = await one(db, 'SELECT * FROM ps_origination.assets WHERE id = $1 FOR UPDATE', [assetId])
    if (!asset) throw new PropstockError('Asset not found', 404, 'not_found')
    if (asset.gate_level >= g) throw new PropstockError(`Gate ${g} is already approved`, 409, 'gate_done')
    if (asset.gate_level !== g - 1) throw new PropstockError(`Approve gate ${g - 1} first`, 409, 'gate_order')

    let dataroomRoot = asset.dataroom_root
    if (g === 1) {
      const items = await many(db, 'SELECT * FROM ps_origination.dd_items WHERE asset_id = $1 ORDER BY workstream, item', [assetId])
      const open = items.filter((i) => i.status === 'open')
      if (open.length) throw new PropstockError(`${open.length} due-diligence item(s) are still open`, 409, 'dd_open')
      dataroomRoot = merkleRoot(items.map((i) => i.evidence_hash || createHash('sha256').update(`${i.item}:${i.status}`).digest('hex')))
    }
    if (g === 3) {
      const cls = await one(db, 'SELECT id FROM ps_origination.security_classes WHERE asset_id = $1', [assetId])
      if (!cls) throw new PropstockError('Create the security class (token design) before gate 3', 409, 'no_class')
    }
    if (g === 4) {
      const cls = await one(db, `SELECT id FROM ps_origination.security_classes WHERE asset_id = $1 AND status = 'deployed'`, [assetId])
      if (!cls) throw new PropstockError('Deploy the token contracts before go-live', 409, 'not_deployed')
    }
    const ev = await append(db, { actor, action: 'gate.approved', subject: `asset:${assetId}`,
      payload: { gate: g, name: GATES[g].name, note: note || null, dataroomRoot } })
    await db.query(
      `INSERT INTO ps_origination.gates (asset_id, gate, approved_by, note, evidence_seq) VALUES ($1,$2,$3,$4,$5)`,
      [assetId, g, actor, note || null, ev.seq])
    return one(db,
      `UPDATE ps_origination.assets SET gate_level = $1, status = $2, dataroom_root = $3 WHERE id = $4 RETURNING *`,
      [g, STATUS_BY_GATE[g], dataroomRoot, assetId])
  })
}

export async function createClass(assetId, { symbol, name, totalUnits, unitPriceMinor, maxUnitsPerHolder, lockupDays, offerDocument, legalTermsVersion, actor }) {
  if (!/^[A-Z0-9-]{3,16}$/.test(symbol || '')) throw new PropstockError('Symbol must be 3–16 capital letters, digits or dashes')
  if (!name?.trim()) throw new PropstockError('Class name is required')
  if (toBig(totalUnits) <= 0n || toBig(unitPriceMinor) <= 0n) throw new PropstockError('Units and unit price must be positive')
  if (!offerDocument?.trim()) throw new PropstockError('Paste the offer document text so its hash can be recorded on-chain')
  return withTx(async (db) => {
    const asset = await one(db, 'SELECT * FROM ps_origination.assets WHERE id = $1 FOR UPDATE', [assetId])
    if (!asset) throw new PropstockError('Asset not found', 404, 'not_found')
    if (asset.gate_level < 2) throw new PropstockError('Legal structuring (gate 2) must be approved before token design', 409, 'gate_order')
    // The rail fixes the governing pack, the settlement currency and the venue.
    const pack = packForRail(asset.rail)
    const tradingMode = asset.rail === 'B_IFSC' ? 'auction' : 'bulletin'
    const documentHash = '0x' + createHash('sha256').update(offerDocument).digest('hex')
    const cls = await one(db,
      `INSERT INTO ps_origination.security_classes
        (asset_id, symbol, name, total_units, unit_price_minor, ccy, max_holders, max_units_per_holder, lockup_days, document_hash,
         legal_terms_version, pack_id, trading_mode, nav_minor, nav_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$5, now()) RETURNING *`,
      [assetId, symbol, name.trim(), toBig(totalUnits).toString(), toBig(unitPriceMinor).toString(), pack.ccy || 'INR', pack.maxHolders,
        toBig(maxUnitsPerHolder || totalUnits).toString(), Number(lockupDays ?? pack.lockupDays), documentHash, legalTermsVersion || pack.version,
        pack.id, tradingMode])
    await append(db, { actor, action: 'class.designed', subject: `class:${cls.id}`,
      payload: { symbol, totalUnits, unitPriceMinor, documentHash, pack: pack.id, packVersion: pack.version, ccy: cls.ccy, tradingMode } })
    return cls
  })
}

/** Deploys the class's contract suite. Not repeatable once deployed. */
export async function deployClass(classId, { actor }) {
  const cls = await withTx(async (db) => {
    const c = await one(db,
      `SELECT sc.*, a.gate_level FROM ps_origination.security_classes sc JOIN ps_origination.assets a ON a.id = sc.asset_id
        WHERE sc.id = $1 FOR UPDATE OF sc`, [classId])
    if (!c) throw new PropstockError('Class not found', 404, 'not_found')
    if (c.status !== 'draft') throw new PropstockError(`Class is already ${c.status}`, 409, 'already_deployed')
    if (c.gate_level < 3) throw new PropstockError('Token design (gate 3) must be approved before deployment', 409, 'gate_order')
    return c
  })
  const pack = loadPack(cls.pack_id)
  const countries = pack.allowedResidency.map((r) => pack.countryNumeric[r]).filter(Boolean)
  const out = await deployClassSuite({
    name: cls.name, symbol: cls.symbol, maxHolders: Number(cls.max_holders), maxBalance: toBig(cls.max_units_per_holder),
    countries, documentHash: cls.document_hash, legalTermsVersion: cls.legal_terms_version,
  })
  return withTx(async (db) => {
    const updated = await one(db,
      `UPDATE ps_origination.security_classes SET token_address = $1, compliance_address = $2, modules = $3,
         deploy_block = $4, status = 'deployed', deployed_at = now() WHERE id = $5 RETURNING *`,
      [out.token.toLowerCase(), out.compliance.toLowerCase(), JSON.stringify(out.modules), out.deployBlock, classId])
    await db.query(
      `INSERT INTO ps_registry.indexer_cursor (class_id, last_block) VALUES ($1,$2) ON CONFLICT DO NOTHING`,
      [classId, out.deployBlock - 1])
    await append(db, { actor, action: 'class.deployed', subject: `class:${classId}`, payload: out })
    return updated
  })
}

/**
 * Records a new NAV per unit (from the latest independent valuation). It becomes the reference
 * price and band centre for the next auction; an auction already open keeps its own.
 */
export async function setNav(classId, { navMinor, actor, note }) {
  const nav = toBig(navMinor)
  if (nav <= 0n) throw new PropstockError('NAV per unit must be positive')
  return withTx(async (db) => {
    const cls = await one(db,
      `UPDATE ps_origination.security_classes SET nav_minor = $1, nav_at = now() WHERE id = $2 RETURNING *`, [nav.toString(), classId])
    if (!cls) throw new PropstockError('Class not found', 404, 'not_found')
    await append(db, { actor, action: 'class.nav_set', subject: `class:${classId}`, payload: { nav, note: note || null } })
    return cls
  })
}

export async function listAssets(db) {
  const assets = await many(db, 'SELECT * FROM ps_origination.assets ORDER BY created_at DESC')
  for (const a of assets) {
    a.dd = await many(db, 'SELECT * FROM ps_origination.dd_items WHERE asset_id = $1 ORDER BY workstream, item', [a.id])
    a.gates = await many(db, 'SELECT gate, approved_by, note, approved_at FROM ps_origination.gates WHERE asset_id = $1 ORDER BY gate', [a.id])
    a.classes = await many(db, 'SELECT * FROM ps_origination.security_classes WHERE asset_id = $1', [a.id])
  }
  return assets
}
