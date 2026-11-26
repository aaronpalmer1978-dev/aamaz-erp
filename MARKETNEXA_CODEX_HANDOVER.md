# MarketNexa C1 Handover — P1 Baseline and Migration 049 Proposal

**Updated:** 26 November 2026 (Perth)
**P1 branch:** `codex/p1-combined-through-048`
**Current source:** PR #97; combined application baseline through migration 048.
**Migration 049:** excluded; proposal-only. No implementation authorization.

## Executive summary

The combined C1 source is published as draft PR #97. It layers the reviewed PR #38 master-data work onto PR #40's migration package through 048 and preserves the migration and master-data test manifests. Pinned, factual API/transaction boundaries are documented in `docs/contracts/MARKETNEXA_SHARED_CONTRACTS_P1.md`. The source contract is not a new policy approval and identifies missing FastAPI adapters and Stocktake permission gaps.

The bounded migration 049 audit-bypass proposal is published separately as draft PR #98. It recommends removing authenticated direct settings-table UPDATE and routing allowed profile changes through an audited RPC, while preserving the GST registration workflow. It does not authorize implementation and does not validate migration 049 provenance.

## Decisions and controls

- Owner selected “Prepare the proposal” for PR #91's Medium audit-bypass finding. Migration 049 remains excluded from PR #97 and from the P1 migration chain.
- No migration history was rewritten; no data, hosted service, production system or live Sheet was accessed.
- No merge, deployment or real PostgreSQL migration/concurrency run was performed.
- PR #83's historical 18 November statement correction is published at `373d52c5c09528ff4e7691d4551f93d9c0d316c2`; the OA-06 packet and SEC-ARCH-01 evidence were preserved. C6 review is pending.

## P1 source lineage and tests

- PR #40 baseline: `ba978b8486d4979a4a5e5c064649b9a7fd150f75`.
- PR #38 integrated second parent: `9af44240f5363214e6b500c80258bedb58d8b23b` (PR #32/#33 lineage).
- Combined code/test merge: `a7cb4eb1d91c3c9ac9c63acc4a7754dbe9729178`.
- P1 contract documentation commits: `8469f9b`, whitespace cleanup `b430377`, Stocktake/API gap clarification `368fee2a1dd58800ff908d054faecf9c6df6ebd1`.
- Database PGlite suite on combined+PR84 overlay: 22 scripts, 647 summarized assertions passed; migrations 001–048 and PR #84 migration `202611180001` applied in synthetic PostgreSQL WASM. This is not PostgreSQL concurrency evidence.
- Python suite on combined+PR84 overlay: `py -3.14 -m pytest -q` — 309 passed.
- Combined P1 suite before the PR #84 overlay: Python 303 passed; frontend master-data 2/2; barcode 7/7; build passed; lint exited 0 with 9 existing warnings; `npm audit` reported 0 vulnerabilities; database suite 22 scripts passed through 048.
- Demo suite: 5/7; the same two synthetic PLA-rate fixture failures reproduced on unchanged PR #40 and are not caused by P1.

## Verification still outstanding

- Real local PostgreSQL upgrade and multi-session concurrency remain blocked because the existing password file does not match the new disposable database. `marketnexa_p1_combined_048_test` is separate and remains empty; `marketnexa_stage2_test` was not modified. Do not edit credentials or retry on another database without the correct safe credential setup.
- Connected local FastAPI/Auth/PostgREST/RLS and cross-tenant testing remains outstanding.
- Independent Codex 6 QA-06 is requested against the exact PR #97 head; full QA-06 cannot pass until real PostgreSQL concurrency and connected authorization evidence exist.
- Product catalogue file/path clearance requires C2 review. C4 and C5 should review the pinned read/transaction contracts. Issue #34 remains the coordination record.
- Current Stocktake route/UI only partially exposes the 042–048 database workflow. The code gates create/count to Owner/Admin and review/post/close/cancel to Admin only; the approved Staff count/submit and Owner/Admin approval expectations need C1/C5 reconciliation before connected acceptance. Location/transfer and template/recount/correction FastAPI routes are absent from this pinned source.
- PR #84 security behavior passed synthetic combined-source testing, but remains separate from PR #97 and does not constitute hosted or independent C6 acceptance.

## Files changed by this C1 task

- P1: `docs/contracts/MARKETNEXA_SHARED_CONTRACTS_P1.md`.
- Separate migration proposal: `docs/proposals/MIGRATION_049_AUDIT_BYPASS_PROPOSAL.md`.
- This consolidated handover.
- PR #83 correction: `MARKETNEXA_CODEX_HANDOVER.md` in its isolated PR #83 worktree only.

## Next steps

1. C6 exact-head review of PR #97 and separate review of PR #98 proposal; retain blocked status where real PostgreSQL/connected evidence is missing.
2. C2 reviews catalogue ownership; C4/C5 review their contract sections; record outcomes on Issue #34 without editing their worktrees.
3. Obtain a target-specific safe credential path for the disposable PostgreSQL database; then apply only the approved chain through 048 and run concurrent stock operations in isolation.
4. Keep PR #97 and #98 drafts. Do not merge, deploy, or include migration 049 without separate approval.
