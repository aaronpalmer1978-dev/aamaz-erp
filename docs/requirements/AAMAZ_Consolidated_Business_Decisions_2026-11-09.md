# AAMAZ ERP — Consolidated Business Decisions and Implementation Handover

**Date:** 9 November 2026
**Status:** Business policy review completed; accountant-dependent matters remain conditional
**Project:** AAMAZ ERP — Custom Commercial ERP Platform

> **Supersession notice — 10 November 2026:** The Owner-approved [MarketNexa Milestone 2 requirements amendment](MARKETNEXA_MILESTONE_2_REQUIREMENTS_AMENDMENT_2026-11-10.md) supersedes conflicting earlier target wording here on GBM-specific operations, physical token custody, D-08 variance tolerance, stocktake approval, locations/transfers and accounting architecture. Earlier material is retained as dated decision history; use the current amendment and [DECISIONS_REQUIRED.md](DECISIONS_REQUIRED.md) for active requirements.

## 1. Instructions to Codex

Continue development using the approved decisions below.

The platform is being developed for **AAMAZ Creations as its first tenant**, but its architecture must support future commercial licensing to other businesses.

Do not hardcode AAMAZ-specific policies, product identifiers, pricing, tax registration, approval roles, printer capabilities or business workflows as universal platform rules.

Classify requirements into:

1. **Core invariants:** Mandatory security, accounting integrity, inventory integrity, tenant isolation and audit controls.
2. **Tenant-configurable policies:** Settings individual businesses can change within the platform's safety boundaries.
3. **AAMAZ tenant defaults:** The actual business decisions approved below.
4. **Future optional capabilities:** Planned features that do not block the current development milestone.

Continue building and testing approved features. Do not wait for further business decisions unless a genuinely unresolved requirement blocks the affected implementation.

**Do not modify, deploy to, restructure or otherwise interfere with the live Google Sheets / Apps Script AAMAZ ERP.** It must remain operational throughout migration.

Preserve the existing React/TypeScript, Python/FastAPI and PostgreSQL/Supabase architecture, existing migrations and security controls. Supply complete replacement files when changes are required, not partial script fragments.

## 2. Approved operational and pre-production decisions

### D-04 — Purchase Receipt Exceptions

**AAMAZ policy:**
- Excess deliveries require Owner approval.
- Damaged goods must be quarantined and excluded from available stock.
- Substitutions and price/quantity mismatches require Owner review.
- Only accepted quantities enter available inventory.
- Partial receipts are supported; outstanding quantities remain open.
- Posted receipts must be corrected through linked, auditable adjustments, never silent edits or deletions.

**Platform requirements:**
- Configurable approvers, tolerances and exception policies per tenant.
- Mandatory receipt idempotency, stock integrity and audit history.

### D-08 — GBM Shortages

**AAMAZ policy:**
- Support a configurable automatic shortage tolerance.
- Shortages within the approved tolerance may follow an automated, auditable reconciliation process.
- Shortages above the tolerance require authorised approval.
- Preserve accurate physical stock and tier-level reconciliation.

**Unresolved:** AAMAZ's actual numerical shortage tolerance has not been selected.

**Interim policy:** Zero automatic shortage allowance until an explicit threshold is approved.

GBM functionality is optional for other tenants. No shortage rule may fabricate stock or permit duplicate deductions.

### D-09 — Social Intelligence Privacy

**AAMAZ policy:**
- Import approved performance metrics only.
- Exclude private messages and personal contact details.
- Retain imported source data for 12 months.
- Only the Owner may approve imports initially.

**Platform requirements:**
- Tenant-configurable retention and import permissions.
- Strict tenant isolation, access controls, import auditing and duplicate detection.
- Non-personal historical aggregates may follow a separately defined retention policy.

### D-10 — Social Intelligence Scoring

**AAMAZ policy:**
- Use a balanced combination of engagement volume and engagement rate.
- Display volume and rate independently alongside the combined score.
- Allow the business to select its comparison period; no fixed default.
- Keep Daily and Lifetime snapshots separate.
- Preserve previously approved scoring weights unless expressly changed.
- Treat unavailable metrics as unknown, not zero.

**Unresolved:** The exact combined-score formula requires specification and testing before publishing authoritative rankings.

Scoring must remain configurable per tenant and must not independently initiate financial, purchasing or production transactions.

### D-15 — Online Order Reservations and Backorders

**AAMAZ policy:**
- Accept orders exceeding available stock.
- Atomically reserve available quantities.
- Create linked production or purchasing demand for shortages, depending on product type.
- Do not automatically release production or purchasing.
- Reservations do not expire automatically.
- Release reservations only through authorised cancellation, fulfilment or explicit manual release.

