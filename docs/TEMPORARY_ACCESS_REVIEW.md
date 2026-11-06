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
