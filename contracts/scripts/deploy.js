// Deploys the network-wide contracts (IdentityRegistry, EvidenceAnchor) and writes their
// addresses plus every contract's ABI and bytecode to deployments/<network>.json. The backend
// reads that file to talk to the chain and to deploy a contract suite per security class.
//
//   npx hardhat run scripts/deploy.js --network localhost
//
// Roles: signer #0 is the admin (stands in for the governance Safe), signer #1 the agent
// (stands in for the settlement MPC key). Override with PROPSTOCK_ADMIN / PROPSTOCK_AGENT.

const fs = require('fs')
const path = require('path')
const hre = require('hardhat')

const EXPORT = [
  'IdentityRegistry', 'EvidenceAnchor', 'ModularCompliance', 'PropstockToken',
  'CountryAllowModule', 'MaxHoldersModule', 'MaxBalanceModule', 'LockUpModule',
]

async function main() {
  const { ethers, network } = hre
  const [s0, s1] = await ethers.getSigners()
  const admin = process.env.PROPSTOCK_ADMIN || s0.address
  const agent = process.env.PROPSTOCK_AGENT || s1.address

  const Registry = await ethers.getContractFactory('IdentityRegistry')
  const registry = await Registry.deploy(admin, agent)
  await registry.waitForDeployment()

  const Anchor = await ethers.getContractFactory('EvidenceAnchor')
  const anchor = await Anchor.deploy(admin, agent)
  await anchor.waitForDeployment()

  const contracts = {}
  for (const name of EXPORT) {
    const a = await hre.artifacts.readArtifact(name)
    contracts[name] = { abi: a.abi, bytecode: a.bytecode }
  }

  const out = {
    network: network.name,
    chainId: Number((await ethers.provider.getNetwork()).chainId),
    deployedAt: new Date().toISOString(),
    deployBlock: await ethers.provider.getBlockNumber(),
    roles: { admin, agent },
    addresses: {
      IdentityRegistry: await registry.getAddress(),
      EvidenceAnchor: await anchor.getAddress(),
    },
    contracts,
  }
  const file = process.env.PROPSTOCK_DEPLOYMENTS_OUT
    || path.join(__dirname, '..', 'deployments', `${network.name}.json`)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(out, null, 2))
  console.log(`IdentityRegistry ${out.addresses.IdentityRegistry}`)
  console.log(`EvidenceAnchor   ${out.addresses.EvidenceAnchor}`)
  console.log(`wrote ${path.relative(process.cwd(), file)}`)
}

main().catch((e) => { console.error(e); process.exit(1) })