**Core requirements:**
- Never reserve more stock than is available.
- Reserved stock remains physically on hand but is unavailable for other allocations.
- Deduct finished stock once, at the approved fulfilment transaction.
- Cancellation releases only the unfulfilled reserved quantity.
- Ensure concurrency safety, idempotency and auditability.

### D-16 — Production Retry and Smart Queue Authority

**AAMAZ policy:**
- Failed or partially failed production automatically creates linked retry drafts for outstanding quantities.
- Retry drafts require approval before production release.
- Smart Scheduling automatically schedules approved jobs onto eligible printers and available slots.
- Scheduling must respect printer capabilities, materials, availability and configured operating restrictions.
- Do not automatically start physical printers.
- Do not override confirmed scheduling commitments without authorisation.

**Core requirements:**
- Record actual successful production output.
- Record actual consumed materials and failed quantities.
- Never create finished inventory from failed output.
- Link retries to original production jobs.
- Prevent duplicate stock postings and production completions.
- Preserve audit history and tenant-configurable automation permissions.

### D-17 — Supplier Bill Matching

**AAMAZ policy:**
- Require three-way matching:
  1. Purchase order
  2. Accepted goods receipt
  3. Supplier bill
- Price, quantity, freight and tax discrepancies require Owner approval before financial posting or payment.

**Platform requirements:**
- Configurable matching and approval policies.
- Mandatory duplicate-bill prevention and auditable exception handling.
- Inventory valuation, landed-cost capitalisation and GST treatment remain subject to approved accounting policies.

### D-05 — Accounting and Inventory Valuation

**Status: PROPOSED — ACCOUNTANT APPROVAL REQUIRED**

**AAMAZ proposed policy:**
- Accrual accounting.
- Weighted-average inventory valuation.
- Initially include eligible materials and directly attributable extras in manufacturing inventory cost.
- Track labour and electricity separately until accounting treatment is approved.
- Owner-only accounting period close.
- Maintain balanced double-entry journals.
- Preserve historical valuation snapshots.
- Support controlled corrections and authorised period reopening.

**Mandatory restrictions:**
- Do not enable live financial or inventory valuation postings until relevant accounting policies are approved.
- Management product costing and accounting inventory valuation must remain distinct.
- Preserve historical posted values and policy effective dates.
- Support tenant-specific chart of accounts and accounting configurations.

**Outstanding accountant decisions include:**
- Inventory valuation and cost flow.
- Revenue and cost-of-goods-sold recognition.
- Work in progress, scrap, labour, electricity and manufacturing overhead.
- Landed costs and supplier variances.
- Chart-of-accounts mapping.
- Period-close and adjustment treatment.

### D-06 — GST Registration and BAS

**AAMAZ current status: NOT REGISTERED FOR GST**

**AAMAZ policy:**
- Do not charge GST on AAMAZ transactions while not registered.
- Do not issue documents labelled Tax Invoice on behalf of AAMAZ while unregistered.
- GST registration effective date: Not applicable currently.
- BAS frequency: To be confirmed.
- GST accounting basis: To be confirmed.
- Rounding policy: Accountant verification required.
- BAS review: Owner, with accountant verification.

**Platform requirements:**
- Configurable tax jurisdictions, registrations, rates, tax codes, effective dates and reporting rules.
- Preserve historical tax treatment and transaction snapshots.
- Prevent duplicate tax postings.
- Support GST-registered businesses independently of AAMAZ's status.
- Develop draft tax reporting and test calculations using synthetic registered tenants.

**Mandatory restriction:** Do not enable live AAMAZ GST charging, GST journals, tax-invoice issuance or BAS lodgement until registration and relevant tax policies are verified.

Review any legacy AAMAZ assumptions about GST-inclusive retail prices and 10% GST display. Do not carry those assumptions into the new AAMAZ tenant configuration.

### D-07 — Customer Payments, Refunds and Settlement

**AAMAZ policy:**
- Allow deposits and partial payments.
- Maintain accurate outstanding balances.
- Hold overpayments as unapplied customer credits until authorised application or refund.
- Allow refunds by Owner or explicitly authorised staff within tenant-configured limits.
- Initially reconcile cash, EFTPOS, bank transfers and payment-provider settlements manually.
- Record provider fees separately.

**Core requirements:**
- Prevent duplicate payments, credits and refunds.
- Support linked reversals and immutable audit history.
- Distinguish customer payment receipt from actual bank settlement.
- Financial posting remains subject to accountant-approved policies.

### D-11 — Corrected GBM Model

**Important: Use this corrected business definition. Do not implement the earlier prepaid-voucher interpretation.**

AAMAZ's GBM is a physical prize machine operated using reusable coin tokens.

