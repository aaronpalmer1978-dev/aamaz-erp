# MarketNexa Codex 6 QA Handover — PR #70

Date: 2026-11-18 (Australia/Perth)
Task: C6-PIPE-01 / C4-POS-03 ordered QA after PR #57
Disposition: **Corrections Required — Low**

## Exact source and environment

- Repository: `aaronpalmer1978-dev/aamaz-erp`
- PR: #70
- Exact tested head: `772d97667bd30cc190b9a04846425787d5f24cd2`
- Parent / corrected PR #57 head: `a7503c96cb768771b8a198f04c0c930e3da216d3`
- Worktree: `C:\Users\aaron\.codex\worktrees\qa-pr70-pos-preview\aamaz-erp`
- Environment: local Windows, Node `v24.22.0`, npm `11.19.1`; synthetic browser data only.
- Changed files: checkout preview component, component tests and CSS. No backend, database, migration, auth-policy or permission files changed.

## Independent checks

- `npm ci` — completed; dependency audit summary reported six High findings in the installed tree. The lockfile is unchanged by PR #70; the shared dependency audit remains separate.
- `npm run test:pos` — **PASS, 12/12 tests**.
- `npm run build` — **PASS**, TypeScript and Vite build (2,201 modules).
- `npm run lint` — **PASS, exit 0**, nine warnings in unrelated existing components.
- `npm audit --omit=dev --audit-level=high` — **PASS, 0 production vulnerabilities**.
- `git diff --check HEAD^ HEAD` — **PASS**.
- A temporary isolated synthetic browser harness exercised product search, two API prices, quantities `2` and `0.25`, subtotals `25` and `2`, and non-binding total `27`. The local mock API recorded GET requests only; no sale, stock, payment, receipt or accounting write was sent.
- Desktop rendering was inspected at the default 1280px browser width. At 390px mobile width, the controls use a single column, basket rows fit, and `documentElement.scrollWidth` equalled the viewport width (390px). The temporary viewport override was reset.
- The normal local demo route cannot load this preview because demo mode has no Supabase session; it displays “Your session has expired.” Component UI was therefore checked using a disposable local synthetic session and mock GET API, not a connected backend or tenant account. All temporary harness/server files and processes were removed.

## Finding

**Low — valid scientific-notation quantities produce no preview subtotal.** The quantity field is `type="number"` with `step="any"`. A synthetic entry of `1e3` remains a valid positive finite quantity and leaves “Review preview” enabled, but the new decimal parser rejects exponent notation and both line subtotal and preview total render “Unavailable for these values.” A temporary, uncommitted Vitest reproduction confirmed this result; the temporary test file was removed. This fails closed and does not show an incorrect total, so the finding is Low. Align the amount parser and quantity validation so accepted quantities can be previewed consistently, then request exact-head retest.

## Scope and security

The changed flow keeps products/prices read-only, stores the basket in component memory, and labels totals non-binding without inferring currency, tax or rounding. No UI control completes a checkout. This PASS/Low review does not prove connected API authorization, tenant isolation against a real service, integrated behavior or hosted/production acceptance.

## Claim and publication status

The connected GitHub PR diagnostics returned “The selected GitHub connection changed or is unavailable. Reopen Code Review,” and the private PR view was signed out. I could not inspect live Issue #34 claim comments or post the formal QA claim/finding there. This versioned handover is fallback evidence only; it does **not** assert that the shared task was formally claimed or that the central board/PR was updated.

## Next queue item

The latest PR #67 Task Board lists PR #76 at `710e6982164e7304dcbb34ec6c07a6faba65269f` as awaiting exact-head QA. It is the next queued package after the PR #57 → #70 POS sequence and prior PR #49 review. Live claim state on Issue #34 could not be checked through the connected GitHub surface.
