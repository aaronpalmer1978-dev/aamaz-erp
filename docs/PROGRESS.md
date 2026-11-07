# AAMAZ ERP progress and handoff

Updated 7 November 2026 (Australia/Perth).

## Apps Script audit and next milestone

- Complete source audit written in `docs/ERP_SCRIPT_AUDIT.md`; reconciliation updated in `docs/ERP_HANDOVER_RECONCILIATION.md`. The ZIP hash is recorded there. The source remains outside Git.
- Main finding: source supports stock movement ledgers, some replay guards, market reconciliation, finance subledgers and production scheduling, but not new-ERP-level tenant permissions or atomic cross-sheet transactions. Online/manual order reservations, fulfillment stock deductions, packaging consumption, material consumption in production completion, balanced journals, Xero/AP/BAS integration and authorized stocktake selection are missing or partial.
- The user-supplied transaction rules now govern the new ERP; source mismatches are explicit regression requirements. GST, posting times for accrual/accounting, deposit treatment, account mappings, valuation capitalization and approval thresholds stay disabled pending business/accountant decisions.
- P2a inventory control is implemented on `codex/inventory-foundation`: default-off posting gate; authoritative Stock Control; immutable, idempotent adjustments and linked reversals; tenant-scoped API/RLS; owner/Admin approval enforcement; read-only balances and movement UI. No posting controls are exposed in the UI while the setting is off.
- P2a validation: Python 136 passed; disposable PostgreSQL WASM suite 106 assertions passed; frontend TypeScript/Vite build passed; lint exited 0 with five existing warnings in unrelated components and no new StockControl warnings. Tests used synthetic identities and only enabled posting inside the disposable local database. The migration has not been applied to shared Supabase.
- **Next:** P2b reservation, fulfilment, cancellation release, market posting and selected-line stocktake, still default-off. Then packaging, locations/transfers and manufacturing material consumption in dependency order. No stock data import or live posting is authorized. Full plan and acceptance criteria are in `docs/ERP_BACKLOG.md` and `docs/ERP_SCRIPT_AUDIT.md`.
- Audit docs are on `codex/apps-script-source-audit` commit `2ed0a1e`. P2a implementation is committed as `855f987` on `codex/inventory-foundation`, based on that audit commit.

## Current milestone handoff