**AAMAZ policy:**
- Customer pays $3 for one GBM play.
- Record one operational play sale when payment is accepted.
- The customer receives a reusable physical coin that operates the machine.
- Inserting the coin causes the machine to determine and dispense a prize.
- AAMAZ retrieves the coin for reuse.
- Physical coins are operating equipment, not merchandise or stored-value vouchers.
- Track token custody movements separately from sales.
- Do not create additional sales when coins are inserted or recovered.
- Deduct the actual prize from inventory once when dispensed.
- Where individual prize identity is unavailable, use controlled tier-level reconciliation without inventing item-level movements.
- Do not create unused-token credit or liability ledgers by default.
- Refunds follow D-07 permissions and limits.

**Accounting restriction:**
- Financial revenue recognition remains subject to accountant approval.
- AAMAZ is not GST registered; do not charge GST.
- Do not enable live GBM financial/tax posting until approved.

**Platform requirements:**
- Optional GBM functionality.
- Tenant-configurable prize tiers, prices, permissions and reconciliation rules.
- Mandatory duplicate prevention and auditability.

### D-12 — Backup and Disaster Recovery

**AAMAZ approved design targets:**
- RPO: 24 hours.
- RTO: 24 hours.
- Restoration tests: Quarterly.
- Comprehensive recovery exercise: Annually.
- Retain 12 weekly backups.
- Retain 12 monthly backups.
- Retain 7 annual backups.

**Mandatory controls:**
- Encrypted backups.
- Tenant isolation.
- Restricted backup access.
- Backup-failure monitoring and alerting.
- Documented disaster-recovery procedures.
- Tested restoration and auditable recovery operations.

**Important:** RPO/RTO are design targets, not guarantees. Validate actual infrastructure capabilities, backup coverage, recovery time and operating costs.

Support future tenant service tiers, but never imply that a configuration setting alone guarantees a recovery level unsupported by the underlying infrastructure.

### D-18 — Delegated Permissions and Invitations

**AAMAZ policy:**
- Owner-only user invitations initially.
- Owner-only activation and deactivation initially.
- Role templates with explicit, auditable grants for sensitive actions.
- Temporary permissions automatically expire.
- Allow immediate authorised revocation.
- Sensitive actions require Owner approval by default, with explicit delegated permissions and limits where approved.

**Core requirements:**
- Preserve the existing Temporary Roles security architecture.
- Enforce permissions server-side.
- Deny by default.
- Enforce tenant isolation.
- Prevent privilege escalation, including self-escalation.
- Preserve invitation security and audit trails.
- Expired or revoked permissions must no longer authorise operations.

**Release restriction:** Do not invite a second user until permission enforcement and relevant security tests pass.

## 3. Approved future-enhancement decisions

The following are approved roadmap directions, **not initial-release blockers**.

### D-03 — High-Value Corrections
Future optional second-person approval for high-value financial and inventory corrections, with configurable thresholds and approver rules.

### D-13 — Commercial Licensing
Core platform plus optional licensed modules, with tenant-specific entitlements and secure enforcement. Do not treat an unlicensed module as permission to access its protected data or endpoints.

### D-14 — Branding and Appearance
Tenant-specific logos, colours and branding. Keep branding independent of security and business data isolation.

### D-19 — Negative Stock and Traceability
**Blocking negative stock is a mandatory core invariant now.** Optional lot/serial traceability and controlled exception workflows are future capabilities. Do not defer stock-integrity enforcement.

### D-20 — External Integrations
Future permission-controlled, tenant-scoped external integrations with secure credentials, audit trails, retries and idempotency.

### D-21 — GBM Slow-Moving Stock
Future configurable thresholds and advisory recommendations based on historical GBM prize movement. Recommendations must not autonomously alter stock or financial records.

## 4. Unresolved decisions and restrictions

Do not invent values or silently assume approval.

| Item | Outstanding requirement | Interim action |
|---|---|---|
| D-08 | Numerical GBM shortage tolerance | Zero automatic tolerance |
| D-10 | Exact combined scoring formula | Do not publish authoritative combined rankings until specified and tested |
| D-05 | Accountant-approved accounting policies | Draft/simulation only for affected financial and valuation postings |
| D-06 | Registration and BAS policy verification | No live AAMAZ GST charging or tax posting |
| D-07 | Specific delegated refund limits | Do not assume a numerical limit; require explicit grants and configured limits |
| D-11 | GBM financial recognition treatment | Operational records only until accounting policy approved |
| D-12 | Verified infrastructure recovery capability | Treat 24h RPO/RTO as provisional targets |
| D-18 | Second-user security acceptance | Block second-user invitations until tests pass |

If any other numerical threshold, tax rate, financial treatment or permission is missing, document it explicitly rather than inventing a default.

