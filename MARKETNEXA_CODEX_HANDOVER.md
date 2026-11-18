# MarketNexa Codex 6 QA handover

**Checked:** 18 November 2026 (Australia/Perth)  
**Task Board:** PR #67 head `207d8a2a017ee002211303fb8ea6703f1f8211a8`  
**Worktree:** `C:\Users\aaron\.codex\worktrees\qa-pr51-master-data-status\aamaz-erp`

## PR #51 — C6-PIPE-01 exact-head review

- **Source:** `e28dd626aaf4e7581d8242998d68a90f95c48ecf`
- **Base:** PR #47, `8e9e6c17b2eb6487f0d6405c4d61663d4b08b34e`
- **Disposition:** **CORRECTIONS REQUIRED — Low**, scoped to accessible loading feedback in the Customer and Supplier directories.
- **Claim/publication state:** The private PR page was not accessible in this task's signed-out browser, and the connected PR diagnostics reported the GitHub connection unavailable. I could not verify whether another QA claim is active or post the required QA claim/result. This local review report does not assert that a GitHub claim was accepted. An authenticated coordinator should first check PR #51 for an existing C6 claim; if none exists, publish the `C6-PIPE-01` claim and this exact-head disposition there. If another C6 claim is active, route this evidence to that reviewer rather than creating a duplicate.

### Finding — Low: loading status is inside the busy subtree

In `frontend/src/components/CustomerDirectory.tsx` (lines 320 and 324) and `frontend/src/components/SupplierDirectory.tsx` (lines 291 and 295), each `role="status"` loading message is nested inside the same `.cd-table-wrap` / `.sd-table-wrap` element whose `aria-busy` is set to `true` while loading. WAI-ARIA 1.2 says assistive technologies may defer or ignore changes to content owned by an `aria-busy="true"` element until it becomes false. That can suppress the announcement the new loading status is intended to provide. Move the loading status outside the busy subtree, or otherwise structure the busy region so that the loading live region remains exposed. The new tests assert source strings only and do not verify that the loading announcement is exposed while busy. This is a potential accessibility regression, not a tenant or data-security defect. [WAI-ARIA 1.2, aria-busy](https://www.w3.org/TR/wai-aria-1.2/#aria-busy).

### Independent checks

Environment: Windows isolated worktree; Node `v24.22.0`, npm `11.19.1`; synthetic/local only.

| Command | Result |
|---|---|
| `npm ci` (`frontend`) | Passed; 39 packages installed. npm reported 5 High dependency advisories. |
| `npm run test:master-data` (`frontend`) | Passed, 14/14. |
| `npm run build` (`frontend`) | Passed; TypeScript build and Vite production build completed. |
| `npm run lint` (`frontend`) | Exit 0; 9 warnings in unrelated existing files. |
| `git diff --check <base>...<head>` | Passed; no output. |
| `npm audit --omit=dev --audit-level=high` (`frontend`) | Passed; 0 production dependency vulnerabilities. |
| `npm audit --audit-level=high` (`frontend`) | Failed on 5 High advisories in the existing Vite → tinyglobby → fdir → picomatch development-toolchain dependency chain; the PR changes only a test script and UI markup, not dependency declarations or the lockfile. Keep this as the separate shared dependency/security gate; do not apply the suggested breaking `--force` update in this QA task. |

The change is confined to `frontend/package.json`, the two directory components, and the new static source assertion test. It adds no API, database, migration, tenant-permission, posting, or financial behavior. No hosted Auth/PostgREST or physical screen-reader acceptance was performed.

## Next queue state

The PR #67 board lists PR #64 exact head `014cc937ec2052e9528586ce19b1cfd4f273ac88` next, then PR #65 exact head `75285a4cd527efdb559cb45c5edb4db38ad70284` after PR #64 disposition. I did not claim or review those packages because private PR/issue comments and active-claim state could not be checked in this task. An authenticated coordinator should publish the PR #51 claim/result or route this finding to an active reviewer, then return to C6-PIPE-01 for #64.

