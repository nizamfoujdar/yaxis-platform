import { readFileSync, existsSync } from 'node:fs'
import { ethers } from 'ethers'
import { pool } from '../db/pool.js'
import { one, many, PropstockError, toBig } from './db.js'

// Chain gateway (architecture §4.2): builds and sends transactions, waits for confirmation,
// and makes every on-chain effect idempotent by a business reference stored in chain_txs.
//
// Dev keys: the admin key stands in for the asset governance Safe and the agent key for the
// settlement MPC wallet. In production both are replaced by the custodian's signing API.

const CONFIRMATIONS = Number(process.env.PROPSTOCK_CONFIRMATIONS || 1)

let state = null

function deploymentsPath() {
  return process.env.PROPSTOCK_DEPLOYMENTS
    || new URL('../../../contracts/deployments/localhost.json', import.meta.url).pathname
}

export function chainConfigured() {
  return Boolean(process.env.PROPSTOCK_RPC_URL && process.env.PROPSTOCK_ADMIN_KEY
    && process.env.PROPSTOCK_AGENT_KEY && existsSync(deploymentsPath()))
}

export function chain() {
  if (state) return state
  if (!chainConfigured()) {
    throw new PropstockError(
      'Chain is not configured: set PROPSTOCK_RPC_URL, PROPSTOCK_ADMIN_KEY, PROPSTOCK_AGENT_KEY and deploy the contracts',
      503, 'chain_unavailable')
  }
  const dep = JSON.parse(readFileSync(deploymentsPath(), 'utf8'))
  const provider = new ethers.JsonRpcProvider(process.env.PROPSTOCK_RPC_URL, dep.chainId, { staticNetwork: true })
  provider.pollingInterval = 250
  // NonceManager serialises nonces per signer inside this process.
  const admin = new ethers.NonceManager(new ethers.Wallet(process.env.PROPSTOCK_ADMIN_KEY, provider))
  const agent = new ethers.NonceManager(new ethers.Wallet(process.env.PROPSTOCK_AGENT_KEY, provider))
  const c = dep.contracts
  state = {
    dep, provider, admin, agent,
    abi: (name) => c[name].abi,
    registry: new ethers.Contract(dep.addresses.IdentityRegistry, c.IdentityRegistry.abi, agent),
    anchor: new ethers.Contract(dep.addresses.EvidenceAnchor, c.EvidenceAnchor.abi, agent),
    token: (address, signer = agent) => new ethers.Contract(address, c.PropstockToken.abi, signer),
    lockUp: (address) => new ethers.Contract(address, c.LockUpModule.abi, agent),
    factory: (name, signer = admin) => new ethers.ContractFactory(c[name].abi, c[name].bytecode, signer),
  }
  return state
}

/** Test hook: forget the cached provider and signers. */
export function resetChain() {
  state = null
}

// One mutex per process for sending, so nonce order matches business order.
let queue = Promise.resolve()
function serial(fn) {
  const run = queue.then(fn, fn)
  queue = run.catch(() => {})
  return run
}

/** Names a revert using every Propstock ABI (ethers does not always decode custom errors). */
export function decodeError(e) {
  const data = e?.data || e?.info?.error?.data || e?.error?.data
  if (typeof data === 'string' && data.length >= 10 && state) {
    for (const name of Object.keys(state.dep.contracts)) {
      try {
        const parsed = new ethers.Interface(state.abi(name)).parseError(data)
        if (parsed) return `${parsed.name}(${[...parsed.args].join(', ')})`
      } catch { /* not this contract's error */ }
    }
  }
  const reason = e?.revert?.name || e?.reason || e?.shortMessage || e?.message || String(e)
  const args = e?.revert?.args ? `(${[...e.revert.args].join(', ')})` : ''
  return `${reason}${args}`
}

/**
 * Sends a transaction exactly once per businessRef. `send` returns a tx response.
 * Returns { txHash, blockNumber, duplicate }. A previously failed ref may be retried.
 *
 * chain_txs is written on its own autocommit connection, never inside a business
 * transaction: a chain effect cannot be rolled back, so its record must survive even if the
 * surrounding work fails. Callers run as sagas: commit intent, send, then commit the result,
 * and re-running a step is safe because the businessRef makes the send idempotent.
 */
