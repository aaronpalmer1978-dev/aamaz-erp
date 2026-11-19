# MarketNexa Codex Handover — Core Security Correction

**Updated:** 19 November 2026 (Australia/Perth)
**Workstream:** Codex 1 — Core Platform, Administration, Security and Integration
**Branch:** `codex/c1-security-fail-closed`
**Base:** draft PR #40 exact source head `ba978b8486d4979a4a5e5c064649b9a7fd150f75`
**Status:** Published as draft [PR #84](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/84). Original implementation commit `2d3d0b9a4df05a8107b54bb5dadeeb3c916b3a55`; the Owner-directed QA correction is commit `618499b1a6c082724fc95ae6164941a176082d1e`. The current exact PR head and Codex 6 retest request are recorded in the latest PR comment and Issue #34. No merge or deployment.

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

When disabled, RLS blocks temporary-grant module access and grant metadata reads. A database trigger rejects new grant inserts and edits while disabled, but permits only an unchanged-row revocation update so disabling the feature does not prevent a safe revocation correction. The API now applies the disabled-state dependency to create and list routes only: an authenticated Owner may still request revoke, and the service-role RPC/database trigger remains the enforcement boundary for the audited revoke-only exception. Permanent role defaults, explicit-denial precedence and the separate market-event grant path remain unchanged.

## Files changed

- `supabase/migrations/202611180001_core_security_fail_closed.sql` — forward-only security correction.
- `backend/auth.py` — removes the independent temporary-access environment flag.
- `backend/users.py` — authenticated shared-flag lookup, fail-closed permission resolution.
- `backend/temporary_access.py` — gates grant creation and listing using the shared database state while leaving the Owner-only revoke endpoint available for the database-enforced correction exception.
- `backend/.env.example` — documents the database-owned flag.
- `tests/database/temporary-access.test.mjs` — synthetic RLS, flag, inactive-business and disabled-write regressions.
- `tests/test_temporary_access.py` — API RPC, fail-closed, route and permissions regressions, including Owner revoke while disabled and denial for non-Owner/cross-business callers.
- `tests/test_market_events.py` and `tests/conftest.py` — keep unrelated tests offline and explicitly default temporary access off.
- `docs/TEMPORARY_ACCESS_REVIEW.md` — findings, compatibility and test evidence.
- `MARKETNEXA_CODEX_HANDOVER.md` — this consolidated task handover.

No frontend files, unrelated module contracts, credentials, environment files, business data or prior migrations were changed.

## Migration and contract compatibility

- New migration: `202611180001_core_security_fail_closed.sql`.
- Migrations 001–048 remain unchanged. The local PGlite suite applies those sources in order, then this migration.
- Migration 049 still has no replayable source in this branch. Do not infer or reconstruct it. Full ordered migration compatibility through 049 remains unverified; resolve provenance before a future release or hosted application.
- This draft is based on PR #40 because it contains the reviewed source migrations through 048. PR #40 is still unmerged, and this work does not mark its migration package integrated.
- `GET /api/business/{business_id}/permissions/me` retains the `temporary_access_enabled` field and existing permission/grant response shape. It now reflects the shared database flag. Temporary grant creation and grant listing fail closed while the flag is off; Owner-only revoke remains available as a risk-reducing correction and is restricted by the existing service-role RPC and database trigger to an audited unchanged-row revocation.
- Existing grant rows are not rewritten. While disabled they cannot authorize module or grant-metadata reads. An unexpired grant can become effective again if the platform flag is later enabled; activation requires a separate controlled approval and is not implemented here.
- There is no feature-flag update API. The flag remains false by default and is controlled outside tenant-facing application permissions.

## Tests and validation

- `node temporary-access.test.mjs` from `tests/database`: **211 synthetic PGlite assertions passed**; includes migration replay, inactive-business metadata denial, active-business preservation, default-off RLS parity, disabled grant-mutation rejection, exact revoke-only correction and existing permission checks.
- `npm test` from `tests/database`: **passed** across all 21 database regression scripts, applying migrations 001–048 and the new candidate migration.
- `py -3.14 -m pytest -q`: **299 passed**, including the disabled-state Owner revoke route regression.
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
4. The bounded implementation and Owner-directed correction are published in draft PR #84. The latest PR comment and Issue #34 record the exact current head and Codex 6 security/regression retest request; stop at the independent review gate.

## Codex 6 Medium correction — 19 November 2026

Issue #34 comment #6996365037 confirmed that the API returned HTTP 503 for Owner revocation while the temporary-access flag was off, even though the database's audited revoke-only exception was available. The correction is limited to `backend/temporary_access.py` and `tests/test_temporary_access.py` in commit `618499b`: the disabled-state dependency now guards grant creation and grant listing, while the existing Owner-only revoke endpoint continues to use the service-role RPC and database trigger. The migration and database enforcement are unchanged; the database still permits only a reasoned, unchanged-row audited revocation when disabled. Regression coverage verifies disabled grant/list denial, Owner revoke routing, non-Owner and cross-business denial, and that denied callers do not reach the RPC.

Validation after the correction: `py -3.14 -m pytest -q tests/test_temporary_access.py` — **63 passed**; full `py -3.14 -m pytest -q` — **299 passed**; `npm test` in `tests/database` — **21 scripts passed**, including **211 synthetic PGlite assertions** in the temporary-access suite; `git diff --check` passed. PGlite is sequential and is not independent PostgreSQL concurrency or hosted Supabase evidence. The feature remains disabled. Codex 6 exact-head retest is requested in the latest PR comment; do not claim QA acceptance.
