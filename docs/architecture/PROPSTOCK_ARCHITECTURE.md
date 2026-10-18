# Y-AXIS Propstock — Platform Architecture

> Real-estate tokenisation, primary issuance and token marketplace.
> Status: **Architecture v1.0 (validated, 3 review passes)** · Date: 2026-10-19
> Scope: the whole platform, from the legal wrapper on a building down to the database row and the smart contract that represent one investor's fraction of it.
> Companion: [TOKENISATION_METHODOLOGY.md](TOKENISATION_METHODOLOGY.md) covers the step-by-step tokenisation process, the 2026 Bill analysis and global compliance regimes.

---

## Contents

0. [Executive summary](#0-executive-summary)
1. [Layer 1 — Regulatory reality and operating rails](#1-layer-1--regulatory-reality-and-operating-rails)
2. [Layer 2 — Legal and asset structure](#2-layer-2--legal-and-asset-structure)
3. [Layer 3 — Domain model and bounded contexts](#3-layer-3--domain-model-and-bounded-contexts)
4. [Layer 4 — System architecture (C4: context and containers)](#4-layer-4--system-architecture-c4-context-and-containers)
5. [Layer 5 — Token and smart-contract layer](#5-layer-5--token-and-smart-contract-layer)
6. [Layer 6 — Marketplace and exchange engine](#6-layer-6--marketplace-and-exchange-engine)
7. [Layer 7 — Payments, treasury and the internal ledger](#7-layer-7--payments-treasury-and-the-internal-ledger)
8. [Layer 8 — Data architecture](#8-layer-8--data-architecture)
9. [Layer 9 — Security, custody and key management](#9-layer-9--security-custody-and-key-management)
10. [Layer 10 — Compliance, surveillance, operations and infrastructure](#10-layer-10--compliance-surveillance-operations-and-infrastructure)
11. [End-to-end flows](#11-end-to-end-flows)
12. [Integration with the existing Y-AXIS codebase](#12-integration-with-the-existing-y-axis-codebase)
13. [Delivery roadmap](#13-delivery-roadmap)
14. [Non-functional requirements](#14-non-functional-requirements)
15. [Risks and open decisions](#15-risks-and-open-decisions)
16. [Validation log (3 iterations)](#16-validation-log-3-iterations)
17. [Sources](#17-sources)

---

## 0. Executive summary

**What Propstock does.** It turns income-producing real estate (sourced through Y-AXIS's existing developer, land and channel-partner network) into small, transferable digital units. Investors (resident Indians and NRIs, plus foreign investors where allowed) can:

- subscribe in a primary offering
- receive rental distributions
- vote on asset decisions
- sell to other investors on a secondary marketplace

**The rule behind every other decision.** In India, the legal right is the asset and the token is only its register entry. A token never *is* the title. It is a programmable mirror of a legally recognised unit: an SM REIT unit, an SPV share, or an IFSC-regulated security token. So the platform is built as a **regulated securities platform that uses a blockchain as its register and settlement rail**, not as a crypto exchange with real estate on top.

**The three operating rails.** Section 1 explains why there are three:

| Rail | Wrapper | Investors | Register of record | Secondary trading |
|---|---|---|---|---|
| **A — Onshore SM REIT** | SEBI SM REIT scheme (₹50–500 cr) | Resident Indians, NRIs (via NRE/NRO) | Depository (NSDL/CDSL) | On the stock exchange, through a SEBI broker. Propstock routes orders; it does **not** match them. |
| **B — GIFT IFSC tokenised** | IFSC-domiciled fund or SPV under the IFSCA sandbox, moving to a licence | NRIs, foreign investors, accredited investors | **Blockchain (ERC-3643)** | Propstock's own matching engine, under IFSCA authorisation |
| **C — Private SPV (pilot / club deals)** | Private-limited SPV, Companies Act s.42 private placement (≤200 offerees per year) | Known, invited investors | Statutory register of members, with the token as a mirror | Off-market transfer with right of first refusal, through a bulletin board. No exchange. |

**What gets built once and used by every rail:** identity and KYC, asset origination, issuance, internal double-entry ledger, treasury, distributions, governance, compliance, reporting, and a **venue abstraction**. Under the venue abstraction, the matching engine, the broker/exchange adapter and the bulletin board are interchangeable plug-ins.

**Recommended stack** (an evolution of the current Node/Postgres codebase):

- TypeScript services in a **modular monolith first**, with the ledger, matching engine and chain gateway split out as separate services
- PostgreSQL as the source of truth, with a transactional outbox to Kafka/Redpanda
- Redis for caching and rate limits
- EVM smart contracts (ERC-3643 / T-REX + ONCHAINID)
- MPC custody (Fireblocks, Liminal or similar) with an HSM
- AWS `ap-south-1` (Mumbai), multi-AZ, for data localisation
- A permissioned **Hyperledger Besu (QBFT)** network for Rail B/C registers, with the same contracts able to run on a public L2 later

---

## 1. Layer 1 — Regulatory reality and operating rails

*Research depth step 1: what the law allows decides the architecture.*

### 1.1 Findings

1. **SEBI SM REIT framework (March 2024).** SEBI brought fractional ownership platforms under the REIT Regulations:
   - Pool size: ₹50–500 crore
   - At least 200 investors
   - Minimum subscription: ₹10 lakh
   - Investment manager net worth: at least ₹20 crore
   - Assets: completed, revenue-generating only
   - Units must be listed

   Consequences:
   - (a) Onshore *public* fractional real estate must be an SM REIT.
   - (b) Under-construction projects (much of Y-AXIS's current inventory) **cannot** go into an SM REIT.
   - (c) Secondary trading happens on the exchange.
2. **CIS risk.** Without a dedicated statute, tokenised fractional real estate offered to the public is tested against SEBI's Collective Investment Scheme rules. A public token sale outside an approved wrapper is an unregistered CIS, and that is a criminal exposure.
3. **IFSCA (GIFT City).** IFSCA published a consultation paper on tokenising real-world assets (26 Feb 2025), and real estate is the lead use case. Access today is through a *Limited Use Authorisation* under the IFSCA FinTech Sandbox framework. This is the only Indian jurisdiction where an on-chain register plus a platform-run secondary venue is realistic in the near term.
4. **The Asset Tokenisation (Regulation) Bill, 2026** was introduced as a *private member's bill* (Rajya Sabha, March 2026). It proposes:
   - designated sector regulators (SEBI, RBI)
   - registered platforms and custodians
   - issuance conditions: legal ownership, valuation, KYC/AML
   - the principle that *issuing a token does not by itself transfer ownership*

   It is unlikely to pass as written, but it shows where regulation is heading. The architecture already meets every one of these conditions.
5. **RBI Unified Markets Interface (UMI).** RBI is piloting tokenised certificates of deposit on UMI, settled in wholesale CBDC. On-chain rupee settlement for tokenised assets is coming but is not available to platforms yet. **Design for off-chain cash settlement now, with a swappable cash-leg adapter.**
6. **FEMA (NRIs).** Rules on NRI holdings of REIT units differ between repatriable (NRE) and non-repatriable (NRO) routes, and secondary sources disagree. The platform must **track funding source per lot** (NRE / NRO / foreign inward remittance), because that decides whether sale and distribution proceeds can be repatriated.
7. **Tax.** Whether a token that mirrors a security counts as a "virtual digital asset" (30% tax plus 1% TDS) is legally untested. Design rule: the legal instrument is always a security (REIT unit or share), so tax follows the security. Never market or structure anything as a VDA.

### 1.2 Architectural consequences

| # | Consequence | Where it shows up |
|---|---|---|
| R1 | Each asset is bound to exactly one **rail**, which decides who can hold it, where it trades and who keeps the register | `assets.rail`, compliance modules, venue routing |
| R2 | A **venue abstraction**: the onshore rail routes to a broker or exchange; the platform's matching engine runs only on Rail B | Section 6 |
| R3 | The **register of record** varies by rail (depository, chain or statutory register), and the platform DB is always a *reconciled projection* | Sections 5.6 and 8 |
| R4 | Every lot carries **funding-source and residency tags** (FEMA) | `holdings_lots.funding_source` |
| R5 | Rules live as **policy configuration**, not code: holder caps, lock-ups, country lists, minimum ticket | Compliance engine (Section 10) |
| R6 | Cash settlement is behind an **adapter** (bank escrow today, wholesale CBDC/UMI or IFSC USD later) | Section 7 |
| R7 | Under-construction inventory goes **only** to Rail C (private SPV) or a debt-like instrument, never to Rail A | Origination rules |

---

## 2. Layer 2 — Legal and asset structure

*Depth step 2: the link from physical building to digital token.*

```mermaid
flowchart TB
  P[Physical property<br/>title deed, EC, OC, RERA] -->|conveyed to| SPV[Asset SPV<br/>Pvt Ltd / LLP / REIT HoldCo]
  SPV -->|100% held by| W{Wrapper by rail}
  W -->|Rail A| R[SM REIT scheme<br/>Trustee + Investment Manager]
  W -->|Rail B| F[IFSC Fund / Tokenised SPV<br/>Fund Manager in GIFT]
  W -->|Rail C| D[SPV equity directly<br/>private placement]
  R --> U1[REIT units in demat<br/>ISIN @ NSDL/CDSL]
  F --> U2[Security tokens ERC-3643<br/>on-chain register = legal register]
  D --> U3[Shares in register of members<br/>token = mirror]
  U1 -. mirrored as .-> T1[Display token / portfolio entry<br/>no on-chain transfer rights]
  U2 --> T2[Transferable token]
  U3 -. mirrored as .-> T3[Restricted token<br/>transfer only via ROFR workflow]
```

### 2.1 Parties per asset

| Role | Responsibility | System touch-point |
|---|---|---|
| Sponsor / originator | Y-AXIS, or the developer through the Y-AXIS mandate | Origination workspace |
| SPV directors | Legal owner of the asset | Board-resolution e-sign, treasury signer |
| Trustee (Rail A/B) | Safeguards investor interests | Approver role on issuance, distributions and forced transfers |
| Investment / fund manager | Runs the scheme; the regulated entity | Operator console |
| Independent valuer | Periodic NAV | Valuation feed → NAV oracle |
| Property manager | Rent collection, maintenance | Rent ledger API, reports (reuses `tenancies`) |
| RTA / depository (Rail A) | Unit register | Daily holdings file reconciliation |
| Custodian (Rail B) | Holds token keys and the registry admin keys | MPC policy engine |
| Escrow bank | Holds investor cash per SPV | Virtual accounts, payout API, statement reconciliation |
| Auditor | Statutory audit | Read-only auditor portal plus ledger export |

### 2.2 Token economics (per asset)

- **Unit size:** set by the rail. Rail A follows SEBI's minimum; Rail B could be US$100–1,000 per token for IFSC, subject to the authorisation; Rail C is set by the SPV.
- **Supply:** fixed at issuance. Changes only through corporate actions (follow-on raise, buy-back), each of which needs trustee approval.
- **Rights encoded per token class:** economic (pro-rata distributions), governance (one vote per token on reserved matters), information (reports).
- **Fees:** origination (sponsor), annual management (bps of NAV), trading (bps per side), platform FX spread (disclosed). Fees post as ledger entries, never as hidden deductions.

---

## 3. Layer 3 — Domain model and bounded contexts

*Depth step 3: split the problem into parts with clear ownership.*

```mermaid
flowchart LR
  subgraph Customer
    ID[Identity & KYC]
    INV[Investor Portfolio]
    NOTIF[Notifications]
  end
  subgraph Asset
    ORIG[Asset Origination]
    VAL[Valuation & NAV]
    PROPOPS[Property Ops & Rent]
  end
  subgraph Capital Markets
    ISS[Issuance / Primary Offering]
    VEN[Venue Layer<br/>Match Engine · Broker Adapter · Bulletin Board]
    SET[Settlement]
    CA[Corporate Actions<br/>Distributions · Votes · Redemptions]
  end
  subgraph Money
    LED[Internal Ledger<br/>double-entry]
    TRE[Treasury & Payments]
    TAX[Tax & Statements]
  end
  subgraph Register
    REG[Registry Projection]
    CHAIN[Chain Gateway & Indexer]
    CUST[Custody / MPC]
  end
  subgraph Control
    COMP[Compliance & Policy Engine]
    SURV[Market Surveillance]
    AUD[Audit & Evidence]
  end
  subgraph Channel [Existing Y-AXIS]
    CRM[CRM / Leads]
    PART[Partners & Commissions]
    DEVP[Developer Portal]
  end

  ORIG --> ISS --> SET
  VEN --> SET --> LED
  SET --> REG
  REG <--> CHAIN --> CUST
  TRE <--> LED
  CA --> LED
  CA --> REG
  COMP -.gates.-> ISS & VEN & SET & CA & TRE
  SURV -.watches.-> VEN
  PART --> ISS
  DEVP --> ORIG
  PROPOPS --> CA
  VAL --> VEN
```

### 3.1 Context responsibilities and key aggregates

| Context | Owns (aggregates) | Publishes events | Invariants |
|---|---|---|---|
| Identity & KYC | `Investor`, `KycCase`, `Wallet`, `InvestorProfile` (residency, accreditation, FATCA) | `InvestorVerified`, `KycExpired`, `WalletBound` | No trading without `kyc_status=approved` and a fresh sanctions screen (<24h) |
| Asset Origination | `Asset`, `DataRoom`, `DueDiligenceChecklist` | `AssetApproved`, `AssetListed` | Cannot list until every legal checklist item is signed off and data-room hashes are anchored |
| Valuation & NAV | `Valuation`, `NavPoint` | `NavPublished` | NAV only from a registered valuer; at most one NAV per asset per day |
| Issuance | `Offering`, `Subscription`, `Allocation` | `SubscriptionReceived`, `OfferingClosed`, `UnitsAllocated` | Oversubscription allocated by published rule (pro-rata or FCFS); refunds T+1 |
| Venue | `Order`, `Auction`, `Quote`, `Listing` (bulletin board) | `OrderAccepted`, `TradeMatched` | Orders need pre-funded cash or pre-locked tokens; price band set from NAV |
| Settlement | `SettlementInstruction` | `SettlementCompleted`, `SettlementFailed` | Delivery vs payment: neither leg completes alone |
| Corporate Actions | `Distribution`, `Vote`, `Redemption`, `ForcedTransfer` | `RecordDateFixed`, `DistributionPaid` | Record-date snapshot is immutable once fixed |
| Ledger | `Account`, `JournalEntry` | `JournalPosted` | Σ debits = Σ credits per entry; append-only; no negative balances on investor cash |
| Treasury | `BankAccount`, `Payin`, `Payout`, `FxConversion` | `PayinCleared`, `PayoutSent` | Escrow money is never co-mingled with platform operating money |
| Registry Projection | `Holding`, `Lot` | `HoldingChanged` | Must reconcile to the register of record daily, with zero tolerance |
| Chain Gateway | `ChainTx`, `ContractDeployment` | `TxFinalized`, `TokenTransferObserved` | Only finalised blocks update the projection |
| Compliance | `Policy`, `Rule`, `Decision` | `DecisionMade` | Every gate decision is recorded with its inputs (explainability) |
| Surveillance | `Alert`, `Case` | `AlertRaised` | — |
| Audit | `EvidenceRecord` (hash-chained) | — | Tamper-evident; anchored on-chain daily |

### 3.2 Ubiquitous language (excerpt)

- **Asset**: one property, or a portfolio held by an SPV.
- **Security class**: a tradable class of rights in an asset (e.g., `YAX-WFD-01-A`).
- **Token**: an on-chain representation of one unit of a security class.
- **Lot**: a parcel of units acquired at one time with one funding source. Drives cost basis, FEMA treatment and lock-up.
- **Register of record**: the legally authoritative holder list: depository, chain or statutory register.
- **Projection**: Propstock's database view of holdings, derived from and reconciled to the register.

---

## 4. Layer 4 — System architecture (C4: context and containers)

*Depth step 4.*

### 4.1 System context

```mermaid
flowchart TB
  Investor((Investor<br/>resident / NRI / foreign))
  Partner((Channel partner))
  Ops((Ops / Compliance / Trustee))
  Dev((Developer / Sponsor))
  PS[[Y-AXIS Propstock]]
  Investor --> PS
  Partner --> PS
  Ops --> PS
  Dev --> PS
  PS <--> KYC[KYC providers<br/>DigiLocker, CKYC, PAN, Video-KYC]
  PS <--> AML[Sanctions / PEP screening]
  PS <--> BANK[Escrow bank<br/>virtual accts, NEFT/RTGS/UPI, SWIFT]
  PS <--> PG[Payment gateway<br/>Razorpay / Stripe]
  PS <--> BRK[SEBI broker API<br/>→ BSE/NSE  Rail A]
  PS <--> RTA[RTA / Depository files]
  PS <--> CUSTD[MPC custodian]
  PS <--> CHAIN[(EVM network<br/>Besu QBFT / L2)]
  PS <--> ESIGN[e-Sign / Aadhaar eSign]
  PS <--> VALR[Valuers]
  PS <--> REGU[Regulator reporting<br/>SEBI / IFSCA / FIU-IND]
```

### 4.2 Containers

```mermaid
flowchart TB
  subgraph Edge
    WEB[Investor Web App<br/>React/Vite — extends current frontend]
    MOB[Mobile App<br/>React Native]
    OPS[Ops Console<br/>React, separate origin, VPN/SSO]
    CDN[CloudFront + WAF]
  end
  subgraph API
    GW[API Gateway / BFF<br/>auth, rate-limit, idempotency keys]
    WS[Realtime Gateway<br/>WebSocket: quotes, order status]
  end
  subgraph Core [Core services — modular monolith → extracted]
    IDS[identity-svc]
    ORS[origination-svc]
    ISSS[issuance-svc]
    COMPS[compliance-svc<br/>policy engine]
    CAS[corporate-actions-svc]
    PORT[portfolio-query-svc<br/>CQRS read model]
    NOT[notification-svc<br/>email / WhatsApp / push]
    CRM[existing Y-AXIS API<br/>CRM, partners, developer portal]
  end
  subgraph Critical [Isolated critical services]
    LEDS[ledger-svc<br/>double-entry, single writer]
    MES[matching-engine<br/>deterministic, event-sourced]
    SETS[settlement-svc<br/>DvP saga orchestrator]
    TRES[treasury-svc<br/>bank + PG adapters]
    CHG[chain-gateway<br/>tx builder, nonce mgr, signer client]
    IDX[chain-indexer<br/>finalised events → Kafka]
    VEN[venue-router<br/>match engine / broker / bulletin]
  end
  subgraph Data
    PG[(PostgreSQL<br/>per-context schemas)]
    LDB[(Ledger DB<br/>separate cluster)]
    KAF[[Kafka / Redpanda<br/>event backbone]]
    RED[(Redis)]
    S3[(S3 Object Lock<br/>data room, KYC docs)]
    WH[(Warehouse<br/>ClickHouse / Redshift)]
    TS[(Timescale<br/>market data)]
  end
  subgraph External
    MPC[MPC Custody + HSM]
    NET[(EVM network)]
  end

  CDN --> WEB & MOB & OPS --> GW
  GW --> IDS & ORS & ISSS & CAS & PORT & VEN & CRM
  WS --> RED
  VEN --> MES
  VEN --> BRKA[broker-adapter]
  MES --> KAF
  KAF --> SETS
  SETS --> LEDS & CHG & TRES
  CHG --> MPC --> NET
  NET --> IDX --> KAF
  KAF --> PORT & NOT & COMPS & WH
  COMPS -.sync check.-> ISSS & VEN & SETS & TRES
  LEDS --> LDB
  IDS & ORS & ISSS & CAS & PORT --> PG
  MES --> TS
```

### 4.3 Architectural style decisions

| Decision | Choice | Rationale |
|---|---|---|
| Decomposition | **Modular monolith** for the non-critical contexts; **separate deployables** for ledger, matching engine, settlement, chain gateway/indexer, treasury | Small team; monolith speed for CRUD-heavy contexts; isolation where failure or compromise means lost money |
| Language | TypeScript (Node 22 LTS) everywhere; matching engine also TypeScript (batch auctions don't need microseconds). Re-platform to Rust/Go only if continuous trading exceeds ~500 orders/sec | Continuity with the current codebase and team |
| Inter-service | Sync: gRPC/HTTP with mTLS for *queries and gates*. Async: Kafka events via **transactional outbox** for *state changes* | No dual-writes; replayable |
| Consistency | Sagas (settlement, issuance) with explicit compensations; **ledger is the single strongly consistent core** | Money must be exactly-once; everything else eventually consistent |
| Idempotency | Every mutating API needs an `Idempotency-Key`; every consumer de-dupes on `event_id` | Retries are safe by construction |
| Read models | CQRS: portfolio and market views rebuilt from events | Fast investor dashboards without loading the ledger |
| Contracts | OpenAPI 3.1 (REST), AsyncAPI (events), protobuf (gRPC) | Generated clients; contract tests in CI |

---

## 5. Layer 5 — Token and smart-contract layer

*Depth step 5.*

### 5.1 Standard: ERC-3643 (T-REX) + ONCHAINID

ERC-3643 extends ERC-20 so that **every transfer is checked against identity and compliance rules on-chain** before it executes. It also adds the regulated-securities controls: freeze, forced transfer, and recovery for lost wallets.

```mermaid
classDiagram
  class Token {
    +transfer()
    +forcedTransfer()
    +freezePartialTokens()
    +recoveryAddress()
    +pause()
    +mint()
    +burn()
  }
  class IdentityRegistry {
    +isVerified(wallet)
    +registerIdentity(wallet, onchainId, country)
  }
  class IdentityRegistryStorage
  class TrustedIssuersRegistry
  class ClaimTopicsRegistry
  class ModularCompliance {
    +canTransfer(from,to,amount)
    +transferred()
  }
  class ONCHAINID {
    claims: KYC, residency, accreditation
  }
  class Modules {
    CountryAllowList
    MaxHolders_200_RailC
    MaxBalancePerInvestor
    TimeLockUp(lots)
    TransferWindow_AuctionOnly
    SupplyCap
  }
  Token --> IdentityRegistry
  Token --> ModularCompliance
  IdentityRegistry --> IdentityRegistryStorage
  IdentityRegistry --> TrustedIssuersRegistry
  IdentityRegistry --> ClaimTopicsRegistry
  IdentityRegistryStorage --> ONCHAINID
  ModularCompliance --> Modules
```

### 5.2 Contract inventory (per deployment)

| Contract | Count | Admin |
|---|---|---|
| `TREXFactory` / `TREXImplementationAuthority` | 1 per network | Platform governance Safe (3-of-5) + 48h timelock |
| `IdentityRegistryStorage` (shared) | 1 per network | Compliance Safe |
| `ClaimTopicsRegistry`, `TrustedIssuersRegistry` | 1 per network | Compliance Safe |
| `Token` + `IdentityRegistry` + `ModularCompliance` | 1 set per **security class** | Agent role = settlement-svc MPC key (operational); owner = asset Safe (trustee + manager + platform) |
| `DvPEscrow` | 1 per network | Settlement agent |
| `DistributionVault` (Rail B, stable-value payouts) | 1 per asset | Asset Safe |
| `EvidenceAnchor` | 1 per network | Audit key; stores the daily Merkle root of the audit log and data-room hashes |

### 5.3 Claims model (ONCHAINID claim topics)

| Topic | Issuer | Contents (on-chain = **hash + expiry only**, no personal data) |
|---|---|---|
| `KYC_APPROVED` | Propstock KYC (trusted issuer) | level, expiry |
| `RESIDENCY` | Propstock KYC | ISO country code (needed for the country module) |
| `INVESTOR_CATEGORY` | Propstock compliance | retail / accredited / institutional |
| `FEMA_STATUS` | Propstock compliance | resident / NRI / foreign / OCI |
| `SANCTIONS_CLEAR` | Screening provider | expiry ≤ 30 days |

**Privacy rule:** no personal data on-chain, ever. Claims hold signed hashes. Raw KYC lives in an encrypted S3 bucket with Object Lock and is reached only through identity-svc.

### 5.4 Network choice

| Option | Pros | Cons | Use |
|---|---|---|---|
| **Hyperledger Besu, QBFT, permissioned** (validators: Propstock, custodian, trustee, + 1 independent) | Instant finality, no gas exposure, data in India, regulator node possible, zero MEV | Self-operated; less "public" verifiability | **Default for Rail B (IFSC) and Rail C mirrors** |
| Public EVM L2 (Polygon PoS / Base / Arbitrum) | Ecosystem, wallets, composability | Gas, MEV, finality delay, data abroad, public visibility of flows | Future option (bridging) when a regulator allows public-chain settlement |
| No chain (DB register) | Simplest | Gives up the auditability and programmability that are the point of the product | Rail A only (the depository is the register) |

Contracts are network-agnostic Solidity, so moving from Besu to an L2 is a redeploy plus a migration via snapshot and mint.

### 5.5 Contract engineering standards

- Solidity ≥0.8.24, OpenZeppelin v5 base, the T-REX reference implementation pinned to an audited tag.
- **Upgradeability:** UUPS proxies only for registries and compliance modules. **Token logic is not upgradeable** without trustee co-signature and a 7-day timelock, with an investor notice period.
- **Testing:** Foundry unit and fuzz tests, invariants (supply = Σ balances; no transfer to an unverified identity), Echidna/Medusa property tests, Slither in CI, and **two independent audits** before mainnet plus a re-audit on every change.
- **Emergency controls:** `pause()` held by a 2-of-3 incident Safe; unpausing needs the full 3-of-5 governance Safe.

### 5.6 Register-of-record and projection

```mermaid
flowchart LR
  subgraph RailA
    DEP[(Depository / RTA)] -- daily holdings file --> RECA[reconciler]
  end
  subgraph RailB
    CH[(Chain)] -- finalised events --> IDX[indexer] --> RECB[projection writer]
  end
  subgraph RailC
    ROM[(Statutory register<br/>maintained by platform as RTA-like agent)] <-- 1:1 mirror --> CH2[(Chain mirror)]
  end
  RECA & RECB & ROM --> PROJ[(holdings projection)]
  PROJ --> BREAK{breaks?}
  BREAK -- yes --> FREEZE[auto-freeze class trading<br/>+ ops case]
```

- **Rail B:** the chain is authoritative. The DB is rebuilt only from **finalised** blocks, and a nightly job re-derives every balance from genesis and compares.
- **Rail A:** the depository is authoritative. The platform shows units read-only; any mismatch above zero blocks new orders for the affected investor.
- **Rail C:** the statutory register (maintained in Propstock as the company's register agent) and the chain mirror are written **in the same saga**. The register entry comes first; the chain mirror follows with retry. A divergence alarm fires if the lag exceeds 15 minutes.

---

## 6. Layer 6 — Marketplace and exchange engine

*Depth step 6: liquidity design.*

### 6.1 Market-structure choice

Fractional real estate is **illiquid by nature**. A continuous order book spreads thin liquidity across time and produces wide spreads, stale prices and easy manipulation. The design therefore uses **periodic call auctions** as the primary mechanism:

| Mechanism | When | Description |
|---|---|---|
| **Periodic call auction** (default, Rail B) | Daily, or 2×/week for thin assets | Orders collect during an open window. One uniform clearing price maximises executable volume. Ties broken by price, then time. |
| **RFQ / negotiated block** | Trades ≥ ₹25 lakh equivalent | Seller requests quotes from eligible buyers; trade reported to the venue and checked against the NAV band |
| **Bulletin board** (Rail C) | Private SPV | Seller posts an intent, ROFR window for existing holders (e.g., 15 days), then open to whitelisted investors. Settled off-market through the share-transfer workflow. |
| **Broker routing** (Rail A) | SM REIT units | Orders sent to the exchange through a partner SEBI broker's API; Propstock is the front-end/distributor. No internal matching. |
| **Continuous order book** | Phase 3+, only for the most-traded classes | Turned on per security class when average daily volume passes a set threshold |

### 6.2 Venue router

```mermaid
flowchart LR
  O[Order request] --> PRE[Pre-trade gate<br/>compliance-svc]
  PRE -->|rail B| ME[Matching engine]
  PRE -->|rail A| BA[Broker adapter → exchange]
  PRE -->|rail C| BB[Bulletin board + ROFR]
  ME & BA & BB --> TM[TradeMatched / TradeReported]
  TM --> SET[settlement-svc]
```

**Pre-trade gate checks** (synchronous, <50 ms p99):

1. KYC is valid and the sanctions screen is <24h old.
2. Investor category is eligible for the class (country, accreditation).
3. **Buy:** cash available in the internal ledger ≥ notional + fees + tax withholding buffer. Funds are reserved by a ledger hold.
4. **Sell:** unencumbered, unlocked lots ≥ quantity. Tokens are reserved with `freezePartialTokens`, or in escrow on-chain for Rail B.
5. Simulated compliance-module check on the post-trade state (holder cap, max balance).
6. Price within the band: ±X% of the last NAV (default ±15%, configurable per class). Orders outside it are rejected or need RFQ.
7. Self-trade prevention (same beneficial owner, including linked accounts).

### 6.3 Matching engine design

- **Deterministic, single-threaded per security class**, event-sourced. Input is an ordered command log (Kafka partition keyed by `security_class_id`). Output is an event log. Its state can be rebuilt by replaying the log, which is what makes the audit and disaster recovery work.
- **Auction algorithm:** for each candidate price p in the order set, executable volume V(p) = min(cumulative buy ≥ p, cumulative sell ≤ p). Choose the p that maximises V. Tie-breaks: minimum imbalance → closest to the reference price (NAV) → price-time priority for allocation.
- **Snapshots** every N commands to Postgres; warm standby replica consumes the same log (active/passive with leader lease in etcd/Postgres advisory lock).
- **Kill switch per class** (ops and automatic surveillance triggers).
- **Market data:** auction indicative price and imbalance published every 30s during the window via WebSocket; trades written to Timescale; OHLC, NAV premium/discount.

```text
Order { id, investor_id, class_id, side, qty, limit_price, tif: AUCTION|GTC_AUCTION|IOC,
        funding_hold_id | token_hold_id, idempotency_key, created_at }
Events: OrderAccepted, OrderRejected(reason), OrderCancelled, AuctionOpened,
        IndicativePrice, AuctionUncrossed{price, volume}, Fill{order_id, qty, price, trade_id}
```

### 6.4 Settlement: DvP with zero principal risk

Both legs are **reserved before matching** (cash hold in the ledger, token freeze on-chain), so settlement cannot fail for lack of money or tokens. Only technical failures remain, and those are retried idempotently.

```mermaid
sequenceDiagram
  participant ME as Matching Engine
  participant ST as settlement-svc (saga)
  participant LG as ledger-svc
  participant CG as chain-gateway
  participant CH as Besu (Rail B)
  ME->>ST: TradeMatched(trade_id, buyer, seller, qty, px)
  ST->>LG: post SETTLEMENT_PENDING (move buyer hold → in-flight)
  ST->>CG: forcedTransfer(seller→buyer, qty) via agent role  [idempotent by trade_id]
  CG->>CH: tx (MPC-signed)
  CH-->>CG: receipt, finalised (QBFT: 1 block)
  CG-->>ST: TxFinalized
  ST->>LG: post SETTLED (in-flight → seller cash, fees, TDS payable)
  ST-->>ME: SettlementCompleted
  Note over ST: on chain failure after N retries → unfreeze tokens,<br/>release cash hold, TradeBusted + ops alert
```

**Settlement cycle:** T+0 on Rail B (minutes). Rail A follows the exchange (T+1). Rail C follows the share-transfer workflow (stamp duty on transfer of unlisted shares is collected and paid through the e-stamping adapter).

---

## 7. Layer 7 — Payments, treasury and the internal ledger

*Depth step 7.*

### 7.1 Money flows

```mermaid
flowchart LR
  INV[Investor bank<br/>NRE / NRO / Resident / Foreign] -- UPI / NEFT / RTGS / SWIFT --> VA[Virtual account<br/>per investor @ escrow bank]
  VA --> ESC[(Escrow: Investor Money<br/>segregated, per rail)]
  ESC -- subscription close --> SPVB[(SPV bank account)]
  SPVB -- rent net of expenses --> DISTE[(Distribution escrow)]
  DISTE -- payouts net of TDS --> INV
  ESC -- withdrawals --> INV
  ESC -- fees --> OPS[(Propstock operating account)]
  TDS[(TDS payable)] --> GOV[Income Tax Dept]
```

**Non-negotiable treasury rules:**

1. Investor money is held in **segregated escrow accounts** (separate per rail; per SPV for subscriptions). It never sits in Propstock's operating account.
2. Every investor pay-in arrives through a **unique virtual account** (no manual matching). Pay-ins from third-party accounts are rejected: payer-name and account matching against KYC (penny-drop verified).
3. Funding-source tagging: the virtual account records whether money came from NRE, NRO, resident or foreign inward remittance (with FIRC/purpose code). The tag carries through to the **lot**.
4. Withdrawals go only to verified bank accounts of the same investor, and NRO→NRE moves are blocked unless a CA certificate (15CA/15CB) is on file.

### 7.2 Internal double-entry ledger (ledger-svc)

The ledger is **the** source of truth for cash and for platform-side claims on tokens. Bank statements, PG settlements and chain state are external facts the ledger reconciles to.

**Chart of accounts (excerpt):**

| Account | Type | Per |
|---|---|---|
| `investor:{id}:cash:available:{ccy}` | Liability | investor, currency |
| `investor:{id}:cash:held:{ccy}` | Liability | investor (order/subscription holds) |
| `escrow:bank:{bank_acct}` | Asset | physical escrow account |
| `settlement:inflight:{ccy}` | Liability | — |
| `offering:{id}:subscriptions` | Liability | offering |
| `spv:{id}:payable` | Liability | SPV |
| `fees:trading` / `fees:mgmt` / `fees:fx` | Revenue | — |
| `tax:tds_payable:{section}` | Liability | tax section |
| `suspense:unmatched_payins` | Liability | — (must be zero at end of day) |

**Ledger guarantees:**

- Append-only `journal_entries` + `postings`; no UPDATE or DELETE (enforced by DB grants and triggers).
- Every entry balances (Σ postings = 0, per currency).
- **Single writer per account shard** (serialised through `SELECT … FOR UPDATE` on the account balance row, or a partitioned queue). Balances are a materialised snapshot plus the posting stream.
- Amounts stored as `NUMERIC(38,0)` in **minor units**. Never floats. (The current codebase uses `BIGINT` INR; that stays compatible.)
- Every entry links to a business reference (`trade_id`, `payin_id`, `distribution_id`) and an `idempotency_key` (unique).

**Reconciliation (automated, nightly plus intraday):**

| Recon | Left | Right | Tolerance |
|---|---|---|---|
| Bank | `escrow:bank:*` balances | bank statement (MT940 / API) | 0 |
| PG | PG settlement report | `payins` | 0 |
| Tokens Rail B | Σ projection holdings | on-chain `balanceOf` for all holders | 0 units |
| Units Rail A | projection | RTA/depository file | 0 units |
| Investor liability | Σ investor cash accounts | escrow bank balance − in-flight − fees not yet swept | 0 |

A break raises a P1 incident and auto-freezes withdrawals for the affected rail (configurable).

### 7.3 FX

- Reuses and hardens the existing `fx_rates` table and `scripts/refresh-fx-rates.js`. In production: bank-quoted rates, with quote IDs held for 60s and a disclosed spread.
- Each `FxConversion` books two legs plus spread revenue in the ledger.
- Rail B (IFSC) settles in **USD** through an IFSC Banking Unit, so NRIs avoid INR conversion until withdrawal.

### 7.4 Cash-leg adapter (built to change)

```ts
interface CashLeg {
  reserve(investorId, amount, ccy, ref): Promise<HoldId>
  settle(holdId, toAccount, ref): Promise<void>
  release(holdId, ref): Promise<void>
}
// Implementations: InternalLedgerCashLeg (today), UmiWcbdcCashLeg (future), IfscUsdCashLeg
```

---

## 8. Layer 8 — Data architecture

*Depth step 8.*

### 8.1 Stores

| Store | Content | Notes |
|---|---|---|
| **PostgreSQL 16** (primary cluster) | One schema per context: `identity`, `origination`, `issuance`, `venue`, `corpact`, `registry`, `compliance`, plus the existing `public` (Y-AXIS CRM) | Multi-AZ (RDS/Aurora), PITR 35 days |
| **Ledger Postgres** (separate cluster) | `ledger.*` only | Separate credentials, separate on-call blast radius, synchronous replica |
| Kafka / Redpanda | Event backbone; topics per aggregate; 30-day retention plus tiered storage to S3 indefinitely for regulatory replay | Schema Registry (Avro/Protobuf) |
| Redis | Sessions, rate limits, quote caches, WebSocket fan-out | Not a source of truth |
| TimescaleDB | Trades, indicative prices, NAV history | Market-data API |
| S3 + Object Lock (compliance mode) | KYC docs, data room, signed agreements, statements | SSE-KMS; retention 8 years (PMLA requires 5 years after the relationship ends) |
| Warehouse (ClickHouse / Redshift) | Analytics, regulatory reports, BI | Fed by CDC (Debezium) and Kafka; PII tokenised |

### 8.2 Core schema (abbreviated DDL)

```sql
-- identity
CREATE TABLE identity.investors (
  id UUID PRIMARY KEY, user_id UUID UNIQUE REFERENCES public.users(id),
  investor_type TEXT CHECK (investor_type IN ('individual','huf','company','trust','fund')),
  residency TEXT NOT NULL,             -- ISO-3166
  fema_status TEXT CHECK (fema_status IN ('resident','nri','oci','foreign')),
  category TEXT CHECK (category IN ('retail','accredited','institutional')),
  kyc_status TEXT NOT NULL DEFAULT 'pending', kyc_expires_at TIMESTAMPTZ,
  risk_rating TEXT, pan_hash TEXT, fatca_crs JSONB, created_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE identity.wallets (
  id UUID PRIMARY KEY, investor_id UUID REFERENCES identity.investors(id),
  network TEXT, address TEXT, custody TEXT CHECK (custody IN ('platform_mpc','self_whitelisted')),
  onchain_id TEXT, status TEXT, UNIQUE (network, address)
);

-- origination / securities
CREATE TABLE origination.assets (
  id UUID PRIMARY KEY, project_id UUID REFERENCES public.projects(id),  -- link to existing inventory
  spv_name TEXT, spv_cin TEXT, rail TEXT CHECK (rail IN ('A_SM_REIT','B_IFSC','C_PRIVATE')),
  asset_stage TEXT CHECK (asset_stage IN ('completed_leased','completed_vacant','under_construction')),
  status TEXT, dataroom_root_hash TEXT, created_at TIMESTAMPTZ DEFAULT now(),
  CONSTRAINT rail_a_completed CHECK (rail <> 'A_SM_REIT' OR asset_stage = 'completed_leased')
);
CREATE TABLE origination.security_classes (
  id UUID PRIMARY KEY, asset_id UUID REFERENCES origination.assets(id),
  symbol TEXT UNIQUE, isin TEXT, token_address TEXT, network TEXT,
  total_units NUMERIC(38,0), unit_face_minor NUMERIC(38,0), ccy TEXT,
  policy_id UUID, trading_mode TEXT CHECK (trading_mode IN ('auction','continuous','bulletin','broker'))
);

-- registry projection
CREATE TABLE registry.lots (
  id UUID PRIMARY KEY, investor_id UUID, class_id UUID,
  qty NUMERIC(38,0) NOT NULL CHECK (qty >= 0), cost_minor NUMERIC(38,0), ccy TEXT,
  funding_source TEXT CHECK (funding_source IN ('nre','nro','resident','foreign_remit','ifsc_usd')),
  acquired_at TIMESTAMPTZ, lockup_until TIMESTAMPTZ, source_ref TEXT  -- allocation/trade id
);

-- venue
CREATE TABLE venue.orders (
  id UUID PRIMARY KEY, investor_id UUID, class_id UUID, side TEXT, qty NUMERIC(38,0),
  limit_px_minor NUMERIC(38,0), tif TEXT, status TEXT, hold_ref TEXT,
  idempotency_key TEXT UNIQUE, created_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE venue.trades (
  id UUID PRIMARY KEY, class_id UUID, auction_id UUID, buy_order UUID, sell_order UUID,
  qty NUMERIC(38,0), px_minor NUMERIC(38,0), settled_at TIMESTAMPTZ, chain_tx TEXT, status TEXT
);

-- ledger (separate cluster)
CREATE TABLE ledger.accounts (id TEXT PRIMARY KEY, type TEXT, ccy TEXT, balance NUMERIC(38,0) NOT NULL DEFAULT 0,
  allow_negative BOOLEAN DEFAULT false, version BIGINT DEFAULT 0);
CREATE TABLE ledger.journal_entries (id UUID PRIMARY KEY, kind TEXT, ref_type TEXT, ref_id TEXT,
  idempotency_key TEXT UNIQUE NOT NULL, posted_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE ledger.postings (entry_id UUID REFERENCES ledger.journal_entries(id),
  account_id TEXT REFERENCES ledger.accounts(id), amount NUMERIC(38,0) NOT NULL, ccy TEXT,
  PRIMARY KEY (entry_id, account_id, ccy));
-- deferred constraint trigger: SUM(amount) per (entry_id, ccy) = 0

-- outbox (every context)
CREATE TABLE <ctx>.outbox (id UUID PRIMARY KEY, aggregate TEXT, aggregate_id TEXT, event_type TEXT,
  payload JSONB, created_at TIMESTAMPTZ DEFAULT now(), published_at TIMESTAMPTZ);

-- audit (hash-chained, upgrades existing public.audit_log)
CREATE TABLE compliance.evidence (seq BIGSERIAL PRIMARY KEY, actor TEXT, action TEXT, subject TEXT,
  payload JSONB, prev_hash BYTEA, hash BYTEA NOT NULL, at TIMESTAMPTZ DEFAULT now());
```

### 8.3 Event catalogue (excerpt, AsyncAPI)

`identity.InvestorVerified` · `origination.AssetListed` · `issuance.SubscriptionReceived` · `issuance.UnitsAllocated` · `venue.OrderAccepted` · `venue.AuctionUncrossed` · `venue.TradeMatched` · `settlement.SettlementCompleted` · `chain.TokenTransferObserved` · `ledger.JournalPosted` · `corpact.RecordDateFixed` · `corpact.DistributionPaid` · `compliance.DecisionMade` · `surveillance.AlertRaised`

Envelope: `{event_id, event_type, version, occurred_at, aggregate_id, causation_id, correlation_id, actor, payload}`

### 8.4 Data residency and privacy (DPDP Act 2023)

- All primary data stays in `ap-south-1`; DR in `ap-south-2` (Hyderabad).
- PII is minimised and field-level encrypted (PAN, Aadhaar reference, bank account) with KMS envelope keys. Aadhaar numbers are **never stored**; only the masked number or vault reference allowed by UIDAI rules.
- Consent records (the existing `consent.ts` / cookie banner is extended to data-processing consent), and data-principal rights workflows (access, correction, erasure subject to PMLA retention).

---

## 9. Layer 9 — Security, custody and key management

*Depth step 9.*

### 9.1 Key hierarchy

| Key / role | Holder | Mechanism | Powers |
|---|---|---|---|
| Governance owner (factory, implementation authority) | Platform directors + independent | Safe 3-of-5 + 48h timelock, hardware wallets | Upgrades, new modules |
| Asset owner (per security class) | Trustee + manager + platform | Safe 2-of-3 | Mint (issuance), burn (redemption), compliance config |
| **Settlement agent** | settlement-svc | **MPC (custodian), policy engine** | forcedTransfer **only** for matched trades with a valid trade_id; rate- and volume-limited |
| Identity agent | identity-svc | MPC | register/update identities, add claims |
| Incident pauser | Security on-call | Safe 2-of-3 | pause only |
| Investor wallets (default) | Custodian on the investor's behalf | MPC sub-vaults | Moved only by platform workflows the investor authorised |
| Self-custody wallets (opt-in, Rail B) | Investor | Whitelisted address with ONCHAINID | Transfers still pass the compliance modules |

The **MPC policy engine** is defence in depth. Even if settlement-svc is compromised, the custodian's policy refuses any transfer that:

- lacks a matching signed settlement instruction
- exceeds per-transaction or daily limits
- goes to an address not in the identity registry

### 9.2 Application security

The current code needs these changes before any money flows:

| Current state (observed in repo) | Required change |
|---|---|
| `JWT_SECRET` falls back to `'dev-only-secret'` ([auth.js](../../backend/src/middleware/auth.js)) | Fail hard at boot if missing; move to an OIDC provider (Keycloak / Cognito / Auth0) with **short-lived access tokens (≤15 min) + rotating refresh tokens + server-side revocation** |
| CORS defaults to `*` ([server.js](../../backend/src/server.js)) | Explicit allowlist; ops console on a separate origin behind SSO + VPN/ZTNA |
| 12h JWT, no revocation | Session store with device binding; **step-up auth** (TOTP/passkey) for withdrawals, bank changes, orders above a threshold, wallet binding |
| TOTP 2FA optional (migration 018) | **Mandatory** for all investors before first funding; passkeys (WebAuthn) as the preferred factor |
| `audit_log` records only admin/staff mutations, best-effort insert ([auditLog.js](../../backend/src/middleware/auditLog.js)) | Hash-chained `compliance.evidence` written **in the same DB transaction** as the business change, covering all actors; daily Merkle root anchored on-chain |
| Billing "simulates" charges and records success when no provider is set ([billing.js](../../backend/src/lib/billing.js)) | Not allowed in any money path: fail closed if not configured; simulation only behind an explicit `SANDBOX=true` flag that cannot be set in production |
| Single PM2 instance on one EC2 | See Section 10.4 |

Plus:

- OWASP ASVS L3 for money paths.
- Rate limiting per IP, per user and per endpoint.
- WAF bot control.
- Idempotency keys.
- Request signing for the mobile app.
- Secrets in AWS Secrets Manager.
- SBOM and dependency scanning (Dependabot / Snyk).
- Container image signing (cosign).
- Annual VAPT plus continuous bug bounty.
- SOC 2 Type II / ISO 27001 roadmap (custodians and banks will ask).

### 9.3 Threat model (STRIDE, top risks)

| Threat | Vector | Control |
|---|---|---|
| Account takeover → drain to attacker bank | Phishing, SIM swap | Passkeys, step-up, **72h cool-off on new bank accounts**, withdrawals only to penny-drop-verified, name-matched accounts |
| Insider mints or force-transfers tokens | Rogue admin | Mint needs the asset Safe (trustee co-sign); forcedTransfer only through MPC policy tied to trade IDs; every action in hash-chained evidence |
| Ledger tampering | DB admin | Append-only grants, hash chain over journal entries, daily external anchor, segregated ledger DB credentials |
| Smart-contract bug | Code | Audits, invariants, pause, non-upgradeable token logic, bug bounty |
| Oracle/NAV manipulation → price bands | Fake valuation | NAV only from registered valuers, signed payloads, 2-person review, band changes logged |
| Wash trading / spoofing | Linked accounts | Beneficial-owner graph, self-trade prevention, surveillance rules (Section 10.2) |
| Chain-DB divergence | Indexer bug, reorg | QBFT finality, finalised-only ingestion, nightly full rebuild comparison, auto-freeze |
| Validator collusion (Besu) | 3 of 4 validators | Independent validator (trustee or custodian), validator-set changes need governance Safe; daily state-root anchored to a public chain |

---

## 10. Layer 10 — Compliance, surveillance, operations and infrastructure

*Depth step 10.*

### 10.1 Compliance engine

- **Policy-as-code** (Open Policy Agent / Rego, or a typed rule DSL) with versioned policy bundles per rail and per security class.
- Synchronous gate API: `decide(action, subject, context) → {allow|deny|review, reasons[], policy_version}`. Every decision is stored (explainability for the regulator).
- **Onboarding:**
  - PAN verification
  - CKYC search/download
  - DigiLocker or Aadhaar offline e-KYC (resident)
  - Passport + overseas address proof + video-KYC (NRI/foreign)
  - FATCA/CRS self-certification
  - PEP/sanctions screening (UN, OFAC, EU, MHA lists) with ongoing re-screening
  - Risk rating
  - Bank verification by penny-drop
- **Suitability and limits:** risk-profiling questionnaire; concentration warnings; category checks (e.g., accredited-only classes on Rail B).
- **AML monitoring:** rules for structuring, rapid in-out, third-party funding attempts, unusual geography. STR/CTR workflow for reporting to **FIU-IND** (PMLA). The Principal Officer role sits in the ops console.
- **Records:** retained per PMLA (5 years after the relationship ends) and SEBI/IFSCA requirements.

### 10.2 Market surveillance

| Rule | Signal |
|---|---|
| Wash trade | Buyer and seller share a beneficial owner, device, bank or IP cluster |
| Spoofing / layering | Large orders cancelled just before uncross, with an indicative-price swing |
| Marking the close | Last-minute orders moving the clearing price beyond a threshold vs NAV |
| Insider trading | Trades by insider-list members (SPV directors, manager staff, valuers) inside a blackout window around NAV or tenant events |
| Circular trading | Graph cycles over N days |

Alerts go to cases (four-eyes review), then actions: freeze, report, off-board.

### 10.3 Corporate actions

- **Distributions:**
  1. Property manager books rent.
  2. Waterfall runs: opex → management fee → reserves → distributable.
  3. Trustee approves.
  4. Record date fixed (snapshot of the register of record).
  5. Per-investor entitlement.
  6. **TDS by residency and instrument** (e.g., REIT distribution components: interest/dividend/other; non-resident rates and treaty claims via Form 10F/TRC).
  7. Ledger posting.
  8. Payout to the bank (or stable-value USD on Rail B).
  9. Form 16A, annual tax statement, capital-gains report.
- **Governance votes:** proposal → snapshot → voting (web/app; Rail B can be on-chain through a snapshot-based voting contract) → result certified by the trustee → binding through the unitholder-meeting provisions of the trust deed.
- **Redemption / exit:**
  - (a) secondary sale
  - (b) periodic buy-back windows from SPV reserves
  - (c) asset sale → final distribution → token burn

  This **reuses and generalises the existing `exit_requests` concept**.

### 10.4 Infrastructure and operations

```mermaid
flowchart TB
  subgraph AWS["AWS ap-south-1 (Mumbai) — 3 AZ"]
    WAF[WAF + CloudFront] --> ALB
    ALB --> EKS[EKS / ECS Fargate<br/>services, autoscaled]
    EKS --> AUR[(Aurora PG — core)]
    EKS --> LED[(Aurora PG — ledger, isolated subnet)]
    EKS --> MSK[[MSK / Redpanda]]
    EKS --> ELC[(ElastiCache Redis)]
    BESU[Besu validator node — Propstock<br/>private subnet] 
    EKS --> BESU
    VPCE[PrivateLink → MPC custodian, bank APIs]
  end
  subgraph Partners
    V2[Validator — Custodian]
    V3[Validator — Trustee]
    V4[Validator — Independent]
  end
  BESU <--> V2 & V3 & V4
  subgraph DR["DR ap-south-2 (Hyderabad)"]
    DRDB[(Cross-region replicas)]
    DRK[[Mirror Maker]]
  end
  AUR -.-> DRDB
  MSK -.-> DRK
```

- **IaC:** Terraform. **GitOps:** ArgoCD. Environments: `dev` → `staging` (public testnet/Besu dev net, bank sandbox) → `prod`. Separate AWS accounts per environment (Control Tower).
- **CI/CD:** lint, type-check, unit and contract tests, Foundry/Slither, SAST/DAST, image scan, signed images, canary deploys. **Matching engine and ledger deploy only in a maintenance window, outside the auction window.**
- **Observability:** OpenTelemetry traces across saga steps (`correlation_id` = trade_id); Prometheus/Grafana; business SLO dashboards (unreconciled amount, settlement lag, pending payouts); PagerDuty.
- **Resilience:** RPO ≤ 1 min (ledger: 0, synchronous replica) · RTO ≤ 1 h for trading, 4 h for the rest. Quarterly DR game-days. Matching engine recovers by snapshot plus log replay.
- **Ops runbooks:** reconciliation break, settlement stuck, chain halt (QBFT needs ≥3/4 validators; if halted, trading pauses and cash stays held), custodian outage, bank outage, key compromise, contract pause.

---

## 11. End-to-end flows

### 11.1 Investor onboarding (NRI example)

```mermaid
sequenceDiagram
  actor I as NRI investor
  participant W as Web/App
  participant ID as identity-svc
  participant K as KYC/AML providers
  participant C as compliance-svc
  participant CU as MPC custodian
  participant CH as Chain
  I->>W: Sign up (email, phone OTP, passkey)
  W->>ID: create investor (residency=AE, fema=nri)
  I->>W: Passport, overseas address, PAN, video-KYC, FATCA/CRS
  ID->>K: verify + screen
  K-->>ID: pass (risk=medium)
  ID->>C: decide(onboard)
  C-->>ID: allow, policy v12
  I->>W: Add NRE bank account
  ID->>K: penny-drop + name match
  ID->>CU: create sub-vault wallet
  ID->>CH: registerIdentity(wallet, ONCHAINID, country=AE) + claims
  ID-->>W: InvestorVerified → virtual account issued for funding
```

### 11.2 Primary issuance

```mermaid
sequenceDiagram
  participant SP as Sponsor / Ops
  participant OR as origination
  participant TR as Trustee
  participant IS as issuance-svc
  participant L as ledger
  participant CG as chain-gateway
  SP->>OR: Create asset, data room, DD checklist
  OR->>TR: Approval request (legal, valuation, title)
  TR-->>OR: Approved → AssetApproved, data-room root hash anchored
  OR->>CG: Deploy T-REX suite for class (via factory, asset Safe)
  SP->>IS: Open offering (size, price, min ticket, window, allocation rule)
  loop Subscription window
    IS->>L: hold investor cash → offering:subscriptions
  end
  IS->>IS: Close, allocate (pro-rata or FCFS), compute refunds
  IS->>L: move allocated cash → spv:payable, refund remainder
  IS->>CG: mint(allocations) — asset Safe co-signed
  CG-->>IS: finalised → UnitsAllocated → lots created (funding source, lock-up)
  IS->>SP: Release funds to SPV after trustee sign-off
```

### 11.3 Secondary trade (Rail B auction)

Order → pre-trade gate (holds) → auction window → uncross → `TradeMatched` → DvP saga (Section 6.4) → ledger settled → projection updated from the chain event → contract notes and statements → surveillance scan.

### 11.4 Rent distribution

`PropertyOps.RentBooked` → waterfall → trustee approves → `RecordDateFixed` (snapshot block N / RTA file) → entitlement calculation → TDS → ledger → payouts → `DistributionPaid` → tax certificates.

---

## 12. Integration with the existing Y-AXIS codebase

The current monorepo is an Express (ESM) API on PostgreSQL with a React/Vite front-end, running as a single PM2 process. It already has much of the **origination and channel** side of Propstock:

| Existing (repo) | Becomes in Propstock |
|---|---|
| `users` (roles buyer/admin/developer_partner), `auth.js`, `totp.js`, `sso.js` | Identity basis. Add an `investor` role, `identity.investors`, KYC; move auth to OIDC |
| `developers` (credibility scorecard), `projects` (yield, RERA), `developer_mandates` | **Asset origination pipeline**: a completed, leased project becomes a Rail A/B candidate; under construction goes to Rail C only (R7) |
| `documents` (title_deed, ec, sale_agreement, approval) + `agreementScanner.js` | **Data room**: add SHA-256 hashes, version, Object Lock, on-chain root anchoring |
| `progress_updates`, `tenancies`, `maintenance_requests` | Property Ops: rent roll, occupancy, investor reporting |
| `fx_rates` + `refresh-fx-rates.js` | Treasury FX (bank quotes in production) |
| `exit_requests` (resale/repatriation) | Generalised into secondary listing and redemption requests |
| `partners`, `partner_allocations`, `commissions`, referral tracking | **Distribution channel**: partner-attributed subscriptions; commissions as ledger entries with regulatory disclosure |
| `leads`, `lead_activities`, CRM, `emailSequence.js`, `whatsapp.js`, `notify.js` | Investor acquisition and notifications (notification-svc wraps these) |
| `esign.js`, `contractTemplates.js`, `signature_requests` | Subscription agreements, trust-deed acknowledgements, transfer deeds (Rail C) |
| `billing.js` (Razorpay/Stripe stubs) | Replaced by treasury-svc adapters (escrow virtual accounts). PG kept only for platform fees and memberships |
| `audit_log` middleware | Superseded by hash-chained `compliance.evidence` (keep the middleware as a secondary log) |
| `AffordabilityCalculator`, `EmiCalculator` UI | Add a yield / IRR / distribution simulator for token investments |

**Codebase evolution path:**

1. Convert `backend` to TypeScript, introduce `/modules/<context>` folders, add an outbox table and a Kafka publisher.
2. Stand up `ledger-svc`, `chain-gateway` + `indexer`, and `treasury-svc` as new services in a new `services/` folder of the monorepo (pnpm workspaces / Turborepo).
3. Add `contracts/` (Foundry) and `infra/` (Terraform).
4. Front-end: add `/invest`, `/marketplace`, `/portfolio`, `/wallet` routes to the existing React app, and build the ops console as a separate app.

Target monorepo:

```text
yaxis-platform/
├── frontend/              existing site + /invest /marketplace /portfolio
├── apps/ops-console/      compliance, trustee, treasury, surveillance
├── apps/mobile/           React Native
├── backend/               existing API → modular monolith (identity, origination, issuance, corpact, compliance, crm)
├── services/ledger/       double-entry ledger (isolated DB)
├── services/matching/     auction / matching engine
├── services/settlement/   DvP saga orchestrator
├── services/treasury/     bank + PG adapters, recon
├── services/chain-gateway/ tx builder, nonce mgr, MPC client
├── services/indexer/      finalised event ingestion
├── contracts/             Foundry: T-REX deployment, modules, DvPEscrow, EvidenceAnchor
├── packages/              shared types, event schemas (AsyncAPI), SDKs
├── database/              migrations (per schema)
└── infra/                 Terraform, Helm, ArgoCD
```

---

## 13. Delivery roadmap

| Phase | Duration (indicative) | Scope | Exit criteria |
|---|---|---|---|
| **0 — Foundations** | 0–3 mo | Legal structuring opinions (rails A/B/C); OIDC auth; TS migration; outbox + Kafka; ledger-svc; treasury with escrow bank sandbox; KYC providers; hash-chained evidence; AWS landing zone | Ledger invariants proven by property tests; bank recon green in sandbox |
| **1 — Rail C pilot (private SPV)** | 3–6 mo | One completed or near-complete asset; private placement ≤200; Besu dev → prod network; T-REX deploy; issuance; register + chain mirror; distributions; bulletin board with ROFR | First distribution paid and reconciled; external smart-contract audit ×2 done |
| **2 — Rail B (IFSC)** | 6–12 mo | IFSC entity + sandbox authorisation; USD rail; matching engine (auctions); DvP; surveillance; NRI/foreign onboarding | Regulator sign-off; 3 months of auctions with zero recon breaks |
| **3 — Rail A (SM REIT)** | 9–15 mo (parallel; needs ₹20 cr net-worth manager) | SM REIT scheme; broker and RTA integration; distributor flows; portfolio aggregation across rails | Listing; investor statements combined across rails |
| **4 — Scale** | 15 mo+ | Continuous trading for liquid classes; public-chain bridge if permitted; UMI/wCBDC cash leg; mobile; market makers; API for partner wealth platforms | — |

---

## 14. Non-functional requirements

| Area | Target |
|---|---|
| Availability | Investor app 99.9%; matching and settlement 99.95% during auction windows |
| Latency | Pre-trade gate p99 < 50 ms; order ack p99 < 300 ms; portfolio load p95 < 800 ms |
| Throughput (design) | 50k investors, 500 classes, 20k orders per auction cycle; ledger 1k postings/s sustained |
| Correctness | 0 unreconciled amounts at end of day; exactly-once ledger effects (idempotency keys) |
| Settlement | Rail B T+0 (< 15 min post-uncross), Rail A T+1, Rail C ≤ 10 business days |
| Durability | RPO: ledger 0 / others ≤ 1 min; RTO ≤ 1 h trading |
| Security | ASVS L3 money paths; MFA 100%; keys never in application memory (MPC/HSM) |
| Audit | Every state change traceable to actor + policy version + correlation id; evidence chain verified daily |
| Accessibility | WCAG 2.2 AA |

---

## 15. Risks and open decisions

| # | Risk / decision | Impact | Mitigation / owner |
|---|---|---|---|
| D1 | **Legal opinion on each rail** (CIS exposure, SM REIT eligibility, IFSCA authorisation scope) | Fatal if wrong | External securities counsel before any build beyond Phase 0 |
| D2 | VDA tax classification of security-mirroring tokens | Investor tax 30% + 1% TDS if misclassified | Tax opinion; structure so the token is a register entry of a security; don't market as crypto |
| D3 | Whether Rail C secondary transfers among invitees could be treated as a public offer | Regulatory | Strict whitelisting, ≤200 cap module, ROFR, no public order book |
| D4 | Liquidity: auctions may still clear thin | Investor dissatisfaction | Market-maker agreements (sponsor liquidity reserve), buy-back windows, NAV-anchored bands |
| D5 | Custodian choice (Fireblocks vs Indian provider like Liminal) | Data residency, cost | RFP; must support Besu/EVM, policy engine, India hosting |
| D6 | Besu consortium governance (who runs validators) | Decentralisation and trust | Trustee and custodian as validators; public-chain state-root anchoring |
| D7 | Under-construction inventory (Y-AXIS's strength) does not fit Rail A | Smaller addressable supply | Rail C, or a debt-like structured note (separate legal analysis) |
| D8 | Asset Tokenisation Bill or SEBI framework changes | Rework | Policy-as-code, venue and cash-leg adapters, network-agnostic contracts |
| D9 | Team capability (ledger, contracts, regulated ops) | Delivery risk | Hire/partner: ledger engineer, Solidity lead, compliance officer, MLRO |

---

## 16. Validation log (3 iterations)

Each pass reviewed the full draft against a different lens. Issues found were fixed in the design above.

### Iteration 1 — Regulatory and legal consistency

| Finding in draft | Severity | Resolution |
|---|---|---|
| Draft v0 had **one** internal order-book exchange for all tokenised assets. SM REIT units must be **exchange-listed**, so a private Propstock venue cannot match them, and a public order book for non-SM-REIT fractions is a likely unregistered CIS. | Critical | Introduced the **three rails** and the **venue abstraction**: broker routing for Rail A, own matching only on Rail B (IFSCA), bulletin board with ROFR for Rail C |
| Draft treated the token as ownership. Indian law (and the 2026 Bill's stated principle) says issuing a token does not transfer ownership. | High | **Register-of-record model** (5.6): the token mirrors the legal register, or is the register only where the regulator recognises it (IFSC) |
| Under-construction projects were candidates for tokenised offering. SM REITs require completed, revenue-generating assets. | High | Rule R7 + DB `CHECK` constraint `rail_a_completed` |
| No handling of NRI repatriability. | High | Funding-source tag per lot, virtual-account source detection, NRO→NRE block (R4, 7.1) |
| Personal data in on-chain claims. | High (DPDP) | Claims are hash + expiry only; PII off-chain, encrypted |
| Rail C allowed unlimited holders. | Medium | `MaxHolders(200)` compliance module + s.42 offeree tracking |

### Iteration 2 — Technical correctness and failure modes

| Finding | Severity | Resolution |
|---|---|---|
| Settlement could fail after matching if the buyer's cash was not there (principal risk). | Critical | **Pre-funding and pre-locking** before order acceptance; DvP saga with compensations (6.4) |
| Dual-write risk: service writes DB and publishes to Kafka separately. | High | Transactional outbox in every context |
| Indexer consuming unfinalised blocks → projection could show reorged transfers. | High | Finalised-only ingestion; QBFT instant finality; nightly full rebuild comparison; auto-freeze on break |
| Rail C register and chain mirror could diverge. | High | Single saga, register first, chain mirror with retry, 15-minute divergence alarm |
| Ledger amounts as floats in one draft table. | High | `NUMERIC(38,0)` minor units; balanced-entry deferred trigger |
| Matching engine HA: two active instances could double-match. | High | Active/passive with leader lease; deterministic replay from an ordered partition per class |
| Settlement agent key compromise could move any token. | Critical | MPC policy engine bound to signed settlement instructions + limits + registry-only destinations |
| Existing code: dev-secret fallback, CORS `*`, simulated billing recorded as success, best-effort audit log. | High | Section 9.2 remediation table, all marked **blocking before go-live** |

### Iteration 3 — Operational, commercial and delivery viability

| Finding | Severity | Resolution |
|---|---|---|
| Continuous order book on illiquid assets → wide spreads, manipulation, bad UX. | High | **Periodic call auctions** as default; RFQ for blocks; continuous trading only per class above a liquidity threshold |
| Full microservices from day 1 is too heavy for the current team and codebase. | High | **Modular monolith**, with only the money-critical services isolated; TypeScript continuity |
| Roadmap started with Rail A, which needs a ₹20 cr net-worth manager and SEBI registration (long lead). | Medium | Re-sequenced: Rail C pilot → Rail B → Rail A in parallel once capitalised |
| No plan for exit liquidity → investor trust risk. | Medium | Buy-back windows from SPV reserves, sponsor liquidity reserve, asset-sale exit (10.3) |
| Reconciliation was described but had no tolerance or action defined. | Medium | Recon matrix with zero tolerance and automatic freezes (7.2) |
| Public chain gas and visibility costs for retail-sized trades. | Medium | Besu QBFT default; public L2 optional later |
| Single EC2 + PM2 deployment can't meet availability or DR targets. | High | AWS multi-AZ EKS/ECS, Aurora, cross-region DR, IaC (10.4) |

**Residual items that need humans, not architecture:** D1 (legal opinions), D2 (tax opinion), D5 (custodian RFP), D6 (validator consortium agreements). The architecture is built so that any outcome of those decisions changes configuration or adapters, not the core.

---

## 17. Sources

Regulatory statements reflect public sources as of October 2026 and **are not legal advice**. Several are secondary (law-firm and news summaries). Confirm against primary texts (SEBI REIT Regulations, IFSCA circulars, FEMA NDI Rules, Income-tax Act, the Bill text) with counsel.

- SEBI SM REIT amendments: [Acuity Law](https://acuitylaw.co.in/regulatory-update-sebi-amends-reit-regulations-to-address-fractional-ownership-in-real-estate-assets/) · [Housing.com](https://housing.com/news/sebi-notifies-small-and-medium-reit-regulations/) · [Deloitte tax alert](https://www2.deloitte.com/content/dam/Deloitte/in/Documents/tax/in-tax-gbt-regulations-for-small-and-medium-real-estate-investment-trusts-noexp.pdf) · [Mondaq](https://www.mondaq.com/india/fund-management-reits/1458506/regulatory-update-sebi-amends-reit-regulations-to-address-fractional-ownership-in-real-estate-assets)
- IFSCA tokenisation consultation paper (Feb 2025): [IFSCA PDF](https://ifsca.gov.in/Document/ReportandPublication/ifsca-consultation-paper-on-regulatory-approach-towards-tokenization-of-real-world-assets03032025111644.pdf) · [Ledger Insights](https://www.ledgerinsights.com/regulated-asset-tokenization-gift-city-india/) · [Chambers](https://chambers.com/articles/tokenisation-gift-city)
- Tokenisation and CIS analysis: [Trilegal](https://trilegal.com/news-insights/thought-leadership/tokenisation-in-india-explained-what-it-means-for-securities-regulation-and-investors/) · [IRCCL](https://www.irccl.in/post/tokenized-real-estate-in-india-navigating-regulatory-and-structural-gaps-part-i)
- Asset Tokenisation (Regulation) Bill, 2026: [Cyril Amarchand Mangaldas blog](https://corporate.cyrilamarchandblogs.com/2026/03/fig-paper-no-55-vda-series-10-indias-first-asset-tokenisation-bill-what-it-means-for-the-digital-assets-space/) · [Mondaq](https://www.mondaq.com/india/commoditiesderivativesstock-exchanges/1764922/indias-asset-tokenisation-bill-2026a-landmark-proposal-a-fractured-legal-foundation-and-a-long-road-to-passage) · [Legal500](https://www.legal500.com/developments/thought-leadership/from-title-deeds-to-digital-tokens-parliaments-tryst-with-tokenization-bill/)
- RBI Unified Markets Interface / tokenised CDs: [Eastern Mirror (IANS)](https://www.easternmirrornagaland.com/rbi-expands-e-rupee-pilots-starts-tokenised-credit-deposit-trial) · [Vajiram & Ravi](https://vajiramandravi.com/current-affairs/?p=67992)
- FEMA and NRI REIT investment: [Dealplexus](https://www.dealplexus.com/blog/nri-sm-reit-fema-compliance) · [BCAJ](https://bcajonline.org/wp-content/uploads/2025/04/11.-Non-Repatriable-Investment-by-NRIs-and-OCIs-under-FEMA-An-Analysis-–-Part-1.pdf)
- ERC-3643 / T-REX: [EIP-3643](https://eips.ethereum.org/EIPS/eip-3643) · [QuillAudits explainer](https://www.quillaudits.com/blog/rwa/erc-3643-explained)
