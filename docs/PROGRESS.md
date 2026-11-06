# AAMAZ ERP progress and handoff

Updated 7 November 2026 (Australia/Perth).

## Current milestone handoff

- Repository: aaronpalmer1978-dev/aamaz-erp.
- Original checkout: C:\Users\aaron\AAMAZ-Development\aamaz-erp, main at b269b30 with pre-existing dirty/untracked work. It was not edited.
- Preservation snapshot: .git/codex-preservation-20261106/local-work-before-milestone-1-9-exact.zip inside the original checkout. Preserve this archive.
- Worktree: C:\Users\aaron\.codex\worktrees\milestone-1-9\aamaz-erp.
- Product branch: `codex/product-master-foundation`, based on `codex/milestone-1-9-db-enforcement` at 41268c8. Product implementation commit: 645f2ea; handoff commit: bc70fef; PR-check handoff commit: 19b706d. Draft PR #5 is pushed and its six CI jobs passed.
- Supplier branch: `codex/supplier-directory-foundation`, based on `codex/product-master-foundation` at 19b706d. Supplier implementation commit: `c99f7b9`; progress/discovery follow-up: `ead0ec2`. Draft PR #6: https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/6, stacked on PR #5. GitHub shows it as Draft and able to merge; CI results are pending verification.
- Current branch: `codex/customer-directory-foundation`, based on supplier directory commit `ead0ec2`. Customer directory implementation and progress updates are validated in the working tree; commit and draft PR creation are next.
- M1.9 branch: `codex/milestone-1-9-db-enforcement`, commits 799a1b4 and 41268c8.
- Draft PR #3: https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/3, stacked against codex/temporary-access-review (PR #2). The GitHub PR page shows three checks, but the connected check-diagnostics tool was unavailable in this session, so the remote results are not confirmed here.
- Draft PR #5: https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/5, base `codex/milestone-1-9-db-enforcement` and stacked on PR #3. After refresh, GitHub showed all six jobs succeeded (database/backend/frontend for push and pull_request), no merge conflicts, and 8 warnings/3 notices. The warnings are the five existing frontend lint findings and three Node.js 20 action deprecation notices; the three notices are runner-image migration notices. The diagnostics tool itself could not read results in this session.
- PR status checked earlier in this run: PR #1 is merged; PR #2 is draft. Do not assume their contents were in the original local checkout.
- Google Sheets: both requested workbooks are accessible read-only in Edge. This session has no connected structured Sheets document session. Further header review captured Stock Control, Suppliers and Stock Purchases structure. Sampled movement quantity/balance cells are literals rather than formulas. No validation rules appeared on the sampled Stocktake Lines, Stock Purchases item-type or Suppliers active columns. The workbook includes supplier contact and account-number fields; no row values were copied. Formula/validation inspection remains sampled, and hidden backup tab contents remain uninspected to avoid changing visibility. No workbook data was exported or imported.
- Database: no production/shared Supabase access or writes. The local disposable PGlite harness uses synthetic identities only.

## Completed and validated

