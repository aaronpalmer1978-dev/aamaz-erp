# MarketNexa C1 Handover — P1 Baseline and Migration 049 Proposal

**Updated:** 26 November 2026 (Perth)
**P1 branch:** `codex/p1-combined-through-048`
**Current source:** PR #97; combined application baseline through 048, with a proposed Package A role-parity correction and forward migration 050 in this draft update.
**Migration 049:** excluded; proposal-only. No implementation authorization.

## Executive summary

The combined C1 source is published as draft PR #97. It layers the reviewed PR #38 master-data work onto PR #40's migration package through 048 and preserves the migration and master-data test manifests. Pinned, factual API/transaction boundaries are documented in `docs/contracts/MARKETNEXA_SHARED_CONTRACTS_P1.md`. The current proposed Package A correction adds v2 stocktake API adapters with Owner/Admin create and review/post/correction gates, authorised Staff count/submit gates, and migration 050 to apply Owner/Admin creation restrictions at the direct-RPC boundary. This remains pending independent C6 exact-head QA; no connected stock-effect acceptance is claimed.

The bounded migration 049 audit-bypass proposal is published separately as draft PR #98. It recommends removing authenticated direct settings-table UPDATE and routing allowed profile changes through an audited RPC, while preserving the GST registration workflow. It does not authorize implementation and does not validate migration 049 provenance.

## Decisions and controls

- Owner selected “Prepare the proposal” for PR #91's Medium audit-bypass finding. Migration 049 remains excluded from PR #97 and from the P1 migration chain.
- No migration history was rewritten; no data, hosted service, production system or live Sheet was accessed.
- Migration 050 is forward-only and targets migration 043's v2 create function. It renames the original SECURITY DEFINER implementation, revokes its direct execute grant from `PUBLIC`, `anon` and `authenticated`, and exposes a guarded same-signature wrapper requiring active Owner/Admin membership plus inventory `create` action. Migration 049 remains excluded.
- No merge, deployment or real PostgreSQL migration/concurrency run was performed.
- PR #83's historical 18 November statement correction is published at `373d52c5c09528ff4e7691d4551f93d9c0d316c2`; the OA-06 packet and SEC-ARCH-01 evidence were preserved. C6 review is pending.

## P1 source lineage and tests

- PR #40 baseline: `ba978b8486d4979a4a5e5c064649b9a7fd150f75`.
- PR #38 integrated second parent: `9af44240f5363214e6b500c80258bedb58d8b23b` (PR #32/#33 lineage).
- Combined code/test merge: `a7cb4eb1d91c3c9ac9c63acc4a7754dbe9729178`.
- P1 contract documentation commits: `8469f9b`, whitespace cleanup `b430377`, Stocktake/API gap clarification `368fee2a1dd58800ff908d054faecf9c6df6ebd1`.
- Database PGlite suite on combined+PR84 overlay: 22 scripts, 647 summarized assertions passed; migrations 001–048 and PR #84 migration `202611180001` applied in synthetic PostgreSQL WASM. This is not PostgreSQL concurrency evidence.
- Python suite on combined+PR84 overlay: `py -3.14 -m pytest -q` — 309 passed.
- Package A role-parity correction retest on this PR #97 worktree: all 22 database-manifest scripts passed through migration 050, with migration 049 absent; `py -3.14 -m pytest -q` — 311 passed; `py -3.14 -m pytest -q tests/test_inventory.py` — 24 passed. Database checks are PGlite synthetic tests; API checks mock RPC transport.
- Combined P1 suite before the PR #84 overlay: Python 303 passed; frontend master-data 2/2; barcode 7/7; build passed; lint exited 0 with 9 existing warnings; `npm audit` reported 0 vulnerabilities; database suite 22 scripts passed through 048.
- Demo suite: 5/7; the same two synthetic PLA-rate fixture failures reproduced on unchanged PR #40 and are not caused by P1.

## Verification still outstanding

- Real local PostgreSQL upgrade and multi-session concurrency remain blocked because the existing password file does not match the new disposable database. `marketnexa_p1_combined_048_test` is separate and remains empty; `marketnexa_stage2_test` was not modified. Do not edit credentials or retry on another database without the correct safe credential setup.
- Connected local FastAPI/Auth/PostgREST/RLS and cross-tenant testing remains outstanding.
- Independent Codex 6 QA-06 is requested against the exact PR #97 head; full QA-06 cannot pass until real PostgreSQL concurrency and connected authorization evidence exist.
- Product catalogue file/path clearance requires C2 review. C4 and C5 should review the pinned read/transaction contracts. Issue #34 remains the coordination record.
- At the previous published PR #97 head, v1 Stocktake API gates did not match the approved v2 role rules: Staff could not count/submit and Owner could not review/post. The proposed source now adds v2 adapters with matching API/RPC role and action gates; legacy v1 routes retain their old role behavior for compatibility. Location/transfer and template APIs remain outside this adapter. C6 exact-head review of migration 050 and the combined API/database contract is required before connected stock-effect acceptance.
- PR #84 security behavior passed synthetic combined-source testing, but remains separate from PR #97 and does not constitute hosted or independent C6 acceptance.

## Files changed by this C1 task

