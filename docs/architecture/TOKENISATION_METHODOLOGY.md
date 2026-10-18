# Y-AXIS Propstock — Tokenisation Process and Methodology

> How a property becomes a compliant, tradable token, and which global regimes and standards the process is built to satisfy.
> Status: **v1.0** · Date: 2026-10-19 · Companion to [PROPSTOCK_ARCHITECTURE.md](PROPSTOCK_ARCHITECTURE.md)

---

## Contents

0. [Summary](#0-summary)
1. [India's Asset Tokenisation Bill 2026 and what it means for the process](#1-indias-asset-tokenisation-bill-2026-and-what-it-means-for-the-process)
2. [Methodology principles](#2-methodology-principles)
3. [The tokenisation lifecycle (8 phases, 8 gates)](#3-the-tokenisation-lifecycle-8-phases-8-gates)
4. [Rights-to-code matrix](#4-rights-to-code-matrix)
5. [Global regimes for tokenised assets](#5-global-regimes-for-tokenised-assets)
6. [Global standards and norms](#6-global-standards-and-norms)
7. [Token technical standards compared](#7-token-technical-standards-compared)
8. [One control set, many regimes: the compliance control framework](#8-one-control-set-many-regimes-the-compliance-control-framework)
9. [Jurisdiction packs: how the platform complies in many places at once](#9-jurisdiction-packs-how-the-platform-complies-in-many-places-at-once)
10. [Review log](#10-review-log)
11. [Sources](#11-sources)

---

## 0. Summary

Tokenisation is the **conversion of a legally recognised right in an asset into a digital unit on a ledger**, so that it can be issued, held, transferred and serviced programmatically. That right might be an SPV share, a REIT unit or a fund interest. The asset itself, the building, never moves onto the chain. What moves is a **record of who holds which rights**.

Done properly, it is mostly a **legal and operational discipline**, and only partly a technology one. This methodology has eight phases, each closed by a **gate** with named approvers and required evidence:

```text
0 Eligibility → 1 Due diligence → 2 Legal structuring → 3 Token design →
4 Build & assurance → 5 Offering & issuance → 6 Lifecycle servicing → 7 Exit & burn
```

Across all phases, five rules apply:

1. **Law first, code second.** The legal instrument is drafted first. The smart contract is a faithful encoding of it, never the other way round.
2. **Every legal right maps to a control** (the rights-to-code matrix, Section 4). Every control maps to the norm it satisfies (Section 8).
3. **Same activity, same risk, same regulation** (IOSCO). A tokenised security is regulated as a security.
4. **One control set, many regimes.** Rules are expressed as policy configuration ("jurisdiction packs"), so a new market is a new pack, not a rewrite.
5. **Bill-ready by default.** The process already meets every condition the Indian Asset Tokenisation (Regulation) Bill 2026 proposes: legal ownership, valuation, KYC/AML, registered platforms and custodians, and the principle that a token does not by itself transfer ownership. It works today under SEBI and IFSCA rules and can adopt the Bill if it passes.

---

## 1. India's Asset Tokenisation Bill 2026 and what it means for the process

### 1.1 What the Bill proposes

The **Asset Tokenisation (Regulation) Bill, 2026** was introduced as a Private Member's Bill by Raghav Chadha in the Rajya Sabha on 14 March 2026. As described by Cyril Amarchand Mangaldas and Mondaq:

| Area | Provision |
|---|---|
| Form | 27 sections, 11 chapters, technology-neutral |
| Definition | An *asset token* is a "cryptographically secured digital representation" of any right, title, interest or economic benefit in an asset, recorded on DLT |
| Legal recognition (s.3) | Tokens issued under the Bill are valid digital representations of rights in the underlying asset. **Issuing a token does not by itself transfer ownership** unless the arrangement expressly says so. |
| Asset scope | Real estate, commodities, securities, receivables, infrastructure, carbon credits, IP; more by notification |
| Lifecycle | Licensing for issuance, trading, custody and settlement; offering documents; custody norms; platform registration; settlement obligations |
| Regulators | No new regulator. The Central Government designates SEBI (securities), RBI (payments, stable-value, banking), IRDAI/PFRDA (sectoral). An **Inter-Regulatory Coordination Committee (s.8)** handles overlaps; joint directions are allowed |
| Investor protection | Regulator-set disclosure, prudential norms and grievance redressal; aims to stop fraud and mis-selling |
| Enforcement | Up to 10 years' imprisonment, and/or fines of up to ₹25 crore or 3× the gain, whichever is higher; civil cease-and-desist, freezes, registration cancellation |
| Appeals | Securities Appellate Tribunal |
| Transition | Existing projects and sandbox participants get a migration runway |

### 1.2 The gaps commentators identify

These gaps matter more to the design than the provisions do:

| Gap | Why it matters for Propstock | Design response |
|---|---|---|
| **VDA tax overlap.** Tokenised assets may fall within s.2(47A), triggering 30% tax (s.115BBH), no loss set-off, and 1% TDS (s.194S) | Could make investor returns uneconomic | The legal instrument is always a security (REIT unit, SPV share, fund unit). The token is its register entry, and is never marketed as a crypto asset. Get a tax opinion per rail (open decision D2) |
| **PMLA double registration.** Platforms may also be VDA service providers that must register with FIU-IND, follow the Travel Rule and file STRs | Two overlapping registration regimes | Build to the stricter of both: FIU-IND reporting, Travel Rule data on every transfer, and a Principal Officer role (see Section 8) |
| **SEBI–RBI overlap** with no tiebreaker | Payment-linked tokens (e.g., stable-value payout tokens) may face two regulators | Keep distributions in bank money onshore; use stable-value tokens only on the IFSC rail |
| **FEMA silent** on cross-border tokenisation | NRI repatriation is unclear | Funding-source tagging per lot (NRE/NRO/foreign) |
| **Property-law fit.** Registration Act 1908, Transfer of Property Act 1882 and Indian Stamp Act 1899 assume paper instruments. The Supreme Court (*Samiullah v. State of Bihar*, Nov 2025) noted these may need review for blockchain | Transferring a token cannot transfer title to land | Title stays in the SPV and is registered once. Tokens represent SPV/wrapper interests, which move under securities and company law, not property registration law |
| **RERA's role** in tokenised under-construction projects is unclear | Under-construction inventory is high risk | Under-construction assets go only to the private rail (Rail C), with RERA project registration as a gate |
| **State-specific property law** | Stamp duty and registration vary by state | A per-state stamp and registration checklist in Phase 2 |
| **Passage unlikely as drafted.** Only 14 private member's bills have become law since Independence, the last in 1970 | Not a basis for launch | Treat it as a direction signal. Operate under SEBI SM REIT, IFSCA sandbox and Companies Act today |

### 1.3 Bill conditions mapped to the methodology

| Bill condition | Satisfied in phase | Evidence artefact |
|---|---|---|
| Issuer holds legal ownership of the underlying asset | 1, 2 | Title report, registered conveyance to SPV, encumbrance certificate |
| Independent valuation | 1, 6 | Registered valuer report; periodic NAV |
| KYC/AML | 5, 6 | KYC case files, screening logs, STR register |
| Offering document | 5 | Placement memorandum / scheme document with risk factors |
| Registered platform | All | Platform licence / sandbox authorisation |
| Registered custodian | 4 | Custody agreement, MPC policy, SOC 2 report |
| Token ≠ ownership transfer | 2, 3 | Trust deed / articles stating what the token represents; token terms |
| Grievance redressal | 6 | Complaint workflow with SLA, escalation to regulator portal (SCORES for SEBI) |

---

## 2. Methodology principles

| # | Principle | Practical meaning |
|---|---|---|
| P1 | **Law first** | The offering document, trust deed or articles are drafted and approved before contracts are written |
| P2 | **Register of record is explicit** | For every security class, the documents state which ledger is legally authoritative: depository, chain or statutory register |
| P3 | **Rights-to-code traceability** | Every right and restriction in the legal documents has a control ID, a contract function or off-chain process, and a test |
| P4 | **Same activity, same risk, same regulation** | Tokenisation never reduces investor protection compared with the paper equivalent |
| P5 | **Reversibility for errors, finality for trades** | Lawful corrections (court order, lost keys, death/succession) are possible through forced transfer with trustee approval. Settled trades are otherwise final |
| P6 | **Privacy by design** | No personal data on-chain; hashed claims only (DPDP Act 2023, GDPR) |
| P7 | **Evidence by default** | Every gate produces signed artefacts whose hashes are anchored on-chain |
| P8 | **Policy as configuration** | Jurisdiction rules live in versioned policy packs, not hard-coded logic |
| P9 | **Interoperability** | Standard identifiers (ISIN, DTI, LEI), standard token interfaces (ERC-3643, with CMTAT-compatible functions), ISO 20022 messaging for banks |
| P10 | **Proportionality** | Controls scale with investor type and asset risk (retail vs accredited; leased vs under construction) |

---

## 3. The tokenisation lifecycle (8 phases, 8 gates)

```mermaid
flowchart TB
  P0[Phase 0<br/>Eligibility & rail selection] --> G0{Gate 0<br/>Investment committee}
  G0 --> P1[Phase 1<br/>Asset due diligence] --> G1{Gate 1<br/>DD sign-off}
  G1 --> P2[Phase 2<br/>Legal structuring] --> G2{Gate 2<br/>Counsel + trustee}
  G2 --> P3[Phase 3<br/>Token design] --> G3{Gate 3<br/>Design review}
  G3 --> P4[Phase 4<br/>Build & assurance] --> G4{Gate 4<br/>Audit + go-live}
  G4 --> P5[Phase 5<br/>Offering & issuance] --> G5{Gate 5<br/>Allotment approval}
  G5 --> P6[Phase 6<br/>Lifecycle servicing] --> G6{Gate 6<br/>Exit trigger}
  G6 --> P7[Phase 7<br/>Exit, redemption & burn] --> G7{Gate 7<br/>Wind-down certified}
  G0 -. reject .-> X[Declined / re-route<br/>to traditional sale]
  G1 -. fail .-> X
```

### Phase 0 — Eligibility and rail selection

| | |
|---|---|
| **Goal** | Decide whether the asset should be tokenised at all, and on which rail |
| **Inputs** | Project record (existing `projects`, `developers` tables), developer mandate, indicative rent roll |
| **Activities** | Eligibility scorecard (below); rail decision tree; indicative economics (yield, fees, ticket size); sponsor KYC |
| **Outputs** | Asset memo, rail decision, indicative term sheet |
| **Gate 0** | Investment committee (Y-AXIS) + compliance officer |
| **System** | origination-svc (`assets.status = screening`) |

**Eligibility scorecard** (pass needs ≥70/100 and no knock-out):

| Criterion | Weight | Knock-out if |
|---|---|---|
| Clear, marketable title, 30-year chain | 20 | Any unresolved title defect |
| Completion and occupancy (OC received) | 15 | Under construction **and** target rail is A |
| Lease quality (tenant grade, WALE, escalation) | 15 | No leases and target rail is A |
| Developer credibility (existing scorecard ≥ 7.0) | 10 | Active RERA or insolvency proceedings |
| Valuation support (two independent estimates within 10%) | 10 | Gap > 20% |
| Asset size fits rail (Rail A ₹50–500 cr) | 10 | Outside the rail's statutory range |
| Liquidity potential (micro-market depth) | 10 | — |
| ESG and physical risk (flood, seismic, compliance) | 10 | Unremediated statutory non-compliance |

**Rail decision tree:**

```mermaid
flowchart TD
  A{Completed and<br/>revenue-generating?} -- No --> C[Rail C only<br/>private SPV, ≤200 offerees/yr]
  A -- Yes --> B{Size ₹50–500 cr and<br/>retail/NRI public offer?}
  B -- Yes --> RA[Rail A<br/>SM REIT, exchange-listed]
  B -- No --> D{Target investors<br/>NRI / foreign, USD?}
  D -- Yes --> RB[Rail B<br/>GIFT IFSC tokenised]
  D -- No --> C
```

### Phase 1 — Asset due diligence

| Workstream | Checks | Evidence |
|---|---|---|
| **Legal title** | 30-year title search; mother deed to current; mutation/khata; encumbrance certificate (EC) 30 years; litigation search (civil courts, NCLT, RERA, revenue); approvals (building plan, OC/CC, fire, environment) | Title opinion from empanelled counsel; certified copies in the data room |
| **Regulatory** | RERA registration and compliance; land-use conversion; local body approvals; FEMA eligibility of the asset (agricultural land and farmhouses are barred for NRIs) | Compliance certificate |
| **Technical** | Structural audit, MEP condition, snag list, capex forecast | Engineer's report (reuses the `progress_updates` and health-check workflows) |
| **Commercial** | Lease abstracts, rent roll, tenant credit, WALE, escalations, security deposits | Lease audit report |
| **Valuation** | Independent registered valuer: income and comparable methods, two valuers for Rail A/B | Valuation reports |
| **Tax** | Property tax dues, GST on rent, stamp duty paid history | Tax clearance |
| **ESG / physical risk** | Flood zone, seismic zone, energy rating | Risk report |
| **KYC of sellers/sponsors** | UBO identification, sanctions/PEP, source of funds | KYC file |

**Gate 1:** counsel title opinion "clear and marketable", valuer reports, and a DD checklist 100% closed. The data-room Merkle root is anchored on-chain (`EvidenceAnchor`).

### Phase 2 — Legal structuring

| Activity | Rail A (SM REIT) | Rail B (IFSC) | Rail C (Private SPV) |
|---|---|---|---|
| Vehicle | SPV owned by the SM REIT scheme | IFSC fund (e.g., under the IFSCA Fund Management framework) or IFSC SPV | Private Ltd SPV |
| Conveyance of property to SPV | Registered sale deed; stamp duty paid **once** | Same (via onshore SPV held by the IFSC vehicle; FEMA ODI/FDI analysis) | Same |
| Constitutive documents | Trust deed, investment management agreement, scheme offer document | Fund documents / PPM, token terms | MoA/AoA with transfer restrictions, ROFR, shareholder agreement, token terms |
| What the token represents | Display of demat REIT units (no on-chain transfer rights) | The security itself (on-chain register recognised under the authorisation) | Mirror of the register of members |
| Register-of-record clause | Depository | Blockchain register, with custodian as registrar | Statutory register; chain is a mirror |
| Transfers | On exchange via broker; stamp duty under the Stamp Act for securities | Per platform rules | Share transfer form (SH-4), stamp duty on unlisted shares, ROFR |
| Investor caps | ≥200 investors, SEBI minimum ticket | Per authorisation (accredited / foreign) | ≤200 offerees per financial year (Companies Act s.42) |
| Approvals | SEBI registration of manager and scheme; trustee | IFSCA sandbox or licence | Board and shareholder resolutions; private placement filings (PAS-3) |

**Additional deliverables:**

- the **rights-to-code matrix** (Section 4)
- a per-state stamp and registration memo
- a tax structuring memo (VDA risk, TDS on distributions, capital gains, treaty positions)
- a FEMA memo (repatriability per funding source)

**Gate 2:** external securities counsel's opinion plus trustee sign-off on documents and the rights-to-code matrix.

### Phase 3 — Token design

| Design decision | Method | Default |
|---|---|---|
| **Token classification** | Check against the taxonomy: security token / fund unit / asset-referenced / payment. Following IOSCO's "same activity, same risk" principle, real estate fractions are **securities** | Security token |
| **Token standard** | Section 7 comparison | ERC-3643 (T-REX) + ONCHAINID; CMTAT-compatible function names |
| **Unit size and supply** | Ticket size allowed by the rail; supply = equity value ÷ unit price; whole units only (decimals = 0) | Rail-specific |
| **Classes** | Separate classes for different rights (e.g., A = income + vote, B = income only) | One class per asset initially |
| **Compliance rules** | Encoded as modules: country allowlist, investor category, holder cap, per-investor max, lock-up per lot, transfer windows | From the jurisdiction pack (Section 9) |
| **Identifiers** | ISIN (ISO 6166) for Rail A/B where issued; **DTI (ISO 24165)** for the token; LEI (ISO 17442) for SPV, manager, trustee | All three where applicable |
| **Corporate-action design** | Record-date snapshots, distribution currency, voting thresholds | Per trust deed |
| **Admin roles** | Owner (asset Safe: trustee + manager + platform), agent (settlement MPC), pauser (incident Safe) | See architecture §9.1 |
| **Disclosure in token metadata** | On-chain pointer to the offering document's hash and URL, plus the legal terms version | Required |

**Gate 3:** design review by compliance, smart-contract lead, counsel and trustee, using the token term sheet and the policy pack version.

### Phase 4 — Build and assurance

| Activity | Standard |
|---|---|
| Deploy suite via the factory to **staging**, using the identical configuration intended for production | Infrastructure as code; configuration hash recorded |
| Unit, fuzz and invariant tests | Supply = Σ balances; no transfer to an unverified identity; lock-ups enforced; caps enforced |
| **Two independent smart-contract audits** (first issuance; re-audit on any code change) | Findings fixed or formally accepted by risk |
| Custody onboarding | MPC vaults, signer quorum, policy rules (limits, allowlist-only destinations) |
| Oracle / NAV feed | Signed valuer payload, two-person review |
| Dress rehearsal | Full mock issuance, distribution and forced transfer on staging with synthetic investors |
| Operational readiness | Runbooks, reconciliation, incident drills, key-ceremony minutes |
| Security | Penetration test of the investor and ops surfaces |

**Gate 4:** CISO + CTO + compliance go-live approval; audit reports published to the data room.

### Phase 5 — Offering and issuance

```mermaid
sequenceDiagram
  participant M as Manager
  participant P as Platform
  participant I as Investors
  participant T as Trustee
  participant C as Chain
  M->>P: Publish offer document, risk factors, KFS
  P->>I: Eligibility-filtered marketing (only to permitted categories)
  I->>P: KYC, suitability, e-sign subscription agreement
  I->>P: Fund virtual account (cash held in escrow)
  P->>P: Close, allocate (pro-rata or FCFS), refunds T+1
  P->>T: Allotment list for approval
  T-->>P: Approved
  P->>C: Mint to verified wallets (asset Safe co-signs)
  C-->>P: Finalised, register updated, lots tagged
  P->>I: Allotment advice, holding statement
  P->>M: Release funds to SPV
```

Statutory filings follow: PAS-3 for Rail C, SEBI/IFSCA reports, and FIU-IND where applicable.

**Gate 5:** trustee allotment approval; escrow reconciliation shows zero breaks.

### Phase 6 — Lifecycle servicing

| Process | Frequency | Control |
|---|---|---|
| Rent collection and waterfall | Monthly | Property manager reports, reconciled to the SPV bank |
| Distributions | Quarterly (or per trust deed) | Record-date snapshot → TDS by residency → payout → tax certificates |
| NAV / valuation | Half-yearly (Rail A per SEBI) / quarterly | Registered valuer; NAV drives price bands |
| Investor reporting | Quarterly + annual | Occupancy, capex, financials, ESG |
| Governance votes | As needed | Snapshot-based; trustee certifies result |
| Secondary trading | Per rail | Auction / exchange / bulletin board |
| Re-KYC and screening | Risk-based (1–3 yrs); sanctions daily | Expired claims auto-block transfers |
| Corrections | On event | Forced transfer for court orders, succession, lost keys, with trustee approval and evidence |
| Grievances | Continuous | SLA, escalation, regulator portal |
| Regulatory reporting | Per regulator | Automated from the evidence store |

### Phase 7 — Exit, redemption and burn

| Trigger | Process |
|---|---|
| Asset sale (vote or term expiry) | Sale → final waterfall → final distribution → **burn all tokens** → deregister ISIN/DTI → close SPV or merge |
| Buy-back window | SPV reserves buy at NAV-linked price → burn → supply reduced |
| Regulatory or forced wind-down | Trustee-led; tokens frozen; distributions per court or regulator direction |

**Gate 7:** trustee certifies wind-down; records retained (PMLA: 5 years after the relationship ends; Propstock policy: 8 years); final evidence anchor.

---

## 4. Rights-to-code matrix

Each row links a clause in the legal documents to a control and a test. This is the core artefact for Gate 2 and Gate 3.

| Ctrl ID | Legal source (example) | Right / restriction | Enforcement | Mechanism | Test |
|---|---|---|---|---|---|
| RC-01 | Trust deed: eligible unitholders | Only KYC-verified, eligible investors may hold | On-chain | `IdentityRegistry.isVerified` + `KYC_APPROVED` claim | Transfer to an unverified wallet reverts |
| RC-02 | Offer doc: country restrictions | No US persons (Reg S) / sanctioned countries | On-chain | `CountryAllowList` module | Transfer to a blocked country reverts |
| RC-03 | Companies Act s.42 / AoA | ≤200 holders (Rail C) | On-chain | `MaxHolders(200)` module | 201st holder reverts |
| RC-04 | Subscription terms | 12-month lock-up per lot | On-chain + off-chain lot ledger | `TimeLockUp` module keyed to lots | Early sale rejected pre-trade and on-chain |
| RC-05 | AoA: ROFR | Existing holders get first refusal | Off-chain workflow | Bulletin board ROFR window (15 days) | Listing not visible to the public before the window ends |
| RC-06 | Trust deed: distributions | Pro-rata income | Off-chain calc, on-chain snapshot | Snapshot at record block; ledger postings | Σ entitlements = distributable amount |
| RC-07 | Trust deed: votes | One vote per unit on reserved matters | Hybrid | Snapshot voting; trustee certification | Votes weighted by snapshot balance |
| RC-08 | Law / court order | Court-ordered transfer, succession | On-chain admin | `forcedTransfer` by agent with trustee co-sign | Executes only with a signed instruction |
| RC-09 | Custody agreement | Lost key recovery | On-chain admin | `recoveryAddress` after identity re-verification | Old wallet frozen, balance moved |
| RC-10 | Regulation: market abuse | Insider blackout | Off-chain + pre-trade | Insider list in compliance engine | Insider order rejected in blackout |
| RC-11 | Offer doc: max holding | ≤10% per investor (example) | On-chain | `MaxBalance` module | Over-cap reverts |
| RC-12 | Emergency | Halt on incident | On-chain | `pause()` by incident Safe 2-of-3 | All transfers revert when paused |

---

## 5. Global regimes for tokenised assets

How the main financial centres recognise tokenised securities. Bold rows are the most relevant to Propstock's roadmap.

| Jurisdiction | Legal basis | Is a DLT register legally recognised? | Issuance / trading model | Real estate relevance | What Propstock takes from it |
|---|---|---|---|---|---|
| **India (onshore)** | SEBI REIT Regs (SM REIT chapter, Mar 2024); CIS Regs; Companies Act; **Asset Tokenisation Bill 2026 (private member's, pending)** | No (depository is the register) | SM REIT units listed on exchanges; public fractional offers outside SM REIT risk being an unregistered CIS | Direct: SM REIT ₹50–500 cr, completed assets only | Rail A; Bill-ready controls |
| **India (GIFT IFSC)** | IFSCA consultation on RWA tokenisation (Feb 2025); FinTech Sandbox (Limited Use Authorisation) | Possible under authorisation | Sandbox platform issuing and trading | Real estate is the lead use case | Rail B |
| **UAE — Dubai** | Dubai Land Department (DLD) Real Estate Tokenisation Project with VARA; **Phase II enabled secondary resale from 20 Feb 2026** | Land registry-linked | Government-run pilot with licensed platforms | **Direct: tokenised property linked to the land registry** | Gulf NRI corridor; model for a land registry linked to the chain |
| UAE — ADGM / DIFC | FSRA / DFSA digital securities rules | Yes (within the free zones) | Licensed MTFs and custodians | Funds, REITs | Option for a USD hub |
| **Singapore** | Securities and Futures Act (tokens = capital markets products if they have securities features); MAS **Project Guardian** (2022→, moving to commercialisation; Guardian Wholesale Network) | Through licensed operators | Recognised market operators, CMS licences | Funds, bonds; REIT-like structures | Interoperability and fund tokenisation patterns |
| Hong Kong | SFC circulars (Nov 2023): **"see-through" approach**: regulate the underlying security; HKMA Project Ensemble (tokenised-money settlement sandbox, 2024) | Through licensed intermediaries | Primary dealing of tokenised SFC-authorised products; secondary trading more cautious | First real estate STO reported in 2023 | "See-through" principle; tokenised deposits for settlement |
| **EU** | MiFID II (tokenised securities are financial instruments); **DLT Pilot Regime** (Reg. 2022/858), with reform proposed in the Dec 2025 Market Integration and Supervision Package (remove time limits and per-instrument caps, aggregate cap to €100 bn, CSDR changes); MiCA (non-security crypto-assets only) | Yes, via DLT MTF / DLT SS / DLT TSS | Authorised DLT market infrastructures | Real estate funds / bonds | Securities ≠ MiCA; DLT settlement model |
| Germany | eWpG (Electronic Securities Act, 2021): central registers and **crypto securities registers** run by a supervised registrar | Yes | Crypto securities registrar | Bonds and fund units (scope later extended) | Licensed "registrar" role, the model for the Rail C registrar |
| Switzerland | DLT Act (in force 1 Feb 2021): **ledger-based securities** in the Code of Obligations; DLT trading facility licence | Yes (technology-neutral criteria) | DLT trading facilities | Real estate shares | Legal criteria for a DLT register (holder control, integrity, transparency); CMTAT standard |
| Luxembourg | Blockchain Laws I–IV (2019→): DLT for holding and transferring securities; "control agent" role; extended to funds | Yes | Control agent + CSD / account keeper | Funds | Control-agent pattern |
| UK | Digital Securities Sandbox (FCA + BoE, PS24/12; live from 2024, 5 years); certain stablecoins accepted as settlement assets | In sandbox | DSS operators (DIGIT gilt pilot reported) | — | Sandbox-to-permanent-regime path |
| **USA** | Securities Act exemptions (Reg D 506(c), Reg S, Reg A+); SEC-registered transfer agents keep the record; ATS for secondary; **SEC Project Crypto (Jul 2025)** and a tokenisation "innovation exemption" process in 2026; GENIUS Act (Jul 2025) for payment stablecoins | Yes, via transfer-agent records | Broker-dealer / ATS | Many real estate STOs under Reg D / A+ | Transfer-agent model; Reg S for NRI-in-US exclusions |

**Pattern across regimes.** Every mature regime does the same three things:

- (a) It treats tokenised securities as securities.
- (b) It names a **responsible record-keeper**: registrar, transfer agent, control agent or custodian.
- (c) It licenses the venue and custodian separately from the issuer.

Propstock's three-rail design mirrors this structure.

---

## 6. Global standards and norms

| Body / standard | Scope | Requirement for Propstock |
|---|---|---|
| **IOSCO** Final Report on Tokenisation of Financial Assets (11 Nov 2025) | Market integrity, investor protection | Apply "same activity, same risks, same regulatory outcomes"; apply IOSCO's crypto and DeFi recommendations. The report notes adoption is still limited and secondary-liquidity benefits are not yet proven, so be honest with investors about liquidity |
| **FATF** R.15 (virtual assets) and R.16 Travel Rule, revised June 2025 (generally effective end-2030) | AML/CFT | Originator and beneficiary data on transfers; VASP due diligence; sanctions screening; STRs to FIU-IND |
| CPMI-IOSCO **PFMI** | Settlement systems | Settlement finality, DvP, operational resilience for the settlement layer (Besu QBFT finality, DvP saga) |
| BCBS crypto-asset prudential standard | Bank exposures | Banks treat tokenised traditional assets more favourably when they confer the same rights and legal enforceability as the underlying. This matters for bank investors and lenders, and supports the legal-equivalence design |
| **ISO 6166 (ISIN)** | Security identifier | ISIN for Rail A units and, where issued, Rail B securities |
| **ISO 24165 (DTI)** | Digital token identifier | Register a DTI for each token so regulators and data vendors can link token ↔ ISIN |
| **ISO 17442 (LEI)** | Legal entity identifier | LEI for SPVs, manager, trustee, platform |
| ISO 20022 | Payment messaging | Bank payout and collection messages; reconciliation |
| ISO/IEC 27001, SOC 2 Type II | Information security | Platform certification roadmap; required by custodians and banks |
| ISO/TC 307 | Blockchain/DLT vocabulary, security, identity | Terminology and architecture alignment |
| **DPDP Act 2023 (India)**, GDPR (EU investors) | Data protection | No personal data on-chain; consent; erasure subject to PMLA retention |
| CRS / FATCA | Tax reporting | Self-certification at onboarding; annual reporting |
| W3C Verifiable Credentials / DIDs | Portable identity | ONCHAINID claims can be backed by VCs for reusable KYC across platforms |

---

## 7. Token technical standards compared

| Standard | Origin | Compliance model | Identity | Strengths | Weaknesses | Fit for Propstock |
|---|---|---|---|---|---|---|
| **ERC-3643 (T-REX)** | Tokeny → ERC-3643 Association; final EIP | On-chain modular compliance checked on every transfer | On-chain (ONCHAINID claims) | Most mature permissioned standard; freeze, forced transfer, recovery built in; portable identity | More complex; gas cost on public chains (not an issue on Besu) | **Primary** |
| ERC-1400 family | Polymath et al. | Partitions + off-chain certificate validation | Off-chain | Partitions (tranches), document management | Still draft, less actively maintained | Not chosen; borrow document-management ideas |
| CMTAT | Capital Markets and Technology Association (Switzerland) | Rule engine, pause, freeze, snapshots | Off-chain / pluggable | Aligned with Swiss law; clean, audited | Needs adaptation outside Switzerland | Expose CMTAT-compatible function names for Swiss/EU interoperability |
| ERC-7518 (DyCIST) | Zoniqx | Partition-aware, ERC-1155-style semi-fungible | Pluggable | Multiple classes in one contract | Least documented; young | Watch list |
| Permissioned ERC-20 + transfer agent | Used by large tokenised funds | Allowlist; off-chain transfer agent is the legal record | Off-chain | Simple; widely supported | Compliance mostly off-chain | Acceptable for Rail C mirror if simplicity matters |
| Canton / DAML | Digital Asset | Privacy-preserving smart contracts, sub-transaction privacy | Party-based | Strong privacy; used by banks | Different stack (not EVM) | Future option for institutional interoperability |

**Decision:** ERC-3643 on EVM (Besu QBFT), with a CMTAT-compatible interface layer. Contracts stay chain-agnostic so they can move to a public L2 or bridge into a bank network if a regulator later requires it.

---

## 8. One control set, many regimes: the compliance control framework

Build each control once, then map it to every norm it satisfies. Auditors and regulators get one evidence trail.

| Control | India (SEBI / IFSCA / PMLA / Bill) | EU (MiFID / DLT PR / AMLR) | UAE (DLD / VARA) | Singapore (SFA / MAS) | USA (SEC / FinCEN) | FATF / IOSCO | Implementation |
|---|---|---|---|---|---|---|---|
| C1 Customer due diligence (KYC, UBO) | ✓ | ✓ | ✓ | ✓ | ✓ (CIP) | R.10 | identity-svc + providers |
| C2 Sanctions and PEP screening, daily | ✓ | ✓ | ✓ | ✓ | ✓ (OFAC) | R.6/7 | Screening API, `SANCTIONS_CLEAR` claim expiry |
| C3 Investor eligibility / suitability | SM REIT min ticket; IFSC accredited | Appropriateness / suitability | Per VARA category | Accredited investor | Accredited (Reg D) | IOSCO | compliance-svc policy |
| C4 Transfer restrictions | s.42 cap, lock-ups | Per prospectus | Per pilot rules | Per offer | Rule 144 / Reg S | — | ERC-3643 modules |
| C5 Travel Rule data | PMLA (if VDA SP) | TFR (EU 2023/1113) | VARA | MAS PSN02 | FinCEN | R.16 | Originator/beneficiary record per transfer, off-chain |
| C6 Transaction monitoring + STR | FIU-IND | FIU | UAE FIU (goAML) | STRO | FinCEN SAR | R.20 | AML rules engine, case management |
| C7 Disclosure and offer document | Scheme / PPM | Prospectus / KID | Per DLD/VARA | Prospectus or exemption | Form D / Offering Circular | IOSCO | Document hashes on-chain |
| C8 Asset segregation + custody | Escrow, custodian | Safekeeping | Licensed custodian | CMS custody | Qualified custodian | PFMI | Escrow banks + MPC custodian |
| C9 Register of record and reconciliation | Depository / RTA | DLT SS | Land registry link | Registrar | Transfer agent | PFMI | Registry projection, daily recon |
| C10 Market abuse surveillance | SEBI PIT / PFUTP | MAR | VARA market conduct | SFA Part XII | Exchange Act 10b-5 | IOSCO | Surveillance service |
| C11 Settlement finality and DvP | — | SFD | — | — | — | PFMI Principles 8, 12 | Pre-funded DvP saga, QBFT finality |
| C12 Operational resilience and cyber | SEBI CSCRF | DORA | VARA tech rules | MAS TRM | Reg S-P / S-ID | PFMI 17 | DR, incident response, VAPT |
| C13 Data protection | DPDP 2023 | GDPR | UAE PDPL | PDPA | State laws | — | No PII on-chain, encryption, consent |
| C14 Record retention | PMLA 5 yrs+ | 5–7 yrs | 5+ yrs | 5 yrs | 5–6 yrs | R.11 | S3 Object Lock, 8 yrs |
| C15 Tax reporting | TDS, Form 16A, CRS | DAC / CRS | — | CRS | 1099, FATCA | — | Tax module |
| C16 Grievance redressal | SCORES / Bill | Complaints handling | Per regulator | FIDReC | FINRA arbitration | IOSCO | Complaint workflow |

---

## 9. Jurisdiction packs: how the platform complies in many places at once

```mermaid
flowchart LR
  subgraph Packs [Versioned jurisdiction packs]
    IN[India onshore pack<br/>SEBI SM REIT, PMLA, FEMA]
    IF[IFSC pack<br/>IFSCA sandbox, USD]
    AE[UAE pack<br/>DLD / VARA]
    SG[Singapore pack<br/>SFA, accredited]
    EU[EU pack<br/>MiFID, DLT PR, GDPR]
    US[US pack<br/>Reg D / Reg S exclusion]
  end
  Packs --> CE[Compliance engine<br/>policy evaluation]
  CL[Security class config<br/>rail + allowed packs] --> CE
  INV[Investor profile<br/>residency, category, claims] --> CE
  CE --> G1[Onboarding gate]
  CE --> G2[Pre-trade gate]
  CE --> G3[On-chain modules<br/>generated from pack]
  CE --> G4[Reporting jobs<br/>per regulator]
```

**What a pack contains:**

- eligibility rules
- KYC document requirements by investor type
- country allow and deny lists
- investor caps and minimum tickets
- lock-up rules
- disclosure templates
- tax treatment (withholding rates, forms)
- reporting schedules and formats
- data-retention periods
- the **module configuration** that is compiled and deployed to the ERC-3643 compliance contract

**How a class uses packs.** Each security class declares its home pack, plus any *inbound packs* for the investor residencies allowed to hold it. Example: an IFSC class with home pack IFSC and inbound packs UAE and SG lets Dubai- and Singapore-resident NRIs invest, with each investor checked against their own residency's rules.

**Market expansion order**, which follows the NRI investor base and regulatory readiness:

1. India onshore (Rail C → Rail A)
2. GIFT IFSC (Rail B, USD)
3. UAE inbound (largest NRI corridor; DLD/VARA tokenisation is live)
4. Singapore / Hong Kong inbound
5. EU through a DLT Pilot Regime partner
6. US persons excluded by default (Reg S) until a US-registered partner exists

---

## 10. Review log

| Pass | Lens | Changes made |
|---|---|---|
| 1 | **Legal accuracy** | Kept Bill provisions to what the cited analyses state; marked the Bill as pending and unlikely to pass as drafted; flagged the Legal500 article as background (it discusses the Bill only in passing); added Registration Act / Stamp Act reasoning for why tokens represent SPV interests, not land |
| 2 | **Global consistency** | Separated securities regimes (MiFID / DLT PR) from MiCA, which excludes financial instruments; added the record-keeper pattern found in every mature regime; marked items supported only by secondary sources (DLD details, SEC exemption timing, DLT PR reform status) as such |
| 3 | **Implementability** | Every phase lists the system that executes it; the rights-to-code matrix has tests; jurisdiction packs compile into on-chain modules, so one control set drives both off-chain and on-chain enforcement |

**Still needs primary-source confirmation by counsel:**

- the Bill text, beyond secondary summaries
- the final status of the EU DLT Pilot Regime reform
- the final form of the SEC innovation exemption
- details of the DLD/VARA licensing
- FEMA treatment of SM REIT units for NRIs
- VDA tax treatment of security-mirroring tokens

---

## 11. Sources

Secondary sources (law-firm and news analyses) are marked as such in the text. **Not legal advice.**

- Asset Tokenisation (Regulation) Bill, 2026: [Cyril Amarchand Mangaldas blog](https://corporate.cyrilamarchandblogs.com/2026/03/fig-paper-no-55-vda-series-10-indias-first-asset-tokenisation-bill-what-it-means-for-the-digital-assets-space/) · [Mondaq](https://www.mondaq.com/india/commoditiesderivativesstock-exchanges/1764922/indias-asset-tokenisation-bill-2026a-landmark-proposal-a-fractured-legal-foundation-and-a-long-road-to-passage) · [Legal500 (Ahlawat & Associates)](https://www.legal500.com/developments/thought-leadership/from-title-deeds-to-digital-tokens-parliaments-tryst-with-tokenization-bill/)
- IFSCA RWA tokenisation consultation paper (Feb 2025): [IFSCA PDF](https://ifsca.gov.in/Document/ReportandPublication/ifsca-consultation-paper-on-regulatory-approach-towards-tokenization-of-real-world-assets03032025111644.pdf)
- SEBI SM REIT framework: [Acuity Law](https://acuitylaw.co.in/regulatory-update-sebi-amends-reit-regulations-to-address-fractional-ownership-in-real-estate-assets/)
- EU DLT Pilot Regime reform: [Taylor Wessing (Jun 2026)](https://www.taylorwessing.com/en/insights-and-events/insights/2026/06/dlt-pilot-regime-reform) · [Mondaq / William Fry](https://www.mondaq.com/ireland/financial-services/1741882/european-market-integration-dlt-in-the-eu) · [Council working paper](https://data.consilium.europa.eu/doc/document/WK-2365-2026-INIT/en/pdf) · [DLA Piper on ESMA review](https://www.dlapiperintelligence.com/investmentrules/blog/articles/2025/esma-suggests-amendments-to-the-dlt-pilot-regime)
- US SEC: [The Block — innovation exemption](https://www.theblock.co/post/390544/secs-peirce-atkins-incremental-path-tokenized-securities-agency-readies-innovation-exemption) · [The Block — narrower exemption](https://www.theblock.co/post/393487/sec-working-on-narrower-exemption-for-tokenized-securities) · [Banking Exchange](https://www.bankingexchange.com/news-feed/item/10490-sec-confirms-2026-rollout-of-tokenization-innovation-exemption?Itemid=637)
- UAE DLD tokenisation Phase II: [Dubai Land Department](https://dubailand.gov.ae/en/news-media/dubai-land-department-launches-phase-ii-of-the-real-estate-tokenisation-project-enabling-resale-in-the-secondary-market-from-20-february) · [Dubai Media Office](https://www.mediaoffice.ae/en/news/2026/february/09-02/dubai-land-department-launches)
- Singapore Project Guardian: [FCA statement](https://www.fca.org.uk/news/statements/fca-joins-forces-global-regulators-foster-digital-innovation-project-guardian)
- Hong Kong SFC: [Gibson Dunn](https://www.gibsondunn.com/hong-kong-sfc-updates-guidance-on-tokenised-securities-related-activities/) · [Sidley](https://www.sidley.com/ja/insights/newsupdates/2024/08/hong-kong-tokenization-buzz-2024-tokenized-real-world-assets-x-tokenized-deposits)
- UK Digital Securities Sandbox: [CMS](https://cms.law/en/gbr/regulatory-news/boe-fca-digital-securities-sandbox) · [Latham & Watkins tracker](https://www.lw.com/en/uk-cryptoasset-regulatory-tracker/fca-regulatory-sandboxes)
- Switzerland / Germany / Luxembourg: [Homburger](https://www.homburger.ch/en/insights/new-swiss-dlt-legislation-adopted-in-the-final-parliamentary-vote/) · [Duke FinReg blog (eWpG)](https://sites.duke.edu/thefinregblog/2021/01/05/a-wonderful-step-toward-fully-dematerialized-securities-germany-is-utterly-serious-about-carrying-out-its-blockchain-strategy-within-europe/) · [Ledger Insights (Luxembourg)](https://www.ledgerinsights.com/luxembourg-passes-latest-blockchain-law-making-digital-fund-issuance-easier/)
- IOSCO Final Report (Nov 2025): [IOSCO PDF](https://www.iosco.org/library/pubdocs/pdf/IOSCOPD809.pdf) · [A&O Shearman summary](https://finreg.aoshearman.com/iosco-final-report-on-tokenisation-of-financial-assets)
- FATF Travel Rule revision (Jun 2025): [Mayer Brown](https://www.mayerbrown.com/en/insights/publications/2025/08/fatf-revises-aml-standards-for-certain-funds-transfers) · [21 Analytics](https://www.21analytics.ch/blog/2025-fatf-targeted-update-summarised)
- Token standards: [EIP-3643](https://eips.ethereum.org/EIPS/eip-3643) · [Taurus comparison (CMTAT / ERC-1400 / ERC-3643)](https://www.taurushq.com/blog/security-token-standards-compared-cmtat-solidity-code-vs-erc-1400-vs-erc-3643/) · [Protofire RWA standards guide](https://protofire.io/guides/rwa-token-standards/)