- M1.9 temporary access: migration 011, owner API/UI, expiry/revocation and aligned API/database enforcement are in the draft PR #3 branch. The feature flag remains false by default. Historical M1.9 validation at its implementation commit: Python 99 passed, PGlite 43 assertions passed, frontend build passed, lint exited 0 with five warnings. See MILESTONE_1_9_RECONCILIATION.md.
- P1 product master: migration 012, tenant-scoped API/UI, soft archive/reactivate, audit history, synthetic source fixture and database privilege/RLS checks are implemented in commit 645f2ea. Product SKU is canonicalized to uppercase and unique per business. Pricing, tax, quantities and live imports are out of scope. PR #5 remains a draft.
- Current P1 regression results: Python 107 passed; PGlite 55 assertions passed using PostgreSQL WASM and synthetic identities; frontend build passed; lint exited 0 with five existing warnings (AuthGate, BusinessSettings and UsersPermissions; none in the new product UI). `git diff --check` passed.
- P3a supplier directory: migration 013, owner-only tenant-scoped contact directory/API/UI, soft deactivation/reactivation, audit value redaction, synthetic supplier fixture and PostgreSQL WASM RLS/rollback tests are implemented in `c99f7b9`. Account numbers, bank/payment details, tax and purchasing events are excluded. PR #6 is an open draft stacked on PR #5.
- P3a regression results: Python 116 passed; PGlite 69 assertions passed, including tenant isolation, owner-only access, audit redaction/rollback, immutable identity and no hard deletes; frontend build passed; lint exited 0 with the five existing findings and no SupplierDirectory finding; `git diff --check` passed.
- P3b customer directory: migration 014, owner-only tenant-scoped CRUD/search/status/history API and UI, exact sampled customer-type list, private-field audit redaction, synthetic header fixture, and direct database boundary tests are implemented on `codex/customer-directory-foundation`. The migration depends on the active-owner helper from migration 013. Trusted-customer status, freeform notes, orders and financial fields are excluded.
- P3b validation: full Python suite 125 passed; disposable PGlite suite 85 assertions passed; frontend build passed; lint exited 0 with five existing warnings (AuthGate, BusinessSettings, UsersPermissions; none in CustomerDirectory). Customer fixture contains synthetic `.invalid` data only.
- Workbook and migration plan are recorded in ERP_WORKBOOK_DISCOVERY.md and ERP_MIGRATION_PLAN.md.
- Persistent prioritized backlog and acceptance criteria are in ERP_BACKLOG.md.

## Risks and unresolved decisions

- No full local Supabase/Auth/PostgREST stack was available; WASM PostgreSQL tests are not a substitute for Supabase integration or E2E.
- M1.9 remains default-off. Product migration 012 has not been applied to any shared database. No shared Supabase schema, data, privilege or authentication setting changed.
- Confirm explicit-deny precedence and whether unexpired temporary grants resume after membership reactivation. Decide profile ownership scope and whether non-owner roles may create/edit products.
- Product SKU uniqueness and soft archive apply to new records; live source duplicates and conflicting identifiers need a reviewed migration queue. Confirm product categories and active/archived semantics before import.
- Stock movement and stocktake headers are documented, but signed quantity rules by movement type, units, locations, status transitions, adjustment approvals, negative-stock policy and valuation remain unresolved. Sampled quantity snapshots contain no visible formulas. Do not post stock movements until the rules are confirmed.
- Supplier contact fields are visible in the source, and a supplier account-number field is present. Do not store or import account details without an explicit security decision; supplier/purchasing lifecycle rules remain open.
- Customer contacts and addresses are treated as private and are owner-only in this foundation. The business meaning and access rules for `Trusted Customer?`, the distinction between `Internal` and `Personal`, freeform Notes and Active? transitions need business input. Contact and address values are redacted from audit snapshots.
- GST, accounting basis/chart, invoice numbering, period close, approval thresholds and opening balances still need business/accountant decisions.
- Workbook formula/validation inspection and Apps Script review were sampled, not exhaustive. Hidden backup tab contents remain uninspected because the UI exposes them through an unhide action.

## Next actions

1. Commit and push P3b, open draft PR #7 stacked on PR #6, and record the URL/check results. Verify PR #6 checks and retain both as drafts. PR #3 still needs its remote check results confirmed; PR #5's six CI jobs passed.
2. Continue read-only lookup/formula discovery for stocktake, purchasing and sales; keep P2 posting disabled until movement rules are established.
3. Keep purchasing transactions, order-to-cash posting and BAS disabled until lifecycle, tax and accounting rules are confirmed. Do not invent permissions, GST or accounting policy.
4. Do not merge or apply migrations. Run full Supabase integration only in a disposable synthetic environment when one is available.
5. Keep the original checkout and preservation archive untouched. Never import live workbook rows, apply shared schema changes, deploy, or merge without explicit approval.
