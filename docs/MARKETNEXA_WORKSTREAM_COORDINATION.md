# MarketNexa Workstream Coordination

**Updated:** 17 November 2026 (C2/C3 task and QA snapshot refreshed)
**Repository:** `aaronpalmer1978-dev/aamaz-erp` (private)
**Purpose:** Keep six Codex workstreams on a reviewed, versioned source baseline without assuming sessions can message one another or share uncommitted files. The central live queue is [`MARKETNEXA_CODEX_TASK_BOARD.md`](MARKETNEXA_CODEX_TASK_BOARD.md).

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
| Codex 6 | Independent QA, testing, security and release readiness | Independent review, regression/security evidence and QA outcomes | Exact source SHA, approved requirements, test environment and integration scope; does not implement fixes in another stream's worktree |

Codex 3's support responsibilities remain protected. Codex 5 is the Inventory implementation owner; its current source review does not itself authorize new Inventory implementation. Codex 1 owns shared-contract integration, not every module's feature implementation.

## Central Task Board, claims and independent QA

`docs/MARKETNEXA_CODEX_TASK_BOARD.md` is the current cross-stream snapshot. GitHub issues and PRs remain the authoritative individual task records. Before claiming work, each session reads the current board and linked record, verifies no active claim, branch/HEAD, dependencies and existing authorization, then comments with the stable task ID, workstream, branch/full SHA, bounded scope and timestamp. Progress and completion comments record paths/commit, exact tests/results, limitations, blockers and next action. Do not take over another stream's active task or unpublished dirty worktree.

Codex 6 independently claims eligible QA items and records Passed, Failed or Blocked directly against the exact reviewed SHA. A changed commit requires a new applicability check and, where affected, retest. Developers cannot mark their own package QA Passed; Codex 1 cannot suppress or override a QA finding. A failure remains linked to the developer's correction and Codex 6 retest. The task board must be read and updated at assignment completion; claim the next eligible authorized task while the session is still active, otherwise report that none is available. This is a handoff convention, not a background scheduler or proof that an idle session wakes automatically.

## Reviewed source baselines (17 November 2026)

