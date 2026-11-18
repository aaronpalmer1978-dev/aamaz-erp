# Codex 6 QA Record — PR #44 empty-state correction

**Reviewed source:** PR #44 exact head `0c2974867b63f3a25cbf520744e4632213e94d87`, parent `026256d56c2853140839eac7cbe5353376b8ec68`.

**Task Board:** latest checked PR #67 head `f4bafa315a5aae16987dd633e6d48d6ffa2873f2`; AGENTS.md at PR #35 head `22f2350b9904fc10acdc735df67b3f8927f1af6a`. The Board lists the original Low empty-state finding as corrected at #44 `0c29748` and pending exact-head C6 retest. It separately lists test-reliability correction PR #81 `a17cb4c` as pending C6 review. No local C6 #44 report/branch existed before this review.

**Disposition: CORRECTIONS REQUIRED — LOW for the full exact-head browser suite.** The targeted Help/Announcements loading-state correction passes; the exact #44 browser suite still fails in its seeded-content scenario because the test asserts article content before it is ready. C3's descendant PR #81 adds a readiness wait; Codex 6 independently tested that exact descendant at `a17cb4c` twice, 3/3 each run. Keep the original QA history and link the descendant retest rather than treating the #44 test result as a full-suite PASS.

## Findings

### Low — exact PR #44 browser test asserts seeded Help content before it is ready

At PR #44 head `0c29748`, `npm run test:browser` passed the initial loading/failure test and the focused Help/announcement empty-state gating test, then failed the synthetic tenant/operator workflow at `browser.spec.mjs:133`: the “Getting started with support” heading did not become visible within the test's 5-second default timeout. The test did not first wait for the support-loaded status. This is a test-readiness failure; the observed state remained in loading rather than showing an incorrect empty state.

C3 published the test-only wait at PR #81 head `a17cb4c`. Independent testing of that exact descendant passed the full browser suite twice (6/6), so the Low reliability correction is addressed in that descendant. It does not make the failed #44 exact-head suite a pass.

## Independent verification

Environment: isolated Windows PR #44 worktree; Node `v24.22.0`, npm `11.19.1`, Python `3.14.10`, Playwright `1.65.0`; synthetic local Support server/data only.

- `npm ci` (`tools/support`): passed; four packages installed, zero audit findings.
- `npm ci` (`frontend`): completed; 39 packages installed; the inherited frontend toolchain reported five High advisories.
- `npm test` (`tools/support`): passed, 9/9 synthetic database tests.
- `npm run test:browser` (`tools/support`): **failed 1 of 3** at the article-heading readiness assertion above; the two loading-state tests passed.
- `git diff --check 026256d56c2853140839eac7cbe5353376b8ec68..0c2974867b63f3a25cbf520744e4632213e94d87`: passed.
- Local test ports 8013 and 5174 were closed after the run.

No hosted Auth/PostgREST, production Support data or application posting was involved. No application code was edited. The inherited shared frontend audit remains a separate C1/C6 blocker.

## Claim/publication limit

The GitHub issue/PR comment connection was unavailable. I could not verify a live claim or post a formal PR #44/Issue #36 comment. This versioned record is a handover for an authorized coordinator; it is not evidence that the authoritative status was updated.
