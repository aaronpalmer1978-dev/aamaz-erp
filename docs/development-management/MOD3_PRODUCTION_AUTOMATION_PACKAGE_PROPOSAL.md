# Module 3 Production Automation — consolidated package proposal

**Status:** Proposed for Development Management review. This document consolidates the existing Phase 1 function IDs P01–P08 from draft PR #105; it does not create a Task Board claim, mark work Ready, name an implementer, authorize code, or approve unresolved policy.

**Owner programme:** Shared Core, Mod 1 Production & Inventory, Mod 2 POS & Business Transactions, Mod 3 Production Automation, then controlled AAMAZ pilot ([Issue #34 #7184895950](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7184895950)).

**Source plans:** Product/Development Blueprint PR #105 `bccdf46dd3b5db5b78a9b46fe2e4939816eb224f`; current Roadmap/Task Board reconciliation PR #107 `7877f49aae1c713103a5ca460b897520a6aa0401`. PR #107 states that Mod 3 delivery must follow the roadmap dependency and authorization process and creates no claim or Ready row.

## Package intent and current boundary

Build tenant-configurable production planning and automation over Core identity/permissions/audit, Mod 1 product/recipe/unit/inventory data and Mod 2 demand/order data. Production Automation must produce an explainable, auditable plan; safety eligibility dominates optimization; approved work may be scheduled; physical equipment is never started automatically. Production stock effects are a later separately authorized stage tied to Mod 1 actual-input/output contracts.

Existing approved rules to preserve:

- D-16: approved jobs may be scheduled to eligible available printers/slots using tenant-configured capabilities and operating limits. Failed/partial jobs create linked retry drafts; approval is required before retry release. No physical start or unauthorized override of confirmed commitments.
- D-36: multi-stage operations and retained recipe versions; in-progress jobs do not silently change; usable prior work is preserved after partial failure; Owner/Admin approval before rework release.
- D-37: equipment model is Template → Vendor Equipment → Operating Setup → Manufacturing Operation; maintenance, restrictions, supervision and safety override optimization; unknown eligibility is not safe.
- D-24/D-26/D-35 Owner decision [#7185064361](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7185064361): variant price inheritance/override behavior is settled as recorded; Staff may prepare draft recipe overrides, but Owner or a specifically authorized production approver approves before production use. Preserve historical transaction price and recipe snapshots.
- D-34 Owner decisions [#7185038203](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7185038203): new AAMAZ products select aggregate vs per-variant tracking by actual distinguishability; existing tracking-mode change requires recount, Owner/Admin approval, and resolution of reservations/discrepancies. Preserve canonical identity and no guessed aggregate allocation.
- D-08/D-18/D-30 and stocktake Option A remain fixed; no permission or automation may bypass their approval rules.

## Proposed delivery sequence

These are coherent packages over the existing P01–P08 identifiers. Development Management chooses whether to split or combine them, selects a lead, records the claim and verifies readiness. Cross-package dependencies are design seams, not authorizations.

| Package | Existing functions | Bounded deliverable | Dependencies and entry gates | Acceptance criteria | Scope / release gates |
|---|---|---|---|---|---|
| **M3-A — Equipment catalog and eligibility model** | P01, P02 | Tenant-scoped equipment template/vendor asset/operating setup/operation relationships; capability, material/process compatibility, maintenance/lockout, capacity and valid operating-window representation. Design and non-operational synthetic fixtures first. | Core tenant identity, owner-controlled configuration, audit and permission contract (C01–C04/C11); Mod 1 product/material/recipe and canonical unit foundations (I02/I05/I07); Owner resolution of D-37 required evidence and authority fields before scheduler acceptance. | Validate links and tenant boundaries; incompatible, locked, under-maintained, unsupervised where required, or missing required safety facts produce **ineligible**; maintenance/lockout supersedes preference; eligible result explains evidence and reason; no real equipment control or physical start. | No schema/runtime until separately authorized. Reseller equipment remains optional. No universal industry safety limits; tenant-specific safety review remains. |
| **M3-B — Recipe-pinned non-posting production plans** | P03, part of P04 | Create versioned plan drafts with immutable resolved recipe/material/unit/variant/configuration snapshots and demand references; retain parent/variant inheritance as approved. | M3-A’s versionable equipment/setup identifiers; Mod 1 I02/I03/I05/I07 and Core C04/C07; Mod 2 S02/I11 demand contract; Owner confirmation of D-36 materially distinct configuration/stage and post-release change/cancel detail. | Changing catalog/recipe after plan creation does not rewrite the plan; quantities use dimensionally valid units and exact decimals; plan is non-posting; invalid or incomplete configuration blocks release; demand reference does not duplicate reservations/orders. | No inventory issue, output, accounting, valuation or automatic order. Preserve all historical snapshots. |
| **M3-C — Queue approval, release and smart schedule** | P04, P05 | Review/release eligible jobs and generate schedule proposals/placements for approved work against equipment availability, maintenance, operating windows, capacity and existing commitments. | M3-A eligibility and availability; M3-B pinned plans; Core permissions/approval/audit; D-16 (approved); Owner resolution of D-37 capability/evidence and D-36 graph/change details before connected scheduler acceptance. | Only approved jobs schedule; every placement explains eligibility and constraints; conflicts/unknown safety facts fail closed; no schedule violates lockout/maintenance/window/capability/confirmed commitment; result is deterministic/idempotent for the same revision; scheduling never starts equipment. | No physical dispatch or machine start. Override policy only where separately approved; keep unapproved overrides unavailable. |
| **M3-D — Execution state and actual yield contract** | P06 | Start/pause/complete/fail state transitions and actual stage input, output, time, yield and failure records; connect to Mod 1’s canonical effects only after the shared contract is reviewed. | M3-C; Mod 1 I08/I15 stock identity/effect contract; Core C11 atomic audit; Owner decision closure for D-36/D-37 and professional D-38/D-05 boundary for cost/valuation. | Legal state transitions; exact-once idempotent actuals; consumed inputs and accepted good output reconcile; failed quantity cannot become finished stock; partial completion preserves prior stage facts; rollback leaves no partial effect; tenant/location/permission checks at API and database. | Planning proposal only; stock movement/valuation is a separately authorized integration and acceptance gate. No production effects in M3-A/B/C. |
| **M3-E — Failure, rework, substitutions and quality evidence** | P07, P08 | Linked retry drafts, rework workflow, substitution review, quality/failure samples and transparent actual batch facts. | M3-D plus Mod 1 approved material/output correction contract; D-16 retry policy; Owner decisions for D-36 stage changes, D-40 substitution evidence/approver and D-39 quality samples/escalation; accountant decision D-38/D-05 before cost allocation/valuation. | Retry/rework is linked to source revision and preserves prior actuals; no automatic release; no silent substitute; sample count/denominator and failure states reconcile exactly; correlations do not assert causation; suggestions cannot promote quality status automatically; cost estimates disclose allocation and never post valuation. | Substitution consumption, automatic quality lifecycle, allocation basis and financial posting remain blocked until required policies/professional approvals and separate authorization. |

## Dependency map and ownership

| Boundary | Accountable owner | Required coordination |
|---|---|---|
| Core identity, permission contract, tenant isolation, audit, shared API/RPC and migration sequencing | C1 | Define versioned tenant/role/action checks and interface contracts; preserve active Package A/B work. No new broad implementation claim is created here. |
| Product, material, UOM, recipe and variant source records; canonical inventory effects | C2 for product/master data, C5 for Inventory | C2 owns its current Package B source; C5 owns its Inventory work. M3 consumes their approved contracts and never duplicates inventory/purchasing ledgers. |
| Mod 2 demand, order and event boundaries | C4 for POS; C2 for customer/order data; C1 integration | Reuse source records; do not make production plans a second order or reservation system. |
| New Mod 3 function owner/implementer and package claims | Development Management | No current Mod 3 implementation claim was established by this proposal. Development Management must select an owner, check capacity/file ownership and issue any Ready assignment. |
| Exact-head independent design/security and implementation QA | C6 | Review each bounded package on exact source; report scoped outcomes and security findings. C6 does not implement or authorize. |
| Cross-programme plan and policy routing | C7 | Keep Board/roadmap/handover consistent and prepare references for Owner Decisions Review. C7 does not assign, mark Ready, approve policy or issue an implementation authorization. |

### Shared file and sequencing controls

- C1 remains sole owner of shared Core/API/RPC/database integration paths. Do not add a Mod 3 schema or API to C1’s active Package A or Package B work without a separately sequenced claim.
- Mod 3 must consume C2’s product/recipe and C5’s canonical Inventory contracts. No second product, purchasing or stock ledger.
- Keep shared acceptance/evidence isolated by exact head. Synthetic plans/schedules are not connected acceptance. P06/P07/P08 must not be stacked on unverified stock effect or safety contracts.
- All implementation is local synthetic until separate approvals; no hosted/live records, real equipment control, physical printer start, stock/accounting posting, merge or deployment.

## Outstanding Owner Decisions Review items

Do not create duplicate decision requests. Carry these existing IDs into the next consolidated Owner questionnaire, alongside the current Phase 1 roadmap; do not ask serially after each package.

| Existing decision | Still needed for | Status and safe work meanwhile |
|---|---|---|
| **D-36** manufacturing configuration, stage graph, released job change/cancel | M3-B through M3-E | Partly approved: retain versions, multi-stage, no silent revision change, preserve usable work; Owner/Admin rework approval. Clarify materially distinct configurations, branch/repeat rules and post-release change/cancel/rollback. Non-posting plan drafts can use pinned versions; no consumed stock until transitions/corrections are accepted. |
| **D-37** equipment capability/safety evidence and authority | M3-A safety model and M3-C scheduler acceptance | Hierarchy and fail-closed safety precedence approved; industry-specific evidence fields, supervision, lockout clearing and return-to-service authority remain open. Architecture and synthetic negative fixtures may be prepared; no scheduler acceptance or equipment operation on unknown facts. |
| **D-40** substitutions | M3-E substitute consumption | No silent substitution is established; compatibility evidence, quantity/unit mapping, reason and authorized approver remain to be specified. Continue without substitution; do not consume substitute material. |
| **D-39** quality sample thresholds/escalation | M3-E automatic alerts/lifecycle | Raw failure/yield facts and denominator-transparent reports can proceed. Keep thresholds advisory; 7% is an AAMAZ preference, not a benchmark. Do not automate quality status or escalation until specified and back-tested. |
| **D-38 / D-05** shared batch allocation and inventory valuation | M3-E cost allocation; Mod 6 posting | Estimates may show actual facts and disclosed alternatives. Shared batch allocation and valuation/COGS remain accountant/Owner gated; no journal or inventory value post. |
| **D-24/D-26/D-35 and D-34** variant price/recipe authority and tracking | M3-B recipe snapshots and M3-D actuals | Preserve decisions at #7185064361 and #7185038203. Remaining recipe inheritance/materially different process semantics and technical conversion contracts stay linked to Mod 1 review; do not reopen settled choices. |

Development Management owns sequencing the questionnaire. Owner Decisions Review owns presenting and recording answers. This package only supplies the dependency map and existing decision references.

## Eligible parallel work — current verified checkpoint (superseded 4 December 2026)

As reconciled from Issue #34, PR #105 and Task Board PR #107, work may continue only under existing claims:

| Workstream | Existing bounded work | Status for planning |
|---|---|---|
| C1 | Package A combined source/contract; at this checkpoint PR #103 was `18445a4ba5de89996415827aafe26db15aadb580` | This historical snapshot's Low RPC-response finding later received scoped C6 PASS at `0e50aede...`; the later migration-051 stale-return Medium was corrected and received scoped C6 PASS at current head `bae62bd136c44edc50eed0061de8f2054e88df2d` (#7399430110). Native PostgreSQL validation of 051/current head, concurrency, and connected Auth/RLS/API acceptance remain open. See the 4 December Task Board checkpoint. |
| C2 | Package B PR #102 exact head `550276ee3727c5b052f29a1e7a022a0f9d56a0e3`, based on #101 `fe38f78788fb9661d1480808094a4b6166bbc719` | Low accessible no-match status fix is published; C6 exact-head retest requested and pending. Preserve its existing claim. #101's scoped integration PASS does not pass #102 or connected acceptance. |
| C5 | Package A connected-UI synchronization, PR #106 exact head `71b3c27d6a65fe89d95c3166a6991b7200be4f22` | Previous mock-only PASS at `2b258058...` does not cover this new head. C6 retest is requested. Production writes remain disabled; connected API/Auth/RLS and real PostgreSQL effects are blocked. |
| C6 | Independent QA on exact changed heads | Continue the requested C1 #103, C2 #102 and C5 #106 reviews by exact head; preserve separate mock/source/connected dispositions. |
| C4 | Completed P4 PR #93 `2289b2cb10a2bbce296ee913a9e1183737b7a9dc` | Scoped PASS; PR #107 found no additional authorized C4 Ready task. Do not invent a new task. |
| C3 | Existing Support and pilot-safety scope | Continue only already authorized/claimed work; no Mod 3 implementation ownership is inferred from Support. |
| C7 | Reconcile #67/#107 and prepare this M3 package | Documentation/planning only; no development claim or Ready assignment created. |

## Development Management decision requested

Review this consolidation against PR #105 P01–P08 and the PR #107 Task Board. If accepted, Development Management should determine the package split/sequence, identify a responsible implementation Codex and exclusive paths, check dependency/claim readiness, and then record a bounded Ready or Blocked row on the current Task Board. Keep all future implementation **Proposed** until those actions and the applicable Owner decisions/authorizations are recorded. C7 has not made those assignments or approvals.
