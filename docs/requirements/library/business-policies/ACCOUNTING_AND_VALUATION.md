# Accounting and Valuation

**Status:** Draft consolidation for Owner review. Architecture approval is separate from accountant approval of valuation and posting policies.

## Settled direction

| Classification | Requirement | Source |
|---|---|---|
| **Owner-approved policy** | MarketNexa requires a full integrated accounting architecture: double-entry ledger, chart of accounts, GL, financial statements, AR/AP, bank reconciliation, inventory valuation/COGS, service costs, tax, periods/locks, corrections, audit, roles and permissions. External accounting connectors cannot replace the core ledger. | D-11; Milestone 2 amendment §5 |
| **Owner-approved policy** | Consume each approved operational event once. POS revenue, service consumables, component cost, transfer, tax, settlement and inventory variance remain distinguishable. Journals balance and are idempotent; corrections link to prior effects. Operational approval and financial posting authority are separate. | D-11; M2-118 |
| **Owner-approved policy** | Money uses exact decimal/numeric arithmetic; estimates remain distinct from actual inventory valuation. Preserve posted effects and correct them through linked events. No unapproved live financial or inventory posting. | D-05 core invariants; `AGENTS.md`; Business Rules Register |
| **Owner-approved policy** | AAMAZ costing may produce management estimates using actual good yield, materials and configured costs; it is not the accounting valuation method. The AAMAZ $1.20 GBM eligibility threshold is tenant configuration, not a universal price or valuation. | D-05; Master Requirements owner addendum |

## Accountant approval still required

| Classification | Open matter | Safe continuation | Source |
|---|---|---|---|
| **Professional/accountant approval required** | D-05: accounting basis; inventory cost-flow method; revenue/COGS recognition; WIP, scrap, rework, labor/electricity/overhead, landed cost; chart mapping; period close/reopening and corrections. | Balanced draft journals, non-posting previews, estimates and synthetic reconciliation can continue. Keep live valuation, opening balances, COGS and GL posting disabled. | D-05 |
| **Professional/accountant approval required** | D-38: allocate shared-batch time, energy, setup, labor, yield, overhead and scrap across outputs. The source's allocation examples are alternatives, not approvals. | Cost estimates may disclose assumptions and comparisons; no batch valuation or COGS posting. | D-38 and D-05 |

The proposed accrual basis and weighted-average valuation are not approved policy; D-05 keeps both subject to accountant approval. Do not present either as the AAMAZ posting default.

## Specification and implementation status

| Classification | Status |
|---|---|
| **Technical specification outstanding** | Issue #34 tracks the operational-to-accounting event envelope, account-mapping ownership, balanced journal responsibility, idempotency and correction linkage. This is an engineering contract, distinct from accounting-policy choices. |
| **Implementation or QA blocker** | Current evidence shows a tenant account catalog and balanced journal drafts, but no posted GL, complete event bridge, AR/AP or bank reconciliation. D-05/D-06B/D-07 gate affected live postings. |
| **Implementation or QA blocker** | PR #38 is a stacked draft review, not an accepted integrated source package; full source-chain and independent/hosted evidence remain incomplete. |

**Safe work:** design event contracts and non-posting drafts/simulations with synthetic data, while separating operational facts from accounting effects.

**Sources:** [DECISIONS_REQUIRED.md](../../DECISIONS_REQUIRED.md), [Milestone 2 amendment](../../MARKETNEXA_MILESTONE_2_REQUIREMENTS_AMENDMENT_2026-11-10.md), [Business Rules Register](../../../BUSINESS_RULES_REGISTER.md), [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34).