- Repository: aaronpalmer1978-dev/aamaz-erp.
- Original checkout: C:\Users\aaron\AAMAZ-Development\aamaz-erp, main at b269b30 with pre-existing dirty/untracked work. It was not edited.
- Preservation snapshot: .git/codex-preservation-20261106/local-work-before-milestone-1-9-exact.zip inside the original checkout. Preserve this archive.
- Worktree: C:\Users\aaron\.codex\worktrees\milestone-1-9\aamaz-erp.
- Product branch: `codex/product-master-foundation`, based on `codex/milestone-1-9-db-enforcement` at 41268c8. Product implementation commit: 645f2ea; handoff commit: bc70fef; PR-check handoff commit: 19b706d. Draft PR #5 is pushed and its six CI jobs passed.
- Supplier branch: `codex/supplier-directory-foundation`, based on `codex/product-master-foundation` at 19b706d. Supplier implementation commit: `c99f7b9`; progress/discovery follow-up: `ead0ec2`. Draft PR #6: https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/6, stacked on PR #5. GitHub shows all six CI jobs succeeded and no conflicts; it remains a draft.
- Customer branch: `codex/customer-directory-foundation`, based on supplier directory commit `ead0ec2`. Customer implementation commit: `f37a336`; order-discovery handoff commit: `9e44afb`. Draft PR #8: https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/8, stacked on PR #6. The six CI jobs passed before the documentation-only `9e44afb` push; verify the latest run before reporting current status.
- Current branch: `codex/business-audit-log`, based on customer commit `9e44afb`. P9a is implemented and locally validated in commit `df8519a`, pushed to origin, and open as draft PR #9 against `codex/customer-directory-foundation`, stacked on PR #8. The authenticated GitHub page showed 3 checks successful and 3 still in progress; the diagnostics connector was unavailable, so the final CI state needs a later refresh.
- M1.9 branch: `codex/milestone-1-9-db-enforcement`, commits 799a1b4 and 41268c8.
- Draft PR #3: https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/3, stacked against codex/temporary-access-review (PR #2). GitHub shows all six CI jobs succeeded (database/backend/frontend for push and pull_request); it remains a draft.
- Draft PR #5: https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/5, base `codex/milestone-1-9-db-enforcement` and stacked on PR #3. After refresh, GitHub showed all six jobs succeeded (database/backend/frontend for push and pull_request), no merge conflicts, and 8 warnings/3 notices. The warnings are the five existing frontend lint findings and three Node.js 20 action deprecation notices; the three notices are runner-image migration notices. The diagnostics tool itself could not read results in this session.
- PR status checked earlier in this run: PR #1 is merged; PR #2 is draft. Do not assume their contents were in the original local checkout.
- Google Sheets: both requested workbooks are accessible read-only in Edge. This session has no connected structured Sheets document session. Further header review captured Stock Control, Suppliers, Stock Purchases and Active Orders. Active Orders headers span the order/customer/product totals/deposit/status/fulfillment/shipping/tracking/personalization/market-reference areas; sampled T2 Line Total showed no formula and Y2 Fulfilment Method showed a dropdown control. No order/customer row values were copied. A complete user-supplied source ZIP is available and has now been statically audited for Master ERP, Social Intelligence and Maintenance in ERP_SCRIPT_AUDIT.md. No script was executed; deployed version, live triggers, formulas and hidden backup contents remain unverified. Formula/validation inspection remains sampled, and hidden backup tabs remain uninspected to avoid changing visibility. No workbook data was exported or imported. Handover claims are summarized with verification status in ERP_HANDOVER_RECONCILIATION.md.
- GitHub access: authenticated Edge showed PR #2, #3, #5, #6, #8 and #9 open as drafts. Unauthenticated page fetches return 404 because the repository is private; open the links in a browser signed in to `aaronpalmer1978-dev`.
- Database: no production/shared Supabase access or writes. The local disposable PGlite harness uses synthetic identities only.

## Completed and validated

- M1.9 temporary access: migration 011, owner API/UI, expiry/revocation and aligned API/database enforcement are in the draft PR #3 branch. The feature flag remains false by default. Historical M1.9 validation at its implementation commit: Python 99 passed, PGlite 43 assertions passed, frontend build passed, lint exited 0 with five warnings. See MILESTONE_1_9_RECONCILIATION.md.
- P1 product master: migration 012, tenant-scoped API/UI, soft archive/reactivate, audit history, synthetic source fixture and database privilege/RLS checks are implemented in commit 645f2ea. Product SKU is canonicalized to uppercase and unique per business. Pricing, tax, quantities and live imports are out of scope. PR #5 remains a draft.
- Current P1 regression results: Python 107 passed; PGlite 55 assertions passed using PostgreSQL WASM and synthetic identities; frontend build passed; lint exited 0 with five existing warnings (AuthGate, BusinessSettings and UsersPermissions; none in the new product UI). `git diff --check` passed.
- P3a supplier directory: migration 013, owner-only tenant-scoped contact directory/API/UI, soft deactivation/reactivation, audit value redaction, synthetic supplier fixture and PostgreSQL WASM RLS/rollback tests are implemented in `c99f7b9`. Account numbers, bank/payment details, tax and purchasing events are excluded. PR #6 is an open draft stacked on PR #5.
- P3a regression results: Python 116 passed; PGlite 69 assertions passed, including tenant isolation, owner-only access, audit redaction/rollback, immutable identity and no hard deletes; frontend build passed; lint exited 0 with the five existing findings and no SupplierDirectory finding; `git diff --check` passed.
- P3b customer directory: migration 014, owner-only tenant-scoped CRUD/search/status/history API and UI, exact sampled customer-type list, private-field audit redaction, synthetic header fixture, and direct database boundary tests are implemented in `f37a336` on `codex/customer-directory-foundation`. The migration depends on the active-owner helper from migration 013. Trusted-customer status, freeform notes, orders and financial fields are excluded; PR #8 is stacked on PR #6.
- P3b validation: full Python suite 125 passed; disposable PGlite suite 85 assertions passed; frontend build passed; lint exited 0 with five existing warnings (AuthGate, BusinessSettings, UsersPermissions; none in CustomerDirectory). Customer fixture contains synthetic `.invalid` data only.
- P9a business audit history: owner-only, business-scoped list API/UI, `administration` module check, bounded pagination with entity filter, and changed-field names only. It reuses migrations 012–014 and adds no schema. A direct database regression confirms another tenant's owner cannot read the audit event. Local validation after final changes: Python 130 passed; disposable PGlite/PostgreSQL WASM 86 assertions passed; frontend build passed; lint exited 0 with five existing findings and no BusinessAuditLog finding; local preview used synthetic rows and no database.
- Workbook and migration plan are recorded in ERP_WORKBOOK_DISCOVERY.md and ERP_MIGRATION_PLAN.md.
- Handover candidate rules and their verification status are in ERP_HANDOVER_RECONCILIATION.md; no disputed accounting, tax, privacy or stock rule has been implemented.
- Persistent prioritized backlog and acceptance criteria are in ERP_BACKLOG.md.

