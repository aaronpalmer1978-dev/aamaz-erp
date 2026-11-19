# MarketNexa Owner Approval Packet — OA-06

**Status:** Approved — all five bounded test/documentation packages (Owner decision 19 November 2026). See [Issue #34 approval](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-6995125666).
**Raised:** 19 November 2026 (Australia/Perth)
**Source:** Owner selected Option B in [Issue #34 comment #6994543347](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-6994543347) and [PR #67 comment #6994544494](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/67#issuecomment-6994544494).
**Requesting workstreams:** Codex 7 planning; authorized task owners Codex 2, Codex 4 and Codex 5.

## Approved bounded deliverables

The Owner approved all five packages for Codex 2, 4 and 5 on 19 November 2026 (Australia/Perth). The approval remains limited to the five bounded local synthetic test/documentation tasks. The current claim/dependency snapshot below supersedes the initial Ready/unclaimed state; owners must check their own branch/worktree and active claims before any further work. All other gates remain in place.

| Task | Owner | Approved bounded deliverable |
|---|---|---|
| C2-PIPE-04 | Codex 2 | Audit PR #55's exact PASS coverage; add only missing test assertions for blank/whitespace-only customer and supplier names and accessible validation. |
| C2-PIPE-05 | Codex 2 | Pure fixture tests for D-23 explicit variant-option combinations; no shared dictionaries, stock rules or inheritance behavior. |
| C4-PIPE-04 | Codex 4 | Test-only no-write guard matrix for the existing product-only checkout preview, adding only uncovered assertions. |
| C4-PIPE-05 | Codex 4 | Fixture-level boundary tests keeping market opportunity/application/booking records separate from POS sale inputs. |
| C5-PIPE-04 | Codex 5 | Documentation-only trace matrix from approved D-08/D-18/D-30 rules to current tests and remaining gaps. |

Each package must use a separate branch, synthetic data and isolated test/documentation paths. A package that requires application behavior, API/schema/migration, tenant authorization, shared contracts, dependency changes, posting, or an unsettled policy stops and returns for a separate review. Every published exact head remains subject to independent Codex 6 review.

## Current claim and dependency snapshot — 19 November 2026

| Task | Current status and record |
|---|---|
| C2-PIPE-04 | **Development Complete — Awaiting C6 QA.** Claimed at [Issue #34 comment #6995195614](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-6995195614), published as draft [PR #85](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/85) at `2f1d6f14f2da25afbe057eefcacb691786c7653d`. Developer-reported backend 28, frontend 17, lint/build/diff pass; exact-head C6 request [#6995195940](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/85#issuecomment-6995195940). No independent QA outcome yet. |
| C2-PIPE-05 | **Blocked — source prerequisite; C2 source-check claim held.** [Issue #34 comment #6995225468](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-6995225468) reports no published pure D-23 option-combination model/fixtures; no files changed. Do not invent a model or treat C1 ownership of shared contracts as implementation authorization. |
| C4-PIPE-04 | **Development Complete — Awaiting C6 QA.** Claimed at [Issue #34 comment #6995215294](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-6995215294), published as draft [PR #86](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/86) at `8a68188b5f75326f1cf9912e6f72447e89ea46ca`. Developer-reported POS 15/15, lint/build/diff pass; exact-head C6 request [#6995300494](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/86#issuecomment-6995300494). No independent QA outcome yet. |
| C4-PIPE-05 | **Claimed — In Progress** per [Issue #34 comment #6995377360](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-6995377360); fixture-only task, no implementation PR visible through latest checked Issue #34 comment #6995387828. Preserve Codex 4's branch/worktree. |
| C5-PIPE-04 | **Development Complete — Awaiting C6 documentation QA.** Draft [PR #87](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/87) exact head `993b797452fc237cc72d8a0b9656a74d5b1aee4d`; claim [#6995309651](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-6995309651). Exact-head review requested on #87. The PR is stacked on prior #67 head `82ea419`; this parent update may require a Codex 5 stack refresh before integration. Preserve the active branch; if its SHA changes, request QA on the new exact head. |

Separately, existing claimed C5-INV-04 / PR #72 completed stack sync to C6-reviewed #59 head `da10be78f5609ce7a4f4cc5aaf2287fe1c700942` and is now **Development Complete — Awaiting C6 QA** at exact head `eef2fcd4d52e90346eee89812348cd8406d5a130`; review is requested on #72. Owner assurance directions [Issue #34 #6995314903](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-6995314903) and [#6995374399](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-6995374399) keep PR #84 the immediate C6 review priority; #72, #85, #86, #87 and this planning-document review must not interrupt it. No OA-06 package remains unclaimed Ready after C4's #05 claim.

## Original options presented to Owner (historical; decision recorded)

1. **Approve all five packages (selected).** The Owner approved this option in Issue #34 comment #6995125666. Each owner may claim only the named scope, publish evidence on a separate draft PR and request exact-head Codex 6 review. This yields focused regression/traceability evidence that can proceed beside the current QA/security work without changing product behavior.
2. **Approve selected task IDs.** Only the selected packages become Ready; unselected packages remain Proposed.
3. **Defer or reject.** No new package becomes Ready. The existing claimed C5-INV-04 remains with Codex 5; C6's scoped PASS on #59 clears its QA dependency, and C5 can resume after synchronizing PR #72's old base to the reviewed #59 head. Other scope boundaries stay unchanged.

## Consequences and boundaries

- These packages create no new feature behavior or policy and do not pass any prior QA result to a new commit.
- Approval does not clear Codex 1's High temporary-access/API-RLS mismatch or Medium inactive-business metadata defect. No candidate may exercise the affected tenant authorization paths; C6 must independently verify C1's correction before dependent work resumes.
- No merge, deployment, hosted/production access, business data, stock/payment/accounting posting, risk acceptance, migration, shared API, visual specification or dependency-audit bypass is requested or implied.
- Codex 1 retains integration/security ownership. Codex 6 alone records independent QA outcomes.

## Existing gates kept separate

This request does not reopen approved policies or duplicate existing decisions. D-05 valuation/accounting, D-06 tax, D-07 refunds/settlement, CDR-20261117-001 offline-extension caps, the Services zero-price question, D-34/D-35 variant specifications, and accountant/legal review remain unchanged. Existing grouped OA-02 covers future durable commercial transactions; it is not part of this request.

## Owner record

- **Owner decision:** Approve all five OA-06 bounded test/documentation packages.
- **Approval date:** 19 November 2026 (Australia/Perth).
- **Selected task IDs / limits:** C2-PIPE-04, C2-PIPE-05, C4-PIPE-04, C4-PIPE-05, C5-PIPE-04 — test/fixture/documentation only, separate draft PRs, no runtime, API/schema/migration, shared contracts, posting, hosted data, merge or deployment.
- **Status:** Approved; current task statuses are listed in the claim/dependency snapshot above. Approval does not imply that a task is unclaimed, QA passed, integrated or accepted.
- **Owner approval evidence:** [Issue #34 comment #6995125666](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-6995125666).
- **Implementation references:** C2-PIPE-04 draft PR #85 `2f1d6f14f2da25afbe057eefcacb691786c7653d`; C4-PIPE-04 draft PR #86 `8a68188b5f75326f1cf9912e6f72447e89ea46ca`; C2-PIPE-05 source-check block; C4-PIPE-05 claim #6995377360; C5-PIPE-04 draft PR #87 `993b797452fc237cc72d8a0b9656a74d5b1aee4d`. Existing C5-INV-04/#72 `eef2fcd4d52e90346eee89812348cd8406d5a130` is separately development-complete and awaiting C6 QA. Each published head still requires independent exact-head C6 QA.
