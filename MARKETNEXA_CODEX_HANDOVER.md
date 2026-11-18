# MarketNexa Codex Handover — Core Security Correction

**Updated:** 19 November 2026 (Australia/Perth)
**Workstream:** Codex 1 — Core Platform, Administration, Security and Integration
**Branch:** `codex/c1-security-fail-closed`
**Base:** draft PR #40 exact source head `ba978b8486d4979a4a5e5c064649b9a7fd150f75`
**Status:** Published as draft [PR #84](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/84). Implementation commit `2d3d0b9a4df05a8107b54bb5dadeeb3c916b3a55`; exact-head Codex 6 review requested after this handover-only update. No merge or deployment.

## Executive summary

Implemented the bounded Owner-approved corrections for inactive-business metadata visibility and temporary-access feature-flag parity. Inactive businesses no longer expose a member's own business, membership or permission metadata through the affected direct RLS paths. FastAPI and database RLS now use one default-off, database-owned temporary-access flag. Missing or invalid API flag responses fail closed.

The implementation preserves active-business role and permission behavior, existing temporary-grant lifecycle records, and separate market-event grants. It adds a forward-only migration; no historical migration or real business data was changed.

## Authority and decisions

- Owner approval: [Issue #34 comment #6980222367](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-6980222367).
- Codex 6 checkpoint: [Issue #34 comment #6979942595](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-6979942595).
- Scope is limited to the two confirmed security defects. Country-aware onboarding, unrelated contracts, hosted access, migration to shared environments, feature activation, integration, merge and deployment remain out of scope.

## Findings and implementation

### Inactive-business metadata

`aamaz_is_business_member()` previously checked only for an active membership. The business row policy used this helper, while the self-membership and self-permission policies had separate predicates that did not require an active business.

The new migration makes the helper require both active membership and active business, and makes self-membership/self-permission RLS use the active-business check. The existing business SELECT policy therefore hides inactive businesses through its helper. Active business visibility remains covered by synthetic regression tests.

### Temporary-access flag parity

FastAPI previously relied on `TEMPORARY_ACCESS_ENABLED=false`, while the SQL module-view helper still honored an active temporary grant. That allowed direct database RLS access despite the API treating the feature as disabled.

The migration creates a default-off platform flag and a no-argument boolean RPC. FastAPI reads it with the authenticated caller's JWT, the same identity used for RLS. Only the boolean is returned; direct table access and caller updates are denied. API errors, missing tokens, malformed payloads and non-`true` responses fail closed. The old environment variable was removed as an authorization source.

When disabled, RLS blocks temporary-grant module access and grant metadata reads. A database trigger rejects new grant inserts and edits while disabled, but permits only an unchanged-row revocation update so disabling the feature does not prevent a safe revocation correction. Permanent role defaults, explicit-denial precedence and the separate market-event grant path remain unchanged.

## Files changed

- `supabase/migrations/202611180001_core_security_fail_closed.sql` — forward-only security correction.
- `backend/auth.py` — removes the independent temporary-access environment flag.
- `backend/users.py` — authenticated shared-flag lookup, fail-closed permission resolution.
- `backend/temporary_access.py` — gates temporary-access routes using the shared database state.
- `backend/.env.example` — documents the database-owned flag.
- `tests/database/temporary-access.test.mjs` — synthetic RLS, flag, inactive-business and disabled-write regressions.
- `tests/test_temporary_access.py` — API RPC, fail-closed, route and permissions regressions, including the API route calling the RPC and denying when it returns false.
- `tests/test_market_events.py` and `tests/conftest.py` — keep unrelated tests offline and explicitly default temporary access off.
- `docs/TEMPORARY_ACCESS_REVIEW.md` — findings, compatibility and test evidence.
- `MARKETNEXA_CODEX_HANDOVER.md` — this consolidated task handover.

No frontend files, unrelated module contracts, credentials, environment files, business data or prior migrations were changed.

## Migration and contract compatibility

- New migration: `202611180001_core_security_fail_closed.sql`.
- Migrations 001–048 remain unchanged. The local PGlite suite applies those sources in order, then this migration.
- Migration 049 still has no replayable source in this branch. Do not infer or reconstruct it. Full ordered migration compatibility through 049 remains unverified; resolve provenance before a future release or hosted application.
- This draft is based on PR #40 because it contains the reviewed source migrations through 048. PR #40 is still unmerged, and this work does not mark its migration package integrated.
- `GET /api/business/{business_id}/permissions/me` retains the `temporary_access_enabled` field and existing permission/grant response shape. It now reflects the shared database flag. Temporary-access routes retain their paths and fail closed while the flag is off.
- Existing grant rows are not rewritten. While disabled they cannot authorize module or grant-metadata reads. An unexpired grant can become effective again if the platform flag is later enabled; activation requires a separate controlled approval and is not implemented here.
- There is no feature-flag update API. The flag remains false by default and is controlled outside tenant-facing application permissions.

## Tests and validation

- `node temporary-access.test.mjs` from `tests/database`: **211 synthetic PGlite assertions passed**; includes migration replay, inactive-business metadata denial, active-business preservation, default-off RLS parity, disabled grant-mutation rejection, exact revoke-only correction and existing permission checks.
- `npm test` from `tests/database`: **passed** across all 21 database regression scripts, applying migrations 001–048 and the new candidate migration.
- `py -3.14 -m pytest -q`: **299 passed**.
- `py -3.14 -m pytest -q tests/test_temporary_access.py`: **63 passed**.
- `py -3.14 -m pytest -q tests/test_temporary_access.py tests/test_security.py`: **105 passed**.
- `git diff --check`: passed; rerun against the final staged diff.

PGlite is sequential PostgreSQL-WASM coverage. These results do not establish independent-session PostgreSQL concurrency or real Supabase Auth/PostgREST integration. No frontend test was run because frontend code was unchanged. No hosted Supabase, production database, real tenant data or Google Sheet was accessed, and no migration was applied outside the in-memory synthetic suite.

## Publication and QA

The implementation is published in private draft PR #84 on `codex/c1-security-fail-closed`, based on PR #40's reviewed source head `ba978b8486d4979a4a5e5c064649b9a7fd150f75`. Implementation commit: `2d3d0b9a4df05a8107b54bb5dadeeb3c916b3a55`. A documentation-only follow-up records this publication; the exact resulting PR head is recorded in the PR #84 QA request and Issue #34 progress update. Codex 6 must independently review that exact head; developer tests and CI do not count as independent QA. Keep the PR draft and do not merge, deploy or enable the feature.

## Risks and next action

1. Migration 049 source is missing; compatibility beyond the tested known chain through 048 is not claimed.
2. PGlite is not hosted/PostgreSQL concurrency evidence. Real PostgreSQL and hosted Auth/PostgREST acceptance remain outstanding.
3. The feature remains disabled. Do not turn on the flag until the exact-head independent QA and a separate activation review pass.
4. The bounded implementation is published in draft PR #84. Record its resulting exact PR head on Issue #34 and request Codex 6 security/regression QA; stop at the independent review gate.
