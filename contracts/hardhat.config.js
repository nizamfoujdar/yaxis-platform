require('@nomicfoundation/hardhat-toolbox')

/** Propstock contracts. The local Hardhat network stands in for the
 *  permissioned Besu (QBFT) network described in the architecture doc. */
module.exports = {
  solidity: {
    version: '0.8.24',
    settings: {
      optimizer: { enabled: true, runs: 200 },
      // Besu QBFT networks commonly run without Cancun opcodes; stay on Paris.
      evmVersion: 'paris',
    },
  },
  networks: {
    hardhat: { chainId: 31337 },
    localhost: { url: process.env.PROPSTOCK_RPC_URL || 'http://127.0.0.1:8545', chainId: 31337 },
  },
}
