# AAMAZ ERP development backlog

Updated 7 November 2026 (Australia/Perth). Completed means implemented and validated on a feature branch, not merged, deployed, or applied to a shared database.

## Active milestone

### M1.9 — Temporary view access and database enforcement

**Status:** Implemented and validated in commit 799a1b4 on codex/milestone-1-9-db-enforcement; draft PR #3 is stacked on draft PR #2. Feature flag remains false by default.

**Acceptance criteria**

- Owner-only issue/list/revoke API and UI; no permanent membership role mutation.
- Database RPC re-verifies active owner/target/business, protects against cross-business/self/owner/inactive targets, accepts only valid time windows and exact role/module shapes, and writes audit atomically.
- Database module-view helper honors active business/membership, explicit denials, temporary starts/expiry/revocation, and never grants writes.
- Existing settings API and RLS use the same module key and compatible permanent role defaults.
- Business Settings edits are checked against effective edit permissions in both API and RLS; explicit edit denial blocks both paths.
- Synthetic database tests cover positive/negative RLS, role view-only, expiry, revocation, audit rollback, replay and cross-tenant boundaries.
- API tests and frontend build pass; feature stays default-off until the isolated migration is reviewed and installed in a disposable Supabase environment.

**Remaining limits/decisions:** PostgreSQL WASM is not full Supabase Auth/PostgREST; no disposable Supabase stack or E2E browser test is available. Decide whether a still-valid grant resumes when a suspended member is reactivated. User-profile scope remains open.

## Prioritized milestones

### P1 — Product master and configuration foundation

**Why next:** Product SKUs and configuration/BOM keys precede stock, purchasing, production and sales. Spreadsheet structures expose stable SKU/name/category and parent/build identifiers. Avoid money/tax fields until costing and GST rules are approved.

**Acceptance criteria:** Business-scoped product records; unique normalized SKU within one business; tenant RLS; authenticated list/search/detail; safe owner-controlled create/edit/archive; useful audit history; field validation; API and database tests; usable UI; synthetic fixture reconciliation against the agreed product mapping. No live spreadsheet import.

**Dependencies/decisions:** Confirm authoritative SKU and product-active semantics, duplicate policy, category lists and whether non-owner users may create/edit products. Before broader configuration/BOM, validate component units, quantity and reusable-build behavior.

### P2 — Inventory movement and stocktake vertical slice

**Acceptance criteria:** One business-scoped SKU/location can be counted, movements are immutable/referenced, stock-on-hand is reproducible from movements, corrections use linked reversal/adjustment events, and reconciliation tests cover concurrent updates and count differences.

**Blockers:** Spreadsheet movement quantity/sign, location, adjustment, approval, negative-stock and valuation rules not yet established. Do not invent them.

### P3 — Purchasing and receiving

**Acceptance criteria:** Supplier/item catalogue, purchase order lifecycle, receipt events, stock movement linkage, duplicate protection, audit, and reconciled synthetic order/receipt totals.

**Dependencies/decisions:** Decide whether order, receipt, supplier invoice, tax and payment are distinct; approval threshold; partial receipt/backorder behavior; GST treatment.

### P4 — Sales order-to-fulfilment-to-invoice-to-payment

**Acceptance criteria:** Create and progress an order, reserve/fulfil items under explicit stock policy, issue an invoice with decimal-safe totals, allocate payments, handle controlled credit/refund corrections, and reconcile source and target synthetic fixtures end to end.

**Dependencies/decisions:** Order status/approval transitions, stock commitment point, invoice numbering, GST inclusive/exclusive and rounding, due terms, deposits, market/cash sales and payment allocation rules.

### P5 — Production execution

**Acceptance criteria:** Approved BOM/build requirement creates a work order, schedule/material assignment, output/scrap movements and completion audit; capacity/material checks and synthetic reconciliation included.

**Dependencies/decisions:** BOM units/yield, reusable builds, printer/material compatibility, scrap handling, labor/energy overhead and costing policy.

### P6 — Accounting core

**Acceptance criteria:** Approved source events create balanced double-entry journals transactionally; posted entries are immutable; corrections reverse and replace; every posting retains source/audit references; trial balance reconciles in synthetic fixtures.

**Blockers:** Chart of accounts, accounting basis, GST, period close and correction approvals require accountant/business decisions.

### P7 — GST/BAS reporting

**Acceptance criteria:** Reconcile approved tax-coded source events to period workpapers and BAS totals, with evidence, decimal precision, controlled amendments and accountant review.

**Blockers:** GST registration, tax codes, inclusive/exclusive pricing, rounding, adjustments, BAS periods and reporting rules must be confirmed.

### P8 — Business intelligence and social import

**Acceptance criteria:** Versioned, validated import contract with approval gate, batch/source hash, idempotency, product/post linkage audit, and reconciliation against synthetic approved exports.

**Dependencies:** Confirm Export Contract authority and importer format. No unreviewed sentiment or raw exports should become ERP facts.

### P9 — Administration, audit and migration operations

**Acceptance criteria:** Business-scoped operational audit search, role-safe invitations and access UI, data-import review queues, backup/restore runbooks and repeatable trial migration reconciliation.

**Dependencies:** Decide global versus business-scoped profiles; inspect migration backup tabs; do not change shared Supabase schema/auth settings unattended.

## Cross-cutting requirements for every milestone

- Tenant isolation and action permissions enforced by API and database.
- Decimal arithmetic for money; no invented GST, accounting or stock policy.
- Transactional audit records, idempotency where events can replay, controlled corrections and meaningful synthetic reconciliation tests.
- Complete files, regression checks and an updated progress note before commit/draft PR.
- Never include live workbook data, credentials, environment files or raw exports in GitHub.
