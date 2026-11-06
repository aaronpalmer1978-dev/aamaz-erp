# AAMAZ ERP progress and handoff

Updated 7 November 2026 (Australia/Perth).

## Current milestone handoff

- Repository: aaronpalmer1978-dev/aamaz-erp.
- Original checkout: C:\Users\aaron\AAMAZ-Development\aamaz-erp, main at b269b30 with pre-existing dirty/untracked work. It was not edited.
- Preservation snapshot: .git/codex-preservation-20261106/local-work-before-milestone-1-9-exact.zip inside the original checkout. Preserve this archive.
- Worktree: C:\Users\aaron\.codex\worktrees\milestone-1-9\aamaz-erp.
- Branch: codex/milestone-1-9-db-enforcement, based on PR #2 draft head acf1c93. Milestone commit: 799a1b4.
- Draft PR #3: https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/3, stacked against codex/temporary-access-review (PR #2). The GitHub PR page shows three checks, but the connected check-diagnostics tool was unavailable in this session, so the remote results are not confirmed here.
- PR status checked earlier in this run: PR #1 is merged; PR #2 is draft. Do not assume their contents were in the original local checkout.
- Google Sheets: both source workbooks opened read-only in the connected desktop browser. Discovery limitations and inventory are in ERP_WORKBOOK_DISCOVERY.md. No workbook changes or exports.
- Database: no production/shared Supabase access or writes. The local disposable PGlite harness uses synthetic identities only.

## Completed and validated

- Milestone 1.9 implementation is on the current feature branch; migration 011, API enforcement, owner UI and default-off behavior are in place.
- Python suite: 99 passed. PGlite: 43 assertions passed. Frontend build passed. Frontend lint exits 0 with five warnings. See MILESTONE_1_9_RECONCILIATION.md.
- Workbook and migration plan are recorded in ERP_WORKBOOK_DISCOVERY.md and ERP_MIGRATION_PLAN.md.
- Persistent prioritized backlog and acceptance criteria are in ERP_BACKLOG.md.

## Risks and unresolved decisions

- No full local Supabase/Auth/PostgREST stack was available; WASM PostgreSQL tests are not a substitute for Supabase integration or E2E.
- Feature flag is false by default. No migration applied to shared Supabase.
- Confirm explicit-deny precedence and whether unexpired temporary grants resume after membership reactivation.
- Decide profile ownership scope, product create/edit roles, SKU duplicate policy, stock movement semantics, GST/accounting rules, approval thresholds and migration cutover treatment.
- Workbook formula/validation inspection and Apps Script review were sampled. Hidden backup tab contents remain uninspected to preserve workbook state.

## Next actions

1. Review PR #3 checks and retain draft status; run full Supabase integration only in a disposable synthetic environment when one is available.
2. Continue P1 Product master on a new feature branch from commit 799a1b4. Build the API, RLS, owner workflow/UI and synthetic reconciliation before moving to inventory movements.
3. Continue recording a dated handoff after each milestone. Never import live workbook rows, apply shared schema changes, deploy, or merge without explicit approval.