| Purpose | Branch / commit | Review artifact | Scope and status |
| --- | --- | --- | --- |
| Existing shared development base | `codex/market-event-pos` at `19c8c3fa3b7591e613fe9e49e06feb8df8be4a4b` | PR #31 is the existing upstream stack | Base only; its draft status is not a merge. |
| Canonical shared physical inventory | `codex/shared-physical-inventory-baseline` at `d63fff023518d22fc915bd96974d6c54f7ae76e8` | [Draft PR #32](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/32) | Corrected migration 037; Codex 6 QA-03 scoped PASS for populated-history compatibility only (34 focused assertions: successful metadata backfill, rollback/trigger restoration, historical movement/audit preservation and repeatability). Preserve canonical physical UUID/shared aliases. PR #32 remains draft; this is not full 001-048 migration release, real PostgreSQL concurrency or hosted validation. |
| Independent master-data pagination/email validation | PR #33 current head `fee5811446b4d89b4b1a8b205eb02c10399d0233` (supersedes initial `c4b5278` and correction `296479d`) | [Draft PR #33](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/33) | Codex 6 QA-01/02 PASS for the declared migration-through-032 base, product projection and deterministic customer/supplier pagination. This resolves the earlier High schema-dependency and Medium pagination findings for that scoped package. Combined integration with PR #38 and the full migration chain remains pending; no stock posting or accounting changes. |
| C1/C2 combined application review source | `codex/pr32-pr33-integration-review` at `9af44240f5363214e6b500c80258bedb58d8b23b` (parents: PR #32 `d63fff023518d22fc915bd96974d6c54f7ae76e8` and PR #33 `fee5811446b4d89b4b1a8b205eb02c10399d0233`) | [Draft PR #38](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/38) | Review-only combined source. QA-06 remains BLOCKED; this merge commit is not accepted integration. It supplies the current read-only product and effective-price API source for C4 draft UI review. |
| Migration source chain through 048 | PR #40 exact head `ba978b8486d4979a4a5e5c064649b9a7fd150f75`, stacked on PR #32 `d63fff023518d22fc915bd96974d6c54f7ae76e8` | [Draft PR #40](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/40) | Codex 6 QA-08 scoped PASS for ordered synthetic PGlite replay (706 assertions / 21 scripts). Source package only; no real PostgreSQL concurrency, combined application acceptance or hosted validation. Migration 049 remains unverified/excluded. |
| C2-MASTER-02 customer/supplier CRUD regression tests | PR #42 head `ee75d3f418e6e0f605cf2ecd96f0d3c6b621e89d`, based on PR #33 `fee5811446b4d89b4b1a8b205eb02c10399d0233` | [Draft PR #42](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/42), [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34) | Test-only database package; Codex 6 QA-10 PASS for tenant isolation, authorization, audit privacy and rollback at this exact head. PGlite/local evidence only; not real-PostgreSQL concurrency, hosted acceptance or integrated application functionality. |
| C2-MASTER-03 accessibility dialogs | PR #43 exact head `99ad2b22649af4f7fe4dc0c6966572d965cddda5`, based on PR #33 `fee5811446b4d89b4b1a8b205eb02c10399d0233` | [Draft PR #43](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/43), [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34) | Independent QA remains pending at this exact SHA; PR explicitly requests Codex 6 review. Issue reports 8 focused frontend tests, backend 41, lint/build with 9 pre-existing unrelated warnings and 6/6 checks. CI is not independent QA or integration. |
| C2-MASTER-04 search debounce | PR #47 exact head `8e9e6c17b2eb6487f0d6405c4d61663d4b08b34e`, based on PR #43 `99ad2b22649af4f7fe4dc0c6966572d965cddda5` | [Draft PR #47](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/47), [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34) | Development complete; Codex 6 QA pending at exact head. 250 ms debounce, stale-request invalidation, page reset, timer cancellation; 10 frontend tests, backend 41, lint/build with 9 unrelated existing warnings, 6/6 checks. No API/schema/permission/stock/accounting change. |
| C3-SUPPORT-02 — Support loading/failure feedback | PR #44 exact head `026256d56c2853140839eac7cbe5353376b8ec68`, based on PR #37 `59a279c9dd78df5648d1caec2ff98132e83621c0` | [Draft PR #44](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/44), [Issue #36](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/36) | Codex 6 scoped PASS: backend/security 53, Support PGlite 9, browser 2, build/lint pass (9 pre-existing warnings outside Support), 6/6 CI. One Low: article/announcement empty messages can show during loading/failure. Correct and request exact-head retest; not full integration or hosted acceptance. |
| Shared dependency tracking | Current open issue | [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34) | Tracks inventory, UOM, service-consumable, POS/tender and accounting-event contract work. |
| Codex 3 Support source review | Existing Codex 3 branch/dirty worktree; no publication commit | [Issue #36](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/36) | Focused Support API/PGlite/browser checks pass; C3 must review its exact path package. Keep inventory-control documents out of C3 scope. |

The complete current worktree manifests and per-stream local heads may include local-only paths and must not be published wholesale. Do not treat a local HEAD as published source. PR #32 is only the migration-037 milestone. PR #40 publishes the exact-path migration source for 033–036 and 038–048 and has a scoped QA-08 pass for synthetic PGlite replay; it remains a draft source package, not an integrated Stage 2 application baseline. QA review of PR #35 did not locate replayable migration-049 SQL in the reviewed source tree or published Git history. The local acceptance register records an application of a migration named 049, but exact SQL/source provenance is unverified; do not claim a reproducible chain through 049 until it is found and reviewed.

### Integration findings and migration ordering

- The local C1 tree contains earlier timestamped migrations 033–036 that are not yet in GitHub's `codex/market-event-pos` base. PR #32 was tested against that base's 001–032 chain plus 037, but it is **not a migration-release order**. Keep 037 unapplied in any shared/local environment until 033–036 have been reviewed/published and the complete ordered chain has been validated. Do not repair migration history by rewriting old files.
- C2 PR #33 and C1's uncommitted TPL/identifier/variant work both touch `backend/products.py` and `frontend/src/components/ProductCatalog.tsx`. PR #33 is independently tested, but these paths must be reconciled on a reviewed integration branch and the combined suite rerun; do not merge the branches mechanically.
- PR #40 publishes the path-limited migration source for 038–048 (alongside 033–036) and is QA-08 PASS for synthetic source replay. It does not publish/integrate the complete Stage 2 backend/UI/test implementation or establish real PostgreSQL concurrency; Codex 5 may inspect the published source but must not infer implementation authorization.

Codex 3's existing `codex/support-operations` worktree remains dirty and uncommitted; its focused Support API test (11), local synthetic PGlite test (9) and loopback browser test (1) pass. Issue #36 requests C3 path-level review before publication. Codex 4's `marketnexa-pos-plan` checkout is detached at `0e6026a6c0e4c79695d1cd2fd0991990dc975290` with one untracked POS plan; it is preserved. For authorized code work, create a separate clean worktree from the published PR #38 exact head `9af44240f5363214e6b500c80258bedb58d8b23b` rather than resetting or overwriting that checkout. Codex 5's existing checkout is detached at the same baseline and clean. Both existing checkouts may inspect the published source; neither is to be reset or overwritten.

## Stable contracts and remaining gates

The following can be consumed as the current reviewed contract surface:

1. Resolve tenant and actor from authenticated membership context; never trust a client-provided tenant or role as authority.
2. Keep internal relationships on immutable tenant-scoped UUIDs; displayed SKUs and external identifiers are not foreign keys.
3. Migration 037 defines one canonical physical inventory UUID/balance/event history that multiple commercial product identities can share. Its PR is draft and unmerged.
4. Keep writes permission-checked, transactional, idempotent, audited and correctable through linked events; block unauthorized and negative-stock operations.
5. Product/customer/supplier CRUD can proceed independently when it creates no stock, payment or accounting effect.

The exact request/response and lifecycle contracts still need cross-owner review before dependent posting begins. Issue #34 records the list and reviewer gates: inventory writes and movement corrections beyond migration 037; global UOM/conversion; actual service-consumable capture; POS sale/tender/payment state and reversal; and the idempotent operational-to-accounting event. Related open policies remain in `DECISIONS_REQUIRED.md` (including D-05, D-06, D-07 and applicable variant/recipe decisions). Do not duplicate or re-ask approved D-08/D-18 or D-30 rules. Keep live posting disabled until the responsible API and database authorization, failure, retry, correction and reconciliation tests pass and required policy decisions are approved.

## POS draft read contract, Services dependency and Opening Stock readiness - 17 November 2026

### Exact available POS read surface (reviewed in PR #38 `9af44240f5363214e6b500c80258bedb58d8b23b`)

- `GET /api/business/{business_id}/products` returns active business products with immutable product UUID, SKU, name, base unit, stock tracking and canonical `inventory_item_id`; the list is tenant scoped, authenticated and guarded by `inventory_products` view permission. Price is not included in this projection.
- `GET /api/business/{business_id}/products/{product_id}/pricing/current?as_of=YYYY-MM-DD` checks the active product, calls `aamaz_get_effective_business_product_price`, and may return `price: null`. It is a read surface only; it does not determine tax or create a sale.
- `POST /api/business/{business_id}/sales/orders` creates a durable order through `aamaz_create_sales_order`; `POST /api/business/{business_id}/market/events/{event_id}/sales` creates a durable pending event sale. Existing connected `MarketPOS.tsx` uses the market-event write endpoint. These writes are outside the unsaved-draft task.

### C4 bounded implementation package

Codex 4 may implement a product catalog/cart-style **preview** using only the two authenticated GET surfaces above. Keep state in component memory; no local/session storage, no server draft, no transaction endpoint, no tender/payment/receipt, no Services, no price/tax calculation, no inventory reservation/deduction, and no accounting event. Treat null price and API errors explicitly. Label the screen as an unsaved preview, not a completed checkout. Test tenant/auth/read failures and assert the preview makes no writes. Codex 4's detached `marketnexa-pos-plan` tree and untracked plan are preserved; new code belongs in a separate worktree from PR #38's published head. This does not resolve QA-06 or authorize posting.

### C2 canonical Services contract request

No `business_services` table or service-specific backend API was found in the reviewed source. Codex 2 owns the canonical schema/API proposal; record it on Issue #34 and obtain C1 (tenant/security/audit), C4 (POS consumption) and C5 (inventory-consumable relationship) review before implementing that dependency. The proposal must preserve service identity and tenant isolation and keep revenue separate from fulfillment/consumable use. Tax, inventory valuation and accounting policy remain governed by the approved decision register and are not inferred here.

### C5 Opening Stock readiness boundary

The canonical physical inventory identity, product mapping and explicit base unit are reusable identity contracts. The reviewed API has stock/movement/stocktake surfaces and a general adjustment write path, but no dedicated Opening Stock lifecycle. Do not repurpose adjustments or stocktakes as initial balances. Codex 5 may document required opening quantity, unit, location, audit, idempotency, authorization, reconciliation and acceptance contracts; Inventory implementation/posting remains unapproved pending its separate Owner gate.

Issue #34 remains the integration record for location-aware balances, UOM/conversion, service consumables, POS tender/payment/reversal and operational-to-accounting events. No unresolved accounting or tax policy is decided by this source handover.

## Approved Requirements Library, shared CDR submissions and Development Monitor

The Owner-approved MarketNexa Requirements & Decisions Library is at PR #39 exact baseline f4f9e78337343c4b6839e35a039a34835512cdd9; approval is recorded at [comment #6940803040](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/39#issuecomment-6940803040). Use the [shared CDR register](https://github.com/aaronpalmer1978-dev/aamaz-erp/blob/codex/marketnexa-requirements-library-20261117/docs/requirements/library/CODEX_DECISION_REQUESTS.md) for genuine unresolved Owner decisions, and preserve exact approval/provenance links. PR #39 remains draft/unmerged while its two QA-09 Low documentation findings are corrected. CDR-20261117-001 remains Awaiting Owner. Do not reopen approved policy because technical detail, evidence or professional approval is incomplete.

Codex 1–6 can submit a proposed decision by posting a structured “CDR REQUEST” comment on the existing [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34). Include the exact Owner question, evidence/source and current behavior, already-approved policy and provenance, affected modules, recommendation, alternatives/consequences, priority, and whether safe work can continue. Codex 1 checks for duplicates/previous approvals, assigns the next ID and links the issue in the canonical register via a reviewed documentation change; do not create duplicate CDRs. Only the Owner resolves a business policy. Implementation blockers and accountant/legal sign-off are recorded in their respective registers rather than mislabeled as Owner policy decisions.

The Development Monitor reads: (1) the CDR register for new requests and status; (2) Issue #34 and linked issues for evidence/dependencies; (3) this Task Board for blocked work and safe next tasks; and (4) linked Owner comments/PRs for approvals. It is read-only: it may report or request review, but cannot approve, close, prioritize, interpret or change a decision.

## GitHub issue and pull-request workflow

1. Before starting, read the latest published Task Board, intended base, this guide, the six registers, relevant decision IDs, open dependency issues, and relevant PR descriptions/checks. Capture branch, full HEAD SHA and `git status --short --untracked-files=all` for the worktree you own.
2. Open or update a dependency issue when work crosses a module boundary. State the stable Task Board ID, requesting stream, source baseline, exact contract/decision needed, safe independent work and test evidence. Apply the `coordination` label. Reuse the existing issue rather than opening a duplicate.
3. Use a contract-change issue for API/RPC/schema/event changes. Name the contract owner and every consumer. Contract changes require Codex 1 review plus the owning domain stream; accounting/tax rules require the Owner's existing decision process.
4. Keep one feature branch per reviewable workstream package. Record full base/head SHAs, exact changed paths, migration impact, decisions and tests in the PR template. Stack a PR only when the dependency is explicit and the base branch is current.
5. Before staging, inspect the complete diff and untracked manifest. Scan selected files for secrets, environment credentials, business data, private workbook exports, generated artifacts and unrelated work. Stage explicit paths only. Never stage a mixed file wholesale unless the entire diff belongs to the authorized package.
6. Commit only reviewed and tested paths. Publish with a normal, non-force push to the private repository. Open a draft PR and request the named contract/domain review. Record tests by exact command and distinguish mocks/PGlite from PostgreSQL, hosted Auth/PostgREST and browser acceptance.
7. Keep PRs draft until review and acceptance criteria are met. No auto-merge, merge to `main`, production deployment, hosted database change or live data operation is permitted by this process.
8. On handover, publish the PR/issue links, exact commit and base, changed-path manifest, tests, remaining defects, decisions and next safe work. Update the six registers together when a milestone or feature status changes. Keep the single repository-root `MARKETNEXA_CODEX_HANDOVER.md` current for Owner review; scrub machine-specific paths before any GitHub publication. Read the current Board at the end, update the task record, claim the next eligible authorized task if the session remains active, and continue where safe.

Do not move, cherry-pick, merge or copy another worktree's dirty state wholesale. To publish work owned elsewhere, first obtain its path-level diff and source-owner review; create an isolated clean destination from the intended base and apply only the reviewed file/line changes, leaving the original worktree untouched.

## Parallel work that can proceed now

- Codex 2: PR #33's earlier High schema-dependency and Medium pagination findings are resolved for scoped QA-01/02 at `fee5811`; C2-MASTER-02 has QA-10 PASS at PR #42 `ee75d3f`. C2-MASTER-03 PR #43 `99ad2b22649af4f7fe4dc0c6966572d965cddda5` and C2-MASTER-04 PR #47 `8e9e6c17b2eb6487f0d6405c4d61663d4b08b34e` are development-complete and each requests exact-head Codex 6 QA. C2's next safe contract deliverable is a versioned canonical Services schema/API proposal on Issue #34 for C1/C4/C5 review; no Services implementation until approval. No stock posting, UOM conversion, service consumption or accounting-event changes until contracts are approved.
- Codex 3: continue Support & Operations, but publish only its reviewed path manifest and exclude `docs/inventory-control/`; preserve the dirty worktree.
- Codex 4: implement the authorized product-only checkout-draft preview against PR #38 `9af44240f5363214e6b500c80258bedb58d8b23b`: authenticated GET product list plus effective-price GET; only in-memory unsaved state, no POST, browser storage or transaction writes. Services wait for C2 canonical schema/API proposal. Do not invent tender, settlement, refund, stock-posting or accounting rules.
- Codex 5: read-only source inspection of PR #32 and PR #40 (including migration 037 tests and the published 033–036/038–048 source package); assess Opening Stock readiness. Inventory feature implementation waits for readiness and separate Owner authorization; PR #40 is not an integrated Stage 2 application baseline.
- Codex 1: coordinate PRs/issues, resolve shared API contracts with owners, and perform bounded integration review. Keep cross-cutting migrations/security changes out of parallel feature branches without a reviewed contract issue.
- Codex 6: select eligible QA from the independent queue, comment a source-SHA-specific claim, and own QA outcomes and retests; no finding may be silently downgraded by a developer.

An automated coordinator may later summarize changed paths, migration conflicts, missing contract reviews and failed CI. It must only notify/request review; it must never merge, publish credentials, change decisions or enable postings automatically.
