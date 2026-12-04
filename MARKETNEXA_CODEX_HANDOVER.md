# MarketNexa Codex Handover

**Updated:** 26 November 2026 (P1–P5 approval and live task pipeline reconciliation)
**Purpose:** Single shareable handover for the six-workstream coordination and current source-integration assignment.

## Current Development Productivity Reset — 26 November 2026

### PR #103 QA and gate refresh — 4 December 2026

PR #103 remains a draft at exact head `bae62bd136c44edc50eed0061de8f2054e88df2d`. Codex 6 recorded **PASS — scoped** for the migration-051 stale-post/return-for-recount correction at [PR #103 comment #7399430110](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/103#issuecomment-7399430110). The earlier malformed RPC-response Low and the subsequent stale-return Medium are retained in history; their respective corrections have scoped PASS evidence. The Task Board's 4 December checkpoint and the linked [Module 3 proposal](docs/development-management/MOD3_PRODUCTION_AUTOMATION_PACKAGE_PROPOSAL.md) now reflect this current status.

This C6 result is sequential synthetic PGlite/PostgreSQL-WASM evidence, not native PostgreSQL replay or independent-session concurrency. C8's prior native PostgreSQL replay through migration 050 applies only to its older exact head/manifest; it did not apply migration 051. Native PostgreSQL replay/concurrency at the current head and connected API/Auth/PostgREST/RLS and acceptance remain open. Migration 049 remains excluded. No hosted/live data, merge or deployment was involved.

### Phase 1 primary programme and Module 3 planning update

