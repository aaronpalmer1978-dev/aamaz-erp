# AAMAZ ERP master development roadmap

Updated 10 November 2026 (Australia/Perth). Canonical roadmap for Core and Modules 1–7. Module 8 is intentionally unassigned. The Owner-approved [Milestone 2 requirements amendment](requirements/MARKETNEXA_MILESTONE_2_REQUIREMENTS_AMENDMENT_2026-11-10.md) supersedes conflicting earlier GBM, stocktake, service, transfer and accounting assumptions. “Verified implemented” means the current feature branch passed the relevant local API, database and UI checks; it does not mean merged, deployed or connected to the live business system.

Requirements reference: [owner's complete handover](requirements/AAMAZ_Modular_ERP_Codex_Complete_Technical_Handover_2026-11-09.md). Current code evidence: this repository on `codex/market-event-pos`. GitHub private-repository and open-PR state were refreshed on 17 November 2026. The reviewed shared physical-inventory baseline is draft PR #32; the isolated Codex 2 master-data package is draft PR #33; shared dependencies are tracked in issue #34. See [workstream coordination](MARKETNEXA_WORKSTREAM_COORDINATION.md) and [PROGRESS.md](PROGRESS.md) for exact SHAs and test evidence.

Commercial licensing rule: AAMAZ is the initial tenant, not the global template. Core safety and integrity invariants are mandatory; identifiers, roles, GST/rates, costing limits, printers, workflows and licence plans are tenant-configurable; the AAMAZ values are seeded only for AAMAZ. The Owner-approved per-business subscription architecture is documented, while billing and activation remain future scope. See [DECISIONS_REQUIRED.md](requirements/DECISIONS_REQUIRED.md) for the per-decision classification.

## Owner priority · Integrated AAMAZ operational ERP

The primary programme is **Shared Core Platform, Mod 1 Production & Inventory, Mod 2 POS & Business Transactions, and Mod 3 Production Automation**. Integrate these for AAMAZ Creations, then conduct controlled pilot acceptance. Defer other development unless essential to a primary workflow or pilot safety. Preserve authorized work already under way, subscription/module boundaries and all security, financial, implementation, migration, hosted, QA, merge, deployment and release gates. [Owner direction](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7184895950)

| Planning package | Requirements and functions | Acceptance checkpoints |
|---|---|---|
| Core foundation | Business setup, profiles, gated invitations, permissions/entitlements, settings, import/export, audit, operational recovery | Verify tenant and action isolation, explicit deny, dated grant/revocation, audit, migration rehearsal and recovery. Keep proposed permission details within approved design scope. |
| Product and stock | Complete Package B product/TPL and supplier catalogue to draft procurement; Package A stocktake adapter and workflow; canonical units, variants, recipes, location stock, transfers and corrections | Verify integration, stock identity and role parity, exact-once effects, stale counts, rollback and real PostgreSQL concurrency. Resolve actual variant defaults and conversion at the affected stage. |
| Orders, purchasing and POS | Customer/supplier, ordering, quote/service/bundle handling, fulfilment, market POS, PO and receipts, invoicing, tender, refunds and reconciliation | Preserve approved posting boundaries; validate stock reservation and fulfilment, receipts and refunds, idempotent event linkage and reconciliation. Resolve required source-event and professional treatment before financial effects. |
| Production automation | Version-pinned recipe plans, equipment/maintenance/roster eligibility, queue, scheduling, dispatch, actual yield and controlled rework/retry | Verify safety and scheduling constraints, partial failure, approved release, stock consumption/output linkage and no duplicate effects. |
| AAMAZ integration and controlled acceptance | Rehearse product-to-stock, order-to-cash, market close, procure-to-receive, stock correction and manufacture-to-fulfil; prove pilot support and recovery | Require compatible integrated source, independent QA, disposable DB evidence, connected auth and isolation, migration/import rehearsal, reconciliation, verified recovery and explicit Owner scope at each restricted gate. |

Accounting and Tax work is limited to the supported source-event interfaces and reviewed treatment necessary for the primary workflows. Support and Operations work is limited to pilot safety and existing approved scope. Confirm each dependency before expanding work.

These are planning packages. Bound each implementation slice against the current Task Board and approved scope before any work proceeds.

## Status definitions

- **Verified implemented** — the intended workflow boundary is present and its relevant tests passed. State whether it is draft-only, default-off, or synthetic-only.
- **Partially implemented** — some necessary layer(s) exist, but one or more of UI, API, database enforcement, integration, reconciliation, reversal or operational acceptance is missing.
- **Planned** — not started or no verified implementation found.
- **Blocked pending business decision** — implementation would require an unapproved accounting, tax, stock, workflow or permission rule.
- **Deprecated or superseded** — legacy behavior or earlier design must not be reproduced as the new-system rule.

## Development Productivity Reset — 26 November 2026 planning overlay

This is a coordination overlay only; it does not re-audit or change the implementation status of the milestone rows below. The Owner-approved P1–P5 package boundaries are recorded in Development Knowledge commit `1d31e3289955a85fc2039b99b36945fd3282b1ec` and Task Board commit `5321c345224cde3628f4b3146c7dd3ebbdc358d3`. The detailed live queue, exact PR heads, claims and dependency owners are maintained in the [MarketNexa Task Board](MARKETNEXA_CODEX_TASK_BOARD.md).

At this checkpoint, C1-MIG-01 remains active; PR #91 at `587a656599de162c69051499573bad0483fbbf2a` has C6 **Corrections Required — Medium** for an audited profile-write bypass, while candidate migration 049 is not byte-verified and remains excluded. PR #83 is at `69a72ee6823af733393963079eac9ca42a602d9d`; C6's #7177260260 resolves its prior Medium synchronization finding but leaves one Low Handover wording correction with C1. C2 P2 PRs #92 `f5596eead03df9aef3ced0eeb35cf677698febd7` and #94 `be57b2a88ee0f1a7da07155ff5880acb3c15da4e` have scoped C6 PASS at #7177750792 and #7177858390 respectively; their approved recovery slices are complete. C4's P4 work is published in #93 `2289b2cb10a2bbce296ee913a9e1183737b7a9dc`, with C6 review requested and no disposition recorded in Issue #34 through #7177892803. C5's P5 work is published in #95 `f979e39313bfee569d77e86b7edf27d33d847d2f`; C6 claimed exact-head review at #7177877611 and the result remains pending. C3 has no new P3 claim recorded in Issue #34.

**Queue gate:** no new unclaimed Ready follow-on was verified at this checkpoint. C1's active migration assignment must not be interrupted; C2 has no newly claimed follow-on and the next tenant-scoped slice awaits relevant C1/C6 tenant-isolation evidence; C3 retains stack/security dependencies; C4 and C5 have published work awaiting exact-head QA. Keep tenant- or audience-sensitive work blocked until the relevant C1 correction and C6 exact-head verification establish the required tenant boundary. PR #84's scoped temporary-access correction PASS is not broad RLS acceptance. Stage 3, hosted access, financial posting, migration application, merges and deployments retain their separate gates. P1–P5 approve their bounded local synthetic packages only; they do not reopen approved business policy or waive professional/accountant/legal review.

## Current milestone snapshot

| Milestone | Scope | Status and evidence | Dependency / next action |
| --- | --- | --- | --- |
| Core P0 — identity, tenant isolation, permissions, temporary access and audit | Membership lifecycle, role-group defaults, additive grants, expiry/revocation, business settings and audit. | **Verified implemented (foundation)** in versioned migrations and API tests. Temporary access database and API enforcement exists; no shared database was changed. Full deployment/runtime integration remains unverified. | Keep as the shared base. Complete end-to-end authenticated Supabase/PostgREST validation before release. |
| Core/M1 P0 — shared physical inventory identity | One tenant-owned physical item may be referenced by multiple commercial products; one balance and movement history per physical identity. | **Verified implemented locally (synthetic only):** migration 037, API, stock UI and stock/order/market/stocktake RPC paths now use `inventory_item_id`. PGlite, backend and frontend checks pass. No live data was mapped. | Milestone 1 local implementation is complete. Hosted Supabase/PostgREST and independent PostgreSQL concurrency remain unverified; keep live posting disabled. Await separate milestone authorization before proceeding. |
| M2 P0a — market opportunity → application → booking | Manual discovery/calendar, applications/submissions/waitlist/decision and confirmed booking, separate from POS events. | **Not implemented.** Current `business_market_events` records POS/reconciliation events only. | Depends on Core tenant access, permission and audit; **does not depend on shared inventory**. A separate milestone authorization is required. |
| Core/M7 D-06 — tenant tax registration and compliance monitor | Effective-dated jurisdiction rules, tenant registration profile and verification, legal turnover tests, separately configured warnings, immutable assessment and explicit activation. | **Partially implemented:** migration 036, FastAPI/UI, 20 Python tests and 17 local database assertions. Australia GST only; alert is advisory. Identical-snapshot POST retry is found in storage but the API response incorrectly reports it was not persisted; no retry regression test exists. Source transaction integration and AAMAZ profile facts remain. | Fix and test idempotent retry reporting; connect approved Mod 2 transaction events and monthly completeness evidence; confirm AAMAZ entity/group/activity facts before a conclusive assessment. Never activate collection from an alert. |
| M1 P0e-1 — TPL viability costing | Batch-aware estimate, adjustable GST/cost inputs, optional labour/hardware/packaging/other, saved non-sellable TPL, edit/archive and audit. | **Verified implemented**; migration 032. No sellable SKU, stock, sale or journal is created. | P0e-2. |
| M1 P0e-2 — TPL promotion to parent sellable identifier | Promote a saved TPL to a tenant-configured SKU with product details, print time/material slots, selected initial price and history. | **Verified implemented for the non-posting promotion boundary:** migrations 033–034 and API/UI/demo work pass local validation. PGlite promotion assertions pass; full database suite now applies migrations 001–036; no on-hand quantity or stock movement is created. AAMAZ `AAZ` is seed data only. | P0e-3 catalog-only VARs; retain hosted auth/RLS validation as a release gate. |
| M1 P0e-3 — TPL/SKU physical VAR catalog | Tenant-configured suffix alphabet/format, real option combinations, immutable IDs, archive-only lifecycle and parent SKU link. | **Partially implemented:** migration 035, authenticated API, local synthetic UI, and PGlite/demo/backend tests cover VAR catalog create/list/archive. No stock balance, printer profile or production effect is included. | Add printer-specific profile revisions and finish hosted Supabase/RLS validation. |
| M2 P0 — market events, reservations, reviewed sales and non-posting closeout | Owner/Admin or granted event setup, reservation without on-hand deduction, pending sale, review then one movement, cash/EFTPOS/fees/variance closeout. | **Partially implemented** in migrations 030–031 and tested in PGlite (41 market assertions). Market closeout is non-posting. Full authenticated transport and operational acceptance remain outstanding; all live posting gates remain off. | Complete integration tests and remaining event/return workflows; do not activate production gates without approval. |
| M1/M2 P7b — purchase order and receipt transaction | Owner creates, explicitly granted Admin approval, Owner or granted receiver, multiple partial receipts, stock event per accepted receipt. | **Partially implemented**: additive authorization foundation and procurement planning drafts exist; no complete PO/receipt workflow is present in this branch. | Build only after API/database transaction, idempotency, audit and correction tests are complete. Supplier AP/tax/payment remain separately gated. |

## Dependency-ordered milestones

| Order | Milestone and modules | Completion evidence / acceptance criteria | Status |
| ---: | --- | --- | --- |
| 0 | Forensic audit and safeguards — Core + M1–M7 | Read repository/migrations, 92-file Apps Script export and workbook structure; preserve local work; label observed behavior vs requirement; record current tests, schema, dependencies, source limitations and decisions; keep live Sheets/shared Supabase unchanged. | **Verified implemented as documentation**; refreshed registers are being maintained with this roadmap. |
| 1 | Core security and audit | Business isolation and server/API/database permission checks; temporary grant expiry/revoke immediately enforced; audit rollback is atomic; recovery and future module entitlements cannot bypass authorization. | **Partially implemented**; foundation tests pass, but live-like Supabase/PostgREST and entitlement/backups are not verified. |
| 1a | Core/M1 shared physical inventory identity | A tenant-owned UUID item has one balance/movement identity and can be referenced by multiple commercial products. Mapping is explicit; no name/SKU-based merge. Synthetic acceptance covers tenant isolation, constraints, shared aliases, replay, legacy product linkage, audit rollback, negative-stock rejection, linked correction, and all existing stock RPCs. | **Verified locally on 9 Nov 2026:** forward migration 037; 28 PGlite assertions including missing/inconsistent-unit fail-closed preflight; full database suite, 329 Python tests, frontend lint/build/demo/barcode. Hosted integration and independent-session PostgreSQL concurrency remain unverified. No real-data backfill. |
| 1b (future) | M2 market opportunity lifecycle | Manual opportunity/calendar → application/submission → decision/waitlist → confirmed booking; audit every state change; link booking records to POS events through explicit tenant-scoped association records. Track quoted/due fee metadata without payment/GL posting. | **Not implemented.** Depends on Core access/audit only; separate implementation requires its own authorization. |
| 2 | M1 P0e — TPL → parent SKU | Save TPL without creating saleable stock; promote once to a tenant-configured sellable identifier, independent of TPL sequence; preserve both internal UUIDs; create immutable/effective-dated first price and print/material specification; exact decimals; actor/reason/audit; no on-hand or accounting effect. | **Verified for local non-posting promotion boundary:** targeted 20 TPL DB assertions, 37 SKU/VAR DB assertions and 15 API/model tests passed on 9 Nov. Tenant-sequence code uses row locks, but concurrent independent-session allocation and hosted auth have not been verified. Controlled identifier changes/history are also missing (SKU edits fail closed; no supersede RPC); do not mark the full identifier requirement complete. |
| 3 | M1 P0e-3 — child VAR catalog and equipment profiles | Add only real variants under a tenant-configured parent/root; store explicit options; retain parent commercial grouping; allow a distinct canonical physical UUID where a variant is separately stock-tracked; equipment profiles remain tenant-specific. Test suffix sequence, tenant isolation, archive/history and catalog non-posting. | **Partially implemented:** migration 035 catalog is locally tested; VAR inventory identity and printer/equipment profiles are not implemented. The 10 Nov MarketNexa review supersedes the parent-only stock rule. |
| 4 | M1/M2 P0e-4 — variant stock and aggregate reconciliation | Model the tenant's explicit tracked-variant versus aggregate mode; link separately tracked VARs to one canonical physical UUID each; preserve parent commercial identity and prevent duplicate parent balances. Full/Custom counts require tracked variants; Quick aggregate mismatch is recorded as unresolved and cannot be split or posted to variants without evidence and review. | **Planned; approved requirement.** Requires a safe model for non-stock-tracked aggregates, migration/backfill policy, idempotent movement path and acceptance tests. |
| 5 | M1 P0f — universal stocktake profiles, locations and corrections | Tenant-configurable Full/Partial/Custom templates; blank differs from zero; versioned count/review/pre-post; Owner/Admin approval with mandatory variance comment; linked correction. Add tenant default location and optional locations; staff submit transfers, Owner/Admin atomically posts. | **Partially implemented:** migration 038, API, Stock Control UI and local synthetic location/transfer tests implement the location/transfer slice. Only Owner/Admin can create/rename/deactivate locations; authorized staff may view/submit requests; Owner/Admin posts. Reusable stocktake templates and variance approval remain unimplemented. Concurrent real PostgreSQL and hosted Supabase validation remain before production use. |
| 6 | M2 P0 — market POS vertical workflow | Event setup, stock allocation, pending product sale, Owner/Admin review, one source-linked stock movement, event close with products/cash/EFTPOS/fees/variance; corrections preserve revisions and use reversal after posting. Test reconciliation of every line/tender and retry. | **Partially implemented**, default-off and synthetic-database tested; full Supabase/PostgREST/browser acceptance outstanding. |
| 7 | M2 P7b — purchasing and receiving | PO draft, explicit approval, partial goods receipts, backorder balance, duplicate-proof received quantity, supplier mapping and unit conversion; no supplier bill/AP posting until separately approved. | **Partially implemented** authorization/planning foundations; PO and receipt transactions are next after P0 reconciliation and integration validation. |
| 8 | M1/M3 — production execution | Versioned recipe/BOM, explicit units, job start/pause/complete/fail/requeue, actual inputs/yield, good output once, failures/scrap/rework, approved inventory movement and corrections. | **Partially blocked:** completion consumption, good-yield and D-16 retry/scheduling rules are approved; canonical BOM/unit mapping, measured failure/rework capture, implementation acceptance and accountant-approved valuation remain. Recipe and plan drafts are non-posting. |
| 9 | M2 — customer order, invoice, payment, return/refund and bank reconciliation | Order state independent from invoice/payment; one invoice per Order ID; review/send separation; partial receipts/allocation; inspect before restock; tender matching and linked correction. | **Planned/blocked** by detailed permissions, refund, tax, recognition, clearing and bank import policies. |
| 10 | M6 — accounting ledger and reports | Approved chart, immutable posted journal/event link, balanced/idempotent journal, linked reversal, AR/AP, period control, trial balance/P&L/balance sheet/cash flow; no double posting from Mod 2. | **Partially implemented** account and balanced journal drafts only. Posting is blocked by accountant/owner decisions. |
| 11 | Core/M7 — tax registration and Australian GST compliance monitoring | Effective-dated jurisdiction rules; tenant registration/status/effective dates; Australian current/projected GST turnover using legal definitions and exclusions; optional warning thresholds distinct from legal thresholds; immutable assessment; verified and authorized activation. No automatic registration, collection, tax invoice or return filing from an alert. | **Partially implemented:** migration 036/API/UI and local tests; no complete Mod 2 source evidence integration. AAMAZ remains not registered. |
| 11a | M7 — transaction GST and BAS | Effective-dated tax codes, transaction tax snapshots, GST calculations/reconciliation, reviewed BAS workpapers and period amendments. No ATO lodgement without separately authorized integration. | **Planned/decision-gated:** monitor foundation exists; transaction tax, rounding, accountant-approved basis/period/reviewer, adjustments and posted ledger integration remain. |
| 12 | M4 — Social Intelligence | Idempotent CSV batches, provenance, metric-specific daily/lifetime mapping, attribution, approval, trend/forecast and controlled exports; no direct stock or financial writes. | **Planned** for the new application. D-09 policy is approved (metrics only, no private messages/contact details, 12-month raw retention, Owner approval); sanitized header compatibility and acceptance tests remain. D-10 requires a tested composite-score formula; period is tenant-selected with no fixed default. |
| 13 | M5 — Purchasing Automation | Reorder rules, projected demand, supplier lead times/minimums, price freshness/confidence and draft recommendations that feed Mod 2's one PO workflow. | **Partially implemented** non-posting procurement plan drafts; automation rules and approved Mod 2 integration planned. |
| 14 | Core/M1–M7 — controlled migration and release | Read-only source mapping, sanitized trial import, duplicate resolution, opening stock/value reconciliation, accounting/BAS comparison, backup/restore, user acceptance and explicit cutover approval. | **Planned**; live source remains operational. No live import. |

## Module dependency order

```mermaid
flowchart LR
  Core[Core Platform]
  M1[Mod 1 Production & Inventory]
  M2[Mod 2 POS & Business Transactions]
  M3[Mod 3 Production Automation]
  M4[Mod 4 Social Intelligence & Trends]
  M5[Mod 5 Purchasing Automation]
  M6[Mod 6 Accounting & Financial Reports]
  M7[Mod 7 GST & BAS]
  Core --> M1
  Core --> M2
  M1 --> M2
  Core --> M3
  M1 --> M3
  M2 -. order signals where enabled .-> M3
  Core --> M4
  M1 -. product data .-> M4
  M2 -. approved sales context .-> M4
  Core --> M5
  M1 --> M5
  M2 --> M5
  Core --> M6
  M2 --> M6
  Core --> M7
  M2 -. reviewed turnover evidence and completeness .-> M7
  M6 --> M7
```

Modules 1–7 share the Core identity, permissions, audit, configuration and migration infrastructure. The D-06 monitor is a Core financial foundation owned by Mod 7: it consumes reviewed, complete transaction evidence from Mod 2 and is distinct from Mod 6 ledger posting. Mod 5 does not own purchasing transactions; Mod 6 does not own POS records; Mod 7 does not own the ledger. Module 8 has no dependency or scope because it is unassigned.

## Global gates and acceptance

- Keep the existing ERP Sheet read-only source and live operating system until approved cutover. Never use raw customer/financial rows as GitHub fixtures.
- Use a disposable database and synthetic data. No shared Supabase changes, production data changes, destructive migration, deployment or merge to `main` without explicit approval.
- Do not enable a stock/money side effect until role/permission enforcement, database atomicity, idempotency, transactional audit, reconciliation, linked correction, and success/denial/rollback tests pass.
- Keep estimated product cost separate from actual inventory valuation; never use estimated defaults as a GL valuation policy.
- Mark a milestone complete only when its acceptance criteria and local tests are recorded in [TEST_AND_ACCEPTANCE_REGISTER.md](TEST_AND_ACCEPTANCE_REGISTER.md), the schema and feature maps are updated, and known integration limitations are stated.

## Previous milestone recommendation (superseded by MarketNexa Phase 0)

Historical Phase 0 planning identified shared physical inventory as the first critical path. The Owner approved and authorized this milestone on 9 November 2026, and local synthetic implementation is now verified. The milestone preserved TPL/SKU/VAR identities and did not map live records. It does not authorize any next feature milestone, hosted migration, or live posting.
## 12-week focused delivery plan

This remains a target for a narrow initial operating slice, not a promise to finish Modules 1–7. Phase 0 is approved and shared physical inventory Milestone 1 is complete locally. The original 12-week schedule is not a revised forecast; it assumed focused full-time development, an available disposable authenticated test stack and timely owner review. No safety or accounting gate may be bypassed to meet it. The initial slice prioritizes product pricing and market reconciliation for resellers and manufacturers. It excludes live migration/cutover, financial posting, GST/BAS posting, GBM posting, online connectors, offline POS, Social forecasting, automatic machine start and commercial subscriptions. Actual production stock conversion is also excluded unless recipe/BOM, actual-input, failed-yield and variant rules pass their own acceptance gates. Any next feature milestone requires separate Owner authorization.

| Week(s) | Milestone and owner-visible result | Measurable acceptance / gate | Dependency / risk |
| ---: | --- | --- | --- |
| 1 | Core test environment and baseline | Clean local setup runs Python, all migrations, frontend build/lint and demo/barcode tests; synthetic reseller and manufacturer tenants are available. | Phase 0 approved; hosted-like test stack availability remains a risk. |
| 2 | Shared physical inventory identity | Multiple commercial SKUs can reference one tenant item; one source movement changes one balance; tenant denial, duplicate replay, audit rollback and correction tests pass. No live mapping. | **Complete locally** under Core/Mod 1; no valuation policy required. Hosted and independent concurrency acceptance remain. |
| 3 | Product/TPL/SKU/VAR integration | Create a priced parent SKU linked by UUID to TPL and explicit VARs; preserve configured identifiers and history; catalog work creates no stock. | Existing non-posting milestone preserved; hosted auth still needs validation. |
| 4 | Universal Cost Library and initial Pricing Profiles | Reseller landed-cost profile and batch-manufacturing profile use exact units/decimals, effective-dated inputs and good yield; estimate remains distinct from valuation. | Shared item identity and approved AAMAZ estimate defaults. |
| 2–5 (parallel) | Market opportunity, application and booking | Manual opportunity/calendar, deadlines, application/submission, decision/waitlist and confirmed booking are auditable; booking-to-POS associations use immutable IDs and preserve both record histories. | Core access/audit only; independent of inventory. No external submission, payment, stock or GL effect. |
| 6 | Purchasing and accepted partial receipts | Owner creates; explicit-grant approval/receiver rules enforced; two partial receipts and retry create accepted quantity once and leave correct open balance. Owner-approved exception paths quarantine unaccepted stock and preserve linked corrections. AP/tax remains separate. | Shared item and supplier catalog; D-04 policy is resolved, but its authorization and correction paths require tests before enabling. |
| 7 | Stocktakes and market preparation | Configurable full/products/supplies profiles; blank differs from zero; event reservation changes available only; checklist and allocation corrections retain history. | Shared inventory; location/VAR decisions remain scoped. |
| 8 | Market POS sale review | Pending sale has no movement; required review creates one parent-SKU movement; unauthorized and replay requests do not change stock again. | Authenticated local API/database path and product stock. |
| 9 | Market closeout and reconciliation | Product quantities and event cash/card totals, fees and variance reconcile; correction preserves audit; no GL/bank posting. | Week 8; phone POS import remains adapter-specific future work. |
| 10 | Product/price CSV trial-import tooling | Preview preserves current product and price values, reports ambiguous/shared-item mappings and duplicates, and writes only to disposable synthetic tenant. | D-32 mapping approval before any real trial; no live data. |
| 11 | End-to-end, security and recovery rehearsal | Browser→API→database tenant/auth path, failure rollback, audit, replay, restore exercise and all regressions pass. | Local authenticated Supabase/PostgREST stack; RPO/RTO capability must be demonstrated. |
| 12 | Owner acceptance package | Usable local pilot for product costing/pricing, stock control, event booking, market sale and reconciliation; known gaps, support/rollback and acceptance evidence recorded. Live cutover remains separately approval-gated. | Owner acceptance; no assumption that all Modules 1–7 are delivered. |
### Critical path and safe parallel work

`Core tenant/auth/audit/configuration → shared physical identity → location-aware stock ledger → Mod 1 stocktake templates/approval → Mod 2 typed Products/Services/Bundles checkout and source events → service-consumable reconciliation → Mod 6 ledger/event bridge and Mod 7 tax snapshots → reports/close. Market opportunity/application/booking may proceed independently of stock; Mod 3/4/5 build from approved inventory and transaction signals.` The market opportunity lifecycle has no stock dependency; keep its records distinct from POS events and avoid fee-payment posting until accounting policy is approved. The tax-monitor foundation is in Core/M7; a conclusive turnover assessment depends on reviewed Mod 2 source events and complete month coverage. Mod 4 may build synthetic/read-only parser and retention tests under the approved D-09 policy; live imports require those controls to pass. Mod 6/7 draft and reconciliation work can proceed, but posting cannot proceed without approvals.

Earlier planning identified independent work tracks. Phase 0 is now approved, but the current authorization covered Milestone 1 only; these other tracks remain unstarted and require separate Owner authorization. No parallel feature work was started during Milestone 1. Any later track must pass its own checks and update the registers before integration.

### Definition of done for the 12-week slice

- Owner can create and price a product from a TPL, retain an editable parent SKU with real VARs, record inventory, count stock, prepare a market event, enter sales and cash/EFTPOS totals, approve sales, and see an auditable reconciliation.
- Owner can create a PO and receive partial quantities safely. Manufacturing products can be costed, but production stock conversion remains disabled unless BOM, actual-input, yield, failure/retry and correction rules pass their own tests.
- Tenant isolation, permissions, decimal arithmetic, idempotency, audit, corrections, migration rollback and no-negative-stock controls pass at API and database boundaries.
- Local authenticated end-to-end tests and synthetic reconciliation fixtures pass; no feature is called complete from demo/UI tests alone.
- Import and release runbooks include mapping, duplicate handling, opening balance reconciliation, rollback and backup/restore results. Live data migration and production use still require explicit approval.

**Principal risks:** hosted Supabase/PostgREST and PostgreSQL concurrency remain unverified; the location/transfer slice is locally implemented but does not yet prove multi-session concurrency. Location-blind stocktake/POS/order paths use the default location or fail closed where distributed stock cannot be interpreted; a future location-aware fulfillment/stocktake stage is needed. Live source values and POS CSV headers are unavailable as sanitized fixtures; D-05/D-06/D-07 accountant and payment policies gate financial/tax postings; D-18 variance/stocktake approval remains unimplemented; approved D-09 privacy controls need acceptance before Social import; D-12 blocks production recovery claims until restore capability/hosting are approved; feature gates remain off until end-to-end acceptance.





## MarketNexa Phase 0 update — 9 November 2026

Historical Phase 0 note: before Owner approval, feature implementation was paused. The Owner approved Phase 0 and authorized Milestone 1 on 9 November 2026; the shared physical inventory milestone is now implemented locally. No later feature milestone is authorized by that approval.

The older note naming P0e-3 as the next implementation milestone is superseded. Core/Mod 1 shared physical identity and explicit product linkage are implemented in migration 037 and validated on synthetic data. Production mappings still require reviewed source reconciliation and separate approval. This prerequisite supports multiple commercial SKUs, parent-SKU sales, VAR mix, GBM shared stock, reservations and manufacturing without duplicate balances. TPL promotion and the non-posting VAR catalog remain preserved. Do not enable live stock paths until hosted authorization, concurrency and source reconciliation are accepted.

Dependency order: Core tenant/configuration/audit → shared inventory identity → product/variant tracking mode and units/cost/pricing → location-aware stocktake and corrections → Mod 2 POS/reconciliation → versioned variant recipes and Mod 3 equipment/production → Mod 5 replenishment → Mod 4 Social/trends → customer/online expansion → Mod 6/7 accounting/tax → commercial licensing/recovery. Mod 2 market opportunity/application/booking can proceed independently of stock, but remains separately authorized. This is a dependency map only; it does not reorder or authorize the approved Stage 1–6 delivery sequence.

**Commercialisation milestone (future; architecture approved, implementation not started):** implement one per-business subscription, three included enabled users, billable additional enabled users, selectable modules/bundles and tenant-configurable price versions. Core includes administration/permissions, basic catalogue/costing, customer directory, basic reports and CSV import/export; shared dependencies are included. Deliver monthly/annual auto-renewal, customer-controlled cancellation, annual notices, prorated immediate upgrades, paid-period-end downgrades, noticed renewal-only price increases, historical pricing and idempotent charges. Implement a 14-day trial, seven-day failed-payment recovery, 30-day read-only grace and 90-day inactive retention, plus audited legal-retention-aware deletion; preserve paid access through the paid-through date. AAMAZ uses Internal. Founding Partner is invitation-only and agreement-bound; lifetime scope covers MarketNexa-provided modules/features/users/managed hosting/services, but not third-party fees. Bespoke work, participation, transfer, no-equity/no-automatic-access and non-participation remedies must be written into the agreement. Core $19 AUD/month, additional active user $5 AUD/month and annual billing at ten monthly payments remain provisional; bundles, discounts and included modules remain configurable. Exact payment provider, trial module set, notice/retry schedules, legal-hold process and partner non-participation remedy remain open. This is future scope, not a Milestone 1 blocker.

**Hosting and integration strategy (future planning; not part of Milestone 1):** retain PostgreSQL as transaction authority. Evaluate MarketNexa-managed cloud first as a candidate; design customer-connected Drive/OneDrive/equivalent only for documents, exports and approved backup copies; defer self-hosting until security, recovery, updates, support and licensing are separately approved. Establish the tenant-isolated integration framework before provider adapters. Due-diligence order is: choose operational priorities by module; inspect current API permissions, commercial terms, region, fees, limits and data scopes; test an isolated read-only adapter; then consider write-enabled flows only after source-event, idempotency, reconciliation and reversal acceptance. Candidate providers and framework requirements are in the master requirements and D-20. Basic connector inclusion with modules and premium automation/self-hosted support charges remain provisional commercial policy. Do not register developer applications, connect live services, or incur fees under this planning item.

A 12-week goal is a narrow pilot only, not completion of Modules 1–7. Initial scope excludes external market submission, offline sync, automatic machine start, online-store connectors, unapproved postings, GBM posting, advanced Social forecasting and subscription billing. See the audit for acceptance and limits.

## Owner addendum roadmap integration — 9 November 2026

Phase 0 includes Sections A–I and Parts 1–4 of the complete Owner addendum. Shared physical inventory Milestone 1 is implemented locally. The following are candidate later milestones only; each needs separate Owner authorization:

1. **Recommended next candidate: Mod 2 manual market reconciliation vertical slice**, after approval. Use the existing tenant catalog and shared item balance; enter product name/SKU plus quantity, then event cash and card/EFTPOS totals, with fees/variance visible. Keep sale approval before deduction and keep closeout non-posting to accounting.
2. **Mod 1 stocktake foundation** adds saved tenant-configurable templates and versioned sessions for full/partial, products/supplies, product/category, location and event-allocation scopes. Keep blank distinct from zero; approval and correction gates are D-18/D-30.
3. **Mod 1/2 POS-aware usage reconciliation** calculates a draft residual only after direct sales and all known movements; human review resolves evidence. It never fabricates a load or posts inferred usage. D-08 variance review/classification is approved; D-05/D-06B/D-07 accountant decisions still gate financial/tax treatment.
4. **Mod 2 market opportunity → application → booking** remains separate from POS events and does not depend on stock.
5. **Mod 3 generalized equipment and production** adds tenant-specific capabilities, product/task eligibility, machine-specific time/material/waste/yield, operator roster, maintenance and Preferred Machine First. The AAMAZ 56-day schedule is tenant configuration. Approvals precede alternatives; no automatic machine start.
6. **Mod 4 reporting/forecasting** separates direct sales from service consumption and reports actual consumable costs/service profitability. Both channels contribute to total demand; forecasts remain advisory.

Dependencies: Core tenant identity/authorization/audit → shared inventory item → location ledger/transfers → Stock Control templates and Owner/Admin variance posting → Mod 2 service catalogue/POS/fulfilment → actual usage reconciliation → Mod 4 demand read model. Mod 6 full integrated accounting architecture is approved, but D-05/D-06B/D-07 policies and source-event acceptance gate live journals, tax, refunds and settlement. The register-level D-06 defects (duplicate assessment retry response and database-session versus tenant-local effective date) are engineering fixes and tests required before that monitor is accepted; they do not change AAMAZ's not-registered default.

## Founding partner and pilot readiness

The business plan is recorded in [MARKETNEXA_FOUNDING_PARTNER_PLAN.md](requirements/MARKETNEXA_FOUNDING_PARTNER_PLAN.md). AAMAZ Creations is the founding business and original creator; Smiddy's 3d Prints is the planned founding testing/business-development/promotion partner and a potential separate pilot tenant. This is planning only. Before external onboarding, require passing two-business tenant-isolation tests using synthetic partner data, a ready agreed pilot scope and separately agreed access/data-handling terms. Never access/import the partner's spreadsheet without explicit authorization. Complimentary lifetime licence scope, public acknowledgement wording/consent, sales commission and possible ownership remain undecided and are not development commitments.


## Owner-approved Milestone 2 architecture alignment — 10 Nov 2026

This is a documentation plan, not implementation authorization. D-08, D-18 and D-30 policies are approved; D-11 requires a complete integrated accounting system. Requirements and architecture take precedence over earlier GBM-only proposals.

### Recommended implementation sequence

1. **Location-aware inventory foundation (Mod 1):** add a forward-only schema for tenant locations and location movement legs while preserving migration 037 and its item UUIDs. Seed one default location per existing tenant; prove total stock unchanged. Implement transfer request → submit → Owner/Admin approve/post with atomic paired effects, idempotency, audit and corrections.
2. **Reusable stocktake manager (Mod 1):** versioned Full/Partial/Custom templates and sessions; scopes for products, supplies, consumables, categories, groups and locations; service-consumable-list template creation; units; blank versus zero; draft editing; submit preview; Owner/Admin approval and posted correction links.
3. **Services catalog and POS (Mod 2):** tenant services, effective-dated prices/tax snapshots, zero/multiple consumables and per-consumable capture timing; mixed timing; one service-sale event and tender; no automatic usage assumption. Preserve Products/Services/Bundles & Offers sections.
4. **Actual consumable reconciliation (Mod 1 + Mod 2):** reconcile counts against all known inventory movements; compare service quantities without treating a match as proof; classify Owner/Admin-approved quantity as service use or inventory adjustment with mandatory comment; enforce one effect, no duplicated usage, no negative stock and linked correction.
5. **Ordinary Bundles & Offers fulfillment (Mod 2):** fixed/mix-and-match/quantity/time/market offers preserve typed component quantities and snapshots. Product deductions and service usage follow component rules; discounts create no movements. Gift-card and voucher types remain disabled until D-33's separate stored-value, expiry/refund and tax/accounting decisions are approved.
6. **Integrated accounting (Core/Mod 6/7):** design the chart, event bridge, balanced ledger, subledgers, close, tax snapshots and reports from the start. Implement in staged non-posting and synthetic phases; enable live financial/tax postings only after D-05/D-06/D-07 policies, authorization, valuation and acceptance are approved.

### Acceptance gates

Each stage must pass tenant isolation, unauthorized denial, idempotent replay/content-mismatch, concurrency/atomicity, audit rollback, no duplicate movement/revenue, correction linkage and dependency-disabled tests on synthetic data. Location totals reconcile to movement legs. Stocktake submit is non-posting; only Owner/Admin can post with required comments. Service usage candidates include every verified movement and remain unattributed when evidence is insufficient. No production posting or live migration is authorized by this roadmap entry.

## Owner-approved universal architecture review — planning addendum (10 Nov 2026)

This addendum updates dependencies and acceptance criteria from the MarketNexa Consolidated Architecture & Requirements Review. It does **not** reorder or authorize implementation of the previously approved six-stage sequence: (1) locations/transfers; (2) custom stocktakes; (3) universal products/services/POS; (4) service consumables; (5) bundles/offers; (6) accounting bridge. Stage 1's local implementation remains preserved.

### Cross-module critical path

`Core tenant identity/authorization/configuration/audit → Mod 1 canonical physical UUID + units → explicit aggregate-vs-variant stock model (D-34) → location-aware Full/Quick/Custom stocktakes and correction → Mod 2 variant-aware Products/Services/POS source events → Mod 1 service consumable usage → Mod 1 immutable base/variant recipe snapshots (D-35/D-36) → Mod 3 equipment, safety eligibility and multi-stage actual production (D-37) → Mod 5 advisory purchasing/replenishment + Mod 4 demand evidence → Mod 6 valuation/ledger (D-05) + Mod 7 tax (D-06B) → production acceptance/release. Market opportunity/application/booking remains an independent Mod 2 workstream. Gift cards/vouchers remain disabled pending D-33.`

Variant inventory must be designed before stocktake acceptance; recipe resolution and equipment safety must be settled before production postings; shared-batch cost policy and D-05 must be settled before inventory valuation/COGS. Every dependency remains tenant-configurable where it is business policy. Core invariants (tenant isolation, UUID links, exact quantities, audit, idempotency, safe no-negative effects and no duplicate stock/revenue) cannot be tenant-disabled.

### Recommended next planning step (no implementation authorized here)

Prepare a bounded design/acceptance packet for the already ordered Stage 2 stocktake stage, explicitly covering D-34 variant tracking mode and non-posting conversion/reconciliation. Include synthetic two-tenant examples, schema/API ownership and approval boundaries. In parallel, clarify D-35/D-36 recipe snapshots and D-37 safety model at design level only; do not pull production or scheduler work ahead of the approved stage order. Request separate Owner authorization before any implementation step.

### Definition of done for the architecture review

- A parent commercial identity may group variants, while each separately tracked physical variant maps to one canonical UUID and never duplicates a parent balance.
- Full/Custom counts use configured physical granularity; Quick count records aggregate evidence only and never invents a VAR movement.
- Variant price/recipe snapshots, in-progress job pinning, production-stage output, quality/rework and equipment safety are represented in dependencies and remain implementation/test gates.
- Two isolated synthetic tenants can configure different IDs, units, variants, recipes and equipment with no cross-tenant access.
- Registers and the one consolidated handover distinguish working evidence, design-only work, open choices and implementation authority.

## Autonomous validation update — 10 November 2026

This update supersedes earlier Stage 1 validation snapshots in this roadmap. Migration 039 is a forward-only correction; migrations 001–038 remain unchanged.

### Stage 1 locations, transfers and stock-writer validation

- **Verified locally with synthetic data:** migrations 001–039 apply to a fresh disposable PostgreSQL 17.11 database; the complete PGlite database suite exits successfully; Python has 336 passing tests; frontend TypeScript/Vite build and barcode tests pass; the demo workflow suite now passes 8/8 after its historical-rate seed was corrected.
- **Migration 039:** reservations for sales orders and market allocations now validate against the selected default-location on-hand quantity and jointly outstanding order/market commitments. Transfer approval follows the same total-item then location-balance lock order. Stock writer product/unit triggers use compatible shared row locks, preventing the observed concurrent adjustment deadlock. No quantity is moved by this migration.
- **Independent PostgreSQL evidence:** separate-connection synthetic tests passed for concurrent same-key idempotent adjustment, competing deductions, transfer versus adjustment, order reservation versus transfer, competing market reservations and simultaneous order creation. The observed duplicate stocktake-draft race is not counted as a passing case: the database unique-open-session index rejected one request, but the temporary harness expected two successes; a repeat invocation reused a synthetic primary key before reaching the race.
- **Status:** the locally testable Stage 1 slice is substantially validated, but it is not production accepted. Hosted Supabase/PostgREST, hosted RLS and actual authenticated browser transport remain unverified. Keep live stock/accounting/tax posting disabled.

### Stage 2 — Stocktake design and dependency sequence (design only)

No Stage 2 schema, API, frontend workflow or production posting is implemented or authorized by this update.

1. **Resolve D-34 before variant stock acceptance.** Recommended tenant-configurable parent mode: aggregate physical count or separately tracked variants. In variant mode every physical variant points to one tenant-owned canonical inventory UUID; parent grouping never owns a duplicate balance. Conversion is preview-only, requires explicit per-location counts that reconcile to the source quantity, and blocks on reservations, open transfers, open counts, missing quantities or mismatches.
2. **Stocktake profile revisions.** Mod 1 owns tenant-scoped Full, Quick and Custom templates. A revision snapshots selected physical items/variants, categories, locations and count granularity. Support save, version, duplicate, archive and reuse. Copying service consumable identities into a template never copies assumed usage.
3. **Count sessions and snapshots.** Full counts every in-scope tracked physical identity/location. Quick records parent aggregate evidence; if separately tracked variants disagree, open a non-posting reconciliation case without apportionment. Custom uses one immutable template revision. Blank is distinct from zero. Capture expected quantity, unit, location, scope, template revision and movement/revision watermark.
4. **Review and posting.** Staff with applicable grants may create, save and submit. Submission is non-posting and freezes review evidence. Owner/Admin may return, reject, approve and post. Approval requires a mandatory comment and exactly one supported classification per quantity. Posting rechecks staleness and available reservations, adjusts one canonical location balance atomically, is idempotent and audited; corrections are linked compensating movements.
5. **Acceptance before the Stage 2 gate:** synthetic two-tenant isolation; aggregate and VAR modes; exact conversion and mismatch blocks; location-aware Full/Quick/Custom scope; blank versus zero; stale movement detection; no posting on draft/submit/reject; Owner/Admin approval and staff denial; one movement on retry; audit rollback; negative-stock denial; linked correction; concurrent sessions and movement posting on independent PostgreSQL connections.

### Proposed forward-only database/API sequence for Stage 2

- **040, only after authorization:** tenant-configurable tracking mode, variant-to-canonical-item relation with tenant-scoped uniqueness/foreign keys, no duplicate parent/child physical identity constraint, append-only mapping events and conversion preview state. No automatic quantity split.
- **041:** tenant-owned stocktake profile and immutable profile revision, with explicit selected scopes and granularity.
- **042:** session headers, immutable session/template snapshots, location/item/variant lines, nullable count state and revision watermark, reconciliation cases and append-only events.
- **043:** authorized RPCs for submit/review/post/correct, stale checks, reservation-aware availability, idempotency, audit, atomic location movement and linked correction.
- Application APIs and guided UI follow the same boundaries. These numbers are proposals only; do not create or apply them before separate Stage 2 authorization and D-34 resolution.

## Stage 2 implementation update — 16 November 2026

The former “design only” Stage 2 wording above is historical and is superseded by the Owner authorization dated 10 November 2026. Stage 2 is **partially implemented and locally validated**, not complete or production accepted.

- Migrations 040–043 now provide per-parent aggregate/variant mode, variant physical identities, versioned templates, Full/Quick/Custom sessions, immutable submission revisions, aggregate discrepancy cases and guarded posting. Migration 044 adds stale-reviewed return-to-recount handling. Migrations 001–039 remain unchanged.
- PGlite covers Full, Quick and Custom paths; template revision reuse; location selection; blank versus zero; immutable submission; Admin approval/post and staff denial; rejection; stale movement conflict; returned recount; idempotent posting; tenant isolation; and legacy stocktake RPC compatibility.
- Stage 2 remains incomplete because a safe non-posting tracking-mode conversion preview/reconciliation and linked stocktake correction creation/history are missing. Independent PostgreSQL concurrency could not be run in this environment (no disposable database URL, PostgreSQL executables or loopback server were available). No hosted validation was performed.

### Remaining Stage 2 sequence

1. Implement and test per-location tracking-mode conversion preview and explicit reconciliation; fail closed on unresolved reservations, transfers, stocktakes or historical references.
2. Implement linked correction stocktake creation and UI history/review, retaining the original submission and movements.
3. Add dedicated browser-level Stocktakes interaction coverage, including reservation-stale feedback and reviewed return flow.
4. Run independent PostgreSQL concurrent stocktake/transfer/reservation/adjustment posting tests in a disposable local instance.
5. Re-run the full regression set and present Stage 2 for Owner acceptance only after those gates pass.

## Stage 2 completion continuation — 16 November 2026

This current-status addendum supersedes the preceding “remaining work” list for the implemented local slice. Stage 2 is still **not ready for formal Owner acceptance** because the requested independent PostgreSQL concurrency suite could not be run and hosted Supabase/PostgREST remains outside this authorization.

- **Migration 045 — tracking-mode conversion:** Owner/Admin preview and explicit approval action; exact per-variant/per-location allocations for aggregate-to-variant conversion; exact roll-up for the reverse direction; history-preserving conversion evidence; atomic/idempotent update; preview and mutation block outstanding reservations, pending transfers, active stocktakes, shared identities and mismatched global/location totals. It creates no stock movement and selects no valuation policy.
- **Migration 046 — posted-stocktake correction:** a closed posted stocktake can produce a linked recount workflow. Original counts/movements remain immutable; correction posting must match the original physical item, variant and location, rechecks current balance/reservations, captures reason/actor/time/before/after and is limited to one posted correction per original movement. Stale attempts and retries are tested. A source stocktake must be closed before correction creation.
- **Application:** FastAPI conversion preview/execute and correction-create routes; Product Variants conversion controls; Stocktakes correction history/action and aggregate stale feedback. Stocktakes is reachable from the application navigation.
- **Browser evidence:** seven Playwright cases use synthetic Auth/Supabase/API route mocks. They exercise Full/Quick/Custom, staff submission, Admin approval/post/close, Owner return/recount/reject, stale Quick feedback, staff denial and starting a linked correction. This is UI interaction evidence, not a live API integration test.
- **Regression:** full Python, PGlite, frontend lint/build, demo, barcode and browser results are recorded in `docs/TEST_AND_ACCEPTANCE_REGISTER.md` and the root handover.

### Remaining Stage 2 acceptance gates

1. Run independent-connection PostgreSQL races for stocktake posting, adjustments, reservations, transfers, recount and correction. No local PostgreSQL executable, container runtime, configured disposable database URL or loopback listener is available in this session. PGlite is not a substitute.
2. Hosted Supabase/PostgREST RLS, RPC grants and authenticated transport remain unverified. They are a later release gate and were not accessed.
3. Formal Owner acceptance remains pending. Do not begin Stage 3 Products/Services/POS, commit, push, merge, deploy or activate live posting under this task.

### Correction workflow limitation

Corrections are only created from a **closed** stocktake that has a posted stocktake movement. This prevents overlap with the existing one-open-stocktake constraint. If a later tracking-mode conversion changes the physical identity so the original movement no longer matches the current product mode, correction creation fails closed. No valuation, accounting, GST, GBM or live stock policy was selected or activated.

## Stage 2 PostgreSQL validation — 16 November 2026

This entry supersedes earlier notes that independent PostgreSQL validation was unavailable. The exact local synthetic target now passes the Stage 2 race suite on PostgreSQL 17.12 through migrations 047–048. Same-key legacy/v2 posting, posting versus adjustments/reservations/transfers, conversions, corrections, stale recount and tenant/location isolation are covered. Full evidence and hosted limitations are in the test register and root handover. Stage 2 is ready for local Owner acceptance review; hosted Supabase remains a separate release gate. Stage 3 remains unauthorized.

## Stage 2 Owner acceptance preparation — 16 November 2026

- **Ready for visual Owner review:** the frontend opens directly to a synthetic Stocktakes walkthrough using `/?acceptance=stocktakes`. It includes AAMAZ-style products/variants, Workshop and Market display stock, zero stock, printable components, filament, template revisions, and Owner/Admin/Staff role switching.
- **Not a connected acceptance deployment:** this workflow is a clearly labeled browser-local simulator. The local PostgreSQL concurrency database remains separate and untouched by the browser. Current API routes depend on Supabase Auth/PostgREST; no local compatible stack is installed. Configure an isolated local Auth/PostgREST service or design an explicitly authorized local API adapter before connected UI acceptance.
- **Gate status:** Stage 2 remains pending Owner acceptance. This walkthrough is suitable for reviewing workflow wording and navigation only. Hosted service verification and production readiness remain blocked/unverified. No Stage 3 work is included or authorized.


## Owner-approved functional development order — 16 November 2026

This order supersedes earlier near-term sequencing for future work; it does not change prior completion evidence or authorize implementation by itself.

1. **Administration & Business Setup** — complete the business profile/settings contract, resolve the Users & Permissions local backend configuration and empty-state defect, and define the shared business-document template foundation.
2. **Products, Services & Customer Accounts** — complete tenant-configurable commercial catalogue and customer workflows, preserving distinct product/service/consumable behavior.
3. **Opening Inventory & Stocktakes** — use the existing canonical physical inventory and Stage 2 stocktake foundation after connected acceptance and opening-count controls are ready.
4. **Market POS** — product, service and offer sales, market reconciliation and their approved stock/revenue effects.
5. Other modules remain in scope but are deferred.

### Administration foundation plan (design only; no implementation authorized by this review)

| Work package | Concrete scope | Dependencies / gates | Definition of done |
| --- | --- | --- | --- |
| A1 Business profile and settings | Expose existing legal/trading names, country, currency and timezone; connect them to contact/address and business defaults; add supported country/region selection including all Australian states and territories; provide explicit, audited updates. | The businesses table currently has profile columns but authenticated users are read-only. Use a tenant-scoped Owner/Admin server or narrow database function; do not broaden client table privileges. | Two synthetic tenants independently read/update their own profiles; unauthorized roles and cross-tenant access are denied; partial updates preserve omitted values; selecting Australia cannot register the business for GST or change tax settings. |
| A2 Users & Permissions | Supply the local server-side Supabase secret to FastAPI through ignored server configuration, or replace broad privileged reads with a narrowly scoped RPC; correct the UI so a failed membership/profile request is “unavailable,” never a factual zero. | Owner/Admin authorization and business scope must be verified by the API; the secret must never reach Vite/browser, logs or Git. | Local Owner/Admin can list memberships and profiles; Staff cannot enumerate members or change permissions; all requests remain tenant-scoped; unavailable backend produces an error and no zero-count claim. |
| A3 Business logo | Add tenant-private persistent upload/reference and retrieval; validate type/size, authorize upload/read, preserve safe replacement and keep object keys private. | Requires local Supabase Storage for connected acceptance; Storage API was excluded from the stopped minimal stack. | Two tenants cannot read, replace or enumerate each other’s logo objects; uploads are validated/audited and persist across restart. |
| A4 Shared document-template foundation | Define tenant-scoped versioned templates and a renderer contract for invoices, quotes, statements, receipts and credit notes, with immutable branding/customer/line/tax snapshots and per-type number allocation. | Transaction sources belong to later Mod 2 workflows; statements depend on customer balances/accounting; requirements are truncated after “tax presentation,”. Numbering and lifecycle/tax details remain open. | Synthetic previews use a pinned template revision; generated records preserve source and tax snapshots; numbering is atomic and non-reused; tax output uses verified effective-dated registration/classification; rendering creates no sale, stock movement, payment or journal. |
| A5 Acceptance and release gate | Run API/database/browser tests against the preserved local stack only when testing is required; use synthetic data and keep runtime stopped until then. | Connected testing requires local services and adequate RAM; no hosted service or operational data is in scope. | A1–A4 acceptance tests and relevant regressions pass; Owner reviews the working local UI before the next phase. |

The business-documents work package is not evidence that invoice, quote, statement, receipt or credit-note transactions exist. Type-specific generation must follow the authoritative source transaction in its owning module and approved accounting/tax policy.



## A1 Business Profile & Settings implementation status — 16 November 2026

**Historical A1 acceptance attempt — superseded.** The 16 November attempt against the preserved AAMAZ-local environment stopped before browser acceptance after an HTTP 422 restoration response. It was not a completed acceptance run and did not authorize further writes to that database. A later isolated synthetic-project acceptance passed for Owner/Admin/Staff, two tenants and browser-based settings workflows; the Owner subsequently accepted A1 for local development. Current status is **LOCAL ACCEPTANCE PASSED — HOSTED VALIDATION OUTSTANDING**, recorded below and in the Test & Acceptance Register. Original AAMAZ profile recovery and the local credential mismatch remain separate, unresolved issues; do not modify the original AAMAZ database without separate approval.

**Environment after acceptance attempt:** FastAPI, Vite, local Supabase containers and the existing `marketnexa-local` Podman machine are stopped. The local DB volume is present. The ignored `.env.local` password differs from the persisted DB credential and must be reconciled before the next migration operation. No production, hosted Supabase or live Sheets data was accessed.

The next functional sequence remains Administration & Business Setup → Products, Services & Customer Accounts → Opening Inventory & Stocktakes → Market POS. This A1 update does not authorize A2 user management, A3 logo storage, A4 document templates, a welcome screen, registration or onboarding wizard.

## Owner status update — 17 November 2026

This update supersedes the 16 November A1/A2 gate statements above. The Owner formally accepted A1 for local development: **LOCAL ACCEPTANCE PASSED — HOSTED VALIDATION OUTSTANDING**. The original AAMAZ profile recovery and ignored local database-credential mismatch remain separate unresolved issues; the original AAMAZ database was not touched during A2 work.

A2 Users & Permissions is authorized and its connected synthetic acceptance has passed locally. It remains **partially implemented pending Owner review and hosted validation**. The current sequence is A1 accepted locally → A2 implementation/evidence ready for Owner review → A3 logo → A4 shared business documents, subject to future authorization. No A3 work has started.

## Owner status update — 17 November 2026

The Owner approved **A2 LOCAL ACCEPTANCE** based on the previously recorded connected synthetic browser, Python, database and frontend evidence. Status: **LOCAL ACCEPTANCE PASSED — HOSTED VALIDATION OUTSTANDING**. This does not approve hosted validation, production deployment, or changes to the original AAMAZ database. The AAMAZ profile recovery and local credential mismatch remain separate approval-gated issues.

This status supersedes the earlier 17 Nov statement that A2 was awaiting Owner review.

### Approved future foundation: business data portability (not implemented)

Add a Core data-export/restore milestone before any hosted tenant cutover or local-pilot migration. Export/import covers only one tenant's business records, relationships, history and associated business files. It excludes application code/installation files, server configuration, authentication secrets and other tenants. Required gates: encrypted package and key custody; versioned manifest/schema compatibility; checksums/integrity validation; referential and financial consistency checks; destination-tenant mapping; safe staging, backup, rollback and controlled cutover; role/audit coverage; verified restore drill. Do not select providers or claim offline capability without evidence.

### Parallel sequence and readiness

- **Codex 1:** Core Platform, Administration, security, shared contracts and integration. A2 local acceptance is owner-approved; coordinate review rather than duplicating A2 implementation.
- **Codex 2:** Products, Services, Customers and Suppliers. Independent master-data pagination/email validation is published in draft PR #33; its original dirty worktree is preserved. No stock posting, universal UOM/conversion, service-consumption or accounting interface without a reviewed contract.
- **Codex 3:** Help & Support, operator console, monitoring and recovery. Its existing dirty support worktree remains isolated; focused API (11), PGlite (9) and loopback browser (1) tests pass. Issue #36 requests C3's path-level review; no source has been published from that worktree.
- **Codex 4:** Market POS. Its existing checkout is detached at the older baseline with a local planning document; it may inspect draft PR #32 and continue non-posting source/contract discovery. Do not add tenders or stock posting against unreviewed interfaces.
- **Codex 5:** Inventory & Stock Control owner (Opening Stock, Stocktakes, Locations, Transfers and Adjustments). Its existing clean checkout is detached at the older baseline; it may inspect draft PR #32 for migration 037 and canonical physical identity. Inventory implementation remains unauthorized pending readiness and separate authorization. Local migrations 038–048 are not in PR #32.
- **Codex 6:** Independent QA, testing, security and release readiness. Its QA queue is in `docs/MARKETNEXA_CODEX_TASK_BOARD.md`; QA outcomes must be recorded against exact source commits and cannot be self-certified by development owners.

Next safe work is to close the shared-contract issue #34, prepare the reviewed source handover for Stage 2 inventory without mixing A1/A2 changes, and let each stream consume the published draft baselines. No A3 code, POS posting, new Inventory implementation, pilot installation, hosted migration or deployment is authorized by this status entry.

### Weekly milestone order (sequence, not duration commitment)

1. Review draft PR #32 and #33 against their exact base/head SHAs; keep them draft until domain review and required checks complete.
2. Prepare the distinct migration-038–048 Inventory/Stocktake source package for Codex 5 review, keeping migrations 049 and later Administration work out of it.
3. Close or explicitly retain issue #34 after contract-owner review of inventory writes, UOM, service consumables, POS/tenders and operational accounting events.
4. Authorize and implement A3 separately; validate private logo storage, authorization, upload limits, audit and tenant isolation.
5. After Codex 5 readiness and explicit implementation authorization, continue Inventory; then integrate POS vertical workflows against the stable inventory contract.
6. Design and implement data portability, local-pilot packaging and hosted cutover only after storage/hosting, key-custody, retention and compatibility decisions are approved.

Definition of done per milestone: reviewed source baseline; acceptance criteria exercised through relevant API/database/UI paths; tenant/permission/negative/retry/correction tests; forward-only migration compatibility if applicable; exact tests and limitations recorded; affected registers updated; no live data; and explicit Owner acceptance for operational/production gates.

## Six-workstream coordination and task board — 17 November 2026

The private remote `aaronpalmer1978-dev/aamaz-erp` was verified before publication. Draft PR #32 exposes the exact 13-path migration-037 shared-inventory commit `03c4fadd27ad686b7fac9cdb3674d4bb8c5d973e`, based on `codex/market-event-pos` at `19c8c3fa3b7591e613fe9e49e06feb8df8be4a4b`. Draft PR #33 exposes the 12-path C2 CRUD pagination/email-validation commit `c4b527814b03fd7333f107df3563ec216a42b470`, also based on that commit. Neither PR is merged. Issue #34 tracks shared dependencies; issue #36 tracks the C3 Support package. Codex 6 owns independent QA. The central overview is `docs/MARKETNEXA_CODEX_TASK_BOARD.md`; exact test results and limits are in the linked GitHub records and Test & Acceptance Register. All other uncommitted worktrees remain preserved.

**Current review gates:** PR #33 has an open High migration-037 schema dependency and Medium deterministic-pagination finding; do not integrate until corrected and independently retested against the actual compatible schema. PR #32 has scoped exact-head PGlite/API/UI evidence only; full migration ordering and integration remain blocked. C3's dirty worktree must exclude Inventory-owned documentation before its source PR. No active Codex session or automated wake-up has been verified; the Board is a GitHub handoff/claim mechanism, not a scheduler.

**Migration 049 provenance:** the Test Register records a local synthetic-project application named `202611160049_audited_business_profile_update.sql`, but QA did not find replayable SQL in the reviewed source tree or published Git history. Treat the local application record and behavior description as historical test evidence only; the migration source/reproducible chain remains unverified until the exact SQL and source commit are located. Do not include 049 in a full-chain acceptance claim yet.

**C1 migration recheck — 17 November 2026:** the current dirty C1 source worktree has filename-ordered migrations 033–036, 037, and 038–048. Its current synthetic PGlite suite passed 701 assertions across 21 scripts through 048; Python passed 345 tests; frontend lint passed with 13 warnings, demo passed 16/16, barcode passed 7/7, and the TypeScript/Vite build passed using a separate temporary output directory. The native local `marketnexa_stage2_test` was read-only identified as PostgreSQL 17.12 and was not modified. A new PostgreSQL target was not created because no password was available for the local maintenance database. The Test Register's earlier independent PostgreSQL result (43 concurrency cases through 048) remains historical evidence and was not rerun in this recheck. C1 migration files remain unpublished/dirty; Codex 6 QA and an ordered reviewable package are still required.

**C1 migration compatibility blocker — 17 November 2026:** the exact committed migration 037 from PR #32 fails an isolated synthetic legacy upgrade: after migrations 001–036 and a pre-existing stock movement, the `inventory_item_id` metadata backfill is rejected by the immutable movement trigger. The first 28 assertions in the existing physical-inventory test passed before that error. The 701-assertion current PGlite chain pass used C1's dirty 037 candidate, which drops/recreates the trigger around the locked metadata-only backfill. Since repository instructions prohibit editing migrations already in Git history, migration-package publication and QA-03 are blocked pending Owner direction on correcting this unmerged draft migration. No PostgreSQL service or business database was modified.

## Migration 037 legacy-history compatibility correction — 17 November 2026 (publication snapshot; pre-retest)

Owner-authorised correction was published as a new, non-history-rewriting commit `d63fff023518d22fc915bd96974d6c54f7ae76e8` on the existing draft PR #32. It drops only the existing immutable stock-movement trigger during the metadata-only `inventory_item_id` backfill and recreates the same trigger within migration 037's transaction. **At publication, the status was Development complete; awaiting independent Codex 6 QA. Codex 6 subsequently recorded scoped QA-03 PASS for this exact commit.** The focused PGlite test passed 34 assertions; the current synthetic suite applied 44 migrations through 048 and passed 706 assertions across 21 scripts. PGlite is sequential and does not establish PostgreSQL concurrency or hosted validation. Migration 049 source provenance remains unverified; do not call the full source package complete or accepted.


## Development planning reconciliation — 17 November 2026 (late snapshot)

This status update reconciles the roadmap with the private coordination baseline at 9fa23209198da09a9c7304502092001b3c3f025e and current Issue #34, Issue #36, and linked PR records through #63. The [Codex Task Board](MARKETNEXA_CODEX_TASK_BOARD.md#current-planning-snapshot--17-november-2026-late-reconciliation) carries the exact rolling queue and QA dispositions. Earlier roadmap history is preserved. A published PR or local test result is not integration, hosted acceptance, Owner acceptance or production readiness.

### Current progress by module and shared capability

| Module / capability | Approved scope and current implementation | QA, integration and next work |
|---|---|---|
| Core Platform and Administration | Tenant isolation, API/database authorization, audit and configurable tenant setup remain foundational. A1 Business Profile & Settings and A2 Users & Permissions have Owner-approved local acceptance; hosted validation is outstanding. Core migration and shared-contract work is in draft PRs #32, #38 and #40. | PR #32 migration 037 correction is scoped QA-03 PASS. PR #40 migrations through 048 are scoped QA-08 PASS (706 synthetic PGlite assertions/21 scripts plus 34 focused 037 assertions). PR #38 remains QA-06 BLOCKED for combined source/integration; current PostgreSQL concurrency, connected API/schema testing and contract review are not established. Migration 049 has no replayable SQL and is excluded. |
| Mod 1 — Products, production and physical inventory | Physical identity uses tenant-scoped UUIDs; locations/transfers and stocktake approval boundaries follow approved D-08/D-18/D-30 rules. PR #48 and PR #59 are synthetic local draft/review interfaces only. | PR #48 exact head 0e6ec6f35f13baa6d00c08cc398bb0beb8b7b0a5 has Corrections Required (Medium selected-tenant draft-list defect plus separate Low findings). PR #59 exact head 51afacb3e7108064157976c544064235165b33b9 has Corrections Required (Medium persisted-line tenant validation/malformed line acceptance, plus Low responsive overflow). No stock post, valuation or accounting effect is authorized. C5-INV-04 is Owner-approved but depends technically on a corrected/reviewable stocktake baseline. |
| Mod 2 — Products, Services, Customers, Suppliers and business transactions | Master-data pagination, customer/supplier database regressions, audit-dialog accessibility and debounced search are published in PRs #33, #42, #43 and #47 with scoped exact-head QA passes. PRs #51 and #55 publish further directory accessibility/validation work. PR #49 v0.2 is a Services contract proposal/fixture, not runtime implementation. | Exact-head QA is pending on #51 and #55. C1 shared-contract review and C6 review are requested for #49; no Services API/schema/runtime implementation is authorized before contract review. Mod 2 remains the source of purchasing transactions. Tax, payment/refund and accounting effects retain their separate gates. |
| Mod 2 — Market POS and market events | Market opportunity/application/booking records remain separate from POS market events. PR #52 and #57 publish a product-only, in-memory, non-posting checkout preview. | PR #57 awaits exact-head QA. Owner authorized C4-POS-03 for a bounded synthetic usability/preview continuation only; it is unclaimed in the latest Issue #34 snapshot. No order persistence, reservation, stock movement, tender, refund, receipt, tax, services or accounting effect. |
| Mod 3 — Production Automation and equipment | Recipe/BOM and non-posting plan foundations do not establish actual production execution. Approved direction keeps equipment optional, tenant-configurable and subordinate to safety; released jobs must retain their selected snapshots. | No current Codex 1–5 task or exact PR acceptance record was found in this coordination reconciliation. Actual consumption, machine scheduling, safety evidence and accountant-approved valuation remain gated by specifications, professional review and implementation evidence; no production work is inferred as authorized by roadmap inclusion. |
| Mod 4 — Social Intelligence & Trends | New-app capability remains planned. Existing approved privacy/retention and Owner-review rules remain the boundary. | No current implementation PR/task was found. Metric mapping and D-10 score formula validation remain; no automated stock or financial effects. |
| Mod 5 — Purchasing Automation | Non-posting procurement planning recommendations exist; Mod 2 remains the sole purchasing transaction ledger. | No current implementation PR/task was found. Recommendations must not create purchase orders or duplicate receipts; purchasing automation follows approved Mod 2 contracts. |
| Mod 6 — Accounting & Financial Reports | Integrated accounting architecture is Owner-approved; account and balanced-journal drafts are not a posting system. | Posting, valuation, COGS and financial-report acceptance remain blocked by accountant/Owner decisions and transaction-source integration (including D-05, D-07 and D-38). No current implementation PR/task was found. |
| Mod 7 — Tax, GST and BAS | The D-06 compliance-monitor foundation is partially implemented with Australian advisory monitoring; no alert automatically registers, collects tax, creates an invoice or files a return. | Source transaction completeness, international tax configuration, tax snapshots/rounding and BAS remain unaccepted. D-06B and relevant international tax details require professional/accountant review; no current implementation PR/task was found. |
| Help & Support / Operations | PR #37 is synthetic local Support with scoped QA-05 PASS at 59a279c and its separate Low metadata finding closed. PR #44's original empty-state finding is closed at 0c29748, with a separate Low browser-suite reliability issue. PR #46 has a separate Low PR-description count mismatch. PRs #50, #53, #54, #56, #58, #60, #61, #62 and #63 are additional local synthetic regressions. | Exact-head QA remains pending for the listed newer PRs except the findings noted. The latest claim is C3-SUPPORT-13, transient ticket-list refresh failure/retry, based on PR #63 head b87133c; no PR is published for task 13. Core authentication, hosted tenant tables, operator identity/MFA, diagnostics, retention, monitoring and production operations are not accepted by these tests. |
| Subscriptions, offline operations and licensing | Per-business licensing/entitlement direction and the recapped emergency extension mechanism remain recorded; D-13 lifecycle rules are not reopened. | CDR-20261117-001 is Awaiting Owner only for emergency-extension duration, frequency and cumulative caps. It blocks emergency-extension issuance/offline client acceptance, not online operation or unrelated synthetic design. No emergency-extension implementation is accepted. |
| Approved UI/UX, Founding Partner pilots and portability | Owner-approved MarketNexa UI/UX direction, AAMAZ founding-business attribution and a future tenant-scoped data portability foundation remain requirements. Founding Partner terms/planning remain separate from tenant access. | This coordination review found no approved exact visual specification beyond the documented UI direction; do not invent colors, layouts or visual behaviors. No partner access/data processing or portability implementation is authorized by this snapshot. |

### Current workstream handoff

- **Codex 1:** Continue the existing shared migration/integration and contract handover; address the PR #38 QA-06 source, PostgreSQL and connected-test gates; review the revised Services proposal on PR #49. C1 owns shared contracts/integration, not other workstreams' local corrections.
- **Codex 2:** Owner-reported stopped. PRs #51/#55 await independent QA and PR #49 awaits shared-contract/C6 review. No new Services runtime implementation is Ready.
- **Codex 3:** Issue #36 records C3-SUPPORT-13 as the latest claim. Complete the local synthetic retry regression; address #44/#46 metadata/reliability findings through the owning branch. No later task is evidenced.
- **Codex 4:** C4-POS-03 is Owner-approved and ready for an exclusive claim. Keep the existing #52/#57 QA separate and preserve the component-memory/non-posting limits.
- **Codex 5:** Owner-reported stopped. Correct #48/#59 findings in its own worktree, then continue the already-approved C5-INV-04 only from a corrected/reviewable base; no worktree takeover or session restart.
- **Codex 6:** Independent QA only. Exact-head dispositions remain scoped; current correction/pending queue is recorded in the Task Board. No developer or planner marks QA passed.

### Remaining approval and integration gates

CDR-20261117-001 is the only current shared CDR identified by this reconciliation. Professional approval remains separately required for accounting/valuation, registered-period tax/BAS, refunds/settlement and shared-batch valuation. These are not duplicate Owner requests and do not reopen approved policies. Future A3/A4 implementation, hosted cutover/data portability, partner access, or stock/financial posting needs its own explicit authorization; roadmap inclusion alone does not make it eligible. Shared integration also depends on an ordered source chain through 048, PR #38 compatibility, disposable PostgreSQL concurrency against the current candidate, connected API/security/schema evidence, Services contract review and exact-head Codex 6 QA. Hosted validation remains a later separate gate. The Requirements & Decisions Library policy baseline remains Owner-approved at PR #39 exact head f4f9e78337343c4b6839e35a039a34835512cdd9 / comment #6940803040; PR #39 is still draft and retains two non-blocking QA-09 Low documentation findings.

## Historical forward development pipeline and QA refresh — 18 November 2026

This 18 November pipeline is preserved as historical planning evidence. The 26 November Owner-approved P1–P5 overlay and current exact-head queue in [MARKETNEXA_CODEX_TASK_BOARD.md](MARKETNEXA_CODEX_TASK_BOARD.md) supersede its Ready/Blocked/Proposed and QA intake statements.

This planning update supersedes the 17 November handoff above for current QA status and task ordering; it preserves the earlier milestone and approval history. The full ranked candidate pipeline, acceptance gates and grouped Owner review packets are in the [Codex Task Board](MARKETNEXA_CODEX_TASK_BOARD.md#forward-development-task-pipeline--18-november-2026). Every candidate remains tied to its source issue/PR and exact head. **Ready** means already authorised and technically unblocked; **Blocked** means a dependency remains; **Proposed** means new implementation scope awaits Owner approval.

| Workstream / module | Next candidates and status | Required sequence / boundary |
|---|---|---|
| Codex 1 — Core, security and integration | **Ready:** publish a read-only exact source compatibility map for #32/#40/#33/#38. **Blocked:** combined PR #38 / QA-06. **Proposed:** tenant data portability and local-to-hosted migration implementation. | Keep the ordered migration chain through 048; exclude unreplayable 049. QA-06 needs compatible combined source, disposable PostgreSQL concurrency, connected API/permission tests, domain contract reviews and C6 exact-head review. |
| Codex 2 — Master data and Services | **Ready:** correct proposal-only details on PR #49. **Blocked:** Services runtime implementation. **Proposed:** Bundle & Offers/stored-value implementation scope. | PR #55 `13b3b4a87bbca3a53bebe4bedb0dea01a6143700` is scoped PASS; it does not pass base PR #51 `e28dd626aaf4e7581d8242998d68a90f95c48ecf`, whose QA remains open. PR #49 `fc1466ec26fa64c1b1f0e5472d2351780081aa0f` is Corrections Required — Low. Keep the service proposal distinct from runtime contracts and D-33. |
| Codex 3 — Support & Operations | **Ready:** close current #44/#46 QA corrections. **Blocked:** complete local recovery PRs #64/#65 through exact-head QA in stack order. **Proposed:** hosted support operations package. | PR #64 `014cc937ec2052e9528586ce19b1cfd4f273ac88` and #65 `75285a4cd527efdb559cb45c5edb4db38ad70284` await QA; #66 `3a0da9a76ce009f6e70329636943766db81f0f22` has a test-only scoped PASS. Local synthetic tests do not establish hosted authentication, operator identity/MFA, retention or production support. |
| Codex 4 — POS | **Ready:** correct PR #57’s stale-price state. **Blocked:** C4-POS-03 until that base correction is independently retested. **Proposed:** durable sale/tender/refund and reconciliation lifecycle. | PR #57 `e7c59711103c6dc5b394e98d31cd216f92b4ff91` is Corrections Required — Low; no persistent sale/payment/stock/accounting effect is accepted. Keep C1 integration and C6 QA ownership separate. |
| Codex 5 — Inventory & Stock Control | **Ready:** correct PR #48 first. **Blocked:** PR #59 correction and C5-INV-04 until #48 is corrected/retested, followed by a corrected and reviewed #59 base. **Proposed:** actual stock/production posting scope. | #48 `0e6ec6f35f13baa6d00c08cc398bb0beb8b7b0a5` has Corrections Required — Medium for selected tenant filtering; #59 `51afacb3e7108064157976c544064235165b33b9` has Corrections Required — Medium for nested cross-tenant item/location IDs and malformed stored lines. These are technical QA blockers, not Owner decisions. |
| Codex 6 — Independent QA | **Ready:** independently review #51 and #64, then #65 after #64; review the updated PR #67 head when published. **Blocked:** retest #49/#57/#48/#59 until corrected exact heads exist. | #55 PASS and #66 scoped PASS remain specific to those exact heads. C6 alone records independent QA outcomes; developer checks and CI do not replace them. |

### Grouped Owner scope review

The pipeline proposes four grouped review packets rather than serial requests after each small task: (1) A3/A4 and tenant export/restore implementation; (2) persisted POS/commercial transaction lifecycle; (3) stock and production effects with Mod 6 accounting; and (4) Founding Partner pilot/data processing with hosted Support operations. These packets are **Proposed**, not CDRs or approvals. The Owner-approved UI/UX, licensing, service, stocktake/transfer and tenant-isolation policies remain settled; implementation scope and delivery gates are separate. CDR-20261117-001 remains the only shared CDR Awaiting Owner. Accountant/legal review continues separately for D-05, D-06B, D-07 and D-38; no professional gate is converted into a Codex or Owner policy approval.

### Planning evidence and limits

The queue is grounded in the current roadmap, Task Board, six development registers, Master Requirements, approved Milestone 2 amendment, Phase 0 final approval handover, Owner-approved Requirements Library baseline and exact PR/issue records checked on 18 November. The handover references `docs/MARKETNEXA_PHASE_0_AUDIT.md`, but that file is absent from this checkout and the PR #39 branch; no undocumented approval or discussion is inferred. No additional UI visual specifications, policy decisions, implementation completion or session activity are claimed.