export async function sendOnce(businessRef, kind, target, send) {
  const db = pool
  const prior = await one(db, 'SELECT * FROM ps_registry.chain_txs WHERE business_ref = $1', [businessRef])
  if (prior?.status === 'confirmed') {
    return { txHash: prior.tx_hash, blockNumber: Number(prior.block_number), duplicate: true }
  }
  if (!prior) {
    await db.query(
      `INSERT INTO ps_registry.chain_txs (business_ref, kind, target) VALUES ($1,$2,$3)`, [businessRef, kind, target])
  }
  try {
    const receipt = await serial(async () => {
      const tx = await send()
      await db.query(`UPDATE ps_registry.chain_txs SET tx_hash = $1, updated_at = now() WHERE business_ref = $2`, [tx.hash, businessRef])
      return tx.wait(CONFIRMATIONS)
    })
    if (receipt.status !== 1) throw new Error('transaction reverted')
    await db.query(
      `UPDATE ps_registry.chain_txs SET status = 'confirmed', block_number = $1, error = NULL, updated_at = now() WHERE business_ref = $2`,
      [receipt.blockNumber, businessRef])
    return { txHash: receipt.hash, blockNumber: receipt.blockNumber, duplicate: false }
  } catch (e) {
    const msg = decodeError(e)
    await db.query(`UPDATE ps_registry.chain_txs SET status = 'failed', error = $1, updated_at = now() WHERE business_ref = $2`, [msg, businessRef])
    // Signers may hold a stale nonce after a failure; resync from the node.
    try { chain().agent.reset(); chain().admin.reset() } catch { /* not configured */ }
    throw new PropstockError(`On-chain ${kind} failed: ${msg}`, 502, 'chain_tx_failed')
  }
}

export const investorRef = (investorId) => ethers.id(`propstock:investor:${investorId}`)

// ---------------------------------------------------------------- class suite deployment

/**
 * Deploys compliance + token + Rail C modules for one security class (the job the T-REX
 * factory does on a production network). Returns addresses and the deploy block.
 */
export async function deployClassSuite({ name, symbol, maxHolders, maxBalance, countries, documentHash, legalTermsVersion }) {
  const c = chain()
  const adminAddr = await c.admin.getAddress()
  const agentAddr = await c.agent.getAddress()
  return serial(async () => {
    const compliance = await c.factory('ModularCompliance').deploy(adminAddr)
    await compliance.waitForDeployment()
    const cAddr = await compliance.getAddress()
    const token = await c.factory('PropstockToken').deploy(name, symbol, c.dep.addresses.IdentityRegistry, cAddr, adminAddr, agentAddr)
    const tokenReceipt = await (await token.deploymentTransaction()).wait()
    const tAddr = await token.getAddress()
    await (await compliance.bindToken(tAddr)).wait()

    const modules = {}
    const add = async (key, contract, args) => {
      const m = await c.factory(contract).deploy(cAddr, adminAddr, ...args)
      await m.waitForDeployment()
      await (await compliance.addModule(await m.getAddress())).wait()
      modules[key] = await m.getAddress()
    }
    await add('country', 'CountryAllowModule', [c.dep.addresses.IdentityRegistry, countries])
    await add('maxHolders', 'MaxHoldersModule', [maxHolders])
    await add('maxBalance', 'MaxBalanceModule', [maxBalance])
    await add('lockUp', 'LockUpModule', [agentAddr])

    const tokenAsAdmin = c.token(tAddr, c.admin)
    await (await tokenAsAdmin.setDocument(documentHash, `propstock://documents/${symbol}`, legalTermsVersion)).wait()
    return { token: tAddr, compliance: cAddr, modules, deployBlock: tokenReceipt.blockNumber }
  })
}

// ---------------------------------------------------------------- indexer

const transferTopic = ethers.id('Transfer(address,address,uint256)')

