# Local Milestone 1.9 reconciliation

## Reviewed inputs

The supplied `AAMAZ_Temporary_Roles_Review.zip` contains eight flattened files. Compare the preserved upload against the GitHub source, not against the user's entire Windows working directory: other untracked files and backups were not supplied. The user confirmed `202611060011_temporary_access.sql` has **not been run**. Read-only database metadata/catalog queries were executed after Supabase became available; no database writes were performed.

Base: merged main commit `0e6026a6c0e4c79695d1cd2fd0991990dc975290`.

| Uploaded file | Finding / disposition |
| --- | --- |
| auth.py | Matches the baseline; added a default-off server setting in the proposal |
| main.py | Registers the new temporary-access router; retained |
| users.py | Adds reporting of expiring view grants; reconciled and gated |
| temporary_access.py | New owner-management routes; preserved with validation and error-handling fixes |
| access_management.py | Older than PR #1; retained the merged malformed-response fixes |
| user_profiles.py | Older than PR #1; retained the merged PATCH omission fixes |
| invitation_onboarding.py | Matches merged code; unchanged |
| 202611060011_temporary_access.sql | Schema/RPC proposal, not seed data; preserved byte-for-byte in docs/proposals, outside automatic migration/seed paths |

## Scope of this draft

The uploaded design is additive view access. A temporary role expands the visible module set of the permanent role; it never changes `business_memberships.role`, grants owner status, or enables create/edit/delete/approve actions. A temporary permission enables viewing one module. This preserves the prototype's behavior for review; it is not approval of the final permission policy.

`TEMPORARY_ACCESS_ENABLED` defaults to false. While disabled, `/permissions/me` does not query `business_temporary_access`, and temporary-management routes return a sanitized 503 before accessing the database. The existing permissions endpoint remains usable without installing the proposal SQL. Keep this setting false.

When explicitly enabled in a future validated development environment, the resolver uses `starts_at <= now < expires_at`, timezone-aware datetimes and a maximum duration of 30 days. It rechecks revocation/time when resolving permissions, skips malformed grants and only adds `can_view`. The API validates timezone offsets, payload shape, duration and trimmed reason. Owner-only management, verified actor identity, business boundaries and missing-secret failure remain intact. Existing permanent role and resource-route protections are unchanged.

No frontend files, installed SQL migrations, real credentials, production data or repository settings are changed by this draft.

## Why activation is blocked

1. **Missing schema would break the uploaded version.** Its `/permissions/me` always queries the new table. The default-off gate fixes this integration regression without running SQL.
2. **Permissions reporting is not data authorization.** Resource endpoints continue to use permanent roles. RLS does not evaluate temporary module grants, and existing API/RLS policy differences remain. A view grant does not yet provide enforceable access to an implemented resource. Conversely, existing broader SQL reads are not constrained by the displayed flags. Do not describe this as completed temporary-role enforcement.
3. **Explicit denials can be overridden.** The uploaded resolver applies grants after permanent overrides, so a temporary view grant supersedes `can_view=false`. This needs an explicit product/security decision before activation.
4. **Cross-business profiles remain global.** This work preserves the existing profile behavior; the previous audit's policy question is unresolved.
5. **Lifecycle behavior needs a decision.** Overlapping grants are permitted. Permanent role changes clear permission overrides but do not revoke temporary grants. Suspension suppresses API access, but reactivation could restore an unexpired grant. These choices need tests and agreement.
6. **SQL RLS is broader than management routes.** The proposal's read policy permits admins through `aamaz_can_manage_users`, while the API is owner-only. Its self-read branch does not require an active business. Direct Supabase reads must be tested and aligned.
7. **SQL revocation/deletion edge case.** `revoked_by` uses `ON DELETE SET NULL`, but the paired revocation constraint requires a non-null revoker when `revoked_at` is set. Deleting a revoker can conflict with the constraint. Agree on audit-retention behavior.
8. **SQL errors, concurrency and privilege checks remain unverified.** Some invalid casts/constraint failures map to generic upstream failures; NULL-sensitive SQL validation needs negative tests. Actor membership is read without a row lock, so concurrent changes to authorization need transactional tests. Verify service-role-only execution, cross-business target rejection, owner/self protection, audit rollback and revoke/replay behavior in an isolated database.
9. **No temporary-access UI or E2E flow exists.** Displayed grants can become stale without refreshing after expiry/revocation. Resource and UI behavior need to agree before release.

The SQL is deliberately a proposal. A later PR should resolve these findings, execute isolated database tests, then add a reviewed migration. Do not copy the proposal into an active migrations/seeds directory or run it against Supabase yet.

## Validation

92 offline Python tests pass, including the original 41 regressions. New cases cover default-off behavior without the schema, enabled/disabled routes, authentication, all non-owner management denials, cross-business owner denial, request validation, malformed upstream responses, verified actor forwarding, permission resolution, start/expiry boundaries, revocation, malformed grants, 30-day limits and preservation of non-view/owner rights.

Tests use mocked database responses. They do not execute PostgreSQL, Supabase RLS, the proposed RPC or a real login. The existing CI workflow runs these tests. Frontend source and dependencies are unchanged in this proposal; its existing CI build/lint/audit job remains required. Advisory and lint limitations from the baseline still apply.

## Preserve the Windows copy

