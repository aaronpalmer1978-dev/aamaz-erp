# MarketNexa Shared Contracts — P1 Combined Baseline

**Status:** Source-pinned technical contract for the Package A/C5 integration candidate; it records approved behavior and does not claim production readiness.
**Combined source base:** C1/C5 integration commit `733800c19c79ef7f2ff620faa24052ac9d677e83`; its parent is PR #97 `13f7ef42071bf478106a77586fb6e54abffff4b9`, and it integrates C5 PR #99 `029c8b460c2d69512d67f8ca31fee1dc9e60f644`. PR #97 includes PR #40 `ba978b8486d4979a4a5e5c064649b9a7fd150f75` and PR #38 `9af44240f5363214e6b500c80258bedb58d8b23b` (PR #32/#33 lineage). Later Package A adapter, response-validation and stale-snapshot corrections are tracked on PR #103; migration 051 adds the forward stale-snapshot guard. The exact current PR head and C6 review SHA are recorded in the handover and Issue #34.
**Migration boundary:** Includes migration 050 for the approved role-parity correction and forward migration 051 for the approved stale-snapshot contract; migration 049 remains excluded. Independent disposable real-PostgreSQL replay through 051 remains required before connected stock-effect acceptance.
**Use:** C5 may use the adapter below as the sole Stocktake HTTP interface. This is not production or hosted-use approval and does not authorize additional posting workflows.

## 1. Identity and security boundary

- A business/tenant is addressed by its immutable UUID. API callers authenticate with the existing bearer-token path; FastAPI derives the active business membership and verifies the path `business_id` against it before forwarding the caller JWT to PostgREST.
- Database rows are tenant-scoped. Cross-tenant foreign keys in the shared physical inventory model use `(business_id, id)` relationships; tenant identity is not inferred from SKU, product name or user-supplied display fields.
- Read/write access is checked at the API and database layers through existing module permissions, role checks, RLS and restricted RPCs. API checks are not a replacement for RLS.
- Posting settings fail closed when absent. The combined source does not authorize live stock, market or accounting activation, hosted use or production use.

## 2. Master-data interfaces in the combined source

All routes below are rooted at `/api/business/{business_id}` and require an authenticated active business context.

| Resource | Verified route contract | Current authorization/behavior |
|---|---|---|
| Products | `GET /products` accepts `q`, `include_inactive`, `stock_tracked_only`, `limit` (1–500) and `offset`; returns `products`, `limit`, `offset`, `has_more`. `POST /products` creates; `GET /products/{product_id}` reads; `PATCH /products/{product_id}` updates. Current pricing is a separate read route, `GET /products/{product_id}/pricing/current?as_of=YYYY-MM-DD`. | Reads require `inventory_products` view; create/edit require corresponding `inventory_products` actions. Tenant predicate is carried to PostgREST and protected by RLS. Product and inventory identities are immutable UUIDs; SKU is a business-scoped display/business identifier. Product listing omits current price; consumers use the pricing read route. |
| Customers | `GET /customers` accepts `q`, `include_inactive`, `limit` (1–500), `offset`; returns `customers`, `limit`, `offset`, `has_more`. `POST /customers`, `GET /customers/{customer_id}`, `PATCH /customers/{customer_id}`. | Current directory routes are Owner-only because no broader customer permission policy is approved in this source. List order is `customer_name,id` for deterministic offset pagination. Tenant filter and RLS apply. |
| Suppliers | `GET /suppliers` accepts `q`, `include_inactive`, `limit` (1–500), `offset`; returns `suppliers`, `limit`, `offset`, `has_more`. `POST /suppliers`, `GET /suppliers/{supplier_id}`, `PATCH /suppliers/{supplier_id}`. | Current directory routes are Owner-only because supplier contacts are private and no broader supplier permission policy is approved in this source. List order is `supplier_name,id`. Tenant filter and RLS apply. |

These are current code contracts, not a universal authorization policy for all future MarketNexa tenants. Permission expansion requires its approved business rule and server/database tests.

### C2 TPL promotion HTTP contract — C1-reviewed v0.1, consumer confirmation pending

**Status:** C1 has reviewed C2's proposal in Issue #34 comment `#7183223328` against migration 033, the existing template API, tenant identifier engine and migration-037 inventory identity trigger. This is the proposed adapter contract for C2 review; it is not an implemented route, Owner approval for stock posting, or authorization for C2 to create a parallel API/RPC. C1 owns any shared adapter implementation.

