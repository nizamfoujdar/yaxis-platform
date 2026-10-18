const { expect } = require('chai')
const { ethers } = require('hardhat')
const { time } = require('@nomicfoundation/hardhat-network-helpers')
const { deployClassSuite, ISO } = require('../scripts/suite')

const YEAR = 365 * 24 * 3600
const ref = (s) => ethers.id(s)

async function setup({ maxHolders = 200, maxBalance = 1_000_000 } = {}) {
  const [admin, agent, alice, bob, carol, outsider, usPerson] = await ethers.getSigners()
  const Registry = await ethers.getContractFactory('IdentityRegistry')
  const registry = await Registry.deploy(admin.address, agent.address)
  const suite = await deployClassSuite(ethers, {
    name: 'Whitefield Tech Park Class A', symbol: 'YAX-WFD-A',
    registry, admin: admin.address, agent: agent.address, maxHolders, maxBalance,
  })
  const expiry = (await time.latest()) + YEAR
  const reg = registry.connect(agent)
  await reg.registerIdentity(alice.address, ref('alice'), ISO.IN, expiry)
  await reg.registerIdentity(bob.address, ref('bob'), ISO.AE, expiry)
  await reg.registerIdentity(carol.address, ref('carol'), ISO.SG, expiry)
  await reg.registerIdentity(usPerson.address, ref('us'), ISO.US, expiry)
  const token = suite.token.connect(agent)
  return { ...suite, admin, agent, alice, bob, carol, outsider, usPerson, registry, token }
}

