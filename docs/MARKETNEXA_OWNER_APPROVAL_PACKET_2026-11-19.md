# MarketNexa Owner Approval Packet — OA-06

**Status:** Approved — all five bounded test/documentation packages (Owner decision 19 November 2026). See [Issue #34 approval](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-6995125666).
**Raised:** 19 November 2026 (Australia/Perth)
**Source:** Owner selected Option B in [Issue #34 comment #6994543347](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-6994543347) and [PR #67 comment #6994544494](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/67#issuecomment-6994544494).
**Requesting workstreams:** Codex 7 planning; authorized task owners Codex 2, Codex 4 and Codex 5.

## Approved bounded deliverables

The Owner approved all five packages for Codex 2, 4 and 5 on 19 November 2026 (Australia/Perth). These bounded local synthetic test/documentation tasks are Ready for individual claims after the owner checks current source, branch/worktree state and file collisions. The checked Issue #34 and PR #67 claim records show no task-specific OA-06 claim yet. A Ready state is not a claim or evidence that a Codex session is running; all other gates below remain in place.

| Task | Owner | Approved bounded deliverable |
|---|---|---|
| C2-PIPE-04 | Codex 2 | Audit PR #55's exact PASS coverage; add only missing test assertions for blank/whitespace-only customer and supplier names and accessible validation. |
| C2-PIPE-05 | Codex 2 | Pure fixture tests for D-23 explicit variant-option combinations; no shared dictionaries, stock rules or inheritance behavior. |
| C4-PIPE-04 | Codex 4 | Test-only no-write guard matrix for the existing product-only checkout preview, adding only uncovered assertions. |
| C4-PIPE-05 | Codex 4 | Fixture-level boundary tests keeping market opportunity/application/booking records separate from POS sale inputs. |
| C5-PIPE-04 | Codex 5 | Documentation-only trace matrix from approved D-08/D-18/D-30 rules to current tests and remaining gaps. |

Each package must use a separate branch, synthetic data and isolated test/documentation paths. A package that requires application behavior, API/schema/migration, tenant authorization, shared contracts, dependency changes, posting, or an unsettled policy stops and returns for a separate review. Every published exact head remains subject to independent Codex 6 review.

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
- **Status:** Approved; the five OA-06 tasks are Ready and unclaimed in the current checked claim records, subject to each owner verifying source/dependencies and their own active worktree before claiming. Not implemented or QA passed.
- **Owner approval evidence:** [Issue #34 comment #6995125666](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-6995125666).
- **Implementation references:** None yet; each task owner must publish a separate claim and exact-head QA request.