The Windows working tree contains modified files, old backups and ZIPs. Do not overwrite it, run `git reset --hard`, run `git clean`, or indiscriminately add/commit its untracked files. Keep the uploaded archive as a backup.

After reviewing the new PR, a separate Git worktree can provide the reviewed branch without modifying the existing working tree. Environment files and virtual environments are local configuration and are not supplied by Git; configure any new development worktree deliberately. The reviewed source uses `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`; never put server secrets in VITE variables.

Supabase became available later in this review. The user-identified project `xrccgebtrfccouvzalqm` was confirmed as `aamaz-erp-dev`; read-only schema/catalog and security-advisor inspection is documented in SUPABASE_BASELINE_REVIEW.md. No database writes or temporary SQL execution occurred. Both initial GitHub validation jobs passed; subsequent documentation-only commits trigger validation again.

## 19 November 2026 — bounded inactive-business and feature-flag correction

**Authority:** Owner approval on [Issue #34 comment #6980222367](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-6980222367), bounded by [Codex 6 checkpoint #6979942595](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-6979942595). This section supersedes the earlier open findings about inactive-business self metadata and API/RLS temporary-grant flag mismatch. It does not approve feature activation, migration to hosted systems, integration, or production use.

### Implemented in the local candidate

- `supabase/migrations/202611180001_core_security_fail_closed.sql` is forward-only. It adds a platform-owned `temporary_access` flag with a default of `false`; the table has RLS enabled and no direct table privileges for `PUBLIC`, `anon`, `authenticated`, or `service_role`. The narrowly scoped `aamaz_temporary_access_is_enabled()` RPC returns only the boolean and is readable by authenticated callers; callers cannot change the flag through PostgREST.
- FastAPI calls that same RPC with the authenticated caller's JWT. It does not use `TEMPORARY_ACCESS_ENABLED` or a privileged service key as a second authority. Missing token, HTTP failure, malformed response, or any response other than literal JSON `true` is treated as disabled. `/permissions/me` retains its existing response field and reports the database value; it queries temporary grant rows only when enabled. Temporary-access routes fail closed when the database reports disabled.
- Database module-view RLS adds temporary grants only when the same flag is true. The separate market-event grant path and permanent role/override behavior remain unchanged. RLS for temporary-grant metadata also requires the flag and an active tenant. A database trigger rejects new grant writes and other grant changes while disabled; it permits only the exact linked revocation update, preserving the safer correction path.
- `aamaz_is_business_member()` now requires both an active membership and active business. The existing business-row policy consequently hides inactive businesses. The self-membership and self-permission policies also require that helper, so those metadata rows disappear for inactive tenants. Active-tenant visibility and existing owner/admin permission checks remain covered by regression tests.
- No grant, membership, business, stock, accounting, or tax data is rewritten by the migration. Existing grants remain stored and ineffective while the flag is false. If an unexpired grant is later enabled, it can become effective again; the feature remains default-off and no application activation endpoint was added.

### Compatibility and migration provenance

- The API route paths and `/permissions/me` shape are retained. `TEMPORARY_ACCESS_ENABLED` is removed from FastAPI settings and the example environment file; an old local `.env` entry is ignored and cannot activate grants. The API and RLS now ask the same database function using the caller's authenticated identity.
- The migration is additive after the published source chain through migration 048; migrations 001–048 are unchanged. The isolated PGlite test replays that chain and this migration in sorted order. Migration 049 still has no replayable SQL source in this branch, so this is not evidence that an unknown 049 file or a complete hosted migration history was applied. Check 049 provenance and exact ordering before any future integration/migration release.
- The current branch is based on PR #40 exact source head `ba978b8486d4979a4a5e5c064649b9a7fd150f75`. PR #40 is still unmerged. The security change is a separate stacked draft review, not an integration or merge approval.

### Validation evidence and limits

- `node temporary-access.test.mjs`: **211 synthetic PGlite assertions passed**, including the migration replay, inactive business/business-membership/permission visibility, active tenant preservation, default-off behavior with a seeded active grant, disabled metadata/resource access, disabled grant mutation denial, exact revoke-only correction and existing role/tenant controls.
- `npm test` in `tests/database`: **passed** across all 21 database regression scripts, applying migrations 001–048 plus this candidate in disposable PGlite.
- `py -3.14 -m pytest -q`: **299 passed**. `py -3.14 -m pytest -q tests/test_temporary_access.py`: **63 passed**, including authenticated-RPC request shape, fail-closed handling, and a FastAPI route test that calls the database flag RPC with the caller JWT and returns 503 when it reports disabled. `py -3.14 -m pytest -q tests/test_temporary_access.py tests/test_security.py`: **105 passed**.
- `git diff --check`: passed. No frontend code changed, so frontend build, lint and browser suites were not run for this backend/database-only correction.
- PGlite is sequential PostgreSQL-WASM evidence, not independent-session PostgreSQL concurrency or a real Supabase Auth/PostgREST integration test. No hosted project, shared database, production data, or live Google Sheet was accessed; no migration was applied outside the disposable in-memory test.

**Review gate:** publish this candidate as a separate draft PR and request Codex 6 exact-head independent security/regression QA. Keep the flag false. Do not treat the implementation tests or PR #40's scoped migration-source review as hosted or production acceptance.
