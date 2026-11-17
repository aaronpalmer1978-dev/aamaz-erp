# MarketNexa Workstream Coordination

**Updated:** 17 November 2026
**Repository:** `aaronpalmer1978-dev/aamaz-erp` (private)
**Purpose:** Keep the five workstreams on a reviewed, versioned source baseline without assuming Codex sessions can message one another or share uncommitted files.

## Authoritative references

`AGENTS.md`, the approved specifications under `docs/requirements/`, `docs/requirements/DECISIONS_REQUIRED.md`, and the six living registers are authoritative. This coordination guide explains how work is handed between streams; it does not create or override business rules. Record new business decisions in the existing decision register only. Keep MarketNexa platform behavior tenant-configurable and AAMAZ values as AAMAZ tenant defaults.

## Workstream ownership

| Stream | Owner | Owns | Must coordinate before changing |
| --- | --- | --- | --- |
| Codex 1 | Core Platform, Administration, security and integration | Tenant/user/security contracts, shared API and database conventions, migration ordering, integration review | Any shared auth, audit, permission, cross-module event, tenant configuration or migration contract |
| Codex 2 | Products, Services, Customers and Suppliers | Master-data CRUD and source definitions | Physical inventory identity, universal UOM/conversion, service consumption, POS and accounting interfaces |
| Codex 3 | Help & Support / Support & Operations | Operator console, monitoring, diagnostics and recovery | Shared health/telemetry contracts and any production data access |
| Codex 4 | Market POS | POS browsing, offers, checkout, tenders, receipts and reconciliation | Inventory posting, payment/tender semantics, service usage, accounting events and reversal contracts |
| Codex 5 | Inventory & Stock Control | Opening stock, physical identities, stocktakes, locations, transfers and adjustments | Inventory API/RPC, UOM, reservations, correction, permission and audit contracts |

Codex 3's support responsibilities remain protected. Codex 5 is the Inventory implementation owner; its current source review does not itself authorize new Inventory implementation. Codex 1 owns shared-contract integration, not every module's feature implementation.

## Reviewed source baselines (17 November 2026)

