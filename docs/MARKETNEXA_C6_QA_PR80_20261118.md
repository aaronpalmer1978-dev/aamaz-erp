# Codex 6 QA Record — PR #80 Support tenant-audience assignment denial

**Reviewed source:** PR #80 exact head c17490eb52ab9c79c38bcce193f0d929a3361c46, based on PR #79 exact head 5dfb3e8f884f752d3084cd0f0efd7f64b70d334c.

**Coordination snapshot:** Task Board PR #67 exact head f4bafa315a5aae16987dd633e6d48d6ffa2873f2; AGENTS.md and Workstream Coordination at PR #35 head 22f2350b9904fc10acdc735df67b3f8927f1af6a. The board lists C3-SUPPORT-22/23 as exact-head QA pending. PR #79 was independently reviewed first and its scoped PASS is recorded on codex/c6-qa-pr79-5dfb3e8-20261118.

**Disposition: QA PASSED — scoped to the test-only tenant-audience denial case at this exact PR #80 head.** No Critical, High, Medium or Low finding was reproduced. No application source, auth policy, API or schema changed.

## Independent verification

Environment: isolated Windows worktree; Node v24.22.0, npm 11.19.1, Playwright 1.65.0, Chrome 157.0.8103.79. The local Support server and browser fixtures used synthetic data only.

- npm ci (tools/support): passed; four packages installed, zero audit findings.
- npm ci (frontend): passed; 39 packages installed. npm reported five High advisories in the inherited frontend dependency tree.
- npm test (tools/support): passed, 9/9 synthetic database tests.
- npm run test:browser (tools/support): passed, 23/23 headless browser tests.
- The new case creates and assigns a synthetic ticket with a valid lead operator, then submits an assignment mutation to the operator endpoint with a tenant-audience token. The endpoint returned 401; a follow-up operator read confirmed the existing assignee, version and single assignment audit event were unchanged.
- git diff --check for the exact PR diff: passed.
- Test servers on ports 8013 and 5174 were stopped after the run.

No real tenant data, hosted Auth/PostgREST, production Support service or posting operation was involved. The inherited frontend dependency audit finding is separate from this test-only scope.

## Claim/publication limit

The authenticated GitHub issue/PR comment interface and gh CLI were unavailable. The current board shows this exact source awaiting C6 QA and no prior C6 PR #80 handover branch was found, but a live claim could not be verified and no formal PR comment was posted. This versioned record is a handover for an authenticated coordinator; it does not update the authoritative PR/Issue status.