- **Route:** `POST /api/business/{business_id}/product-templates/{template_id}/promote`. The authenticated active business and tenant UUID are resolved by the existing FastAPI dependencies; the bearer JWT is forwarded to the existing `aamaz_promote_business_product_template` RPC. Do not call the RPC directly from the browser.
- **Request:** `{product_name, description, category, print_minutes_per_unit, filament_slots, use_expected_rrp, manual_price_inclusive, effective_on, reason, idempotency_key, manual_sku?}`. The adapter maps to the existing `p_*` RPC parameters. `manual_sku` is optional; tenant-configured identifier allocation remains authoritative.
- **Existing database validation:** name 1–160 characters; print time positive, maximum 1,000,000 and precision 6; 1–50 ordered filament slots, each exactly `{slot_number, rate_key, grams_per_unit}`, with configured rate key `material.pla|material.petg|material.tpu|material.abs`, positive grams up to 1,000,000 at precision 6; `effective_on` is today or later; reason 3–500; idempotency key 1–100. When `use_expected_rrp=true`, manual price must be null and the TPL expected RRP is used. Otherwise a positive two-decimal GST-inclusive manual price is required.
- **Authorization:** require the existing active tenant membership, `inventory_products` view, `create` and `edit` actions at FastAPI, then forward the user's token unchanged. The existing database RPC repeats active membership and both module-action checks. No Owner/Admin-only assumption is added: any member with those explicit grants may act. RLS/RPC authority remains mandatory.
- **Success response:** the existing RPC result `{template, product, manufacturing_spec, price, replayed}`. C1 recommends HTTP 201 for a first promotion and HTTP 200 for an idempotent replay. Require each nested value to be an object and `replayed` to be boolean; validate returned UUID fields before returning success. A response-shape/transport failure maps to 503.
- **Idempotency:** the same tenant, TPL, idempotency key and identical request fingerprint returns the same SKU, product, specification and initial price with `replayed=true`. A retry with changed content or a different key after promotion is a conflict (`23505`→409), not a second product. Do not generate a new key during automatic retry.
- **Database error mapping:** `42501`→403; `P0002`→404; `23505`, `23503`, `55000`→409; `22023`, `23514`, `22003`→422; `22P02`→400 when it reaches PostgREST (normal FastAPI UUID/schema validation remains 422); infrastructure or malformed success response→503. Do not return raw database details.
- **Pricing and stock boundary:** price uses the saved TPL costing/tax snapshot and chosen expected/manual amount at `effective_on`; history is immutable. Promotion creates the sellable product, manufacturing specification, price version and audit records atomically. With the current stock-tracked product trigger it also creates/links the canonical physical inventory identity and identity event. It creates no opening quantity, stock balance, stock movement, reservation, purchase, sale, tax collection activation, journal or financial posting. Do not let the client set `inventory_item_id` or create a VAR as part of promotion.
- **Baseline/tests:** requires the full source chain through migration 037 for canonical product identity and 033/034 for promotion and tenant identifiers; migration 049 remains excluded. Existing synthetic PGlite assertions in `tests/database/product-template-skus.test.mjs` cover permission denial, cross-tenant denial, identifier allocation, expected/manual price, idempotency, changed-payload conflict, audit rollback, and no balances/movements/journals. This is sequential PGlite evidence only, not real PostgreSQL concurrency or connected Auth/PostgREST acceptance.

C2 confirmation is needed before implementing or consuming the route in UI. Unresolved accounting, tax activation, inventory valuation, production recipe and variant policies remain governed by their existing decisions; this contract does not decide them.

## 3. Canonical physical inventory contract

### Verified identities and balances

- `business_inventory_items.id` is the canonical tenant-owned physical-item UUID. It carries an explicit lower-case `base_unit` and business ownership.
- `business_products.inventory_item_id` links one commercial product identity to a physical item. Multiple products may reference the same item; they must not create duplicated stock or costs.
- `business_stock_location_balances` is keyed by `(business_id, location_id, inventory_item_id)` and holds one quantity per physical item and location, with nonnegative quantity and a stock revision. The one-location default is seeded generically; a business can later manage its locations through the migration-defined workflow.
- Movements snapshot the physical inventory identity and stock unit. Historical product/TPL/SKU/VAR identifiers remain separate from the canonical physical-item key.
- The legacy `business_stock_control` projection remains available for compatibility; consumers needing location-specific balances must use the location-aware contract and must not sum product aliases as separate stock.