| Purpose | Branch / commit | Review artifact | Scope and status |
| --- | --- | --- | --- |
| Existing shared development base | `codex/market-event-pos` at `19c8c3fa3b7591e613fe9e49e06feb8df8be4a4b` | PR #31 is the existing upstream stack | Base only; its draft status is not a merge. |
| Canonical shared physical inventory | `codex/shared-physical-inventory-baseline` at `03c4fadd27ad686b7fac9cdb3674d4bb8c5d973e` | [Draft PR #32](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/32) | One commit / 13 paths, migration 037, physical-item UUID, shared product aliases, one physical balance/event history. Exact-head validation: inventory API 16 passed; PGlite 422 assertions across 10 suites passed; frontend build and barcode 7 passed; lint passed with existing warnings. The unchanged demo suite has 2 baseline failures because the synthetic PLA rate effective 2026-11-09 is absent. PGlite is sequential and does not prove PostgreSQL concurrency. |
| Independent master-data pagination/email validation | `codex/master-data-list-pagination` at `c4b527814b03fd7333f107df3563ec216a42b470` | [Draft PR #33](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/33) | 12 reviewed paths, based directly on the shared development base. API tests 38 passed; paging tests 2 passed; frontend build passed; lint passed with existing warnings. No stock posting, schema or accounting changes. Original Codex 2 worktree remains unchanged. |
| Shared dependency tracking | Current open issue | [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34) | Tracks inventory, UOM, service-consumable, POS/tender and accounting-event contract work. |
| Codex 3 Support source review | Existing Codex 3 branch/dirty worktree; no publication commit | [Issue #36](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/36) | Focused Support API/PGlite/browser checks pass; C3 must review its exact path package. Keep inventory-control documents out of C3 scope. |

The complete current worktree manifests and per-stream local heads are in the local-only `MARKETNEXA_CODEX_HANDOVER.md`. Do not treat a local HEAD as published source. Do not publish that local report wholesale: it contains machine-specific paths. PR #32 is only the migration-037 milestone; later local migrations 038–049 are not in that PR. In particular, the Stage 2 stocktake/location source is not yet a published baseline.

### Integration findings and migration ordering

- The local C1 tree contains earlier timestamped migrations 033–036 that are not yet in GitHub's `codex/market-event-pos` base. PR #32 was tested against that base's 001–032 chain plus 037, but it is **not a migration-release order**. Keep 037 unapplied in any shared/local environment until 033–036 have been reviewed/published and the complete ordered chain has been validated. Do not repair migration history by rewriting old files.
- C2 PR #33 and C1's uncommitted TPL/identifier/variant work both touch `backend/products.py` and `frontend/src/components/ProductCatalog.tsx`. PR #33 is independently tested, but these paths must be reconciled on a reviewed integration branch and the combined suite rerun; do not merge the branches mechanically.
- The Stage 2 migrations 038–048 and their backend/UI/test changes remain in C1's dirty worktree. They are not published by PR #32; a separate path-level review and package is needed before Codex 5 can inspect the complete Stage 2 implementation.

Codex 3's existing `codex/support-operations` worktree remains dirty and uncommitted; its focused Support API test (11), local synthetic PGlite test (9) and loopback browser test (1) pass. Issue #36 requests C3 path-level review before publication. Codex 4's `marketnexa-pos-plan` checkout is detached at `0e6026a6c0e4c79695d1cd2fd0991990dc975290` with one untracked POS plan. Codex 5's existing checkout is detached at the same baseline and clean. Both may inspect PR #32; no existing checkout is to be reset or overwritten.

## Stable contracts and remaining gates

The following can be consumed as the current reviewed contract surface:

1. Resolve tenant and actor from authenticated membership context; never trust a client-provided tenant or role as authority.
2. Keep internal relationships on immutable tenant-scoped UUIDs; displayed SKUs and external identifiers are not foreign keys.
3. Migration 037 defines one canonical physical inventory UUID/balance/event history that multiple commercial product identities can share. Its PR is draft and unmerged.
4. Keep writes permission-checked, transactional, idempotent, audited and correctable through linked events; block unauthorized and negative-stock operations.
5. Product/customer/supplier CRUD can proceed independently when it creates no stock, payment or accounting effect.

The exact request/response and lifecycle contracts still need cross-owner review before dependent posting begins. Issue #34 records the list and reviewer gates: inventory writes and movement corrections beyond migration 037; global UOM/conversion; actual service-consumable capture; POS sale/tender/payment state and reversal; and the idempotent operational-to-accounting event. Related open policies remain in `DECISIONS_REQUIRED.md` (including D-05, D-06, D-07 and applicable variant/recipe decisions). Do not duplicate or re-ask approved D-08/D-18 or D-30 rules. Keep live posting disabled until the responsible API and database authorization, failure, retry, correction and reconciliation tests pass and required policy decisions are approved.

## GitHub issue and pull-request workflow

1. Before starting, read the current `main`/intended base, this guide, the six registers, relevant decision IDs, open dependency issues, and all relevant PR descriptions/checks. Capture branch, full HEAD SHA and `git status --short --untracked-files=all` for the worktree you own.
2. Open or update a dependency issue when work crosses a module boundary. State requesting stream, source baseline, exact contract/decision needed, safe independent work and test evidence. Reuse the existing issue rather than opening a duplicate.
3. Use a contract-change issue for API/RPC/schema/event changes. Name the contract owner and every consumer. Contract changes require Codex 1 review plus the owning domain stream; accounting/tax rules require the Owner's existing decision process.
4. Keep one feature branch per reviewable workstream package. Record full base/head SHAs, exact changed paths, migration impact, decisions and tests in the PR template. Stack a PR only when the dependency is explicit and the base branch is current.
5. Before staging, inspect the complete diff and untracked manifest. Scan selected files for secrets, environment credentials, business data, private workbook exports, generated artifacts and unrelated work. Stage explicit paths only. Never stage a mixed file wholesale unless the entire diff belongs to the authorized package.
6. Commit only reviewed and tested paths. Publish with a normal, non-force push to the private repository. Open a draft PR and request the named contract/domain review. Record tests by exact command and distinguish mocks/PGlite from PostgreSQL, hosted Auth/PostgREST and browser acceptance.
7. Keep PRs draft until review and acceptance criteria are met. No auto-merge, merge to `main`, production deployment, hosted database change or live data operation is permitted by this process.
8. On handover, publish the PR/issue links, exact commit and base, changed-path manifest, tests, remaining defects, decisions and next safe work. Update the six registers together when a milestone or feature status changes. Keep the single repository-root `MARKETNEXA_CODEX_HANDOVER.md` current for Owner review; scrub machine-specific paths before any GitHub publication.

Do not move, cherry-pick, merge or copy another worktree's dirty state wholesale. To publish work owned elsewhere, first obtain its path-level diff and source-owner review; create an isolated clean destination from the intended base and apply only the reviewed file/line changes, leaving the original worktree untouched.

## Parallel work that can proceed now

- Codex 2: independent product/customer/supplier CRUD and directory improvements in PR #33; no stock posting, UOM conversion, service consumption or accounting event changes.
- Codex 3: Support & Operations implementation and its isolated tests.
- Codex 4: POS process/source discovery, non-posting UI and contract tests against PR #32; do not invent tender, settlement, refund or stock-posting rules.
- Codex 5: read-only source inspection of PR #32 and its migration 037 tests; inventory feature implementation waits for its readiness and separate Owner authorization, and the unpublished 038–048 workflows must not be assumed available in the shared baseline.
- Codex 1: coordinate PRs/issues, resolve shared API contracts with owners, and perform bounded integration review. Keep cross-cutting migrations/security changes out of parallel feature branches without a reviewed contract issue.

An automated coordinator may later summarize changed paths, migration conflicts, missing contract reviews and failed CI. It must only notify/request review; it must never merge, publish credentials, change decisions or enable postings automatically.
