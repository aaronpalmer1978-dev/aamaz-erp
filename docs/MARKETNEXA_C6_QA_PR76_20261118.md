# Codex 6 QA Record — PR #76 demo fixture dates

**Reviewed source:** PR #76 exact head `710e6982164e7304dcbb34ec6c07a6faba65269f`, based on `19c8c3fa3b7591e613fe9e49e06feb8df8be4a4b`.

**Task Board:** latest checked PR #67 head `f4bafa315a5aae16987dd633e6d48d6ffa2873f2`; AGENTS.md from live PR #35 head `22f2350b9904fc10acdc735df67b3f8927f1af6a`. The board lists #76 as awaiting exact-head C6 QA. No local C6 #76 branch/report existed before this review. The board shows a separate C6 claim on PR #59; that task was not touched.

**Disposition: QA PASSED — scoped to the synthetic demo workflow test date-fixture correction at this exact SHA.**

## Scope and review

The exact PR delta changes only `frontend/tests/demoWorkflows.test.mjs`. The costing and pricing tests now reset the synthetic store and read the effective date from its seeded PLA rate instead of using the stale `2026-11-09` literal or wall-clock date. The local product/price test also asserts the seeded PLA and GST baselines share an effective date before using it. No application code, API, schema, dependency manifest, tenant access, posting, or persistence behavior changed.

## Independent verification

Environment: Windows isolated PR #76 worktree; Node `v24.22.0`, npm `11.19.1`; synthetic local demo store only.

- `npm ci` (`frontend`): completed; 39 packages installed. npm reported five High advisories in the existing Vite/picomatch development-toolchain dependency tree.
- `npm run test:demo` (`frontend`): passed, 7/7 tests.
- `npm run lint` (`frontend`): exit 0; nine warnings in unrelated existing files.
- `npm audit --omit=dev --audit-level=high`: passed; zero production dependency vulnerabilities.
- `npm audit --audit-level=high`: failed on the inherited five High Vite → tinyglobby → fdir → picomatch advisories. PR #76 does not alter dependencies; this is the separate shared toolchain blocker already assigned to C1/C6.
- `git diff --check 19c8c3fa3b7591e613fe9e49e06feb8df8be4a4b..710e6982164e7304dcbb34ec6c07a6faba65269f`: passed.

No new finding applies to the PR #76 correction. This scoped pass does not resolve the shared development-dependency audit, prove broader demo or costing policy, or establish connected/hosted acceptance.

## Claim/publication limit

The GitHub issue/PR comment connection was unavailable, so I could not verify a live PR #76 claim or post a formal claim/result comment. This versioned record is a handover for an authenticated coordinator; it is not evidence that the authoritative PR/issue status was updated. No other Codex claim is inferred from the absence of a local branch.