/**
 * Pulls Transfer events for one class from its cursor to the latest block and applies them to
 * the holdings projection. On a local QBFT/Hardhat chain a block is final once mined; on a
 * chain with reorgs this would follow the `finalized` tag instead of `latest`.
 */
export async function indexClass(db, cls) {
  const c = chain()
  const latest = await c.provider.getBlockNumber()
  const cursor = await one(db, 'SELECT last_block FROM ps_registry.indexer_cursor WHERE class_id = $1 FOR UPDATE', [cls.id])
  const from = cursor ? Number(cursor.last_block) + 1 : Number(cls.deploy_block)
  if (from > latest) return { applied: 0, latest }

  const iface = new ethers.Interface(c.abi('PropstockToken'))
  const logs = await c.provider.getLogs({ address: cls.token_address, topics: [transferTopic], fromBlock: from, toBlock: latest })
  let applied = 0
  for (const log of logs) {
    const ev = iface.parseLog(log)
    const fromW = ev.args.from.toLowerCase()
    const toW = ev.args.to.toLowerCase()
    const amount = toBig(ev.args.value)
    const ins = await db.query(
      `INSERT INTO ps_registry.transfer_events (class_id, block_number, log_index, tx_hash, from_wallet, to_wallet, amount)
       VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING`,
      [cls.id, log.blockNumber, log.index, log.transactionHash, fromW, toW, amount.toString()])
    if (ins.rowCount === 0) continue
    if (fromW !== ethers.ZeroAddress) await applyDelta(db, cls.id, fromW, -amount, log.blockNumber)
    if (toW !== ethers.ZeroAddress) await applyDelta(db, cls.id, toW, amount, log.blockNumber)
    applied += 1
  }
  await db.query(
    `INSERT INTO ps_registry.indexer_cursor (class_id, last_block) VALUES ($1,$2)
     ON CONFLICT (class_id) DO UPDATE SET last_block = EXCLUDED.last_block`, [cls.id, latest])
  return { applied, latest }
}

async function applyDelta(db, classId, wallet, delta, block) {
  await db.query(
    `INSERT INTO ps_registry.holdings_projection (class_id, wallet, balance, updated_block) VALUES ($1,$2,$3,$4)
     ON CONFLICT (class_id, wallet) DO UPDATE SET balance = ps_registry.holdings_projection.balance + EXCLUDED.balance,
       updated_block = EXCLUDED.updated_block`,
    [classId, wallet, delta.toString(), block])
}

// ---------------------------------------------------------------- reconciliation

/**
 * Compares every projected balance and the projected supply with the chain. Any break freezes
 * trading on the class (architecture §5.6) until ops investigates.
 */
export async function reconcileClass(db, cls) {
  const c = chain()
  const token = c.token(cls.token_address)
  const rows = await many(db, 'SELECT wallet, balance FROM ps_registry.holdings_projection WHERE class_id = $1', [cls.id])
  const mismatches = []
  let projectedSupply = 0n
  for (const r of rows) {
    const onchain = toBig(await token.balanceOf(r.wallet))
    projectedSupply += toBig(r.balance)
    if (onchain !== toBig(r.balance)) mismatches.push({ wallet: r.wallet, projected: r.balance, onchain: onchain.toString() })
  }
  const supply = toBig(await token.totalSupply())
  if (supply !== projectedSupply) mismatches.push({ wallet: 'totalSupply', projected: projectedSupply.toString(), onchain: supply.toString() })
  const ok = mismatches.length === 0
  await db.query(
    `INSERT INTO ps_registry.recon_runs (class_id, ok, checked, mismatches) VALUES ($1,$2,$3,$4)`,
    [cls.id, ok, rows.length + 1, JSON.stringify(mismatches)])
  if (!ok && !cls.trading_frozen) {
    await db.query(
      `UPDATE ps_origination.security_classes SET trading_frozen = true, freeze_reason = $1 WHERE id = $2`,
      [`Reconciliation break: ${mismatches.length} mismatch(es)`, cls.id])
  }
  return { ok, checked: rows.length + 1, mismatches }
}