- P1: `docs/contracts/MARKETNEXA_SHARED_CONTRACTS_P1.md`.
- Current Package A correction paths: `backend/inventory.py`, `supabase/migrations/202611260050_stocktake_create_owner_admin_gate.sql`, `tests/test_inventory.py`, `tests/database/stocktake-workflow.test.mjs`, `tests/database/stocktake-corrections.test.mjs`, `tests/database/stock-tracking.test.mjs`, `tests/database/stock-locations-transfers.test.mjs`, and `docs/contracts/MARKETNEXA_SHARED_CONTRACTS_P1.md`.
- Separate migration proposal: `docs/proposals/MIGRATION_049_AUDIT_BYPASS_PROPOSAL.md`.
- This consolidated handover.
- PR #83 correction: `MARKETNEXA_CODEX_HANDOVER.md` in its isolated PR #83 worktree only.

## Next steps

1. Request C6 exact-head QA of the Package A role correction and migration 050. Do not proceed with connected stock-effect acceptance until the database authorization path is cleared.
2. C2 reviews catalogue ownership; C4/C5 review their contract sections; record outcomes on Issue #34 without editing their worktrees.
3. Obtain a target-specific safe credential path for the disposable PostgreSQL database; after C6 clears migration 050, apply the approved chain through 050 (excluding 049) and run concurrent stock operations in isolation.
4. Keep PR #97 and #98 drafts. Do not merge, deploy, or include migration 049 without separate approval.

## PR #115 local synthetic runtime handoff — 6 December 2026

**Current source:** PR #115 exact SHA `3e4f1332d8aa0435efedc1f802ce968c7eb80341`. This source includes C1 first-business setup migration 056 and C2 manual gross catalog amount migration 057; its local test migration boundary is 001–048, 050, 056, 057. Migration 049 and unavailable 051–055 are excluded. C6's scoped synthetic PASS is not connected browser acceptance.

The documentation-only bootstrap procedure is [`docs/LOCAL_SYNTHETIC_AUTH_BOOTSTRAP.md`](docs/LOCAL_SYNTHETIC_AUTH_BOOTSTRAP.md). Its 7 December update adds sanitized PowerShell URL/listener assertions, the exact selected migration filename/SHA-256 manifest check, a read-only database identity assertion template, and a synthetic Auth/PostgREST/database matching method. It does not create a local Supabase project or start services.

Read-only environment verification found Podman 6.1.4 and the existing `marketnexa-local` WSL machine running (8 CPU, 2 GiB RAM, 100 GiB disk), but no running containers. Supabase CLI is unavailable and this checkout has no `supabase/config.toml`. Ports 54321–54323, 8000 and 5173/5174 had no listeners. Native Windows PostgreSQL 17 is running on 5432 and was not touched. C8 separately reports no delegated Podman cgroup controllers and no swap; runtime feasibility remains unresolved. No local Auth/PostgREST/PostgreSQL project, owner identity or local key is verified. No migration, service startup, or test ran for this readiness task, and no `.env` content was read.

**Gate:** Do not run connected acceptance until a supported, resource-feasible local Auth/PostgREST/PostgreSQL runtime and safe migration procedure are available, a new synthetic confirmed Owner identity is provisioned locally, and all services are verified loopback-only. The frontend demo is not evidence of connected behavior. No hosted access, production data, real business values, merge or deployment was used.

**Remaining operator prerequisites:** C8 must supply the verified CLI/runtime/config and selective migration apply method, exact approved ports and database identity, synthetic local Auth user provisioning procedure, a local read-only database verifier role (or safe Auth-linkage alternative), and version-pinned non-destructive stop command. The PR #115 checkout has no Supabase CLI or `supabase/config.toml`; no exact Auth-admin or teardown command is claimed. The added checks remain templates until C8 establishes those values. No secrets or local `.env` contents were inspected.

### PR #115 offline migration source pin — 7 December 2026

The docs-only verifier is [`docs/scripts/verify_pr115_migration_manifest.ps1`](docs/scripts/verify_pr115_migration_manifest.ps1), with the exact 47-file list in [`docs/pr115-migration-manifest.tsv`](docs/pr115-migration-manifest.tsv). It pins application source `3e4f1332d8aa0435efedc1f802ce968c7eb80341` and the selected sequences 001–005, 010–048, 050, 056 and 057; 006–009 are absent, and 049/051–055 are excluded. The canonical Git-blob aggregate SHA-256 is `0588ae55a505583fcec8fb7ae64b9e5ca0d410b4f5d07e629d6c34e6737ae944` (sorted full migration paths, tab, lowercase raw Git-blob SHA-256; UTF-8/no BOM, LF, final LF). C6 independently confirmed the aggregate and first-row hash. Checkout-byte aggregate `f22df79c…` is line-ending dependent and is not the canonical value.

The verifier requires a clean exact application checkout and compares the tracked migration path set, raw Git blob hashes and canonicalized working-tree contents. It is offline source verification only. No migration was applied, no SQL or service was run, and no database/configuration/secrets were accessed. C6 exact-document verification remains requested against the new docs commit; connected local Auth/PostgREST/PostgreSQL acceptance remains blocked on C8's supported local runtime and selective migration procedure.
