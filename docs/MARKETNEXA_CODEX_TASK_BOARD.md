# MarketNexa Codex Task Board

**Last verified:** 17 November 2026 (Australia/Perth); PR #33 scoped QA-01/02 and PR #42 QA-10 refreshed.
**Repository:** [aaronpalmer1978-dev/aamaz-erp](https://github.com/aaronpalmer1978-dev/aamaz-erp) — verified private
**Board source:** [`codex/marketnexa-coordination-baseline`](https://github.com/aaronpalmer1978-dev/aamaz-erp/tree/codex/marketnexa-coordination-baseline), draft PR [#35](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/35)
**Use:** Coordination snapshot for the separate authoritative GitHub issues and PRs. This board does not authorize work, change business rules, or make unpublished local changes available to other sessions.

## Workstream ownership

| Workstream | Ownership | Coordination boundary |
|---|---|---|
| Codex 1 | Core Platform, Architecture, Administration, Security, shared contracts and integration | Owns shared contracts and integration review; does not take ownership of module implementation. |
| Codex 2 | Products, Services, Customers and Suppliers | Owns master data; coordinate before changing inventory identity, UOM, consumable, POS or accounting contracts. |
| Codex 3 | Help & Support / Support & Operations | Remains focused on support, diagnostics, monitoring and recovery; exclude Inventory-owned files. |
| Codex 4 | Market POS, checkout, tenders, receipts and reconciliation | May proceed with source review and non-posting work; stock and financial posting remain gated by approved contracts. |
| Codex 5 | Inventory & Stock Control | Designated Inventory owner; current work is readiness/source review only until a separate implementation authorization is recorded. |
| Codex 6 | Independent QA, testing, security and release readiness | Selects eligible reviews independently, owns QA findings, and retests changed commits. Codex 1 cannot mark work QA-passed or suppress a finding. |

## Status definitions

Use the lifecycle in `docs/MARKETNEXA_WORKSTREAM_COORDINATION.md`: Ready, Claimed, In Progress, Development Complete — Awaiting QA, QA In Progress, Corrections Required, QA Passed — Awaiting Integration, Integration Review, Integrated — Pending Acceptance, Accepted, or Blocked. A status applies only to the exact linked issue/PR and source commit. “Accepted” must name its scope (local, connected, hosted or production). Unmerged work is never Integrated; local test success alone is never Accepted.

Each queue row identifies its owner, scope/acceptance, source baseline and dependencies, and authoritative issue/PR. The linked record is authoritative for the active worktree/branch, full current SHA, authorization boundary, test plan/results and latest progress. If any of these are absent or stale, mark the task Blocked or unready until the responsible stream updates its record; do not infer a claim or approval from this snapshot.

## Queue A — Development (Codex 1–5)

Snapshot reflects published GitHub records and the separately inspected local C1 worktree. “No claim recorded” means no active claim was visible in the linked GitHub record at this snapshot; it does not imply that a Codex session is running.

| Task ID | Owner | Priority / status | Scope and acceptance | Baseline / dependencies | Authoritative record |
|---|---|---|---|---|---|
| C1-COORD-01 | Codex 1 | High — **QA-07 correction published; exact-head retest pending** | Keep the board/handover/register synchronized and coordinate the two QA-09 Low findings with the PR #39 owner. | QA-07 passed exact PR #35 head b5e864e00e5975abcd4e116d06ffed0f6cd522ec. Codex 6 later found a Medium C2 coordination mismatch at 830c176; this follow-up corrects the outdated PR #33 action and records C2-MASTER-02/QA-10. Request Codex 6 retest after publication. Owner approval for PR #39 remains at comment #6940803040 on baseline f4f9e78337343c4b6839e35a039a34835512cdd9; two non-blocking documentation findings remain with that PR owner. | [PR #35](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/35), [PR #39](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/39) |
| C1-MIG-01 | Codex 1 | High — **QA-08 PASS for source package; PostgreSQL concurrency/integration evidence pending** | Preserve and coordinate the ordered source chain through 048; keep migration 049 excluded unless replayable source is found. | PR #40 exact reviewed head ba978b8486d4979a4a5e5c064649b9a7fd150f75 over PR #32 d63fff023518d22fc915bd96974d6c54f7ae76e8. Codex 6 independently passed 706 synthetic PGlite assertions across 21 scripts and 34 focused 037 assertions. Real PostgreSQL multi-session concurrency and combined application/schema source remain open. Source worktree remains preserved; latest read-only status was 31 modified tracked and 65 untracked paths. | [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34), [PR #32](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/32), [PR #40](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/40) |
| C1-CONTRACT-01 | Codex 1 | High — Ready; no active claim visible | Coordinate reviewed Inventory API/location posting, UOM, service-consumable, POS tender/payment and operational-to-accounting event contracts with affected owners. Keep unresolved tax, valuation and accounting policies in the decision register. | Issue #34; review by C1 and affected domain owners. | [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34) |
| C2-MASTER-01 | Codex 2 (implementation); Codex 1 (shared schema coordination) | High — **QA Passed — scoped QA-01/02; integration review pending** | The earlier undeclared product-projection dependency and deterministic pagination findings are corrected for this package. Continue authorized independent master-data work; combined integration remains separate and pending review of PR #38 and the complete migration baseline. | PR #33 exact head `fee5811446b4d89b4b1a8b205eb02c10399d0233`, base `19c8c3fa3b7591e613fe9e49e06feb8df8be4a4b`; QA-01/02 scoped PASS. | [PR #33](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/33), [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34) |
| C2-MASTER-02 | Codex 2 (test package); Codex 6 (independent QA) | High — **QA Passed — scoped QA-10; integration review pending** | Customer/supplier database regression coverage only: tenant isolation, owner authorization, tenant-scoped identifiers, immutable ownership, soft archive/history, audit privacy and audit-failure rollback. No application, migration or shared-contract changes. | PR #42 exact head `ee75d3f418e6e0f605cf2ecd96f0d3c6b621e89d`, based on PR #33 `fee5811446b4d89b4b1a8b205eb02c10399d0233`; Codex 6 QA-10 PASS at comment #6948396759. Local synthetic PGlite evidence only. | [PR #42](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/42), [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34) |
| C3-SUPPORT-01 | Codex 3 | High — **QA-05 PASS for CI correction; one Low PR metadata finding open** | Keep Support ownership and source boundaries; refresh the PR description to its current head/manifest and cross-reference PR #40. | QA-05 PASS at PR #37 exact head 59a279c9dd78df5648d1caec2ff98132e83621c0. Codex 6 independently ran the full Python suite (303 passed), Support tests (9 passed), browser test (1 passed), and verified 6/6 CI. Low finding: description still cites the earlier f41ce4a / 40-path snapshot and says 038–048 are unpublished; correction request is posted on PR #37. | [PR #37](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/37), [Issue #36](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/36), [PR #40](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/40) |
| C4-POS-01 | Codex 4 | High — Ready for source review/non-posting work | Inspect reusable POS functionality and document gaps; continue only non-posting UI/contracts/tests until stock, tender, refund and accounting semantics are approved. | PR #32 is the reviewed 037 baseline; PR #40 makes 033–036/038–048 inspectable as a draft package, not an accepted integration. Read Issue #34 and coordinate with C5 before relying on inventory interfaces. | [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34), [PR #32](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/32), [PR #40](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/40) |
| C5-INV-01 | Codex 5 | High — Ready for read-only readiness/source review only | Review canonical inventory identity and available stocktake source; assess Opening Stock requirements and prepare a scoped package for Owner approval. Do not begin gated Inventory implementation or posting. | PR #32 remains the scoped reviewed 037 baseline. PR #40 exposes 033–036/038–048 for read-only review and is QA-08 PASS for migration-source replay; it remains a draft, non-integrated package and does not authorize Inventory implementation. | [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34), [PR #32](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/32), [PR #40](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/40) |

### Blocked development

- **C1-MIG-01 integration:** QA-08 passes PR #40's exact migration source and synthetic replay through 048. It does not establish real PostgreSQL concurrency, combined PR #33/#38 compatibility, hosted acceptance or integration. Migration 049 remains without replayable source.
- **C2 integration:** PR #33 `fee5811` has scoped QA-01/02 passes, and the separate PR #42 test-only package `ee75d3f` has scoped QA-10 PASS. Combined integration remains pending compatible PR #38 `9af4424` review and an ordered migration source; no previous PR #33 QA finding remains assigned to Codex 2.
- **C3-SUPPORT-01 QA:** QA-05 passes the CI correction at PR #37 59a279c. One Low PR-description metadata finding remains with Codex 3; the request to update the description and seek Codex 6 verification is posted on PR #37.
- **C4/C5 posting work:** blocked on the relevant reviewed shared contracts and existing Owner authorization gates.

### Next authorized workstream tasks

These are existing authorization boundaries and safe next tasks, not new feature grants. Before claiming, each stream must refresh the linked issue/PR and check that it has no active claim.

| Workstream | Next safe task | Boundaries / dependency |
|---|---|---|
| Codex 2 | Continue separately authorized independent Products, Customers and Suppliers CRUD, validation, search and pagination work. PR #33's scoped corrections are complete (QA-01/02 PASS); C2-MASTER-02 regression tests are complete (PR #42 QA-10 PASS). | Keep PR #33 `fee5811` as the master-data baseline and PR #42 `ee75d3f` as test-only evidence. No stock posting, unit conversion, service consumption or accounting interface without contract review. Track follow-on work on [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34). |
| Codex 3 | Keep Support & Operations work moving; refresh PR #37 description to exact head 59a279c, 41-path manifest and PR #40 migration-source status, then ask Codex 6 to verify the Low metadata correction. | QA-05 remains PASS for the CI correction; the Low finding is separate. Preserve synthetic/local Support boundaries and do not self-mark QA. Coordinate through [Issue #36](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/36). |
| Codex 4 | Continue read-only POS source assessment and non-posting catalog/event UI or contract tests against the reviewed source; document reuse and gaps. | QA-08 passes PR #40 source review only; no integration approval. No checkout posting, tenders, refunds, stock deductions or accounting events until reviewed contracts are approved. Coordinate with Codex 5 through [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34). |
| Codex 5 | Continue read-only Inventory/Opening Stock readiness review against PR #32 and the QA-08-passed PR #40 source package; report exact API/contracts and real PostgreSQL evidence gaps. | QA-08 is not Inventory implementation authorization. Inventory feature work/posting remains gated by separate Owner approval; coordinate through [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34). |

### Verified claim snapshot

Claims are read from existing GitHub comments; the table does not imply a session is currently running.

| Workstream / task | Latest recorded claim or progress | Current claim state |
|---|---|---|
| Codex 1 / C1-MIG-01 | Issue #34 records source branch `codex/complete-inventory-source-handover`, HEAD `03c4fadd27ad686b7fac9cdb3674d4bb8c5d973e`; package branch `codex/migration-chain-033-048`, HEAD `ba978b8486d4979a4a5e5c064649b9a7fd150f75`, PR #40. | Package published for independent review; source worktree remains dirty and preserved. Continue migration provenance and shared-contract work without editing the source checkout. |
| Codex 1 / C1-COORD-01 | QA-07 passed PR #35 at exact head b5e864e00e5975abcd4e116d06ffed0f6cd522ec. Codex 6 later reported a Medium mismatch at exact head 830c176. This follow-up updates the stale C2 coordination and records PR #42/QA-10. | The earlier pass remains scoped to b5e; the later finding is corrected in this publication and exact-head independent retest is pending. PR #39 approval and its two Low owner corrections remain unchanged. |
| Codex 2 / C2-MASTER-01 and C2-MASTER-02 | Issue #34 records the C2-MASTER-02 claim (comment #6940879622). PR #33 head `fee5811446b4d89b4b1a8b205eb02c10399d0233` has QA-01/02 scoped PASS. The C2-MASTER-02 test-only package is PR #42 head `ee75d3f418e6e0f605cf2ecd96f0d3c6b621e89d`; QA-10 PASS is recorded at PR #42 comment #6948396759. | Both recorded packages are complete for their scopes. No later active C2 task claim is visible in the reviewed records; this does not erase the recorded C2-MASTER-02 claim or its completion. |
| Codex 3 / C3-SUPPORT-01 | PR #37 exact head 59a279c9dd78df5648d1caec2ff98132e83621c0; QA-05 PASS for CI correction. | One Low PR-description metadata finding remains; Codex 3 has been asked to refresh metadata and route the correction to Codex 6 for independent verification. |
| Codex 4 / C4-POS-01 | No current implementation claim was visible in Issue #34/PR #38 during this refresh. | Safe source-review/non-posting task available; checkout/tender/stock/accounting posting remains gated. |
| Codex 5 / C5-INV-01 | No implementation claim was visible; Owner authorization for Inventory implementation remains outstanding. | Read-only readiness task only; no implementation or stock-posting claim permitted. |
| Codex 6 / QA-05, QA-07, QA-08, QA-09, QA-10 | QA-05 PASS at PR #37 59a279c; QA-07 earlier PASS at PR #35 b5e864e, followed by Corrections Required — Medium at 830c176; QA-08 PASS at PR #40 ba978b; QA-09 PASS at PR #39 f4f9e; QA-10 PASS at PR #42 ee75d3f. | Scoped passes only. This follow-up corrects the QA-07 C2 mismatch; exact-head retest is requested after publication. QA-05 has one open Low metadata finding; QA-09 has two open Low documentation findings. QA-06 remains blocked. |

### Lifecycle buckets with no current item

- **QA In Progress:** Codex 6 exact-head retest of the QA-07 Medium correction is requested after this publication. Retests for QA-05/QA-09 Low metadata/documentation corrections remain due after their responsible PR owners publish exact new heads. QA-06 remains blocked until the combined-source and real PostgreSQL evidence below exists.
- **QA Passed — Awaiting Integration:** QA-01/02 on PR #33 `fee5811`, QA-03 on PR #32 `d63fff0`, and QA-10 on PR #42 `ee75d3f`, each limited to its stated scope. None is full integration or hosted acceptance.
- **Integration Review:** None. PRs #32, #33, #35, #37, #38, #39 and #40 remain drafts; QA passes are scoped, and no application package has been integrated.
- **Integrated — Pending Acceptance:** None.
- **Accepted:** No application/source package is accepted by this Task Board. The PR #39 requirements baseline is Owner-approved for policy at exact f4f9e, with two QA-09 Low documentation corrections open; it remains draft/unmerged.

### C1 migration audit and current local regression — 17 November 2026

The dirty C1 source worktree remains at codex/complete-inventory-source-handover / 03c4fadd27ad686b7fac9cdb3674d4bb8c5d973e; the latest read-only check showed 31 modified tracked paths and 65 untracked paths, all preserved. Its filenames order migrations 033–036 before 037 and 038–048 after 037. The replayable 049 SQL file remains absent.

| Layer | Exact run and result | Scope / limitation |
|---|---|---|
| Database regression | `npm test` from `tests/database` — **PASS, exit 0; 701 PASS assertions across 21 scripts.** Test scripts replay the sorted migration files through 048 in disposable PGlite. | Synthetic PostgreSQL WASM; sequential only. No 049 SQL is available. |
| Backend | `py -3.14 -m pytest -q` — **PASS, 345 passed.** | Current dirty source snapshot; 345 tests collected. The older 397-test register entry is from a different snapshot; establish a new comparable baseline when the migration package is assembled. |
| Frontend | `npm run lint` — **PASS, exit 0, 13 warnings**; `npm run test:demo` — **16/16**; `npm run test:barcode` — **7/7**; `npm run build -- --outDir $env:TEMP\marketnexa-frontend-build-c1-20261117` — **PASS, 2,206 modules.** | Build used a new absent temp path to avoid overwriting the existing `frontend/dist` output; lint warnings remain documented. |
| Existing local PostgreSQL | Read-only `psql -w` identity query confirmed `127.0.0.1:5432/marketnexa_stage2_test`, PostgreSQL 17.12. The database already contains application schema objects and was not changed. | A new clean database was not created: the local `postgres` maintenance database connection returned “no password supplied”. Prior Stage 2 Register evidence records migration validation through 048 and 43 independent-connection concurrency passes; it was not rerun in this audit. |

QA-08 independently passed the exact PR #40 source package, but does not replace real PostgreSQL concurrency or combined-integration validation.

**Migration 037 legacy-history reproduction — 17 November 2026:** In an isolated temporary PGlite copy, the test harness used migrations 001–036 plus the exact committed 037 SQL from the source branch, seeded a synthetic legacy stock movement, then ran the existing `physical-inventory-identity.test.mjs`. The first 28 checks passed; the legacy movement metadata backfill then failed with `Stock movements are immutable; record a linked correction`. The current dirty source copy includes a 10-line drop/recreate of the immutable trigger around the locked metadata-only backfill, and the full local chain test passes against that candidate. This is a real package compatibility defect, not independent PostgreSQL evidence. No migration was applied to a PostgreSQL service.

## Queue B — Independent QA (Codex 6)

Only Codex 6 records QA Passed/Failed/Blocked. A changed source commit invalidates the earlier result until applicability is assessed and the changed package is retested.

| QA ID | Package / exact version | Current status | Required independent evidence | Record |
|---|---|---|---|---|
| QA-01 | PR #33; head `fee5811446b4d89b4b1a8b205eb02c10399d0233` | **PASS — scoped to declared PR base and product projection** | Independent checks validated migration-through-032 schema compatibility and removal of the undeclared product projection. Not hosted PostgREST or combined integration. | [PR #33 QA record](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/33) |
| QA-02 | PR #33; head `fee5811446b4d89b4b1a8b205eb02c10399d0233` | **PASS — scoped deterministic pagination** | Independent Python, PGlite and frontend helper tests verify stable name+ID ordering, duplicate-name page boundaries, complete pages and synthetic tenant isolation. No browser viewport or hosted PostgREST acceptance. | [PR #33 QA record](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/33) |
| QA-03 | PR #32; head `d63fff023518d22fc915bd96974d6c54f7ae76e8` | **PASS — scoped migration 037 populated-history correction** | Independent synthetic sequential PGlite test passed 34 assertions and diff check. QA-03 does not review PR #40's added migrations 033–036/038–048, real PostgreSQL concurrency or hosted Auth/PostgREST. | [PR #32 QA record](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/32), [PR #40 package](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/40), [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34) |
| QA-04 | PR #35; head `7e3920c023e4f19923c543237aa4088f7ea0213a` | **PASS — migration 049 provenance documentation only** | Independent review confirmed no replayable 049 SQL/source was found; the local historical application is excluded from reproducible-chain claims. Provenance remains unknown. | [PR #35 QA record](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/35) |
| QA-05 | PR #37; finding at f41ce4a9fe0fb4c1484b35c0ce7bb3da16bff29f; correction reviewed at 59a279c9dd78df5648d1caec2ff98132e83621c0 | **PASS — scoped Support CI correction; one separate Low PR-description metadata finding remains** | Codex 6 verified Node 24 and locked Support dependencies, 303 Python tests, 9 Support tests, 1 browser test and 6/6 CI. The PR description still gives the obsolete 40-path/f41ce4a summary; owner correction requested. | [PR #37](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/37), [Issue #36](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/36) |
| QA-06 | PR #38; head 9af44240f5363214e6b500c80258bedb58d8b23b | **BLOCKED — combined integration/QA not established** | QA-08 passing PR #40 is source-package evidence only. Unblock with a compatible combined source through migrations 001–048 plus PR #33 master-data changes, real multi-session PostgreSQL concurrency evidence for posting/adjustments/reservations/transfers/conversions/corrections/recounts/retries/tenant-location isolation, connected API tests against that schema, full exact-SHA regression CI, contract-owner review and Codex 6 retest. Migration 049 remains excluded. No hosted acceptance implied. | [PR #38](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/38), [PR #40](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/40), [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34) |
| QA-07 | PR #35; earlier PASS at exact reviewed head b5e864e00e5975abcd4e116d06ffed0f6cd522ec; later Medium finding at 830c176 | **Corrections published; exact-head retest pending** | The 830c176 mismatch said the board lacked C2-MASTER-02/PR #42/QA-10 and implied no subsequent Codex 2 claim. This follow-up records PR #33 QA-01/02 as scoped passes, C2-MASTER-02 claim/completion and PR #42 QA-10 PASS. Codex 6 must independently retest the new exact head; no integration or hosted acceptance is implied. | [PR #35](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/35) |
| QA-08 | PR #40; exact reviewed head ba978b8486d4979a4a5e5c064649b9a7fd150f75 over PR #32 d63fff023518d22fc915bd96974d6c54f7ae76e8 | **PASS — scoped migration source review and synthetic replay through 048** | Independent PGlite run: 706 assertions / 21 scripts plus 34/34 focused migration-037 assertions; migration ordering, RLS/permissions, audit, idempotency and rollback reviewed. No real PostgreSQL concurrency or hosted validation. | [PR #40](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/40), [PR #32](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/32) |
| QA-09 | PR #39; exact reviewed head f4f9e78337343c4b6839e35a039a34835512cdd9 | **PASS — scoped Requirements Library review; two non-blocking Low findings remain** | No Critical/High/Medium issue. Low 1: SOURCE_REGISTER QA snapshot is stale. Low 2: add a stable link to canonical Support decisions in PR #37. Owner approval is at PR #39 comment #6940803040; approval remains intact while the owner corrects these metadata/link findings. CDR-20261117-001 remains Awaiting Owner. | [PR #39 QA/Owner record](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/39#issuecomment-6940803040), [PR #37 Support source](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/37) |
| QA-10 | PR #42; exact head `ee75d3f418e6e0f605cf2ecd96f0d3c6b621e89d`, based on PR #33 `fee5811446b4d89b4b1a8b205eb02c10399d0233` | **PASS — scoped test-only customer/supplier database regression** | Codex 6 independently verified the exact single-file test delta, PGlite RLS/ACL setup, tenant authorization/identity boundaries, archival, audit privacy and failure rollback; local test evidence and 6/6 CI passed. | Synthetic sequential PGlite only; no real PostgreSQL concurrency, hosted Auth/PostgREST, integration or production acceptance. [PR #42 QA record](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/42#issuecomment-6948396759) |

## Owner-approved Requirements Library and shared CDR process

The MarketNexa Requirements & Decisions Library is Owner-approved as the authoritative policy baseline at PR #39 head f4f9e78337343c4b6839e35a039a34835512cdd9. The explicit approval is [PR #39 comment #6940803040](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/39#issuecomment-6940803040). Two non-blocking QA-09 Low documentation findings are assigned to the PR #39 owner; the PR remains draft and unmerged while the findings are corrected. Do not reopen approved rules because implementation, technical or professional details remain open. CDR-20261117-001 remains Awaiting Owner.

All six workstreams may submit a genuine Owner decision request by posting a structured “CDR REQUEST” comment on [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34). Include: exact unanswered Owner question; source/evidence and current behavior; already-approved rule/provenance; affected modules; recommended default and alternatives/consequences; priority; and whether safe work can continue. Codex 1 validates it is not already decided, assigns the next CDR ID, and synchronizes the entry into the canonical [CDR register in the approved library](https://github.com/aaronpalmer1978-dev/aamaz-erp/blob/codex/marketnexa-requirements-library-20261117/docs/requirements/library/CODEX_DECISION_REQUESTS.md), linking the originating issue. The Owner alone resolves policy. Codex 1 and the Development Monitor must not turn an implementation blocker or professional approval into an Owner decision without evidence.

The Development Monitor reads the CDR register for new requests/status, Issue #34 and linked issues for evidence/blockers, this Task Board for blocked workstreams, and the linked Owner comment/PR for approvals. The Monitor is read-only and cannot approve, close, reprioritize or infer a decision. The CDR register currently marks CDR-20261117-001 Awaiting Owner.

### QA selection and retest

Codex 6 checks this queue and the linked live issue/PR before claiming work. Record a QA claim on that issue/PR with the QA ID, Codex 6, exact source SHA, disposable environment and intended checks. Publish the result directly on the same record as **QA Passed**, **QA Failed** or **QA Blocked**, with reproducible commands/results and scope limits. Failed findings stay owned by Codex 6; the responsible developer fixes in its own worktree, then updates its PR. Codex 6 independently retests the new SHA and links the correction. Codex 1 cannot change the QA result.

## Claim, progress and completion protocol

GitHub issues/PRs are the authoritative task records; this file is a board snapshot. The `coordination` label is configured and applied to the existing dependency/handover issues #34 and #36; both issue templates now add it by default. Before claiming: read the latest published board and linked issue/PR, confirm it is open and has no active claim, verify dependencies/source SHA, and confirm existing Owner authorization covers the scope. Do not take over another active task or unpublished worktree.

Use a comment on the existing task issue/PR (do not create a duplicate) in this form:

```text
TASK CLAIM — <Task ID>
Workstream: Codex N
Branch / HEAD: <branch> / <full SHA>
Scope: <authorized bounded task>
Claimed at: <UTC timestamp>
```

For each handover, add a progress/completion comment with status, changed paths/commit, test commands and exact results, limitations, blockers and next action. Keep one active development claim per task. Release/transfer a claim by commenting the reason and current source state; never overwrite/reassign a dirty worktree. Codex 6 uses the same mechanism with `QA CLAIM` and its QA ID. Use the issue/PR's existing type labels; use status labels only if they exist and match the comment/board. Do not create duplicate issues or rely on a label alone as evidence.

At the end of each assignment, read the latest published board, update the linked record, select and claim the next eligible task in that workstream while the session remains active, and continue if authorized/unblocked work is available. If none is eligible, say so and stop. GitHub polling does not run or reactivate an idle Codex session; no unattended continuous execution is claimed here.

## Coordination rehearsal and evidence limits

This initial rehearsal uses existing published records, not simulated participation by other Codex sessions:

1. **Publish location:** this board is added to the existing private coordination branch and draft PR #35; main remains untouched.
2. **Existing development tasks:** C2's PR #33 master-data package, PR #42 C2-MASTER-02 test package and shared-contract Issue #34 are linked above.
3. **Claim uniqueness:** task claim format and pre-claim check are defined above; no new claim is represented as active until a GitHub comment is actually posted.
4. **Development to QA:** PR #33 fee5811 has scoped QA-01/02 passes; PR #42 ee75d3f has scoped QA-10 PASS; PR #32 d63fff0 has scoped QA-03; PR #35 b5e864e has QA-04/QA-07 scoped passes; PR #37 59a279c has QA-05 PASS with a Low metadata finding; PR #40 ba978b8 has QA-08 scoped PASS; PR #39 f4f9e has QA-09 scoped PASS with two Low findings. QA-06 remains blocked.
5. **Independent discovery:** QA queue IDs and exact source heads are directly readable in the published board; no other Codex participation is claimed.
6. **Finding back-link:** QA-01/02 are comments on PR #33; QA-04 is a comment on PR #35; QA-05 is a comment on Issue #36.
7. **Correction and retest:** Codex 3's QA-05 correction is independently passed at PR #37 59a279c; its PR-description Low finding is assigned to Codex 3. QA-07 passed PR #35 b5e864e for that exact head; this publication changes the reviewed docs and needs Codex 6 applicability review/retest. QA-08 passed PR #40 ba978b8. QA-09 passed PR #39 f4f9e with two Low documentation findings assigned to its owner; Codex 6 retains independent verification of changed heads.
8. **Accurate status:** QA results apply only to their exact documented scope; PR #38 remains blocked for combined integration. No hosted acceptance, full integration, merge or production acceptance is claimed.
9. **Monitor visibility:** the board and issue/PR records are on GitHub and readable in this private repo by authorized collaborators. The separate Live Development Monitor conversation was not invoked, so its polling/rendering is not independently verified.

This is a single-session coordination rehearsal plus verified existing GitHub evidence. It does not prove six simultaneous Codex sessions, automated scheduling, automatic task claiming, or idle-session wake-up.

## Owner decisions and shared blockers

- Shared contract work is tracked in [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34). Do not re-ask approved D-08, D-18 or D-30 rules.
- Existing unresolved valuation/accounting, tax and refund/settlement rules remain in `docs/requirements/DECISIONS_REQUIRED.md` (including D-05, D-06 and D-07 and applicable product/variant decisions). Do not invent policy while stabilizing interfaces.
- **Migration 049 is a source-provenance blocker, not a new business decision.** The local acceptance register records an application in a local database, but no replayable migration-049 SQL is present in the reviewed/published source snapshot. Do not claim a reproducible chain through 049 until exact SQL and source history are identified.

## Safeguards

No merge to `main`, production deployment, hosted database change, live Sheet access, original AAMAZ/Smiddy's data access, destructive Git/database operation, or enabling stock/financial posting is authorized by this board. Worktree-specific uncommitted changes remain local to their original worktree. The original AAMAZ database and `marketnexa_stage2_test` remain out of scope.

## Latest migration 037 correction — 17 November 2026

This status supersedes the earlier migration-037 blocker text in this board. Owner approval was received to correct the already-unmerged PR #32 migration in a new commit, without changing Git history. Commit `d63fff023518d22fc915bd96974d6c54f7ae76e8` publishes the two-file trigger-aware metadata-backfill correction. Focused PGlite validation passed 34 assertions; the current 001–048 synthetic database regression passed 706 assertions across 21 scripts. Codex 6 QA-03 is a scoped PASS for the exact 037 correction only. PR #32 stays draft/unmerged. PR #40 now publishes migrations 033–036 and 038–048 in an exact-path package and its test run passed 706 assertions across 21 scripts; independent review and real-PostgreSQL concurrency remain outstanding. No production, hosted or shared database was accessed. Migration 049 provenance remains unverified.
