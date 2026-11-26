# MarketNexa Shared Contracts — P1 Combined Baseline

**Status:** Source-pinned technical snapshot for owner review; not a new business-policy approval or production-readiness claim.
**Verified source:** PR #97 combined commit `a7cb4eb1d91c3c9ac9c63acc4a7754dbe9729178`, based on PR #40 `ba978b8486d4979a4a5e5c064649b9a7fd150f75` and incorporating PR #38 `9af44240f5363214e6b500c80258bedb58d8b23b` (PR #32/#33 lineage).
**Migration boundary:** Verified source baseline through 048. The role-parity correction proposes forward migration 050; migration 049 remains excluded.
**Use:** C2–C5 may use the verified interfaces below as inspection and integration baselines. Any extension, policy change or write-path integration still requires the relevant Owner/contract approval.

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

## 4. Stocktake contract

The compatibility API remains under `/api/business/{business_id}/inventory`. The proposed Package A head exposes the legacy v1 routes and the v2 workflow separately:

- `GET /stocktakes` — active draft/reviewed/posted record plus recent history and line/baseline/current revision data.
- Legacy `POST /stocktakes`, `POST /stocktakes/{stocktake_id}/lines/{line_id}/count`, `/review`, `/post`, `/close`, `/cancel` — compatibility RPC calls retain their legacy request shape and existing role gates.
- V2 `POST /stocktakes` — set `workflow_version: 2`, `workflow_type` (`full`, `quick`, `custom`), and the applicable product/location/template scope.
- V2 `POST /stocktakes/{stocktake_id}/lines/{line_id}/count` and `/observations/{observation_id}/count` — set `workflow_version: 2`; pass exact decimal quantity or null plus an idempotency key.
- V2 `POST /stocktakes/{stocktake_id}/submit` — submit captured counts using an idempotency key.
- V2 `POST /stocktakes/{stocktake_id}/review` — set `workflow_version: 2`, decision (`approve`, `return`, `reject`), optional comment/classifications and idempotency key.
- V2 `POST /stocktakes/{stocktake_id}/post` — set `workflow_version: 2` and idempotency key.
- `POST /stocktakes/{stocktake_id}/corrections` — create a linked correction with a reason and idempotency key.

The compatibility routes retain their source-pinned legacy role behavior (including legacy Admin-only review/post/close/cancel). The v2 rules are:

| V2 operation | API gate | Database/RPC gate |
|---|---|---|
| Create | Owner/Admin business role plus inventory view and `create` action | Migration 050 wrapper requires active Owner/Admin membership plus inventory view and `create` action before delegating to the retained implementation. The renamed implementation is not executable by `anon` or `authenticated`. |
| Count and submit | Active business membership plus inventory view and `create` action; Staff may act when authorised | `aamaz_stocktake_actor(...,'create',false)` requires the same active membership, module view and action access. |
| Review and post | Owner/Admin business role plus inventory view and `approve` action | V2 RPCs call `aamaz_stocktake_actor(...,'approve',true)`, which requires active Owner/Admin membership and the same module action. |
| Linked correction | Owner/Admin business role plus inventory view and `approve` action | Correction RPC requires active Owner/Admin membership and `approve` action. |

This is role/action parity, not permission bypass: module grants, active tenant membership, location scope, RPC validation and RLS remain required. The new migration 050 is a proposed correction in this draft source, not an independently accepted or deployed migration. The database workflow in migrations 042–048 provides versioned templates, immutable event/count evidence, stale-review return, posted corrections, posting idempotency/serialization and correction lock ordering. The proposed v2 adapter exposes count, submit, review, post and linked correction; template and location/transfer APIs remain outside this route set. API unit tests use mocked RPC forwarding and do not constitute connected Auth/PostgREST acceptance.

The HTTP stocktake interface is the approved adapter for consumers. Direct table mutation is not an acceptable substitute for an RPC workflow.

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
- Stocktake workflow and fixes: migrations `202611100040` through `202611100043` and `202611160044` through `202611160048`; proposed Owner/Admin creation gate: `202611260050_stocktake_create_owner_admin_gate.sql`.
- Master-data compatibility test: `tests/database/master-data-pagination.test.mjs`; database regression manifest in `tests/database/package.json`.
