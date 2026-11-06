# Milestone 1.9 isolated security reconciliation

Date: 7 November 2026 (Australia/Perth). Branch: codex/milestone-1-9-db-enforcement. Commit: 799a1b4. Draft PR: https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/3, stacked on PR #2. The original dirty checkout was preserved; implementation is isolated in a feature worktree. Shared/production Supabase was not contacted or modified.

## Findings addressed

- Added migration 202611060011_temporary_access.sql with a time-bounded grant table, owner-checked service-role RPC, row locks, target/business validation, audit write in the same transaction, RLS read policy, explicit module-view helper, and exact start/expiry/revocation enforcement.
- Temporary roles/modules only add view access. Permanent role stays unchanged, owner elevation and self-grants are blocked, writes/approvals are not granted, and an explicit permanent can_view=false wins.
- Owner grant metadata is not visible to admins; members can read only their own grant rows while their business and membership are active. Settings API/RLS use the same business_configuration module key and permanent-role defaults.
- Business Settings edits now require the effective edit action in both API and RLS. The existing admin edit path is represented explicitly; a saved can_edit=false override blocks the API and direct database update.
- Revocation stores actor UUIDs without Auth foreign keys, avoiding the old ON DELETE SET NULL/revocation-check conflict and retaining the actor identifier.
- API and UI expose owner list/create/revoke with start/expiry/reason and a default-off flag. The resolver does not query the table while disabled.
- Added synthetic PostgreSQL regression tests and CI job. No shared database migration or feature activation occurred.

## Validation

- Python: 99 passed.
- Isolated PostgreSQL WASM/PGlite: 43 assertions passed; all checked-in migrations through 011 applied in order to synthetic fixtures.
- Frontend TypeScript/Vite build: passed.
- Frontend lint: exits 0 with five warnings (AuthGate async mutation, BusinessSettings set-state-in-effect, two UsersPermissions set-state-in-effect warnings, and UsersPermissions missing selected dependency).
- Diff whitespace check: passed.

The database harness executes PostgreSQL SQL and RLS using synthetic auth.uid/auth roles, but is not a full Supabase stack. PostgREST role/JWT propagation, Supabase Auth lifecycle, lock/concurrency behavior under multiple live sessions and browser E2E remain unverified. Feature flag stays false by default pending disposable-Supabase integration validation and code review.

## Decisions and remaining security work

- Conservative precedence chosen: explicit can_view=false denies temporary access. Reviewers should confirm this policy before enabling grants.
- Decide whether an unexpired grant becomes effective again after a target membership is suspended and then reactivated. Current checks suppress while inactive; a remaining unrevoked grant could resume before expiry.
- The migration aligns business-settings access and temporary grant RLS but does not remediate every baseline policy drift. In particular, invitation/audit read policy role scope, profile RLS drift, helper EXECUTE grants, and full migration-ledger reconciliation remain separate review items in SUPABASE_BASELINE_REVIEW.md.
- No real Supabase CLI/Docker service was available in this session. Do not represent WASM tests as full Supabase integration.

## Safe next actions

1. Review migration/API/UI diff and this document.
2. Run the migration plus API checks against a disposable local Supabase stack with synthetic identities, including RLS under authenticated and service roles.
3. Keep shared/production schemas and temporary-access activation untouched.
4. Continue with P1 Product master per ERP_BACKLOG.md; avoid price/tax fields pending decisions.
