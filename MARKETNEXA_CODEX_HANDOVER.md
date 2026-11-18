# MarketNexa Codex 6 QA handover

**Checked:** 18 November 2026 (Australia/Perth)
**Task Board:** PR #67 `52e4be4e637787c58417b50179d264fa81850d7c`
**Worktree:** `C:\Users\aaron\.codex\worktrees\qa-pr65-support-detail-recovery\aamaz-erp`

## PR #65 — C6-PIPE-01 exact-head review

- **Source:** `75285a4cd527efdb559cb45c5edb4db38ad70284`
- **Base:** PR #64 `014cc937ec2052e9528586ce19b1cfd4f273ac88` (source parent and current remote head verified).
- **Disposition:** **QA PASSED — scoped to Support ticket detail refresh failure and recovery at this SHA.**
- **Claim/publication state:** The private PR page was not accessible in this task's signed-out browser, and the connected PR diagnostics reported the GitHub connection unavailable. I could not verify whether a claim is active or post the PR result. This handover is not proof of an accepted GitHub claim. An authenticated coordinator should check PR #65 and publish/route the exact-head result.

### Review and independent evidence

The diff changes only `frontend/src/components/support/SupportPanel.tsx` and adds a synthetic browser test. Detail refresh now preserves the last successfully loaded ticket and its local reply/note/reason/assignment drafts while a refresh is pending or fails; a later successful response updates the selected ticket. The existing request sequence still prevents an older response from replacing a more recent selection, and 401/403/404 handling clears tenant-protected state. No backend, schema, permission, API contract, or posting changes were introduced.

Environment: isolated Windows worktree; Node `v24.22.0`, npm `11.19.1`; local disposable support server/database with synthetic identities only.

| Command | Result |
|---|---|
| `npm ci` (`frontend`) | Passed; 39 packages installed. npm reported 5 High advisories in the existing Vite build/test toolchain. |
| `npm ci` (`tools/support`) | Passed; 4 packages installed, 0 vulnerabilities. |
| `npm run test:browser` (`tools/support`) | Passed, 14/14. Includes the new failed detail-refresh/retry test, tenant/operator workflow, private-history isolation and denial across tenants. |
| `npm test` (`tools/support`) | Passed, 9/9 synthetic database authorization, lifecycle, audit and retry checks. |
| `npm run build` (`frontend`) | Passed; TypeScript and Vite production build. |
| `npm run lint` (`frontend`) | Exit 0; 9 unrelated existing warnings. |
| `git diff --check <base>...<head>` | Passed; no output. |

No hosted Auth/PostgREST, production data, or physical-device acceptance was performed. The result does not grant integration or deployment approval.

## Next queue state

PR #67 at `52e4be4e637787c58417b50179d264fa81850d7c` lists C6-PIPE-02 as Ready for exact-head documentation review. C6-PIPE-03's PR #48 retest also became eligible when #48 published new head `74b700e4c85a8c8af62a94840cab957dfdb1f528`; that local synthetic retest passed and is in a separate versioned handover. PR #59 still contains unresolved Low findings and is based on old #48 head `b0e2d0e`; Codex 5 must preserve its changes, restack on `74b700e`, and publish a corrected exact head before C6 retests #59. Recheck PR #67 before selecting the next item.