describe('PropstockToken', () => {
  it('has whole units and records the offer document', async () => {
    const { token, admin } = await setup()
    expect(await token.decimals()).to.equal(0)
    const h = ethers.sha256(ethers.toUtf8Bytes('offer document v1'))
    await token.connect(admin).setDocument(h, 'ipfs://doc', 'RailC-2026.1')
    expect(await token.documentHash()).to.equal(h)
    expect(await token.legalTermsVersion()).to.equal('RailC-2026.1')
  })

  it('mints only to verified wallets', async () => {
    const { token, alice, outsider } = await setup()
    await token.mint(alice.address, 100)
    expect(await token.balanceOf(alice.address)).to.equal(100)
    await expect(token.mint(outsider.address, 1)).to.be.revertedWithCustomError(token, 'ReceiverNotVerified')
  })

  it('blocks transfers to unverified or expired identities', async () => {
    const { token, registry, agent, alice, bob, outsider } = await setup()
    await token.mint(alice.address, 100)
    await expect(token.connect(alice).transfer(outsider.address, 10))
      .to.be.revertedWithCustomError(token, 'ReceiverNotVerified')
    await registry.connect(agent).updateIdentity(bob.address, ISO.AE, (await time.latest()) - 1)
    await expect(token.connect(alice).transfer(bob.address, 10))
      .to.be.revertedWithCustomError(token, 'ReceiverNotVerified')
  })

  it('enforces the country allowlist', async () => {
    const { token, compliance, alice, usPerson } = await setup()
    await token.mint(alice.address, 100)
    await expect(token.connect(alice).transfer(usPerson.address, 10))
      .to.be.revertedWithCustomError(token, 'TransferNotCompliant')
    expect(await compliance.blockingModule(alice.address, usPerson.address, 10)).to.equal('CountryAllowModule')
  })

  it('caps holders at the configured limit and frees a slot on full exit', async () => {
    const { token, modules, alice, bob, carol } = await setup({ maxHolders: 2 })
    await token.mint(alice.address, 100)
    await token.mint(bob.address, 100)
    expect(await modules.maxHolders.holderCount()).to.equal(2)
    await expect(token.mint(carol.address, 1)).to.be.revertedWithCustomError(token, 'TransferNotCompliant')
    await expect(token.connect(alice).transfer(carol.address, 50))
      .to.be.revertedWithCustomError(token, 'TransferNotCompliant')
    await token.connect(alice).transfer(carol.address, 100) // alice exits fully
    expect(await modules.maxHolders.holderCount()).to.equal(2)
    expect(await token.balanceOf(carol.address)).to.equal(100)
  })

  it('rejects the 201st holder under the Rail C default', async () => {
    const { token, registry, agent, modules } = await setup()
    const expiry = (await time.latest()) + YEAR
    const wallets = []
    for (let i = 0; i < 201; i++) {
      const w = ethers.Wallet.createRandom().address
      await registry.connect(agent).registerIdentity(w, ref(`h${i}`), ISO.IN, expiry)
      wallets.push(w)
    }
    for (let i = 0; i < 200; i++) await token.mint(wallets[i], 1)
    expect(await modules.maxHolders.holderCount()).to.equal(200)
    await expect(token.mint(wallets[200], 1)).to.be.revertedWithCustomError(token, 'TransferNotCompliant')
  })

  it('caps any single balance', async () => {
    const { token, alice, bob } = await setup({ maxBalance: 150 })
    await token.mint(alice.address, 150)
    await expect(token.mint(alice.address, 1)).to.be.revertedWithCustomError(token, 'TransferNotCompliant')
    await token.mint(bob.address, 100)
    await expect(token.connect(alice).transfer(bob.address, 51))
      .to.be.revertedWithCustomError(token, 'TransferNotCompliant')
  })

  it('applies per-lot lock-ups', async () => {
    const { token, modules, agent, alice, bob } = await setup()
    await token.mint(alice.address, 100)
    const until = (await time.latest()) + YEAR / 2
    await modules.lockUp.connect(agent).addLock(alice.address, 60, until)
    expect(await modules.lockUp.lockedBalance(alice.address)).to.equal(60)
    await token.connect(alice).transfer(bob.address, 40)
    await expect(token.connect(alice).transfer(bob.address, 1))
      .to.be.revertedWithCustomError(token, 'TransferNotCompliant')
    await time.increaseTo(until + 1)
    await token.connect(alice).transfer(bob.address, 60)
    expect(await token.balanceOf(bob.address)).to.equal(100)
  })

  it('only lets lockers add locks', async () => {
    const { modules, alice } = await setup()
    await expect(modules.lockUp.connect(alice).addLock(alice.address, 1, 1))
      .to.be.revertedWithCustomError(modules.lockUp, 'NotLocker')
  })

  it('pauses ordinary transfers but not agent settlement', async () => {
    const { token, admin, alice, bob } = await setup()
    await token.mint(alice.address, 100)
    await token.connect(admin).pause()
    await expect(token.connect(alice).transfer(bob.address, 1)).to.be.revertedWithCustomError(token, 'EnforcedPause')
    await token.forcedTransfer(alice.address, bob.address, 10, ref('court-order-1'))
    expect(await token.balanceOf(bob.address)).to.equal(10)
    await token.connect(admin).unpause()
    await token.connect(alice).transfer(bob.address, 1)
  })

  it('freezes tokens for listings and settles them atomically', async () => {
    const { token, alice, bob } = await setup()
    await token.mint(alice.address, 100)
    await token.freezePartialTokens(alice.address, 30)
    expect(await token.freeBalanceOf(alice.address)).to.equal(70)
    await expect(token.connect(alice).transfer(bob.address, 71))
      .to.be.revertedWithCustomError(token, 'InsufficientFreeBalance')
    await expect(token.transferFrozen(alice.address, bob.address, 30, ref('trade-1')))
      .to.emit(token, 'ForcedTransfer').withArgs(alice.address, bob.address, 30, ref('trade-1'))
    expect(await token.frozenTokens(alice.address)).to.equal(0)
    expect(await token.balanceOf(alice.address)).to.equal(70)
    await expect(token.transferFrozen(alice.address, bob.address, 1, ref('trade-2')))
      .to.be.revertedWithCustomError(token, 'AmountExceedsFrozen')
  })

  it('forced transfers release frozen units only when the free balance is short', async () => {
    const { token, alice, bob } = await setup()
    await token.mint(alice.address, 100)
    await token.freezePartialTokens(alice.address, 30)
    await token.forcedTransfer(alice.address, bob.address, 70, ref('court-1'))
    expect(await token.frozenTokens(alice.address)).to.equal(30)
    await token.forcedTransfer(alice.address, bob.address, 10, ref('court-2'))
    expect(await token.frozenTokens(alice.address)).to.equal(20)
  })

  it('forced transfers still require a verified receiver', async () => {
    const { token, alice, outsider } = await setup()
    await token.mint(alice.address, 10)
    await expect(token.forcedTransfer(alice.address, outsider.address, 1, ref('x')))
      .to.be.revertedWithCustomError(token, 'ReceiverNotVerified')
  })

  it('recovers a lost wallet only to a wallet of the same investor', async () => {
    const { token, registry, agent, alice, bob } = await setup()
    await token.mint(alice.address, 100)
    await token.freezePartialTokens(alice.address, 20)
    const fresh = ethers.Wallet.createRandom().address
    await expect(token.recoveryAddress(alice.address, bob.address))
      .to.be.revertedWithCustomError(token, 'RecoveryIdentityMismatch')
    await registry.connect(agent).registerIdentity(fresh, ref('alice'), ISO.IN, (await time.latest()) + YEAR)
    await token.recoveryAddress(alice.address, fresh)
    expect(await token.balanceOf(fresh)).to.equal(100)
    expect(await token.frozenTokens(fresh)).to.equal(20)
    expect(await token.isFrozen(alice.address)).to.equal(true)
  })

  it('restricts privileged functions to their roles', async () => {
    const { token, alice, bob } = await setup()
    await expect(token.connect(alice).mint(alice.address, 1)).to.be.revertedWithCustomError(token, 'AccessControlUnauthorizedAccount')
    await expect(token.connect(alice).pause()).to.be.revertedWithCustomError(token, 'AccessControlUnauthorizedAccount')
    await expect(token.connect(alice).forcedTransfer(bob.address, alice.address, 1, ref('x')))
      .to.be.revertedWithCustomError(token, 'AccessControlUnauthorizedAccount')
  })

  it('keeps total supply equal to the sum of balances through mints, transfers and burns', async () => {
    const { token, alice, bob, carol } = await setup()
    const holders = [alice, bob, carol]
    await token.mint(alice.address, 500)
    await token.mint(bob.address, 300)
    await token.connect(alice).transfer(carol.address, 120)
    await token.forcedTransfer(bob.address, alice.address, 50, ref('t'))
    await token.burn(carol.address, 20)
    let sum = 0n
    for (const h of holders) sum += await token.balanceOf(h.address)
    expect(await token.totalSupply()).to.equal(sum)
    expect(sum).to.equal(780n)
  })
})

describe('EvidenceAnchor', () => {
  it('stores write-once anchors', async () => {
    const [admin, anchorer] = await ethers.getSigners()
    const A = await ethers.getContractFactory('EvidenceAnchor')
    const anchor = await A.deploy(admin.address, anchorer.address)
    const root = ethers.id('root')
    await anchor.connect(anchorer).anchor('evidence', 20261019, root, 42)
    expect((await anchor.anchorOf('evidence', 20261019)).root).to.equal(root)
    await expect(anchor.connect(anchorer).anchor('evidence', 20261019, root, 42))
      .to.be.revertedWithCustomError(anchor, 'AlreadyAnchored')
  })
})