### Existing API surface

`/api/business/{business_id}/inventory` exposes:

- `GET /status` — reports the fail-closed inventory `posting_enabled` state.
- `GET /stock` — stock-control projection with canonical `inventory_item_id`, quantity, unit, revision and linked product aliases.
- `GET /items` — active physical items with active linked stock-tracked products.
- `GET /movements` — recent immutable movement evidence, including quantity before/after, unit, idempotency key, reversals and actor.
- `GET /products` — active stock-tracked product identities for stocktake selection.
- `POST /adjustments` — forwards to `aamaz_record_inventory_adjustment`; current route requires Owner/Admin, inventory view and `approve` action; request requires reason and idempotency key.
- `POST /products/{product_id}/physical-item` — Owner/Admin linking request forwarded to `aamaz_link_business_product_inventory_item`; requires inventory edit permission, reason and idempotency key.
- Stocktake routes are listed in §4.

The cited database migrations also define atomic location, transfer, reservation, tracking-mode-conversion and correction RPCs. The combined FastAPI source does **not** expose a complete location/transfer/conversion/correction API for all those functions. Do not build another module against inferred route names or call database RPCs directly from a client; a reviewed API adapter/contract is still required.

## 4. Stocktake HTTP adapter contract (Package A / C5)

**Pinned sources:** Combined C1/C5 base `733800c19c79ef7f2ff620faa24052ac9d677e83`, including PR #97 `13f7ef42071bf478106a77586fb6e54abffff4b9` and PR #99 `029c8b460c2d69512d67f8ca31fee1dc9e60f644`. The PR #99 Stocktakes UI remains an explicitly browser-local, synthetic, non-posting workbench; it does not yet call this HTTP adapter. This section pins the backend interface for connected integration. The final PR head and C6 review SHA are recorded on Issue #34. Migration 049 is excluded.

**Base path:** `/api/business/{business_id}/inventory`. Use the existing bearer-token flow. FastAPI validates active membership and forwards the caller JWT to PostgREST. RLS and restricted RPCs remain authoritative. Direct table writes are prohibited.

### Reads

- `GET /products` returns active tracked products (maximum 500) with product UUID, SKU, name, `track_stock`, canonical `inventory_item_id` and active state. Requires `inventory_products` view.
- `GET /locations` returns tenant-scoped stock locations (maximum 200), including active/default flags. `GET /stocktake-templates` returns tenant-scoped templates (maximum 200) with their immutable revisions (maximum 1,000); both require `inventory_products` view. The create RPC remains authoritative for rejecting inactive or cross-tenant locations and template revisions.
- `GET /stocktakes` returns `{active, history, limit: 20}`. History headers expose workflow type, template revision, submission/status timestamps, scope snapshots and correction linkage. The active record includes physical lines and aggregate observations, selected locations, current location balance and both global/location revision evidence, variance, stale indicators, reservation baseline, reconciliation case, physical variant identity/options, active aggregate variant balances, and the review classification/comment for the current submission revision. Header metadata includes a correction's reason and its linked corrections. This is read-only advisory evidence; the database RPC rechecks revisions and reservations before any posting. Requires `inventory_products` view.
- Historical stocktake rows remain in `history`; `active` is the newest row in the current migration's open-status set (`draft`, `counting`, `submitted`, `under_review`, `reviewed`, `returned`, `approved`, `posted`). The API does not synthesize a per-line variance explanation: approved V2 review stores the review comment on selected `business_stocktake_review_lines`, and the global `business_stocktakes.review_comment` is the overall review comment.

### C5 discrepancy reconciliation — Issue #34 comment `#7183509710`

