# Propstock contracts

Permissioned security-token contracts for the Propstock Rail C pilot. This is a compact
**ERC-3643-compatible subset**, written for this pilot rather than imported from the full
T-REX + ONCHAINID stack. The function names and behaviour follow ERC-3643 (verified-receiver
transfers, modular compliance, freeze, forced transfer, wallet recovery), so moving to the
audited T-REX implementation later is a swap, not a redesign.

| Contract | Role |
|---|---|
| `IdentityRegistry` | Network-wide register of verified wallets: opaque investor reference, ISO-3166 numeric country, KYC expiry. No personal data. |
| `ModularCompliance` | One per security class. Runs every module's check before a transfer, and its hooks after. |
| `modules/CountryAllowModule` | Receiver must live in an allowed country. |
| `modules/MaxHoldersModule` | Caps distinct holders (200 for Companies Act s.42 private placements). |
| `modules/MaxBalanceModule` | Caps any single wallet's balance. |
| `modules/LockUpModule` | Per-lot lock-ups added by the issuance service. |
| `PropstockToken` | ERC-20 with 0 decimals. Mint, burn, `forcedTransfer`, `transferFrozen` (atomic listing settlement), freeze, `recoveryAddress`, pause, and the offer-document hash. |
| `EvidenceAnchor` | Write-once daily Merkle roots of the platform's evidence log. |

Roles: the admin key stands in for the asset's governance Safe and the agent key for the
settlement MPC wallet. On a real network both are custodian-held, as described in
[the architecture doc](../docs/architecture/PROPSTOCK_ARCHITECTURE.md) §9.

## Commands

```bash
npm install
npx hardhat test                 # 17 contract tests
npx hardhat node                 # local chain on :8545 (stands in for Besu QBFT)
npx hardhat run scripts/deploy.js --network localhost
```

`scripts/deploy.js` deploys the network contracts and writes addresses, ABIs and bytecode to
`deployments/localhost.json`; the backend deploys one token suite per security class from
that file. The local chain is in memory: after restarting it, re-run
`../scripts/propstock-dev-setup.sh` against a fresh database (see the root README).

## Not production-ready

Before any real network: two independent audits, the audited T-REX contracts or a re-audit of
these, Safe multisig and timelock ownership, and an MPC custodian policy engine.
