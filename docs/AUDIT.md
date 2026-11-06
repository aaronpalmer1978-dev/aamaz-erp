# AAMAZ ERP audit and automation proposal

Audit date: 6 November 2026 (Australia/Perth).

## Scope and provenance

Reviewed the user-uploaded `aamaz-erp-main.zip`, associated with `https://github.com/aaronpalmer1978-dev/aamaz-erp`. Initial unauthenticated access returned HTTP 404. After the user connected GitHub, authenticated access confirmed the repository is private and the default branch is `main` at commit `b269b304eef917fee1c283f3e3a6e17b30af8b94`. All 40 archived file contents were verified against the remote Git blob hashes; the archive exactly matches that commit. No newer branch or open pull request was returned by the repository reads. `main` was reported as unprotected. Repository secrets, full history and the production database were not inspected. The connector rejected the workflow-collection read, so remote workflow configuration was not independently enumerated; the confirmed source tree contains no workflow files.

No production services were contacted. No SQL migration, seed, deployment or merge was executed. The validation changes are being prepared for an isolated review branch; the GitHub pull request records its commit and workflow status. Dependencies were fetched from package registries and advisory services were queried. Attached project comments were treated as evidence of intent rather than authorization to run SQL or access production.

## Implemented state in the original archive

- React/Vite dashboard shell and Supabase password authentication. Session restoration and active-membership/business checks exist. AuthGate selects the first active business among at most ten memberships; there is no business switcher.
- FastAPI reports version `0.1.8.1`. Health, authenticated-user and active-business endpoints exist.
- Business settings: owners/admins may edit; backend reads allow owner/admin/staff/accountant. Other roles are denied by the API despite broader SQL read access.
- Users and permissions: owner/admin membership listing; role defaults and module overrides; owner-only invitation creation/revocation, member role/status changes and view-permission overrides. Owner memberships and self-management are protected by the RPC. Non-owner create/edit/delete/approve grants remain explicitly blocked.
- Invitation acceptance API and SQL RPC exist, with confirmed-email matching, expiry/status checks, row locking, duplicate-membership rejection and transactional audit writes. No email delivery or acceptance UI is present. Comments claiming acceptance is disabled are stale.
- Profiles are account-wide, with self editing and business-owner editing of another member. Authentication owns profile identity/email.
- Six SQL migrations are present: foundation, settings, users/permissions, access RPC, acceptance RPC and profiles. Sequence identifiers jump from 005 to 010; this alone does not prove missing migrations. A development owner seed is present.
- Operational accounting, inventory, production and other ERP modules are placeholders. No temporary-role tables, start/end timestamps, assignment/revocation API, effective-permission resolver or temporary-role UI are implemented.
- No test suite, backend dependency manifest, CI workflow or local Supabase configuration was present. The original frontend package manifest and lockfile exist.

## Findings

### A01 — High: permission controls do not form an enforcement boundary (open)

Evidence: `backend/users.py:84`, `backend/main.py:80`, `frontend/src/App.tsx`, migration `202611060002_business_configuration.sql`.

`/permissions/me` calculates module defaults and overrides, but existing resource endpoints authorize by membership role and do not consult those overrides. For example, an admin whose administration view permission is denied can still call role-authorized settings routes. Admin defaults report view-only actions, while the settings route and SQL independently allow admin updates. Navigation also shows all modules. This is an inconsistent policy model, not proof of arbitrary cross-tenant access.

Before adding temporary roles, define a single effective-permission policy and implement it at each data boundary. Hiding navigation is only a usability measure. Preserve owner protections and the prohibition on non-owner permission grants for write/approval until explicitly implemented and tested.

### A02 — High: API restrictions can differ from direct Supabase access (open)

Evidence: migration `202611060002_business_configuration.sql:47`, migration `202611060003_users_permissions.sql:107`, `backend/main.py:80`, `backend/access_management.py:140`.

The browser has its own Supabase JWT and may call the data API directly. Settings SELECT RLS permits active business members, while the API excludes managers/read_only. Invitation SELECT RLS permits admins, while the API and UI expose invitation listing only to owners. The business membership helper and the member-permissions self-read branch do not check business activity, allowing some metadata reads for inactive businesses even though the backend rejects them.