1. **Observation/read model:** `GET /stocktakes` now returns both physical `lines` and aggregate `observations`. Lines include product/variant identity, location, baseline and current quantities, global and location revisions, reservation baseline, variance, stale indicator and the current submission's review line (`variance_classification` and `review_comment`). Aggregate observations include their captured expected/count quantities and revision snapshot, current per-variant balances for the selected location, a `revision_evidence_changed` advisory flag and any reconciliation case. RPCs remain authoritative for stale checks and posting.
2. **Location source:** `GET /locations` returns `{locations, limit}` from the caller's tenant-scoped PostgREST/RLS view and requires `inventory_products` view. It includes active and default flags; inactive-location rejection remains a database/RPC responsibility. It does not create or modify locations.
3. **Custom template source:** `GET /stocktake-templates` returns `{templates, limit}`. Each template includes its name/description and immutable `revisions` list (scope, reason, revision number and creator/time). This is read-only; custom create still submits an existing `template_revision_id`, and the RPC validates tenant, archive and active-location/product scope.
4. **Correction history:** History headers expose a correction's `original_stocktake_id`, `reason`, requester and timestamp where the stocktake is itself a correction, plus the listed linked corrections for original headers. The result is bounded by the existing 20-header history window; it is not a substitute for a complete audit export.
5. **Comments/classifications:** The API exposes the persisted `variance_classification` and `review_comment` per line for the current submission revision, plus the stocktake-level `review_comment`. It does not add or infer a separate variance-explanation field, nor does it expose older review revisions through this read response; immutable database/audit history remains the source for those revisions.

These are read-contract additions only. They do not authorize C5 to implement C1-owned backend routes, change review policy, or add a stock writer. All reads use the authenticated caller token, explicit `business_id` filters and the existing RLS boundary.

### V2 writes

Every V2 write requires an idempotency key. Each route validates the minimum JSON shape returned by its specific database RPC. In particular, `aamaz_save_stocktake_count_v2` returns `stocktake_id`, `line_id`, `observation_id` and `replayed` (it does not return a status); replay responses may omit operation-specific counts/revision fields. Clients must not infer a stock posting from draft creation, count, submission, review or correction-draft responses.

| Operation | Request shape | Authorization |
|---|---|---|
| `POST /stocktakes` | `workflow_version: 2`; `workflow_type: full\|quick\|custom`; trimmed `idempotency_key` (1–100); unique `product_ids` (max 500), `location_ids` (max 100); optional `template_revision_id` only for custom (required for custom). | Owner/Admin business role + `inventory_products` view + `create`. Migration 050 wrapper checks active Owner/Admin membership and the same view/action before delegation; retained implementation is not executable by `anon`/`authenticated`. |
| `POST /stocktakes/{id}/lines/{line_id}/count` and `/observations/{observation_id}/count` | V2 records require `workflow_version: 2`; finite nonnegative decimal `counted_quantity` with at most 3 fractional digits or `null`; idempotency key (1–110). | Active member + view/create; authorized Staff may count. API and `aamaz_stocktake_actor(...,'create',false)` apply the same module/action check. |
| `POST /stocktakes/{id}/submit` | Idempotency key (1–110). | Active member + view/create; authorized Staff may submit. |
| `POST /stocktakes/{id}/review` | `workflow_version: 2`; `decision: approve\|return\|reject`; optional comment (max 500), classifications (max 500), key (1–110). `selected_line_ids` is not accepted for V2. | Owner/Admin + view/approve at API and RPC. `return` requests recount. |
| `POST /stocktakes/{id}/post` | `workflow_version: 2`; idempotency key. | Owner/Admin + view/approve at API and RPC. Still blocked while inventory posting is disabled. |
| `POST /stocktakes/{id}/corrections` | Reason length 3–500; idempotency key length 1–80. | Owner/Admin + view/approve at API and RPC. Creates a linked correction draft only; no immediate posting. |

Option A is approved in Issue #34 comment #7182999526 and reconciled by C6 in #7183096535: Owner/Admin create; authorized Staff count and submit; Owner/Admin review, approve, post and create linked corrections. Membership, module/action grants, location scope, RLS, RPC validation, audit and idempotency remain required at both API and database layers.

HTTP error mapping: `42501`→403, `P0002`→404, `23514`/`22023`→422, `23505`/`55000`/`40001`→409. A `40001` stale conflict requires a new physical count before review/post. Invalid RPC response or transport failure is 503; request validation is 422.

### Legacy compatibility and limits

Legacy-shaped create/count/review/post/close/cancel routes retain their source-pinned legacy gates, including Admin-only legacy review/post/close/cancel. They are not the V2 adapter. V2 defines no close/cancel operation; use `review` with `return` for recount and explicit `post` only after authorized review. Do not invent a substitute route. Location and template reads are included as selection/read-model dependencies; location management, transfer APIs and template mutation remain outside this adapter.