## 5. Mandatory validation and testing

Create or update tests covering:

**Inventory and purchasing**
- Concurrent reservations cannot over-allocate stock.
- Partial receipts, over-deliveries, damaged goods and substitutions.
- Repeated posting requests cannot duplicate receipts or stock movements.
- Three-way bill matching and exception approvals.
- Negative stock is blocked.
- Cancellation releases only outstanding reservations.

**Production**
- Partial production failures.
- Actual good output and material consumption.
- Automatic retry draft creation.
- Retry approval enforcement.
- Smart Scheduling respects printer eligibility and confirmed commitments.
- Duplicate completion and retry requests do not duplicate stock.

**Sales and payments**
- Deposits and partial payments.
- Overpayments and unapplied credits.
- Authorised refunds and delegated limits.
- Provider fees and settlement reconciliation.
- Duplicate payment/refund protection.

**GBM**
- One operational sale per paid play.
- Reusable token custody without additional sales.
- One-time prize deduction.
- Tier-level reconciliation when exact prize identity is unavailable.
- Shortage thresholds and approval enforcement.
- No default stored-value-token liability ledger.

**Accounting and tax**
- Balanced double-entry draft journals.
- Weighted-average valuation calculations in isolated test scenarios.
- Historical valuation and tax snapshots.
- Closed-period correction restrictions.
- AAMAZ non-GST-registered configuration.
- Synthetic GST-registered tenant scenarios.
- Prevention of unauthorised live financial/tax posting.

**Security and licensing**
- Cross-tenant access denial.
- Owner-only invitations and account management.
- Explicit delegated permissions.
- Temporary-role expiry and immediate revocation.
- Privilege-escalation prevention.
- Module entitlement enforcement.
- Audit trail integrity.

**Backup and recovery**
- Backup integrity and encryption.
- Restore to isolated environments.
- Quarterly recovery-test evidence.
- Documented annual disaster-recovery exercise.
- Actual recovery-time and data-loss measurements against targets.

Do not claim any test has passed until it has actually been executed and its results recorded.

## 6. Update the permanent project documentation

Review and update these six permanent registers:

1. `MASTER_DEVELOPMENT_ROADMAP.md`
2. `MODULE_FEATURE_MATRIX.md`
3. `BUSINESS_RULES_REGISTER.md`
4. `DATABASE_ARCHITECTURE.md`
5. `LEGACY_MIGRATION_MATRIX.md`
6. `TEST_AND_ACCEPTANCE_REGISTER.md`

Also update:

`docs/requirements/DECISIONS_REQUIRED.md`

Requirements for documentation updates:

- Mark the 19 reviewed decisions with their actual approved or proposed status.
- Clearly distinguish business approval from accountant approval and completed implementation.
- Mark the six future enhancements as nonblocking roadmap items.
- Record unresolved thresholds, tax verification, security acceptance and infrastructure validation.
- Link each business decision to affected modules, schema, services, API endpoints and acceptance tests where applicable.
- Preserve historical decisions and document superseded assumptions, particularly the corrected GBM token model and AAMAZ's non-GST registration.
- Do not overwrite previously verified implementation evidence with assumptions.
- Do not claim that an approved policy has been implemented unless the code and tests demonstrate it.

## 7. Development continuation

After updating the documentation:

1. Inspect the existing repository, migrations and test coverage.
2. Identify which approved decisions are already implemented, partially implemented or missing.
3. Prioritise mandatory security, stock integrity, order reservation, production and transaction controls.
4. Continue implementation without waiting for future-enhancement decisions.
5. Keep accountant-dependent financial and tax functionality in draft or simulation mode.
6. Preserve the existing Temporary Roles security model and migration compatibility.
7. Do not touch the live Google Sheets ERP.
8. Produce complete replacement files where necessary.
9. Execute available tests and report actual results.
10. Commit completed, verified development changes using clear milestone messages, subject to repository workflow permissions.

## 8. Required response from Codex

Return a concise implementation report containing:

- **Documentation updated:** Which registers and decision records changed.
- **Already implemented:** Verified features and relevant tests.
- **Missing or incomplete:** Gaps ranked by priority.
- **Current blockers:** Only genuine blockers, not future enhancements.
- **Accounting restrictions:** Features that must remain disabled pending approval.
- **Next development batch:** Specific files, migrations, tests and intended outcomes.
- **Test results:** Passed, failed, skipped and not yet run.
- **Git status:** Changes, commit identifiers and push status, if applicable.

**Primary objective:** Move AAMAZ ERP toward a secure, usable first deployment within the three-month development target while retaining an extensible commercial multi-tenant architecture.

Proceed with development. Do not reopen approved business decisions without identifying a specific contradiction, compliance concern or implementation blocker.