Align API, RLS and documented policy before treating API-only checks as sufficient. These are static findings; runtime exploitation and actual deployed grants were not tested. Use additive reviewed migrations rather than rewriting migration history.

### A03 — High: business-owner profile edits affect an account across businesses (decision needed)

Evidence: `backend/user_profiles.py:80`, migration `202611060010_user_profiles.sql`.

The profile table is keyed only by user ID. An owner in business A can change a shared user's name/phone as seen in business B. The route checks membership in A, then uses privileged credentials to update the global profile. This is explicit current behavior, but may violate the intended multi-business isolation model. Profile updates also do not write the business access audit table.

Decide whether identity/contact fields are self-managed globally, or whether owner-managed employee details belong in a separate business-scoped profile. Do not silently change this behavior without settling that product rule.

### A04 — Build blocker: missing browser client (fixed locally)

Evidence: imports in all three authentication/settings/user components; original archive contains no `frontend/src/lib/supabase.ts`.

The original build fails with TS2307 and resulting implicit-any errors. Root `.gitignore` contains a generic `lib/` exclusion, which can hide this source directory. Added the complete client using public Vite configuration, sanitized environment examples and explicit source-directory exceptions. No real Supabase keys are included. Browser config must contain a publishable/anon key only; the secret-key prefix check is not a general secret scanner.

### A05 — Medium: partial profile PATCH clears unspecified fields (fixed locally)

Evidence: original `backend/user_profiles.py:103` uses `request.model_dump()`; all profile fields default to empty strings.

Sending only a first name also clears last name, display name and phone. The existing UI sends all fields, so it usually masks this API defect. Changed serialization to `exclude_unset=True`; empty patches now return 400. A regression test verifies the exact outgoing payload. This does not resolve A03's global-profile design.

### A06 — Medium: malformed access-service responses produce unhandled errors (fixed locally)

Evidence: original `backend/access_management.py:74` calls `.get()` on decoded JSON without checking its type, and returns arbitrary decoded success values.

An upstream JSON array/null error can cause a 500. Added response-type validation and sanitized 503 rejection for non-object success/error responses. Both cases have regression tests. Other response parsing remains a follow-up: profile responses validate only the outer list, and some downstream data assumptions can still raise errors.

### A07 — Medium: clean database provisioning can lack settings (open)

Migration 002 inserts settings for businesses present at migration time. The development seed creates a business but no settings record. Applying migrations first and then the seed can leave that business without settings, causing settings reads to return 404. There is no general business-creation workflow. Verify a clean migration/seed sequence in disposable Supabase and add explicit provisioning.

### A08 — Medium: validation and migration execution were unestablished (partly addressed)

Added pinned backend direct dependencies, a hash-locked cross-platform validation environment, offline regression tests and a GitHub Actions workflow. These pins represent this audit's verified environment, not recovered versions from the Windows installation. There is still no executed database security test suite or E2E suite. No production/development migration ledger was inspected, so the applied database state remains unknown.

### A09 — Integration and maintenance gaps (open)

- API URL is hardcoded to localhost in multiple components; CORS allows only `http://localhost:5173`. A frontend served at `127.0.0.1:5173` will have a different origin. Make development configuration explicit before additional environments.
- BusinessSettings permits payment terms up to 3650 days; the API/database permit 365. API optional fields also allow explicit null for some database NOT NULL columns, resulting in upstream failures rather than clear validation errors.
- The permission editor starts with view access checked and does not load the selected user's saved module override. Reload failures can retain stale UI role/member state; backend checks remain essential.
- Multi-business selection, invitation delivery/acceptance UI, pagination for larger membership/profile sets and audit-log UI are incomplete.
- Six frontend lint warnings remain: AuthGate async mutation warning; Date.now in render; three set-state-in-effect warnings; one hook dependency warning. Lint exits successfully with warnings.
- JWKS lookup is synchronous inside an async dependency. Assess caching/network latency and move blocking work off the event loop as part of auth hardening. JWT signature, algorithm allowlist, issuer, audience, expiry and UUID subject validation are present; full session-revocation behavior is not established.
- Repository-wide secret/history scanning and GitHub branch protection have not been verified or configured. Ignoring a file does not remove it from Git history.