C6's early synthetic checkpoint is scoped, not full QA. C8's PostgreSQL replay passed through 050 but acceptance exposed the V2 stale-snapshot gap, now corrected by migration 051. Disposable real-PostgreSQL replay through 051, API/RPC permission parity, tenant/location isolation and connected local acceptance remain outstanding prerequisites. PGlite and mocked API forwarding do not satisfy these gates. No hosted/production use or connected stock-effect acceptance is implied.

## 5. POS and operational transaction boundary

- Existing sales-order reads/writes are exposed at `/api/business/{business_id}/sales`. Durable order creation uses `aamaz_create_sales_order`; reserve, fulfil and cancel use `aamaz_transition_sales_order`, all with caller-supplied idempotency keys.
- Current sales-order writes require Owner/Admin role plus the relevant `sales_markets` and `inventory_products` view/action checks. Reservation/fulfil/cancel are approval actions. The current source carries product UUID and quantity, not a new POS tender contract.
- Market-event writes remain separate, behind the default-off Market POS setting and inventory-posting setting. The API has distinct event, stock allocation, pending sale, review and Owner closeout paths; a market sale is not interchangeable with a sales order.
- No payment/tender, refund, stored-value, accounting journal or operational-to-accounting event interface is pinned by this P1 source snapshot. Do not infer that sale recording authorizes cash, card, GST or general-ledger posting.

## 6. Contracts deliberately not established here

| Area | Verified state at this source | What remains gated |
|---|---|---|
| Universal UOM | `base_unit` is validated as a bounded text code and copied into transaction snapshots. | Conversion tables, precision/rounding, cross-unit arithmetic and purchasing-vs-stock units. No conversion behavior is approved by this snapshot. |
| Services/consumables | No canonical service master or service-consumable transaction endpoint is in the inspected migrations/API. | Service sales, fulfillment, consumable issue, revenue/tax and cost attribution. C2 proposal plus C1/C4/C5 review required. |
| Locations/transfers | Tenant-scoped location, balance, transfer tables and RPCs exist in migrations 038 onward. | Complete connected FastAPI location/transfer interface and owner-approved integration adapter; verify no competing writer. |
| POS tender/returns | Existing market sales and closeout/reconciliation are separate workflows; sales-order endpoints do not define POS tenders. | Tender records, settlement/fees, returns/refunds, tax treatment, cancellation and reversal contracts. |
| Accounting events | Existing accounting functionality does not provide a reviewed universal operational-event outbox contract in this snapshot. | Event schema, idempotency, delivery/reconciliation, journal rules and correction semantics. No GL posting may be inferred. |
| Opening stock | Canonical identity and stocktake foundations exist. | A dedicated opening-stock transaction lifecycle/API, effective date, approvals, and valuation/cost policy. A generic adjustment/stocktake is not a substitute. |

## 7. Verification gates and owners

1. C2 reviews product/customer/supplier API shapes, pagination and catalogue source paths against PR #97 before extending its master-data work.
2. C4 reviews product/pricing reads and distinguishes order, market-event and tender contracts; no durable payment/posting implementation follows from this snapshot.
3. C5 reviews physical-item/location/stocktake data paths and identifies which operations remain API-unexposed; this is a source/contract review, not implementation authorization.
4. C1 owns the shared schema, security, API adapter and integration decision. Domain owners record mismatches/dependencies on Issue #34.
5. Independent C6 QA-06 applies only to its exact reviewed SHA and must distinguish source review, PGlite synthetic tests, real PostgreSQL concurrency, connected local Auth/PostgREST/RLS and hosted validation. The last two have not been established by this document.

## 8. Source map

- Master data APIs: `backend/products.py`, `backend/customers.py`, `backend/suppliers.py`.
- Inventory API: `backend/inventory.py`; order API: `backend/sales.py`; market API: `backend/market_events.py`.
- Canonical physical identity: `supabase/migrations/202611090037_shared_physical_inventory_identity.sql`.
- Locations/transfers/reservations: migrations `202611100038` and `202611100039`.
- Stocktake workflow and fixes: migrations `202611100040` through `202611100043` and `202611160044` through `202611160048`; Owner/Admin creation gate: `202611260050_stocktake_create_owner_admin_gate.sql`; stale revision guard: `202611260051_stocktake_v2_stale_snapshot_guard.sql`.
- Master-data compatibility test: `tests/database/master-data-pagination.test.mjs`; database regression manifest in `tests/database/package.json`.
