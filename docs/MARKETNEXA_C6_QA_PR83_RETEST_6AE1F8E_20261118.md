# Codex 6 QA Retest — PR #83 SEC-ARCH-01 report correction

**Reviewed source:** PR #83 exact head 6ae1f8ee541109d5ad4aba55d36ed0ac4d826951, parent 3c5c9643a6be95c36a8579c613cb6b6d736dd6c8.

**Coordination snapshot:** Task Board PR #67 exact head f4bafa315a5aae16987dd633e6d48d6ffa2873f2; AGENTS.md and Workstream Coordination at PR #35 head 22f2350b9904fc10acdc735df67b3f8927f1af6a. PR #83 advanced after the board snapshot, so this retest is scoped to its newly published exact head.

**Disposition: QA PASSED — corrected architecture report at exact head 6ae1f8e.** The prior report-accuracy correction is addressed. The underlying High API/RLS permission mismatch and inactive-business metadata exposure remain reproducible technical blockers and are now accurately disclosed; this documentation PASS does not close or accept those risks.

## Retest findings

- **Prior Medium report-accuracy finding — resolved:** the report now identifies migration 011 as replacing the old migration 002 settings policies and cites migration 027's current helper definition. It no longer describes the superseded policy as current.
- **Prior High security finding — remains open as a C1 implementation blocker:** the report now records that active temporary grants can enable direct settings RLS while FastAPI's temporary-access feature flag defaults off. Independent synthetic PGlite verification reproduced the direct read. The report correctly says the architecture review did not modify the enforcement contract or migrations.
- **Inactive-business metadata gap — remains open and accurately reported:** the report identifies the direct RLS reads of an inactive business, the caller's own active membership row, and its permission row. Independent synthetic PGlite verification reproduced all three. Hosted Supabase/PostgREST behavior remains unverified.
- Migration 049 is still described as a source-provenance gap; no unsupported implementation or compliance claim was added.
- The PR changes only the security architecture review document. No application code, migration, policy or test file changed.

## Independent verification

Environment: isolated Windows worktree at exact source head above; local PGlite PostgreSQL WASM and synthetic identities/data only.

- npm ci (tests/database): passed; one package installed, zero audit findings.
- npm test (tests/database): all 12 configured synthetic migration/regression scripts exited successfully.
- py -3.14 -m pytest -q tests/test_temporary_access.py tests/test_security.py: passed, 99 tests.
- Temporary exact-source PGlite probe: passed; inactive business, own membership and permission reads each returned one row; active temporary grant made the direct settings helper/read available. The temporary probe file was removed.
- git diff --check 3c5c9643a6be95c36a8579c613cb6b6d736dd6c8..6ae1f8ee541109d5ad4aba55d36ed0ac4d826951: passed.

No hosted Auth/PostgREST, real PostgreSQL concurrency, live tenant data, production database, legal review or deployed configuration was tested. The unresolved security findings continue to block any dependent claim of API/RLS parity or tenant-isolation acceptance.

## Claim/publication limit

The authenticated GitHub issue/PR comment interface and gh CLI were unavailable. The new exact PR #83 head was directly fetched and tested, but I could not verify or post a live claim/result comment. This versioned retest record is a handover for an authenticated coordinator and does not update authoritative issue/PR status.