Owner primary programme direction is Shared Core + Mods 1–3, then controlled AAMAZ pilot (#7184895950). PR #105 `bccdf46dd3b5db5b78a9b46fe2e4939816eb224f` contains the Phase 1 P01–P08 Module 3 function plan; PR #107 `7877f49aae1c713103a5ca460b897520a6aa0401` is the current Task Board overlay and explicitly creates no new Ready row or claim. C7 consolidated those existing functions in [`MOD3_PRODUCTION_AUTOMATION_PACKAGE_PROPOSAL.md`](docs/development-management/MOD3_PRODUCTION_AUTOMATION_PACKAGE_PROPOSAL.md) for Development Management review. It proposes equipment/safety eligibility and non-posting plan snapshots first, then queue/release/scheduling, then actuals and failure/rework/quality. No implementer, claim or code authority was assigned.

Owner decisions D-34 (#7185038203) and D-24/D-26/D-35 (#7185064361) are reflected as settled; D-16 is already resolved. D-36/D-37/D-39/D-40 remain the existing grouped Owner Decisions Review items; D-38/D-05 retain professional/accounting gates. No duplicate requests were created. **Historical 26 November status:** C1 PR #103 `18445a4` had C6 Corrections Required — Low; this is superseded by the 4 December exact-head refresh above. C2 PR #102 `550276e` awaited C6 retest after its Low correction; C5 PR #106 `71b3c27` awaited exact-head C6 retest; C4 PR #93 `2289b2c` remained scoped PASS with no next authorized Ready item. Existing claims remain with their owners. Current #103 details and gates are in the top Task Board refresh section.

### Core Permissions Enhancement — approval and design package update

Owner approved PERM-01–05 in [Issue #34 comment #7183210356](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7183210356). C7 reconciled those policies into [`docs/development-management/CORE_PERMISSIONS_ENHANCEMENT_DESIGN.md`](docs/development-management/CORE_PERMISSIONS_ENHANCEMENT_DESIGN.md), including a concrete but still proposed action-level default matrix; explicit-deny precedence; Owner-only permission administration; eligible operational temporary grants with reason, start, Owner-selected expiry and no universal cap; impact preview and extra confirmation; UTC storage/tenant-local display; revoke/expiry; immutable audit; restore-default behavior; ownership, prerequisites, acceptance criteria and C6 security plan. Module 8 remains unassigned. Approved policies are not reopened. Exact recommended defaults, any protected-action delegation/second-approval thresholds, and audit legal-retention details are grouped into one Owner review packet; they do not permit implementation.

C1's technical-contract input is requested at [#7183246393](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7183246393); C6 independent security design review at [#7183246976](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7183246976). The implementation package remains pending those design reviews and the grouped Owner review. No runtime implementation is authorized; C1's active Package A claim and all Package A/B claims remain untouched.

Owner Option A [#7182999526](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7182999526) resolves the stocktake-session creation question on the existing CDR request; C1 should assign its formal ID and record the approval without duplication. C6's early scoped PASS [#7182994970](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7182994970) applies to PR #97 `13f7ef42071bf478106a77586fb6e54abffff4b9` plus isolated unmerged PR #84 overlay `f212d7320c3490d0e4dec9fc1599f66e49a03081`. This resolves the policy-pending part of C6 clarification #7183008828; it does not clear connected Package A acceptance or QA-06. Real PostgreSQL concurrency, connected FastAPI/Auth/PostgREST/RLS checks, distinct-identity tenant/location verification, persistent stock-effect rollback/idempotency and combined exact-head review remain open. Migration 049 remains excluded.

Temporary access remains disabled pending technical/security gates. This is a documentation-only PR #67 update; no application tests were run. `git diff --check` and documentation/reference consistency review are the validation scope.

Owner-approved bounded local synthetic development packages P1–P5 are recorded at Development Knowledge commit `1d31e3289955a85fc2039b99b36945fd3282b1ec` and Task Board commit `5321c345224cde3628f4b3146c7dd3ebbdc358d3`. PR #67's last published head at the start of this refresh was `9335d94487d74066707e451e559a6f1460304cc7`; this worktree fast-forwarded to the exact Task Board approval child before documenting the current queue. The supplied Development Knowledge approval is also an exact direct-child commit but is not yet in the permanent branch tip `e3a8d015cd9c4b0772bbb5c3dcdad7d031a76ffb`. The approval is incorporated here by exact provenance; this handover does not claim the DPK branch has synchronized. The DPK Work-shell readiness checkpoint remains blocked, so only existing Windows Codex session execution is assumed.

The current live pipeline and exact-head state are in the [Task Board 26 November checkpoint](docs/MARKETNEXA_CODEX_TASK_BOARD.md), reconciled through Issue #34 comment #7177892803 and PR refs #67/#83/#91–#95. C1's existing C1-MIG-01 claim remains active; PR #91 `587a656599de162c69051499573bad0483fbbf2a` has C6 **Corrections Required — Medium** for an audited profile-write bypass, and 049 is not byte-verified or eligible for integration. PR #83 is `69a72ee6823af733393963079eac9ca42a602d9d`; C6 resolved the earlier Medium sync finding but left a Low ambiguous dated handover sentence for C1. C2 PR #92 `f5596eead03df9aef3ced0eeb35cf677698febd7` and #94 `be57b2a88ee0f1a7da07155ff5880acb3c15da4e` have scoped C6 PASS at comments #7177750792 and #7177858390; those recovery slices are complete, while future tenant-scoped work remains gated on broad C1/C6 tenant-isolation evidence. C4 P4 PR #93 `2289b2cb10a2bbce296ee913a9e1183737b7a9dc` awaits C6 review. C5 P5 PR #95 `f979e39313bfee569d77e86b7edf27d33d847d2f` is published and has a C6 exact-head review claim at #7177877611; the result is pending. No new P3 claim is recorded in the current Issue #34 activity.

No new unclaimed Ready task was verified across C1–C5 at this checkpoint. C2's #92/#94 slices are done; no further bounded tenant-safe slice is verified until the relevant tenant-isolation defect is corrected and C6 verifies the exact head. C3 waits for #46 to synchronize to #44 and for tenant-isolation evidence; P1's combined-source package waits for C1-MIG-01 to finish or record a blocker; C4/#93 and C5/#95 await C6 review; Stage 2 and Stage 3 follow-ons retain their documented gates. Unresolved tenant-isolation findings remain technical/security blockers: PR #84 only passes its temporary-access correction scope. Do not base new tenant/audience-sensitive work on unverified RLS behavior. Existing PRs stay draft; no merge, deploy, hosted/live access, production posting or new business-policy decision is authorized by this planning update. C6 retains exclusive independent QA authority.

**C7 validation:** documentation/reference reconciliation and `git diff --check`; no application tests apply. The changed PR #67 head requires fresh exact-head C6 documentation QA.

## Prior Codex 7 planning snapshot — 18 November 2026

**Task:** `C7-BOARD-RECON-18NOV` / `SEC-DESIGN-01`; existing claim recorded on [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34). Worktree branch: `codex/marketnexa-development-planning-20261117`. The preceding PR #67 publication was `0b47dc8f0695eb4dc3b51205d2eb979c297198a6`; its task-board baseline had been reviewed at `f4bafa315a5aae16987dd633e6d48d6ffa2873f2`. This follow-up incorporates Codex 6 checkpoint comment [#6979942595](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-6979942595), Owner authorization [#6980222367](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-6980222367), and C2 correction publication [#6980464896](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-6980464896). The resulting publication SHA and exact-head review request are recorded on Issue #34 and PR #67.

PR #48 `74b700e4c85a8c8af62a94840cab957dfdb1f528` has scoped C6 PASS, clearing the technical prerequisite for PR #59. Owner approval lifts prior Owner-stopped states only for C1's two bounded synthetic security fixes, C2's PR #47/#51 Low corrections, and C5's three PR #59 Low corrections. C2 has published those exact fixes at #47 `1951ce1351e1158ce31d32f2e1db1e2522cb7ca6` and #51 `47f4b1f4fbd68c5f58553416cb5e53a56a8316b5` (stacked on the updated #47); C6 exact-head retests are pending, so the prior Low findings remain open. C2 may not start Services runtime or change zero-price policy; C5's PR #72 remains blocked until corrected #59 passes C6. PR #55 also has scoped PASS, which does not extend to #51. C1's source map PR #82 has a separate Low stale-reference correction; PR #83 has a Low handover traceability correction alongside the two security findings. The findings were reproduced only in local/synthetic API and PGlite tests; they do not establish hosted exposure. C1's bounded local/synthetic remediation requires fail-closed behavior, forward-only changes, exact pre/post evidence and C6 verification; tenant/permission-dependent work remains blocked until then. The shared frontend audit and combined integration/hosted gates remain separate. The existing [security/privacy assessment](docs/MARKETNEXA_SECURITY_PRIVACY_ASSESSMENT.md) remains design-only and marks no system-wide control verified; no legal/compliance claim is made.

Open technical work is C1's authorized bounded local/synthetic security correction, C2's exact-head C6 retests for #47/#51 corrections now published, C5's authorized #59 corrections, C3's #44 seeded-content readiness correction and #46 metadata confirmation, plus C1's #82/#83 documentation corrections. #72 remains blocked behind corrected/retested #59. The shared frontend audit and QA-06 integration gates remain unresolved. At the preceding PR #67 publication `0b47dc8f0695eb4dc3b51205d2eb979c297198a6`, three CI checks passed, the database PR check was still in progress, and both frontend checks failed at inherited `npm audit --audit-level=high`; the older C6-reviewed head `f4bafa315a5aae16987dd633e6d48d6ffa2873f2` had 4/6 checks pass. C2's new #47/#51 correction CI also reports database/backend passed and frontend blocked by that same inherited audit; no dependency files were changed. The security findings remain technical blockers for dependent tenant/permission work until C1's exact fix is independently verified; they are not a new Owner policy question. C3's separate read-only operations assessment remains outstanding. C2 Services runtime and zero-price policy remain gated. No further Ready, unclaimed C7 task remains after this reconciliation; SEC-DESIGN-02 awaits C3's assessment and C6's design-evidence review; SEC-APPROVAL-01 is Proposed pending the design and jurisdiction-specific professional gates.

**Validation:** documentation consistency/reference review and `git diff --check`; no application tests were applicable or run. Request Codex 6 exact-head documentation review for the resulting PR #67 update. The PR remains draft; no merge, deployment, hosted access, runtime work, risk acceptance or business-policy change is authorized.

## Executive summary

The six-workstream coordination system is published on the private repository's draft PR #35. The shared board defines ownership, a development queue for Codex 1–5, an independent QA queue for Codex 6, claim and update rules, and explicit limits on what local tests establish. This is a GitHub handoff mechanism; it does not wake stopped Codex conversations or prove that six sessions have participated.

Codex 1 completed migration-source packaging under Issue #34. PR #40 is QA-08 PASS at exact head ba978b8486d4979a4a5e5c064649b9a7fd150f75 for synthetic source replay through 048. Real PostgreSQL concurrency and combined integration remain pending; migration 049 has no replayable source. The separate source-integration checkout remains dirty and untouched (31 modified tracked paths and 65 untracked paths at the latest read-only status check).

## Published coordination state

- **Repository:** [aaronpalmer1978-dev/aamaz-erp](https://github.com/aaronpalmer1978-dev/aamaz-erp), private remote verified before publication.
- **Branch:** `codex/marketnexa-coordination-baseline`.
- **Draft PR:** [PR #35](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/35), remains draft and unmerged.
- **Task board:** [docs/MARKETNEXA_CODEX_TASK_BOARD.md](docs/MARKETNEXA_CODEX_TASK_BOARD.md).
- **Authoritative shared-contract/dependency issue:** [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34).
- **Support source handover:** [Issue #36](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/36).
- **Migration-only review PR:** [PR #32](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/32).
- **Master-data PR:** [PR #33](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/33).
- **Support & Operations PR:** [PR #37](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/37).
- **Stacked C1/C2 integration review:** [PR #38](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/38).
- **Migration source package:** [PR #40](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/40), QA-08 scoped PASS at ba978b8486d4979a4a5e5c064649b9a7fd150f75; real PostgreSQL concurrency and combined integration remain pending.
- **Recent published coordination commits:** 8746dc1f377bcaae97f0535c206e9fd6c9f58840, e98506a302ef06581a9b3914aadba5515c5bbaa8, 2e7c2ec55fc43603889df9d42d59e0b7b626175b, 7a502c8b2e8e400d2fe24c32e6a4038b0806a026 and b5e864e00e5975abcd4e116d06ffed0f6cd522ec (the exact QA-07-reviewed PR #35 coordination head). The live PR ref resolves any later head.

The board records six owners: Codex 1 Core/Administration/Security/Integration; Codex 2 Products/Services/Customers/Suppliers; Codex 3 Support & Operations; Codex 4 POS; Codex 5 Inventory; Codex 6 independent QA. Codex 6 alone records QA outcomes. No other Codex's participation or completion is inferred from a board update.

### Current PR heads and QA disposition

Live GitHub refs were refreshed for this handover. All listed PRs remain drafts; no full integration, hosted acceptance or production readiness is claimed.

| PR | Exact current head | Status |
|---|---|---|
| #32 | `d63fff023518d22fc915bd96974d6c54f7ae76e8` | QA-03 scoped PASS for migration 037 populated-history correction only. Migrations 033–036/038–048 are outside the PR. |
| #33 | `fee5811446b4d89b4b1a8b205eb02c10399d0233` | QA-01/02 scoped PASS for declared migration-through-032 base and deterministic pagination; combined integration remains pending. |
| #42 | `ee75d3f418e6e0f605cf2ecd96f0d3c6b621e89d` | C2-MASTER-02 test-only customer/supplier database regression package; QA-10 scoped PASS at comment #6948396759. PGlite/local synthetic evidence only; no real PostgreSQL concurrency or hosted acceptance. |
| #43 | `99ad2b22649af4f7fe4dc0c6966572d965cddda5` | **Scoped PASS** for accessibility: Master Data 8/8 and focus harness 7/7. |
| #47 | `1951ce1351e1158ce31d32f2e1db1e2522cb7ca6` | **Correction published; exact-head C6 retest pending** for the previous Low. Superseded GET transports now abort on query/filter/tenant change and unmount; stale-response guards remain. Focused tests 11/11, lint/build/diff pass; C6 retest requested. Database/backend CI passed; frontend failed at the inherited high-severity dependency audit. |
| #44 | Current head `0c2974867b63f3a25cbf520744e4632213e94d87`; initial scoped PASS was at `026256d56c2853140839eac7cbe5353376b8ec68` | **Corrections Required — Low** for seeded-content readiness in the full browser suite. PR #81's separate test-wait PASS does not retest #44; C3 owns the parent correction/retest. |
| #35 | Last verified pre-refresh head `9e4d674b2a77c3a54f3acd75924b4a3a6cc02e94`; this docs-only publication creates a new head, recorded on Issue #34. | QA-07 PASS remains scoped to `a86542d0adf1cb24d8dc07eff66af7f73c3fc236`; Codex 6 exact-head applicability review is requested for the resulting PR head. Draft/unmerged; no integration or hosted acceptance. |
| #37 | `59a279c9dd78df5648d1caec2ff98132e83621c0` (no newer head supplied) | QA-05 scoped PASS for Support CI correction; the Owner confirms its separate Low metadata finding is independently closed. |
| #38 | `9af44240f5363214e6b500c80258bedb58d8b23b` | Stacked C1/C2 review; QA-06 blocked pending responsible-owner/Codex 6 review and approved shared contracts. PR #40 publishes the migration source separately but does not establish #38 integration. |
| #39 | f4f9e78337343c4b6839e35a039a34835512cdd9 | QA-09 scoped PASS; Owner approval at comment #6940803040; two non-blocking Low documentation findings remain with PR owner. CDR-20261117-001 remains Awaiting Owner. |
| #40 | ba978b8486d4979a4a5e5c064649b9a7fd150f75 | QA-08 scoped PASS for migration source review and synthetic replay through 048; source package only, migration 049 excluded; real PostgreSQL concurrency and combined integration remain outstanding. |
| #48 | `74b700e4c85a8c8af62a94840cab957dfdb1f528` | **Scoped PASS** for Opening Stock UI: 16/16, barcode 7/7, build/lint/diff passed. Clears the technical prerequisite for #59; no stock posting, valuation or accounting effect. |
| #81 | `a17cb4cbbc7602b25d000befe0fa5e1d43440956` | **Scoped PASS** for the seeded-content readiness wait; it does not retroactively pass parent PR #44. |
| #49 | `98366e7cf480aef1c90de3dd22484f07e1611747` | **Scoped PASS, proposal-only**: Services contract 9/9 and Master Data 10/10; no Services runtime, API/schema or shared-contract authorization. |
| #51 | `47f4b1f4fbd68c5f58553416cb5e53a56a8316b5` (based on corrected #47 `1951ce1351e1158ce31d32f2e1db1e2522cb7ca6`) | **Correction published; exact-head C6 retest pending** for the previous Low. Loading status is now outside the `aria-busy` subtree; table and empty-state semantics remain. Focused tests 17/17, lint/build/diff pass; C6 retest requested. Database/backend CI passed; frontend failed at the shared high-severity audit. |
| #55 | `13b3b4a87bbca3a53bebe4bedb0dea01a6143700` | **Codex 6 scoped PASS** for trimmed/nonblank Customer/Supplier name validation, invalid-field feedback/focus and error clearing. Independent evidence: 17 frontend tests, 26 backend tests, build, lint and 6/6 CI. This does not pass parent #51 or establish hosted authorization/RLS. |
| #57 | `a7503c96cb768771b8a198f04c0c930e3da216d3` | **Scoped PASS** for stale-price handling. |
| #59 | `37e1bd825baf2c6f6bf8d8405eb1d48293546f44` | **Corrections Required — Low x3:** sequence/ID collision; persisted reviewed draft with incomplete counts; Staff helper/UI review mismatch. Owner comment #6980222367 authorizes only these corrections. #48 PASS clears the prerequisite; #72 remains blocked until corrected #59 passes exact-head C6 QA. |
| #64 / #65 | `014cc937ec2052e9528586ce19b1cfd4f273ac88` / `75285a4cd527efdb559cb45c5edb4db38ad70284` | **Scoped PASS** for Support list and ticket-detail refresh respectively. |
| #67 | `f4bafa315a5aae16987dd633e6d48d6ffa2873f2` | **Corrections Required — Low** for status traceability; board predates #48 PASS and #51 finding. Database/backend checks pass; frontend push/pull_request fail inherited High `npm audit --audit-level=high` (4/6). This documentation update requests exact-head C6 review. |
| #70 | `f99cce9b17d95669d919a9134bff2a4c6bcfd10d` | **Scoped PASS** for invalid amount-format handling; POS 13/13, build/lint/diff, production audit and no-write browser check passed. |
| #72 | `f113cbcfff79f15ca7e86674e852d5b15a094dfa` | **Blocked** on corrected and exact-head C6-passed PR #59. No stock/valuation posting. |
| #76 | `710e6982164e7304dcbb34ec6c07a6faba65269f` | **Scoped PASS, fixture-only**: synthetic demo checks 7/7. No costing policy change. |
| #79 / #80 | `5dfb3e8f884f752d3084cd0f0efd7f64b70d334c` / `c17490eb52ab9c79c38bcce193f0d929a3361c46` | **Scoped PASS** for assignment idempotency and tenant-audience denial; local synthetic scope only. |
| #81 | `a17cb4cbbc7602b25d000befe0fa5e1d43440956` | **Scoped PASS** for seeded-content readiness wait (browser suite 3/3 twice); does not retroactively pass #44. |
| #82 | `587e5b4` | **Corrections Required — Low:** 44-path source map matches, but its #67 reference is stale. C1 updates its branch after this board publication. |
| #83 | `40a2a40` | **Corrections Required — Low** for handover traceability; the earlier report-accuracy correction at `6ae1f8e` passed only that scope. Separate local/synthetic findings: High temporary-access RLS/API flag mismatch and Medium inactive-business metadata exposure. Owner authorizes bounded local/synthetic remediation only; dependent tenant/permission work stays blocked until C6 verifies the fixed exact head. |

QA-01/02, QA-03, QA-04, QA-05, QA-07, QA-08, QA-09 and QA-10 are scoped passes only. QA-07 PASS at PR #35 `a86542d` applies only to that exact head. PR #44 retains its Low seeded-content readiness finding; PR #81's separate readiness-wait PASS does not change it. PR #46 test-count metadata awaits independent confirmation. QA-09's two Low findings remain as previously recorded. QA-06 remains Blocked. No full integration, hosted acceptance or production readiness is claimed.

## Coordination process and rehearsal

GitHub issues remain the source of truth for task details and dependencies; draft PRs hold reviewable source and test evidence; the task board summarizes current queues. Stable task IDs identify queue entries. A workstream checks issue status, claim, baseline, dependencies and authorization before editing; records its current branch/commit and progress; then updates its issue/PR and board at completion. Claims are comments on existing issues to prevent duplicate assignment. QA records the reviewed SHA, evidence and Pass/Fail/Blocked outcome; source changes require an applicability check and retest. No work is marked integrated or accepted merely because it is published or CI passes.

**Rehearsal status:** C1 published the board to the authorized private draft PR. Existing issue #34 was used rather than duplicating it, and a C1 migration-task claim was recorded there against the exact local branch/HEAD. The claim is not a source publication. QA queue entries reference the published PRs and Codex 6 findings. Actual six-session simultaneous claiming, corrected-package retest, and the separate Live Development Monitor's rendering/access were not verified. No other Codex's work was fabricated or claimed.

## Current migration source reconciliation

The C1 source worktree is codex/complete-inventory-source-handover at 03c4fadd27ad686b7fac9cdb3674d4bb8c5d973e. Latest read-only status showed 31 modified tracked paths and 65 untracked paths; all were preserved, and this task did not alter that worktree. In particular, the candidate migration files are:

- Published in draft PR #40 (stacked on PR #32): `supabase/migrations/202611090033_product_template_sku_promotion.sql` through `202611090036_tax_registration_monitor.sql`.
- Published baseline: `supabase/migrations/202611090037_shared_physical_inventory_identity.sql` (PR #32).
- Published in draft PR #40 (stacked on PR #32): `supabase/migrations/202611100038_stock_locations_and_transfers.sql` through `202611160048_stocktake_correction_lock_order.sql`.
- Migration 049: no replayable SQL source was located. The register contains a historical local application record named `202611160049_audited_business_profile_update.sql`; that does not establish a reproducible migration source or its exact contents.

The current source audit shows filename ordering 033–036, 037, then 038–048. The path-limited files are now published in PR #40, stacked directly on PR #32. QA-08 independently passed its exact ordered synthetic source replay; this package remains unintegrated pending PostgreSQL concurrency and combined-source evidence. Migration 049 remains unavailable. PR #33 passed QA-01/02 at fee5811; its stacked combined PR #38 remains blocked.

### Original QA finding: migration 037 with legacy movement history (superseded by latest correction)

An isolated PGlite copy using the original PR #32 migration 037, migrations 001–036 and a synthetic pre-existing stock movement passed the first 28 checks, then failed the `inventory_item_id` metadata backfill because the immutable trigger rejected the update. This was the finding that led to the Owner-approved correction now published as PR #32 commit `d63fff023518d22fc915bd96974d6c54f7ae76e8`. The corrective migration and focused rollback/success tests are documented in the latest section below. No PostgreSQL production service, live business data or Sheets were used.

### Test evidence recorded for the current C1 source snapshot

| Layer | Result | Limitation |
|---|---|---|
| Database (dirty source snapshot) | `npm test` in `tests/database`: exit 0; 701 PASS assertions across 21 scripts, replaying migrations through 048 in disposable PGlite. | Sequential PostgreSQL-WASM evidence; no real-PG concurrency. No SQL 049. The published PR #40 package independently reran this suite at 706 assertions / 21 scripts. |
| Backend | `py -3.14 -m pytest -q`: 345 passed. | Current dirty source snapshot, 345 tests collected. The prior register's 397 count refers to a different snapshot. |
| Frontend lint | `npm run lint`: exit 0, 13 non-fatal React/plugin warnings. | Warnings remain; not reported as lint-clean. |
| Frontend demo | `npm run test:demo`: 16/16 passed. | Synthetic browser-demo state, not connected acceptance. |
| Barcode | `npm run test:barcode`: 7/7 passed. | Synthetic label tests. |
| Frontend build | `npm run build -- --outDir $env:TEMP\marketnexa-frontend-build-c1-20261117`: passed, 2,206 modules. | Used a new temporary output directory to avoid overwriting the existing `frontend/dist`. No browser acceptance tests in this run. |
| Existing local PostgreSQL | Read-only identity query confirmed PostgreSQL 17.12 at `127.0.0.1:5432/marketnexa_stage2_test`; it already contains application schema objects and was not modified. | No fresh database was created: connection to the local maintenance database failed for lack of an available password. Prior register evidence documents 43 independent-connection concurrency cases through 048, but that historical run was not repeated here and is not independent QA. |

No hosted Supabase/PostgREST, production database, live Sheets, original AAMAZ or Smiddy's business data was accessed. No migration was applied in this recheck. No source files in the dirty integration worktree were staged, committed, overwritten or discarded. The three register updates in the coordination worktree were reviewed and committed separately.

## Changed files in this coordination package

First coordination commit `b5e3ce5` added or updated:

- `.github/ISSUE_TEMPLATE/dependency-blocker.yml`
- `.github/ISSUE_TEMPLATE/shared-contract-change.yml`
- `AGENTS.md`
- `docs/DATABASE_ARCHITECTURE.md`
- `docs/LEGACY_MIGRATION_MATRIX.md`
- `docs/MARKETNEXA_CODEX_TASK_BOARD.md`
- `docs/MARKETNEXA_WORKSTREAM_COORDINATION.md`
- `docs/MASTER_DEVELOPMENT_ROADMAP.md`
- `docs/MODULE_FEATURE_MATRIX.md`
- `docs/TEST_AND_ACCEPTANCE_REGISTER.md`

Second commit `faa6d0a` updated only:

- `docs/MARKETNEXA_CODEX_TASK_BOARD.md`
- `docs/MASTER_DEVELOPMENT_ROADMAP.md`
- `docs/TEST_AND_ACCEPTANCE_REGISTER.md`

This handover is a separate root-level document included in its own reviewed commit; later coordination commits maintain its findings. No application code or migrations are included in the coordination publication.

## Current blockers and next work

1. **C1-MIG-01:** QA-08 passes the exact PR #40 source review and synthetic replay through 048. Real PostgreSQL concurrency and compatible combined integration remain pending. Keep C1's existing dirty source checkout intact.
2. **Migration 049:** Locate the actual source/commit or retain “provenance unverified” in all registers. Do not reconstruct SQL from a description.
3. **C2-MASTER-01 / QA-01 / QA-02:** The earlier PR #33 schema-dependency and pagination findings are resolved for their scoped package; QA-01/02 pass at PR #33 `fee5811`. **C2-MASTER-02 / QA-10:** The test-only database regression package passed independent QA at PR #42 `ee75d3f`. Codex 2 may continue separately authorized independent master-data CRUD; combined integration remains pending.
4. **Codex 3:** QA-05's PR #37 CI correction remains a scoped PASS and its separate Low metadata finding is independently closed per Owner update (no newer PR #37 SHA supplied). PR #44 / C3-SUPPORT-02 passed at `026256d` with one Low. Codex 3 published correction `0c29748`; Codex 6 exact-head retest is pending.
5. **Codex 4/5:** Use reviewed published baselines; keep checkout/stock-posting and Inventory implementation within their separate authorisation gates and shared contract dependencies.
6. **QA status:** QA-01/02/03/04/05/08/09/10 and QA-07 have scoped passes at their documented exact heads. QA-07 is PASS at PR #35 `a86542d0adf1cb24d8dc07eff66af7f73c3fc236`; this new documentation update requires an exact-head applicability review. PR #43 and PR #47 each request independent Codex 6 review at their exact heads. QA-06 remains blocked on compatible combined source, real PostgreSQL concurrency, contract-owner review and Codex 6 review. PR #39 has Owner approval at f4f9e with two non-blocking documentation findings. CDR-20261117-001 remains Awaiting Owner.

No new Owner business decision is required for safe source/contract review. Existing unresolved accounting, tax and valuation policies remain in the approved registers and gate only affected postings.

## Not executed / continuing safeguards

- No merge to `main`, deployment, hosted database/schema change, production action, original AAMAZ/Smiddy's data access, live Sheets access, destructive Git/database operation, or new POS/Inventory posting implementation.
- No claim that all six Codex sessions ran, that the Live Development Monitor read the board, that migration 049 is reproducible, or that current PGlite/backend/UI checks establish hosted or real-PostgreSQL acceptance.
- Existing source-integration worktree and all uncommitted files remain preserved. Next source handover should be a reviewed exact-path commit/PR only after migration dependency review and secret/sensitive-data scan.

## Latest migration 037 correction and validation — 17 November 2026

The Owner-approved migration-source exception was applied as a new commit, without rewriting Git history: `d63fff023518d22fc915bd96974d6c54f7ae76e8` on `codex/shared-physical-inventory-baseline`, published to the existing draft PR #32. It changes exactly two files: migration 037 and `tests/database/physical-inventory-identity.test.mjs`. The migration drops only `trg_business_stock_movements_immutable` around the metadata-only movement identity update, then recreates the same trigger/function within the existing migration transaction. A failure rolls back the schema and trigger DDL.

The focused test passed **34 assertions**. Current tests in an isolated temporary overlay applied **44 ordered migration files through 048** and `npm test` passed **706 assertions across 21 scripts**. PR branch `npm test` through migration 037 also passed. Tests cover fail-closed unit preflight, forced failure after trigger drop, schema/trigger rollback restoration, all historical movement fields and prior audit records preserved, successful backfill, immutability afterward, and a second fresh synthetic database. PGlite is sequential; these results do not establish real-PostgreSQL concurrency or hosted Auth/PostgREST behavior. Codex 6 independently recorded QA-03 as PASS for the exact 037 correction only.

This latest result supersedes the earlier handover paragraph that described the 037 migration-source exception as awaiting Owner direction. The exact-path 033–048 package is QA-08 PASS for synthetic replay, while real PostgreSQL concurrency and combined integration remain outstanding; locate or continue to mark unavailable the exact migration 049 source separately.

## Owner-approved Requirements Library and QA-06 evidence gates — 17 November 2026

The Owner approved the MarketNexa Requirements & Decisions Library as the authoritative policy baseline at PR #39 head f4f9e78337343c4b6839e35a039a34835512cdd9. The approval record is [PR #39 comment #6940803040](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/39#issuecomment-6940803040). It preserves source provenance and earlier supersession history; it does not resolve technical details, professional approvals or separate implementation gates. Two QA-09 Low findings are assigned to the PR #39 owner. The PR remains draft/unmerged. CDR-20261117-001 (emergency offline-extension duration/frequency/cumulative caps) remains Awaiting Owner.

The Low findings are: (1) SOURCE_REGISTER.md has a superseded QA snapshot that should be labelled historical or refreshed to QA-05 PASS at PR #37 59a279c, QA-07 PASS at PR #35 b5e864e and QA-08 PASS at PR #40 ba978b; and (2) CODEX_DECISION_REQUESTS.md needs a stable link to the canonical Support decisions file in PR #37. The PR #37 owner has separately been asked to refresh its stale 40-path/f41ce4a PR description and mention that PR #40 now publishes migrations 038–048. Codex 6 retains independent verification of the resulting exact heads.

All six workstreams may submit a genuine Owner decision request as a structured CDR REQUEST comment on existing Issue #34. Codex 1 checks that it is not already decided, assigns a CDR ID and links it into the library register; the Owner alone resolves policy. The Development Monitor reads the CDR register, Issue #34 and dependency links, blocked Task Board rows and linked Owner approval comments. The Monitor is read-only and cannot infer or approve decisions.

QA-06 remains BLOCKED on PR #38. Before combined-source QA, require: one reviewable combined source commit/PR with ordered migrations through 048 and compatible PR #33/#38 master-data/application changes; disposable PostgreSQL replay with synthetic populated legacy history; real multi-session PostgreSQL concurrency covering stocktake posting, adjustments, reservations, transfers, tracking conversions, linked corrections, recount/stale conflicts, idempotent retries and tenant/location isolation, with no duplicate movements, negative balances, permission bypasses or deadlocks; connected FastAPI/database tests against that schema and full exact-SHA database/backend/frontend regression checks; review by Codex 1/2/4/5 contract owners followed by Codex 6 independent exact-head QA. Do not invent or assume migration 049. PGlite or CI does not substitute for PostgreSQL concurrency, and hosted acceptance remains a separate gate.

## POS source handover and shared-contract progress - 17 November 2026

### Source versions reviewed

- PR #38 application source: exact head `9af44240f5363214e6b500c80258bedb58d8b23b`, merge parents PR #32 `d63fff023518d22fc915bd96974d6c54f7ae76e8` and PR #33 `fee5811446b4d89b4b1a8b205eb02c10399d0233`. It is a draft combined review source; QA-06 remains BLOCKED.
- PR #32: exact head `d63fff023518d22fc915bd96974d6c54f7ae76e8`; QA-03 is scoped PASS for migration 037 populated-history correction only.
- PR #33: exact head `fee5811446b4d89b4b1a8b205eb02c10399d0233`; QA-01/02 are scoped PASS for their declared master-data source/base.
- PR #40: exact head `ba978b8486d4979a4a5e5c064649b9a7fd150f75`; QA-08 is scoped PASS for ordered synthetic PGlite migration-source replay through 048. It is migration source only, not combined application integration.

### Codex 4: safe checkout-draft interface handover

The reviewed product read API is `GET /api/business/{business_id}/products`; it is authenticated, business-scoped and requires `inventory_products` view permission. The projection includes product UUID, SKU, name, base unit, track-stock flag and canonical inventory UUID; it does not contain price. The read-only price API is `GET /api/business/{business_id}/products/{product_id}/pricing/current?as_of=YYYY-MM-DD`; it may return null and is not a tax decision.

The existing order write (`POST /api/business/{business_id}/sales/orders`) creates a durable sales order via RPC, and the market event write (`POST /api/business/{business_id}/market/events/{event_id}/sales`) records a durable pending market sale. Existing connected MarketPOS invokes the latter. Neither endpoint is suitable for an unsaved cart. Codex 4's authorized slice is product browsing plus an in-memory preview only, with no browser storage or API writes; it excludes Services pending a canonical API, customer order persistence, market-sale persistence, tenders, receipts, returns, tax, inventory changes and accounting events. It must communicate “unsaved preview”. Preserve Codex 4's detached worktree and untracked plan; use a new isolated worktree from PR #38 head for implementation.

### Codex 5: bounded Opening Stock tasks

Canonical physical inventory UUIDs, product aliases and explicit base units are usable identity prerequisites. No dedicated Opening Stock route/RPC was found; stock, movements, stocktakes and general adjustments do not establish an approved initial-balance workflow. C5-INV-01 remains read-only readiness review. Separately, C5-INV-02 is Owner-authorised only for the synthetic local draft/validation/review UI and tests at PR #48 exact head `548fe8a1677c5e5ef4f36f638c9baa2295f06327`. This does not authorize posting, valuation, accounting, hosted data, shared integration, merging or deployment.

### C2 Services and Issue #34

No canonical `business_services` table or service-specific API was found in the reviewed migration/backend source. Codex 2 owns the versioned proposal; C1, C4 and C5 review tenant/security/audit, POS and consumable boundaries on Issue #34 before schema/API implementation. Shared contracts still requiring coordination include location-aware inventory posting, UOM/conversions, service consumable usage, POS tender/payment/reversal, and operational-to-accounting events. Existing approved policies are unchanged; unresolved tax, valuation and accounting decisions remain open.

### Work performed and validation boundary

C1 recorded its source/contract task claim on Issue #34 and updated the Task Board, coordination guide, acceptance register and this handover in the PR #35 documentation branch. Source inspection was read-only. No application code, database migrations, tests, services or other worktrees were changed. No test suite was run because this update changes coordination documentation only; document validation and exact publication SHA are reported in the current Owner handover.

### Current Codex 2 task claims discovered on Issue #34

Issue #34 records C2-MASTER-03 accessibility dialogs at PR #43 exact head `99ad2b22649af4f7fe4dc0c6966572d965cddda5`; its exact-head Codex 6 QA request remains pending. C2-MASTER-04's PR #47 now has the authorized transport-abort correction at `1951ce1351e1158ce31d32f2e1db1e2522cb7ca6`; C2-MASTER-05's PR #51 now has the live-region correction at `47f4b1f4fbd68c5f58553416cb5e53a56a8316b5`, based on the updated #47. Both are draft and awaiting exact-head C6 retest; the earlier Low findings remain unclosed until that review. C2 can next submit a versioned canonical Services schema/API proposal on Issue #34 for C1/C4/C5 review; proposal/review only, with implementation waiting for contract approval.


## Latest coordination snapshot — 17 November 2026

Owner update incorporated without altering prior QA history:

- **PR #35 / QA-07:** Codex 6 PASS confirmed for exact head `a86542d0adf1cb24d8dc07eff66af7f73c3fc236`. The earlier Medium finding and correction history remain recorded. This new documentation refresh changes the PR head, so request a new exact-head review; do not extend the a86542d PASS to the new SHA.
- **C2-MASTER-03 / PR #43:** exact head `99ad2b22649af4f7fe4dc0c6966572d965cddda5`; QA pending and requested in PR.
- **C2-MASTER-04 / PR #47:** correction head `1951ce1351e1158ce31d32f2e1db1e2522cb7ca6`, based on #43; regression asserts abort signal, 11/11 focused tests, lint/build/diff pass. C6 exact-head retest requested; prior Low remains open pending QA. Shared frontend audit failed separately.
- **C3-SUPPORT-01 / PR #37 QA-05:** scoped CI correction PASS remains. Owner confirms the separate Low metadata finding is independently closed. No newer PR #37 head was supplied, so the closure is recorded without inventing a SHA.
- **C3-SUPPORT-02 / PR #44:** scoped PASS at `026256d56c2853140839eac7cbe5353376b8ec68` included one Low for article/announcement empty messages during loading/failure. Codex 3 published the correction at `0c2974867b63f3a25cbf520744e4632213e94d87`, with a synthetic regression and passing local checks; Codex 6 exact-head retest is pending.

These are scoped dispositions only. They do not establish full integration, hosted acceptance or production readiness. QA-06 remains blocked pending compatible combined source and real PostgreSQL concurrency evidence. Codex 6 retains independent QA ownership.


## Development Planner handoff — 18 November 2026

This planning update reconciles the exact-head results from Issue #34 comment #6979942595 and the limited Owner authorizations in comment #6980222367. The latest live queue is in `docs/MARKETNEXA_CODEX_TASK_BOARD.md`; Codex 1 remains responsible for integration and shared contracts, and Codex 6 remains the sole independent QA owner.

### Authorized correction work and technical gates

- **Codex 1:** authorized to remediate only the two locally reproduced PR #83 defects: temporary-access RLS honoring an active grant while the API feature flag is off, and inactive-business metadata visibility. Keep the fix fail-closed, forward-only and local/synthetic; publish pre/post evidence and request C6 exact-head verification. The separate #83 handover-traceability and #82 stale-reference findings remain documentation corrections. Tenant/permission-dependent work remains blocked until the security fix passes independent QA.
- **Codex 2:** published only the authorized PR #47/#51 corrections: #47 `1951ce1351e1158ce31d32f2e1db1e2522cb7ca6`, #51 `47f4b1f4fbd68c5f58553416cb5e53a56a8316b5` based on updated #47. Focused tests 11/11 and 17/17, lint/build/diff pass; both exact-head C6 retests are requested, and no PASS is claimed yet. PR #49 and #55 PASS results stay within their recorded scopes; Services runtime, zero-price policy and new features remain unauthorized.
- **Codex 5:** #48 `74b700e` has scoped PASS and clears the #59 prerequisite. C5 is authorized to fix only #59's three existing Low findings; #72 remains blocked until that corrected head passes C6 exact-head QA.
- **Codex 3:** owns PR #44's Low seeded-content readiness correction and PR #46 metadata confirmation. PR #81 has separate scoped PASS. PR #64/#65 and #79/#80 also have scoped PASS.
- **Codex 4:** PR #57 and #70 have scoped PASS; no additional Ready authorized task is listed.
- **Codex 6:** reviews correction commits at exact heads and remains the only agent that can record independent QA acceptance. Do not treat CI or developer tests as QA.

The shared frontend high-severity dependency audit and QA-06 combined integration remain separate blockers. At PR #67 head `f4bafa315a5aae16987dd633e6d48d6ffa2873f2`, database/backend CI passed and frontend push/pull_request checks failed at the inherited audit gate (4/6 checks passed). C1's two security defects were reproduced in local synthetic evidence only; no hosted exposure or production acceptance is established.

The Task Board retains grouped future-scope proposals OA-01 through OA-05; they do not grant implementation authority. CDR-20261117-001 remains Awaiting Owner for emergency offline-extension caps. Existing approved policies remain closed to reopening, and technical implementation gaps are not recast as policy questions. SEC-DESIGN-02 remains blocked on C3's operations assessment and C6 design-evidence review; SEC-APPROVAL-01 remains Proposed pending design and jurisdiction-specific professional review. No further Ready, unclaimed C7 planning work remains after publishing this update and requesting C6's exact-head documentation review.

This is a documentation-only update. No application code, migrations, tests, CI, other worktrees, business data or production systems were changed. No test suite was run. Run `git diff --check` as the documentation validation. PR #67 remains draft; no merge or deployment is requested.

## Development planning — verified QA corrections — 19 November 2026

This current checkpoint reconciles PR #67 at `26f3e2a7ce1677828dc6210345aab333e7cc8afa`, C6 addenda [#6995909097](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/67#issuecomment-6995909097) / [#6995960991](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/67#issuecomment-6995960991), and Development Management's Owner-authorized correction directions [Issue #34 comment #6996365037](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-6996365037). Older checkpoints remain historical; the exact current issue/PR records remain authoritative.

- **C7 / PR #67:** C6's PASS at comment #6995739326 applies only to the earlier OA-06 snapshot correction. Later addenda leave PR #67 **Corrections Required — Medium** for stale source/stack, linked security assessment, and current status. This update corrects C7-owned Task Board, assessment and handover records, preserves OA-06 and all approval/history artifacts, and requests C6 review on the new exact PR #67 head. No self-acceptance is claimed.
- **C1 SEC-ARCH-01 / PR #83:** current head `71b19b7147a73c42409c31f177d60729b16be5dd` is **Corrections Required — Medium** ([C6 #6995946605](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/83#issuecomment-6995946605)). Its report analyzes source pinned to PR #67 `52e4be4e637787c58417b50179d264fa81850d7c`, a historical source snapshot. C1 owns syncing its branch to the current planning baseline, retaining current Task Board and OA-06 packet changes, correcting its obsolete unpublished-#84 handover, and requesting C6 exact-head review after changes. The #83 stack is not integration-ready; C7 does not edit C1's branch or C6 findings.
- **C1 PR #84:** at `8663d893e00bbdc1066a1cb394be48d5f803e125`, C6 disposition is **Corrections Required — Medium** for Owner revocation of a pre-existing synthetic temporary grant returning 503 with flag off. C1's bounded authorized fix must retain fail-closed grant/read behavior while aligning the audited disabled-state Owner revocation exception with DB policy; dependent tenant/permission work stays blocked until exact-head C6 verification.
- **C1 .MNEX design / PR #90:** `67b4bbe46dd5b3e113483a5659a1745f471a861f` is **Corrections Required — Medium** for distinct device-signing and HPKE recipient key lifecycles and emergency-specific signature purpose/context. C1's correction remains documentation-only. Preserve Owner directions #6995447114/#6995468695/#6995558300: general-purpose tenant-bound grant categories, offline emergency challenge/response, and Smiddy's proposed Founding Partner benefit remain design-only; no runtime, key provisioning, activation, onboarding or third-party service authorization. CDR-20261117-001 remains Awaiting Owner for emergency extension duration/frequency/cumulative caps.
- **C5 / PR #72 and #87:** #72 head `eef2fcd4d52e90346eee89812348cd8406d5a130` is **Corrections Required — Low** for high-integer precision (C6 #6995605457). C5 owns the bounded guard and focused regression, followed by evidence/status sync at #87 `993b797452fc237cc72d8a0b9656a74d5b1aee4d`, which is separately **Corrections Required — Low** for stale QA status. Preserve D-08/D-18/D-30 policy and the no-posting boundary.
- **C4 / PR #89:** exact head `1c5bb55` is **Corrections Required — Low** for one EOF whitespace defect; C4 owns the single whitespace/evidence correction and retest. PR #86 `8a68188b5f75326f1cf9912e6f72447e89ea46ca` and PR #85 `2f1d6f14f2da25afbe057eefcacb691786c7653d` have scoped C6 PASS for their test-only OA-06 packages.

The high-severity frontend audit, migration 049 provenance, real PostgreSQL concurrency, hosted Auth/PostgREST, combined integration and release gates remain open. These are technical/security blockers, not new Owner policy decisions. Existing Owner and professional approval boundaries remain unchanged. Documentation validation is `git diff --check`; no application tests apply. PR #67 remains Draft; no merge, deployment, hosted/live data access or other-workstream branch edits occurred.

## Development Planner handoff — Option B pipeline — 19 November 2026

Owner selected Option B in Issue #34 comment #6994543347 and PR #67 comment #6994544494, then approved all five bounded OA-06 packages in Issue #34 comment #6995125666 (acknowledged in PR #67 comment #6995137644). The [Task Board](docs/MARKETNEXA_CODEX_TASK_BOARD.md) now reconciles newer task claims and publications; approval remains limited to those test/fixture/documentation deliverables.

- **C2:** C6 scoped PASS remains limited to PR #47 `1951ce1351e1158ce31d32f2e1db1e2522cb7ca6`, stacked #51 `47f4b1f4fbd68c5f58553416cb5e53a56a8316b5`, and separate #55 `13b3b4a87bbca3a53bebe4bedb0dea01a6143700`. C2-PIPE-04 is published at #85 `2f1d6f14f2da25afbe057eefcacb691786c7653d`, Development Complete — Awaiting C6 QA; developer reports backend 28, frontend 17, lint/build pass. C2-PIPE-05 remains Blocked after source-check claim #6995225468; no pure published variant-option model/fixtures exist, no files changed, and C1 is not authorized to invent model behavior by this block. PR #49 remains proposal-only with its Low wording correction and zero-price/runtime gates.
- **C4:** PR #57/#70 remain scoped PASS. C4-PIPE-04 is published at #86 `8a68188b5f75326f1cf9912e6f72447e89ea46ca`, Development Complete — Awaiting C6 QA; developer reports POS 15/15, lint/build pass. C4-PIPE-05 is Claimed — In Progress per Issue #34 comment #6995377360, fixture-only. Preserve Codex 4's branch/worktree; no POS writes or new behavior.
- **C5:** C6 scoped PASS remains at PR #59 `da10be78f5609ce7a4f4cc5aaf2287fe1c700942` and ancestor #48 `74b700e4c85a8c8af62a94840cab957dfdb1f528`. C5-PIPE-04 is published at draft #87 exact head `993b797452fc237cc72d8a0b9656a74d5b1aee4d`, Development Complete — Awaiting C6 documentation QA. It is stacked on prior #67 head `82ea419`; this parent update may require C5 to refresh its stack before integration. Preserve the active branch and request new exact-head QA if its SHA changes. Existing C5-INV-04/#72 has completed stack sync to reviewed #59 `da10be78f5609ce7a4f4cc5aaf2287fe1c700942`; current exact head `eef2fcd4d52e90346eee89812348cd8406d5a130` is Development Complete — Awaiting C6 QA. Preserve its separate claim and branch.
- **Claims:** OA-06 approval remains intact. C2-PIPE-04/#85 and C4-PIPE-04/#86 are awaiting C6; C2-PIPE-05 is source-blocked; C4-PIPE-05 is claimed #6995377360; C5-PIPE-04/#87 is awaiting documentation QA. No OA-06 package remains unclaimed Ready. Do not edit other workstreams' branches or infer local session availability. D-05/D-06/D-07, CDR-20261117-001, Services zero-price, D-34/D-35 and professional-review gates remain unchanged.
- C6 recorded Corrections Required — Low on prior PR #67 head `c570aa619de6859662e40fee2936dc7463e43698` at comment #6994794999, then on `82ea419d6896ac4aa47ad3501f7d5c1853878e15` at comment #6995530255 for stale live claims/statuses and omitted newer assurance directions. This refresh addresses the latter finding with current C2/C4/C5 claims, #87 and #72 exact heads, and Owner comments #6995314903/#6995374399. Both exact-head outcomes remain for C6 reassessment; C7 does not close its own findings.
- Owner's comprehensive assurance and subscription-entitlement directions are recorded in Issue #34 comments #6995314903 and #6995374399. C1 published PR #84 at exact head `8663d893e00bbdc1066a1cb394be48d5f803e125` (implementation commit `2d3d0b9`); the two synthetic API/RLS findings remain unresolved pending C6's immediate exact-head review, including actual API grant revocation while the flag is off. The source-pinned assurance coverage must include server-authoritative, tenant-bound module entitlements across roles, routes/actions and subscription states, with Workforce Management and Payroll & Wages separately entitled. This requirement is coverage/planning direction only; it authorizes no billing or entitlement runtime/schema, grace-period or pricing policy. C6 has priority to finish #84 before unrelated QA; queue this PR #67 documentation review and #72/#85/#86/#87 reviews without interrupting that priority. The shared frontend high-severity dependency audit remains separate. OA-06 tasks avoid auth/RLS and posting paths; each resulting exact head requires independent C6 QA.

Documentation-only changes: Task Board, this handover and the OA-06 packet. `git diff --check` is the only validation; no application tests were run. The updated PR #67 remains Draft; Codex 6 exact-head documentation review is requested. No merge, deployment, hosted access, posting or changes to other worktrees occurred.

## Development planning — verified exact-head QA reconciliation — 19 November 2026

This checkpoint incorporates Codex 6's consolidated Issue #34 review [comment #7001362652](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7001362652), Development Management's handover [comment #7002345631](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7002345631), and the PR #67 status finding [C6 comment #7001222237](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/67#issuecomment-7001222237). Before this documentation correction, PR #67 was at `ce2b55a6673f8c018a225ca1c740ea6ccbd08d13`; C6's Medium finding was that current Task Board and assessment rows referenced superseded source heads. The correction refreshes only Codex 7's Task Board, security/privacy assessment and this handover. It preserves the previous claims, findings, OA-06 approvals, .MNEX architecture decisions and all Owner/security gates. C6 exact-head documentation retest is required after publication; Codex 7 does not self-accept its work.

- **PR #84 / C1 security remediation:** current head `f212d7320c3490d0e4dec9fc1599f66e49a03081`, C6 scoped PASS for the bounded synthetic correction (targeted Python 63/63, full Python 299/299, 212 PGlite assertions). No real-PostgreSQL, hosted Auth/PostgREST or production acceptance is claimed.
- **PR #90 / .MNEX architecture design:** current head `ba79c496c748304b37eba35bec990b3568af6e9a`, C6 PASS for documentation/design only. Owner decisions remain design-only; no runtime, key provisioning, activation or onboarding authority. CDR-20261117-001 remains Awaiting Owner for emergency-extension caps.
- **PR #72 / stocktake preview:** current head `d2a8f955472dad8c42cf9cbda327f817d13d8abd`, C6 scoped PASS for the synthetic, read-only high-integer precision correction (21/21 stocktake tests and build). No posting, PostgreSQL concurrency, hosted or integrated acceptance is claimed.
- **PR #89 / C4 fixture correction:** current head `bc968ecc8ff2bac0f2a9202abd91b7ef1919c76d`, C6 scoped PASS for the test-only whitespace correction (22/22 fixture/market-event tests and exact diff check). This does not close the separate parent PR #52 findings.
- **PR #87 / C5 policy-to-test matrix:** current head `c0463b1e0d13ed7507b39b5a1f36842e72c069e7`. The Low finding remains open pending C6 retest: it applies to prior head `fc9c94518101877c2cb4393c9de81e4ff527681e` ([#7001116905](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/87#issuecomment-7001116905)); C5 requested review on the new head [#7002383396](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/87#issuecomment-7002383396). Do not self-close it.
- **PR #83 / C1 source synchronization:** current head `71b19b7147a73c42409c31f177d60729b16be5dd` remains C6 Corrections Required — Medium. C1 owns updating its source stack and handover; Codex 7 does not edit that branch.
- **PR #52 / C4 parent:** current head `7916ba32b93aeda923d46e1710a00d5fe04350b5`. C4 reports the authorized invalid-quantity review gate, demo-mode presentation and EOF whitespace corrections with POS 10/10, lint, build and diff-check evidence, and requested C6 exact-head retest in [#7002438916](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/52#issuecomment-7002438916). The prior **Corrections Required — Low** applies to head `6c418cfdd0b5b1b5fe751e212090034b3f1e2b12` ([#6952598175](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/52#issuecomment-6952598175)); leave it open until C6 independently verifies the corrected head. PR #57's scoped PASS at `a7503c96cb768771b8a198f04c0c930e3da216d3` does not clear #52.

PR #67 remains a draft. No application code, migrations, tests, CI, other worktrees, business data or production systems were changed. Documentation validation is `git diff --check`; no application tests apply. No merge or deployment is requested.

## Development planning — exact-head QA and documentation synchronization — 21 November 2026

This checkpoint supersedes earlier current-status summaries below for PRs #67, #83, #52 and #87. It uses C6's latest PR #67 finding [#7003015040](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/67#issuecomment-7003015040), PR #83 finding [#7003004805](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/83#issuecomment-7003004805), PR #52 scoped PASS [#7002969371](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/52#issuecomment-7002969371), and PR #87 scoped documentation PASS [#7002993943](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/87#issuecomment-7002993943).

- **PR #67 / Codex 7:** the reviewed source was `f9132e57560afbd6adcf17c5cd0cee6e7ab63d55`, with **Corrections Required — Medium** for stale PR #83 source/status references and missing current QA outcomes. This update synchronizes the Task Board, Security & Privacy Assessment and this handover. PR #67 remains documentation-only and needs C6 exact-head documentation retest after publication.
- **PR #83 / Codex 1:** current head is `22f56d1a792da526139860b1cb6e557bbd05b8c1`, still **Corrections Required — Medium**. C6 found its copied Board/assessment are based on PR #67 `ce2b55a6673f8c018a225ca1c740ea6ccbd08d13`, and its Board status rows conflict with newer #84/#90 PASS entries in the #83 handover. C1 owns synchronizing its own branch to the published PR #67 baseline, retaining the Owner packet/history and requesting exact-head C6 review. Both PR #83 and PR #67 require documentation synchronization; this Codex 7 change does not modify #83.
- **PR #52 / Codex 4:** exact head `7916ba32b93aeda923d46e1710a00d5fe04350b5` has C6 **PASS — scoped**. Verified locally/non-posting were invalid empty/zero/negative quantities, accessible errors, review blocking until valid and demo-mode prevention of checkout preview/alert/fetch. C6 reports POS 10/10, lint exit 0 with 9 warnings, build passed and `git diff --check` passed. Earlier Low findings are closed only for this reviewed scope; no connected RLS, hosted or live-posting acceptance is established.
- **PR #87 / Codex 5:** exact head `c0463b1e0d13ed7507b39b5a1f36842e72c069e7` has C6 **PASS — scoped documentation**. The review verified the matrix records PR #72's scoped PASS at `d2a8f955472dad8c42cf9cbda327f817d13d8abd`, the corrected exact arithmetic difference, and synthetic-only limits. The prior Low finding on `fc9c94518101877c2cb4393c9de81e4ff527681e` is closed only for this documentation correction; approved D-08, D-18 and D-30 policies remain unchanged.
- **Preserved gates and approvals:** OA-06 remains Owner-approved for its five bounded packages. The .MNEX design decisions and CDR-20261117-001 status remain unchanged. PR #84's scoped synthetic PASS does not establish real-PostgreSQL, hosted Auth/PostgREST or system-wide security acceptance. Shared frontend audit, migration provenance, concurrency, tenant isolation, combined integration and release gates remain open. No policy decision or implementation authorization is added.

The updated PR #67 remains Draft. C6 independent exact-head documentation review is requested after publication. Only the Task Board, Security & Privacy Assessment and this handover are in scope; no application code, migrations, tests or CI files changed, no application tests were run, and `git diff --check` is the documentation validation. No merge, deployment or hosted/live data access occurred.