## Safeguards to preserve

Asymmetric JWT verification; required expiry/issuer/audience/subject claims; active tenant membership and business checks; service keys confined to the backend; RLS and least-privilege table grants; restricted SECURITY DEFINER RPC execution with empty search paths; independently rechecked owner authorization; owner/self-management protections; removal of stale overrides after a role change; blocked non-owner write/approval permission grants; atomic mutation/audit writes; confirmed-email invitation acceptance and duplicate/replay rejection.

Static review of these safeguards is not equivalent to executing their SQL behavior.

## Verification results

| Check | Original uploaded state | Delivered local state |
| --- | --- | --- |
| Existing test discovery | No tests; pytest exit 5 | 41 passed, no skips/xfails |
| Backend compilation/import | Pass after installing inferred dependencies | Compilation and API tests pass |
| Frontend TypeScript/build | Fail: missing Supabase client | Pass: Vite build generated locally |
| Frontend lint | Six warnings, exit 0 | Same six warnings, exit 0 |
| Frontend dependency audit | Not configured in CI | Zero known vulnerabilities, including development dependencies |
| Backend dependency audit | No manifest available | No known vulnerabilities in pinned validation dependencies |
| SQL/RLS/RPC runtime tests | Not available | Not executed |
| GitHub workflow | Absent from archive | Complete workflow supplied; no remote run |

The 41 tests cover valid and invalid RSA JWTs, tenant mismatch, role defaults, settings write boundaries, non-owner mutation denial, missing privileged configuration, rejection of owner assignment, profile ownership boundaries, unknown fields, profile PATCH omission handling and malformed access RPC responses. Most service/database effects are mocked. They do not validate RLS, actual RPC mutations, audit rollback, concurrency, E2E login or temporary-role expiration. Advisory results are point-in-time findings, not a guarantee of security.

## Safest milestone sequence

1. **Validation foundation and bounded repairs — delivered locally.** Apply the complete files on a feature branch after comparing local work. Run the documented commands. Push a review branch when repository access is established; workflow jobs must pass before the pull request is marked ready to merge. The initial proposal remains a draft for review.
2. **Database security baseline.** Configure a disposable local Supabase stack without production credentials. Run migrations in order, seed synthetic users/businesses, test grants and RLS using anon/authenticated/service identities, and verify RPC owner checks, cross-business denial, invitation expiry/replay, settings provisioning and audit rollback. Review policy differences in A01–A03 and implement agreed changes as new migrations. Never automatically run the real owner seed in CI.
3. **Milestone 1.9 backend and SQL.** Specify whether temporary roles replace or supplement permanent rights; restrict allowed roles and owner elevation; store issuer, business/member, UTC start/end, revocation and audit data. Compute effective authority at request/database-query time, including exact expiry boundaries. Do not rely on browser clocks, cached JWT role claims or a scheduler to remove access. Cover API and direct database access. Test expired, future, revoked, suspended, inactive-business, cross-tenant and concurrent changes. Keep permanent memberships intact.
4. **Milestone 1.9 UI and E2E.** Add owner-only assignment/revocation, clear start/end/timezone display, effective-role visibility, refresh after expiry/revocation and business switching tests. Preserve current role/write restrictions until enforcement is complete.
5. **Ongoing maintenance.** Add secret scanning, reviewed dependency updates, action SHA pinning, coverage for every sensitive endpoint and documented required checks. Configure GitHub branch protection to prevent direct writes to main and require review plus passing checks. Add staging/release gates only after an isolated validation environment exists.

For each milestone, deliver complete changed files, a focused change summary and test results. Keep database changes, backend enforcement and UI aligned before enabling new capabilities.

## Decisions and approvals

No approval is needed to continue offline tests and reversible feature-branch development already authorized by the request. Before Milestone 1.9 behavior is implemented, settle the intended scope of temporary roles and whether business owners should edit global profiles; these are product/security decisions, not deployment approvals. Authenticated access is now verified, and the source commit is recorded above. Do not share credential values in chat.

Production data access/mutation, destructive database changes, production deployments and merges into main remain subject to the user's explicit approval. No such approval is requested for this audit package because none of those actions is proposed.
