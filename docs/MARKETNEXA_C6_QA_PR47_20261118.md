# Codex 6 QA Record — PR #47 master-data search debounce

**Reviewed source:** PR #47 exact head 8e9e6c17b2eb6487f0d6405c4d61663d4b08b34e, based on PR #43 exact head 99ad2b22649af4f7fe4dc0c6966572d965cddda5.

**Coordination snapshot:** Task Board PR #67 exact head f4bafa315a5aae16987dd633e6d48d6ffa2873f2; AGENTS.md and Workstream Coordination at PR #35 head 22f2350b9904fc10acdc735df67b3f8927f1af6a. The board marks C2-MASTER-04 exact-head QA pending. PR #43 was independently reviewed first and its QA record was published on codex/c6-qa-pr43-99ad2-20261118.

**Disposition: CORRECTIONS REQUIRED — LOW.** The 250 ms debounce and stale-result suppression work for both directories, but the stated acceptance criterion says stale requests are cancelled. In-flight GETs are not aborted; they continue to completion while their results are ignored.

## Finding

### Low — stale in-flight directory GETs are not cancelled

In CustomerDirectory.tsx and SupplierDirectory.tsx, the list effect cleanup only sets a local current flag to false. The fetch has no AbortSignal. This prevents an older response from replacing current results, but does not cancel the network request as specified by the Task Board.

Independent browser evidence: in a synthetic delayed-response run, a slow search GET was still fulfilled after a newer search had returned. The newer results remained displayed, so stale-result suppression passed. The package therefore meets the display-correctness behavior but not cancellation of the in-flight request. Codex 2 should add request cancellation or clarify the acceptance wording if response suppression alone is intended.

## Independent verification

Environment: isolated Windows worktree at the exact source head above; Node v24.22.0, npm 11.19.1, Playwright 1.65.0 and Chrome 157.0.8103.79. The browser harness used only synthetic .invalid identity and mocked local API responses.

- npm ci (frontend): passed; 39 packages installed. npm reported five High advisories in the inherited frontend dependency tree.
- npm run test:master-data: passed, 10/10.
- npm run lint: passed; nine warnings were reported in existing files outside this diff.
- npm run build: passed; TypeScript and Vite production build completed.
- git diff --check for the exact PR diff: passed.
- Transient headless Chrome check against both actual directory components: immediate input remained responsive; a 100 ms pre-debounce interval sent no search request; only the final query was sent after debounce; search reset offset from 100 to 0; inactive filter and synthetic tenant ID were preserved; requests were GET-only; late results did not replace newer results. The temporary harness was removed.
- No application source was edited during QA.

No backend, hosted Auth/PostgREST, real tenant data, physical device or production behavior was exercised. No API, database or posting path changed in this PR.

## Claim/publication limit

The authenticated GitHub issue/PR comment interface and gh CLI were unavailable in this session. The latest board shows this exact task as pending and no prior C6 PR #47 handover branch was found, but I could not verify a live issue/PR claim or post the formal QA result. This versioned record is a handover for an authenticated coordinator; it does not update the authoritative PR/issue status.
