// Deploys one security class's contract suite: compliance, token and the Rail C modules.
// Used by the Hardhat tests and the local deploy script. The backend has its own copy of
// this sequence in backend/src/propstock/chain.js, driven by the exported ABIs/bytecode.

const ISO = { IN: 356, AE: 784, SG: 702, GB: 826, US: 840 }

async function deployClassSuite(ethers, {
  name, symbol, registry, admin, agent,
  maxHolders = 200, maxBalance = 1_000_000, countries = [ISO.IN, ISO.AE, ISO.SG, ISO.GB],
}) {
  const signer = await ethers.getSigner(admin)
  const Compliance = await ethers.getContractFactory('ModularCompliance', signer)
  const compliance = await Compliance.deploy(admin)
  await compliance.waitForDeployment()

  const Token = await ethers.getContractFactory('PropstockToken', signer)
  const token = await Token.deploy(name, symbol, await registry.getAddress(), await compliance.getAddress(), admin, agent)
  await token.waitForDeployment()
  await (await compliance.bindToken(await token.getAddress())).wait()

  const cAddr = await compliance.getAddress()
  const modules = {}
  const deployModule = async (key, contract, args) => {
    const F = await ethers.getContractFactory(contract, signer)
    const m = await F.deploy(cAddr, admin, ...args)
    await m.waitForDeployment()
    await (await compliance.addModule(await m.getAddress())).wait()
    modules[key] = m
  }
  await deployModule('country', 'CountryAllowModule', [await registry.getAddress(), countries])
  await deployModule('maxHolders', 'MaxHoldersModule', [maxHolders])
  await deployModule('maxBalance', 'MaxBalanceModule', [maxBalance])
  await deployModule('lockUp', 'LockUpModule', [agent])

  return { token, compliance, modules }
}

module.exports = { deployClassSuite, ISO }