## Risks and unresolved decisions

- No full local Supabase/Auth/PostgREST stack was available; WASM PostgreSQL tests are not a substitute for Supabase integration or E2E. The audit preview used synthetic data and proves appearance only, not API/database integration.
- M1.9 remains default-off. Product migration 012 has not been applied to any shared database. No shared Supabase schema, data, privilege or authentication setting changed.
- Confirm explicit-deny precedence and whether unexpired temporary grants resume after membership reactivation. Decide profile ownership scope and whether non-owner roles may create/edit products.
- Product SKU uniqueness and soft archive apply to new records; live source duplicates and conflicting identifiers need a reviewed migration queue. Confirm product categories and active/archived semantics before import.
- Stock movement and stocktake headers are documented, but signed quantity rules by movement type, units, locations, status transitions, adjustment approvals, negative-stock policy and valuation remain unresolved. Sampled quantity snapshots contain no visible formulas. Do not post stock movements until the rules are confirmed.
- Supplier contact fields are visible in the source, and a supplier account-number field is present. Do not store or import account details without an explicit security decision; supplier/purchasing lifecycle rules remain open.
- Customer contacts and addresses are treated as private and are owner-only in this foundation. The business meaning and access rules for `Trusted Customer?`, the distinction between `Internal` and `Personal`, freeform Notes and Active? transitions need business input. Contact and address values are redacted from audit snapshots.
- GST, accounting basis/chart, invoice numbering, period close, approval thresholds and opening balances still need business/accountant decisions.
- Workbook formula/validation inspection remains sampled, not exhaustive. Hidden backup tab contents remain uninspected because the UI exposes them through an unhide action. The complete provided Apps Script source ZIP has been audited as text only; installed triggers and deployed-source correspondence were not verified. No script has been run.

## Next actions

1. Refresh PR #9 checks after its initial 3/6-successful, 3-in-progress state and confirm its body; keep it a draft.
2. Verify the latest PR #8 checks after docs commit `9e44afb`; keep all PRs in draft.
3. Continue read-only lookup/formula and script discovery for stocktake, purchasing and sales; keep P2 posting disabled until movement rules are verified.
4. Use ERP_HANDOVER_RECONCILIATION.md to verify the candidate order, market, production and social rules against current scripts or direct business confirmation. Keep risky actions disabled.
5. Keep purchasing transactions, order-to-cash posting and BAS disabled until lifecycle, privacy, tax and accounting rules are confirmed. Do not invent permissions, GST or accounting policy.
6. Do not merge or apply migrations. Run full Supabase integration only in a disposable synthetic environment when one is available.
7. Keep the original checkout and preservation archive untouched. Never import live workbook rows, apply shared schema changes, deploy, or merge without explicit approval.
