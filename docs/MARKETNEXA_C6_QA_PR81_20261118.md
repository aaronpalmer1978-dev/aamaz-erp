# Codex 6 QA Record — PR #81 Support browser-suite reliability

**Reviewed source:** PR #81 exact head `a17cb4cbbc7602b25d000befe0fa5e1d43440956`, based on PR #44 correction head `0c2974867b63f3a25cbf520744e4632213e94d87`.

**Task Board:** latest checked PR #67 head `f4bafa315a5aae16987dd633e6d48d6ffa2873f2`; `AGENTS.md` from PR #35 head `22f2350b9904fc10acdc735df67b3f8927f1af6a`. The Board lists C3-PIPE-01 as development-complete and exact-head C6 retest pending. No local C6 PR #81 report/branch existed before this review. The Board records a separate C6 claim on #59; that task was not touched.

**Disposition: QA PASSED — scoped to the PR #81 test-reliability correction and the inherited local synthetic Support regression scope at this exact SHA.**

## Scope and findings

PR #81 changes only `tools/support/browser.spec.mjs`: the end-to-end synthetic tenant/operator test now waits for the explicit “Support loaded.” status before asserting seeded content. The change removes an initialization race in the test and does not alter application code, API, schema, authentication, permissions, or posting behavior.

No new finding was reproduced. This PASS does not extend to hosted Auth/PostgREST, production Support operations, or the inherited shared frontend dependency audit.

## Independent verification

Environment: isolated Windows worktree, Node `v24.22.0`, npm `11.19.1`, Python `3.14.10`, Playwright `1.65.0`; synthetic local Support server and data only.

- `npm ci` (`tools/support`): passed; 4 packages installed, zero audit findings.
- `npm ci` (`frontend`): completed; 39 packages installed. The existing frontend dependency tree reports five High advisories; no dependency files are changed by PR #81.
- `npm test` (`tools/support`): passed, 9/9 synthetic database tests covering authorization, lifecycle, audit, retries, private-note isolation and content management.
- `npm run test:browser` (`tools/support`): passed twice in fresh runs, 3/3 each (6/6 browser cases total). Coverage included loading/failure recovery, article/announcement empty-state gating, synthetic tenant/operator workflow, private-note isolation, and mobile width at 390px with no horizontal overflow. The suite asserted no browser page errors.
- `git diff --check 0c2974867b63f3a25cbf520744e4632213e94d87..a17cb4cbbc7602b25d000befe0fa5e1d43440956`: passed.
- Test servers were local to `127.0.0.1`; ports 8013 and 5174 had no listeners after both runs.

The separate frontend `npm audit --audit-level=high` gate remains a shared C1/C6 issue; this test-only PR neither changes nor resolves it. No production dependency audit was run for this task.

## Claim/publication limit

The GitHub issue/PR comment connection was unavailable, so I could not verify a live PR #81 claim or post a formal claim/result comment. This versioned record is a handover for an authorized coordinator, not evidence that the authoritative PR/Issue status was updated. No hosted or production acceptance is claimed.
