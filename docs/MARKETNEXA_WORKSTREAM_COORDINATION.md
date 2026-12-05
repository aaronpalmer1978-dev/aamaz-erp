# MarketNexa Workstream Coordination

**Updated:** 5 December 2026 (current QA/source snapshot refreshed; older snapshots retained as history)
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

## Standing development cadence (Owner-approved, 17 November 2026)

The Owner approved a continuous, coordinated six-workstream operating model at [Issue #34 comment #6950165454](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-6950165454). This is a **process instruction only**; it does not grant additional implementation, posting, integration, security, production, merge or deployment rights. The repository-wide instruction is in `AGENTS.md`.

1. **Claim and deliver:** Before code changes, verify the current source/head, applicable approved scope and exclusive task claim in linked GitHub records. Each Codex 2–5 implementation owner completes a bounded change, runs local synthetic tests, publishes a draft PR and requests Codex 6 review.
2. **Maintain parallel momentum:** Waiting for independent QA of one published package does not, by itself, block a different already-authorised, non-overlapping task. Claim the next eligible task and preserve stacked PR dependencies and exact heads. If no such scope exists, report a true blocker; do not manufacture a task or skip a claim.
3. **Independent QA loop:** Codex 6 claims an exact SHA, independently reproduces applicable evidence, records the result, and routes findings to the responsible stream. Implementers fix findings without self-marking QA passed; changed heads require applicability review and retest.
4. **Direct coordination:** Codex 1 maintains shared contracts, reviewed source handovers and task-board/QA alignment. Use Issue #34, domain issues and PRs to exchange technical status, not repeated Owner-mediated messages. Missing GitHub permissions must be declared, not bypassed; an authorised coordinator can publish provided versioned evidence.
5. **Owner escalation:** Escalate only Owner business decisions, new scope/authorisation gates, material security/compliance concerns, or technical blockers that cannot be resolved within existing authority. Never reopen approved policy solely because design or implementation is unfinished.
6. **Safety and honest session state:** No unapproved stock, tender, payment, accounting or valuation posting, shared production API/migration, hosted or real tenant data, merge or deployment. Local Codex sessions must actually be running; GitHub updates never wake them. Report completion, QA, remaining blockers and decisions succinctly.

## Automatic QA-to-owner correction and next-task handoff (Owner approved, 17 November 2026)

Applies to Codex 1–6 under the standing development model. The mechanism is GitHub-recorded coordination between **active** local sessions, **not** automatic execution by Codex 6 and not additional permission for implementation or deployment.

1. **Submission:** Domain owner publishes a draft PR with changed-path manifest, base/commit SHA, test results, known limitations and a precise Codex 6 independent QA request. An uncommitted local worktree is not a submission; the owner must safely commit/publish before QA can evaluate it.
2. **Independent assessment:** Codex 6 verifies the exact source SHA and authorised scope, reproduces relevant tests/security/tenant checks, and posts an exact-head **QA PASS (scoped)**, **CORRECTIONS REQUIRED** or **BLOCKED** disposition. Include severity, file/line or reproduction evidence, responsible workstream, prerequisites and retest requirements.
3. **Correction routing:** On errors, Codex 6 comments on the original PR and appropriate Issue #34/domain issue and requests correction by that feature's owning Codex. C1/Core, C2/Master Data, C3/Support, C4/POS and C5/Inventory fix their own code in isolated worktrees and publish a new source commit with tests. Codex 6 never fixes another workstream's application files or reclassifies a failing review as accepted.
4. **Retest and closure:** Codex 6 reviews the exact changed head, posts the disposition and closes individual findings only after independent verification; previous exact-head QA outcomes remain recorded as history. Codex 1 synchronises the current Task Board and acceptance evidence without overriding Codex 6's outcome.
5. **Continue development:** After passing a scoped QA review, the original workstream can claim and implement its **next already-approved, nonoverlapping, unblocked task** while its local session runs. Separate authorised tasks can also proceed while an earlier PR awaits QA, but do not create an unsafe overlap with pending corrections or stacked dependencies.
**Blocker reporting and ownership:** Every substantive blocker—QA defects, failed tests, local Git publication, cross-stream contracts, absent integration evidence, security/compliance risks and Owner-gated decisions—must be linked to the responsible task PR/Issue #34 and made visible to Codex 6. Include task ID, affected exact SHA or uncommitted state, severity, evidence, owner, dependency and required next action. Codex 6 maintains independent status/QA visibility and verifies applicable fixes, not ownership of unrelated implementation, Core integration or Owner approval. Codex 1 coordinates shared-technical blockers; Codex 2–5 own their corrections/publication; Development Management/Owner handles new scope and business approvals. Never report a blocked item as QA passed or as authorised to proceed merely because it has been assigned.

6. **Stop/escalate only on genuine limits:** No eligible task means no self-authorised new scope. Escalate business/policy decisions, new implementation gates, material security concerns or irresolvable blockers to Owner/Development Management. QA PASS does not approve merge, shared contract integration, live stock/payment/accounting posting, hosted access or deployment.
7. **Communication reality:** A published GitHub comment can queue a finding or next task but cannot wake an inactive local Codex process. If issue access is absent, use a precise authenticated coordinator publication packet; no access-control bypass.

**Historical specific handover (superseded):** An earlier snapshot described C5-INV-03 as an unpublished dirty worktree. It has since been published as PR #59 at `51afacb3e7108064157976c544064235165b33b9`; Codex 6's exact-head result is Corrections Required — Medium plus a separate Low. See the latest live snapshot at the end of this document. This history does not authorize posting.

## Self-service blocker handling and escalation boundaries (Owner approved, 17 November 2026)

The original workstream owns routine repair and publication. Codex 1 is **not** the first-line help desk for Codex 2–5 local failures. Codex 6 maintains independent QA and blocker visibility; Development Management's authenticated publication channel can record already-approved handovers without requiring Codex 1 to fix local problems.

| Blocker | First responsible actor | Independent verification / escalation |
| --- | --- | --- |
| Module bug, regression, lint/test failure, missing evidence | Original implementing Codex | Codex 6 independently retests exact new head and tracks finding |
| Detached HEAD, local commit failure, safe branch creation, clean-worktree publication, own browser tab cleanup | Codex that owns the local worktree | Provide specific Git command/error and safe evidence; publication coordinator only if authenticated GitHub actions unavailable |
| GitHub issue 404 / absent `gh` / missing PR write capability | Owning Codex explores already-authorised Git remote/connector workflow without new privileges; if still blocked, produces full handover | Authenticated Development Management coordinator records claims/PR/QA handovers; Codex 1 only if source/shared coordination conflict exists |
| Shared migration, tenant authentication, cross-module API, permissions or integration conflict | Codex 1 coordinates with affected workstream owners | Codex 6 tracks and independently tests affected acceptance claims |
| New feature implementation, business rule, posting, hosted access or deployment gate | Owner via Development Management | Do not begin restricted operation without explicit approval |

All substantive blockers are recorded against the relevant PR/Issue #34 with owner, source SHA (or explicit uncommitted status), reproducible evidence, severity and required next step so Codex 6 can follow them. A blocking status is not itself permission for another workstream to edit a local dirty checkout. Fixes are published as exact-source commits in draft PRs, then independently retested. Local inactive Codex processes are not started by notifications. Never invent a next task merely to keep a session running.

**Historical C5 example (superseded):** C5-INV-03's earlier detached-worktree publication blocker is resolved. Its current exact head and independent QA disposition are recorded in the live snapshot at the end of this document. No other workstream should take over Codex 5's source worktree.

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
| C2-MASTER-03 accessibility dialogs | PR #43 exact head 99ad2b22649af4f7fe4dc0c6966572d965cddda5, based on PR #33 fee5811446b4d89b4b1a8b205eb02c10399d0233 | [Draft PR #43](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/43), [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34) | Codex 6 scoped QA PASS, confirmed in Issue #34 comment #6950915850. 8 focused frontend tests, backend 41, 6/6 checks, lint/build are source-reported evidence; no combined integration. |
| C2-MASTER-04 search debounce | PR #47 current head `1951ce1351e1158ce31d32f2e1db1e2522cb7ca6`, based on PR #43 `99ad2b22649af4f7fe4dc0c6966572d965cddda5` | [Draft PR #47](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/47), [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34) | Codex 6 scoped QA PASS #6994736393 at this exact head. 11 focused frontend tests passed; inherited dependency-audit/CI and combined integration gates remain open. No API/schema/permission/posting change is claimed. |
| C3-SUPPORT-02 — Support loading/failure feedback | Current PR #44 head `a17cb4cbbc7602b25d000befe0fa5e1d43440956` | [Draft PR #44](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/44), [Issue #36](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/36) | C6 scoped PASS #6995446578 closes the browser-readiness Low at this exact head; local synthetic browser suite 3/3 only. No integration/hosted acceptance. |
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

C1 has reviewed PR #38 at exact head `9af44240f5363214e6b500c80258bedb58d8b23b` and issued the bounded POS handover on Issue #34. Codex 4 may implement a product-only in-memory **preview** using only the two authenticated GET surfaces above. Keep state in component memory; no local/session storage, no server draft, no transaction endpoint, no tender/payment/receipt, no Services, no price/tax calculation, no inventory reservation/deduction, and no accounting event. Treat null price and API errors explicitly. Label the screen as an unsaved preview, not a completed checkout. Test tenant/auth/read failures and assert the preview makes no writes. Codex 4's detached `marketnexa-pos-plan` tree and untracked plan are preserved; create a separate worktree only after Codex 4 posts an Issue #34 claim. This does not resolve QA-06 or authorize posting.

### C2 canonical Services contract request

No `business_services` table or service-specific backend API was found in the reviewed source. Codex 2 owns the canonical schema/API proposal; record it on Issue #34 and obtain C1 (tenant/security/audit), C4 (POS consumption) and C5 (inventory-consumable relationship) review before implementing that dependency. The proposal must preserve service identity and tenant isolation and keep revenue separate from fulfillment/consumable use. Tax, inventory valuation and accounting policy remain governed by the approved decision register and are not inferred here.

### C5 Opening Stock readiness boundary

The canonical physical inventory identity, product mapping and explicit base unit are reusable identity contracts. The reviewed API has stock/movement/stocktake surfaces and a general adjustment write path, but no dedicated Opening Stock lifecycle. Do not repurpose adjustments or stocktakes as initial balances. C5-INV-01 remains read-only. Separately, Owner-authorised C5-INV-02 permits only synthetic local Opening Stock draft/validation/review UI and automated tests, published at PR #48 current head `0e6ec6f35f13baa6d00c08cc398bb0beb8b7b0a5`; Codex 6 found a selected-tenant draft-list isolation defect and separate Low findings. No stock posting, valuation, accounting or integration is authorized by this limited task.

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
### Historical live development snapshot — superseded by current QA reconciliation below (17 November 2026)
This snapshot supersedes earlier current-status prose above; historical QA results remain scoped to their exact heads. All PRs below remain draft/unmerged.

| Workstream item | Exact head / status | Next safe step |
|---|---|---|
| PR #35 / QA-07 | C6 scoped documentation PASS #6203507200 at exact head `6d7135f92f1230bc01966e69aa05d71eecc83fc3`; clarification #7439250392 closes Medium #6952214189 for that SHA. Prior PASS at a86542d remains exact-SHA scoped. | This later documentation synchronization requires exact-head applicability review; PR-description Low remains closed. |
| PR #43 / C2-MASTER-03 | `99ad2b22649af4f7fe4dc0c6966572d965cddda5` — scoped QA PASS, Issue #34 comment #6950915850. | Integration remains a separate gate. |
| PR #47 / C2-MASTER-04 | 1951ce1351e1158ce31d32f2e1db1e2522cb7ca6 — C6 scoped PASS #6994736393. | Inherited dependency-audit/CI and integration remain separate gates. |
| PR #49 / C2-SERVICES-01 | `fc1466ec26fa64c1b1f0e5472d2351780081aa0f` — v0.2 proposal/fixture only. C4 review is incorporated; C1 directional review posted in comment #6952564139; C5 review remains outstanding. Codex 6 reported Corrections Required — Low for positive-amount wording vs unresolved zero-price policy at comment #6952337221. | C2 should clarify the candidate constraint without deciding zero-price policy and request exact-head retest. Align permissions to the generic registry; do not add unregistered services_catalog.* keys or implement runtime schema/API before contract approval. Correct “Codex 7” references to Mod 7 tax owner. |
| PR #51 / C2-MASTER-05 | `e28dd626aaf4e7581d8242998d68a90f95c48ecf` — developer evidence 14/14 tests, build/lint, 6/6 CI; QA pending. | Codex 6 exact-head review. |
| PR #55 / C2-MASTER-06 | `13b3b4a87bbca3a53bebe4bedb0dea01a6143700` — developer evidence frontend 17/17, backend 26/26, build/lint; QA pending. | Codex 6 exact-head review. |
| PR #44 / C3-SUPPORT-02 | Correction `0c2974867b63f3a25cbf520744e4632213e94d87`; original empty-state Low closed by Codex 6. A distinct browser-suite reliability Low remains open (comment #6950040260). | Preserve separate finding; suite reliability remains with Codex 3/6. |
| PR #46 / C3-SUPPORT-03 | 3d966a3bcdfa3892f25f4b4792ad3c4420c5297e — C6 scoped PASS #6202925951; current base #44 a17cb4cbbc7602b25d000befe0fa5e1d43440956. | Exact-head/local synthetic scope only; no hosted or integration acceptance. |
| PR #50 / C3-SUPPORT-04 | `8440d072c3486f086e93252ead08384b01d75eec` — QA pending. | Codex 6 exact-head review. |
| PR #53 / C3-SUPPORT-05 | `51c4a869c4bc70f20c49d97f159c0c913c755aae` — QA pending. | Codex 6 exact-head review. |
| PR #48 / C5-INV-02 | `0e6ec6f35f13baa6d00c08cc398bb0beb8b7b0a5` — Corrections Required, Medium selected-tenant draft-list isolation plus separate Low findings (comment #6951430306). | Codex 5 correct and request exact-head retest; no posting. |
| PR #59 / C5-INV-03 | da10be78f5609ce7a4f4cc5aaf2287fe1c700942 — C6 scoped PASS #6994785218 addresses earlier findings #6952051528 for bounded local synthetic scope. | Posting, valuation, hosted acceptance and integration remain outside this PASS. |
| PR #52 / C4-POS-01 | `6c418cfdd0b5b1b5fe751e212090034b3f1e2b12` — product-only, memory-only preview; exact-head QA pending. Developer's demo suite reported 5/7, with two synthetic costing fixture failures reproduced on base. | Codex 6 review; no persistence or posting. |
| PR #57 / C4-POS-02 | `e7c59711103c6dc5b394e98d31cd216f92b4ff91` — preview hardening; developer reports 9/9 POS, build/lint and 6/6 CI; QA pending. | Codex 6 exact-head review. C4-POS-03 remains Owner-approved and ready to claim. |

QA-05 PR #37's scoped CI correction PASS is retained; the Owner confirms its separate Low metadata issue is closed, but no new PR #37 SHA is claimed. QA-06 remains BLOCKED on compatible combined source, real PostgreSQL concurrency, connected API tests and contract-owner/Codex 6 review. QA-08 is a migration-source/replay pass through 048 only; migration 049 remains unverified. No full integration, hosted acceptance, merge or deployment is claimed.

- Codex 2: PR #33's earlier High schema-dependency and Medium pagination findings are resolved for scoped QA-01/02 at `fee5811`; C2-MASTER-02 has QA-10 PASS at PR #42 `ee75d3f`. PR #43/#47 have scoped QA PASS; PR #51/#55 await exact-head QA. PR #49 is proposal v0.2 at `fc1466e`; Codex 6 found a Low zero-price wording correction (comment #6952337221), C1 posted directional review (#6952564139), and C5 review remains open. C2's next safe action is to clarify the proposal without resolving zero-price policy and request exact-head QA; no Services implementation until approval. No stock posting, UOM conversion, service consumption or accounting-event changes until contracts are approved.
- Codex 3: PR #46 current head `3d966a3bcdfa3892f25f4b4792ad3c4420c5297e` has C6 scoped PASS #6202925951 on base PR #44 `a17cb4cbbc7602b25d000befe0fa5e1d43440956`. PRs #50 (`8440d072c3486f086e93252ead08384b01d75eec`) and #53 (`51c4a869c4bc70f20c49d97f159c0c913c755aae`) still await exact-head QA. PR #44's browser-readiness Low is closed at its current head. Coordinate through Issue #36; no Inventory files.
- Codex 4: C4-POS-01/PR #52 `6c418cfdd0b5b1b5fe751e212090034b3f1e2b12` and C4-POS-02/PR #57 `e7c59711103c6dc5b394e98d31cd216f92b4ff91` are published, product-only/non-posting, and awaiting exact-head QA. C4-POS-03 is Owner-approved and ready for an exclusive claim; it remains an in-memory preview with no sales/tender/receipt/tax/stock/accounting posting or persistence.
- Codex 5: C5-INV-01 remains read-only readiness. PR #48 / C5-INV-02 `0e6ec6f35f13baa6d00c08cc398bb0beb8b7b0a5` has Corrections Required — Medium for selected-tenant draft-list isolation plus separate Low findings. PR #59 / C5-INV-03 current head `da10be78f5609ce7a4f4cc5aaf2287fe1c700942` has C6 scoped PASS #6994785218 resolving the prior correction findings for bounded synthetic scope. The PR #59 QA correction dependency on C5-INV-04 is cleared; no active claim is inferred. No stock posting, valuation or integration.
- Codex 1: coordinate PRs/issues, resolve shared API contracts with owners, and perform bounded integration review. Keep cross-cutting migrations/security changes out of parallel feature branches without a reviewed contract issue.
- Codex 6: select eligible QA from the independent queue, comment a source-SHA-specific claim, and own QA outcomes and retests; no finding may be silently downgraded by a developer.

An automated coordinator may later summarize changed paths, migration conflicts, missing contract reviews and failed CI. It must only notify/request review; it must never merge, publish credentials, change decisions or enable postings automatically.

## Current QA-07 source reconciliation — corrected 5 December 2026

This current verified snapshot addresses Codex 6's [QA-07 finding #6952214189](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/35#issuecomment-6952214189). Earlier snapshots remain historical and are superseded where they conflict with the exact live records below.

| Record | Current exact source and verified status | Next action / limit |
|---|---|---|
| PR #43 / C2-MASTER-03 | `99ad2b22649af4f7fe4dc0c6966572d965cddda5`; C6 scoped PASS #6949924879. | Exact SHA only; integration remains separate. |
| PR #47 / C2-MASTER-04 | 1951ce1351e1158ce31d32f2e1db1e2522cb7ca6 — C6 scoped PASS #6994736393. | Inherited dependency-audit/CI and integration remain separate gates. |
| PR #44 / C3-SUPPORT-02 | Current head `a17cb4cbbc7602b25d000befe0fa5e1d43440956`; C6 scoped PASS #6995446578 closes browser-readiness Low. | Local synthetic browser suite 3/3 only; no hosted/integration acceptance. |
| PR #46 / C3-SUPPORT-03 | Current head 3d966a3bcdfa3892f25f4b4792ad3c4420c5297e, based on PR #44 a17cb4cbbc7602b25d000befe0fa5e1d43440956; C6 scoped PASS #6202925951. | PASS applies only to this head and local synthetic scope; no hosted acceptance. |
| PR #59 / C5-INV-03 | Current head da10be78f5609ce7a4f4cc5aaf2287fe1c700942; C6 scoped PASS #6994785218 addresses prior findings #6952051528. | Bounded local synthetic scope only; separate gates remain. |
| PR #35 / QA-07 | C6 scoped documentation PASS #6203507200 at exact head `6d7135f92f1230bc01966e69aa05d71eecc83fc3`; clarification #7439250392 confirms this closes Medium #6952214189 for that exact SHA. | This later documentation synchronization requires exact-head applicability review. Separate PR-description Low remains closed; no merge/release acceptance is implied. |

PR #37's separate Low metadata item is Owner-confirmed closed; no new PR #37 SHA is asserted. No scoped result implies hosted acceptance, integration, merge or deployment. This update is documentation-only; no application tests were run.
