# MarketNexa Module 3 Availability Inputs — Contract Proposal v0.3

**Status:** C5 inventory mapping and C2/C4 source-boundary reviews are recorded. This v0.3 proposal delta is not accepted or pinned and is not approved for runtime use; C6 exact-head review is pending.

**Owner scope:** Issue #34 Owner direction #7479431879; Module 3 bounded lead authorization #7470116295.

**Requirements source:** PR #117, exact head `108db8cbe20ed0678bdb7d86eab1b69cf8da9b3c`; earlier calendar/planning matrix remains pinned to `d272ed11db36498117b8e4f121c45f93cc95a612`.

**Inventory source reviewed:** PR #103 exact head `2c788de2360da4f84dd367faf2fefbcd76929cbf`.

**C5 source/readiness review:** PR #106 exact head `0a07961c4f2d4db048e6f116dc46027484ecaa1f`, recorded in Issue #34 comment #7470171774.

**Core calendar source reviewed:** PR #118 exact head `0199feb9112c20889ff359c01985793d6fe22475`.
**Product lead-time dependency:** C2 PR #119 exact head `d001483bc6b4d77fca63a841c9286ca96654ba76`; pending integration and exact-head QA when this proposal was written.
**Sales and Market source review:** combined source PR #120 exact head `632a547b3aed83a09d70e0d57475fcea3001544f`; bounded source-owner confirmations from C2 (sales orders) and C4 (market allocations) are incorporated below. These confirm source facts, not permission to implement or a pinned consumer contract.

This is a read-only contract proposal for later Module 3 material and equipment inputs. Seasonal planning, capacity-based recommendations, job scheduling/replanning, and calendar-to-work behavior remain in the later milestone. This proposal does not define a recommendation algorithm, prioritization policy, inventory posting, reservations, job scheduling, replanning writes, or a new database/API implementation. Source-owner review is required before any consumer treats these inputs as complete or authoritative.

## 1. Ownership and trust boundary

| Concern | Owner / source of truth |
| --- | --- |
| Shared DTO/version, authenticated adapter boundary, tenant and permission enforcement | C1 Core |
| Product, recipe, product lead-time and product identity | C2 master data; lead-time semantics remain the Owner-approved whole elapsed minutes contract |
| Physical-item on-hand balances and locations | C5 Inventory; canonical balance fields and tenant/module RLS are confirmed, but no general location-scoped read API or per-location ACL exists. The location-scoped adapter contract remains to be pinned. |
| Sales-order commitment source facts and read permissions | C2 Sales; current API/RLS permission mismatch and missing source revision must be resolved before use |
| Market allocation source facts and read permissions | C4 Market POS; current projection omits required location/revision fields and does not establish complete release/freshness semantics |
| Equipment identity, capacity, downtime and scheduled-work data source owner | **Unresolved.** No source/model was found in the reviewed chain. C5 is the Module 3 lead and reviewer, but this does not establish ownership of an equipment data ledger. |
| Calendar entries and business-calendar configuration | Core Calendar; calendar remains a separate source and is not an equipment or inventory ledger |
| Independent contract and security review | C6, against an exact published source SHA |

Tenant and actor identity are derived from the existing authenticated business-membership context. A request-body tenant ID, role claim, location ID or selected product never grants access. Adapters use the caller's user-scoped token and existing API/RLS permissions. No service-role read, direct client RPC bypass, cross-tenant join, or new permission default is introduced.

Migration 038 grants authenticated SELECT on `business_stock_location_balances` and its RLS policy checks tenant-scoped `inventory_products:view`. No per-location ACL or user-to-location grant is present in this source chain. This identifies the current table boundary; it does not provide a location-scoped HTTP API. A selected/filter location narrows a tenant-authorized read but never grants access.

The currently inspected production-plan read boundary requires active tenant membership and effective `production:view` and `inventory_products:view` access. That is not blanket permission to read Sales/Market commitment rows. Each provider must retain its source module's existing effective view permission, tenant RLS, and location checks. The current Sales order API requires Owner/Admin plus `sales_markets:view` and `inventory_products:view`, while direct SELECT RLS on its order, line and reservation-event tables checks `sales_markets:view` only. A direct PostgREST/RLS adapter would therefore expose a broader read path than the API; it is not an approved substitute. The current Market event/allocation endpoint and allocation-table RLS require `sales_markets:view` and `inventory_products:view`; however, event-header RLS alone checks only `sales_markets:view`, and must not be conflated with allocation access. The endpoint also omits required allocation fields and does not establish complete freshness. Until source-owner reconciliation pins equivalent API and database read boundaries, these source observations are unavailable for a complete Module 3 snapshot. If access is denied or cannot be verified, the source observation is unavailable and the aggregate snapshot incomplete, without returning protected rows or disclosing their existence. No new permission key or default is proposed.

## 2. Read-only material availability input

The provider returns physical-item facts by canonical inventory UUID and location. Commercial product/SKU aliases are references only; aliases sharing one physical item must not multiply the balance or commitments.

### Proposed request and response shape

The names below describe a proposal, not existing endpoints or SQL functions. The material response separates (1) physical on-hand, (2) Sales order reservations, (3) Market allocations and (4) committed production work. These source classes must not be collapsed into a single “available” value. C5 has confirmed the on-hand source fields; C2/C4 have confirmed their source boundaries and limitations. No current endpoint is confirmed as a complete producer for these arrays.

```text
MaterialRequirementV1 {
  product_id: UUID,                 # requested product; tenant-scoped
  recipe_line_ref: string | null,   # stable consumer reference, not a ledger ID
  inventory_item_id: UUID,          # canonical physical identity
  required_quantity: decimal-string,
  required_unit: string,            # must equal the item's configured base unit in v1
  required_by_date: YYYY-MM-DD,     # date-only requirement; no implicit timezone conversion
  location_id: UUID | null          # null means location not yet selected, not all locations
}

MaterialAvailabilitySnapshotV1 {
  tenant_id: UUID,                  # derived from membership; never accepted as authority from the client
  scope: { location_ids: UUID[] | null },
  snapshot: {
    state: "complete" | "incomplete" | "stale",
    observed_at: RFC3339 instant | null,
    sources: [SourceObservationV1]
  },
  physical_on_hand: [MaterialOnHandObservationV1],
  sales_order_reservations: [SalesOrderReservationObservationV1],
  market_allocations: [MarketAllocationObservationV1],
  committed_production_work: [CommittedProductionWorkObservationV1],
  requirements: [MaterialRequirementV1]
}

MaterialOnHandObservationV1 {
  inventory_item_id: UUID,
  location_id: UUID,
  quantity_on_hand: decimal-string,
  unit: string,
  stock_revision: opaque string | null,
  observed_at: RFC3339 instant | null
}

SalesOrderReservationObservationV1 {
  order_line_id: UUID,
  inventory_item_id: UUID,
  location_id: UUID,
  reserved_quantity: decimal-string,
  fulfilled_quantity: decimal-string,
  released_quantity: decimal-string,
  unit: string,
  line_revision: opaque string | null,
  observed_at: RFC3339 instant | null
}

MarketAllocationObservationV1 {
  allocation_id: UUID,
  market_event_id: UUID,
  inventory_item_id: UUID,
  location_id: UUID,
  reserved_quantity: decimal-string,
  sold_quantity: decimal-string,
  released_quantity: decimal-string,
  unit: string,
  allocation_revision: opaque string | null,
  observed_at: RFC3339 instant | null
}

CommittedProductionWorkObservationV1 {
  work_commitment_id: UUID,
  inventory_item_id: UUID,
  location_id: UUID,
  committed_quantity: decimal-string,
  unit: string,
  required_by_date: YYYY-MM-DD | null,
  commitment_state: namespaced string,
  source_revision: opaque string | null,
  observed_at: RFC3339 instant | null
}

SourceObservationV1 {
  source_key: namespaced string,
  state: "available" | "incomplete" | "unavailable" | "stale",
  revision: opaque string | null,
  observed_at: RFC3339 instant | null
}
```

### Source observations, permission parity and current limitations

The response reports separate source observations and raw facts, not a computed “usable” or net-available quantity. `physical_on_hand` means the canonical location balance only; it does not subtract any commitments. Sales, Market and production-work commitments remain separate arrays with source-specific status/revision evidence. The proposed inputs are `inventory.location_balance`, `sales.order_commitments`, `market.event_allocations`, `production.work_commitments`, and `production.equipment_capacity`. These names and proposed DTOs do not assert that compatible read APIs exist. A required source is complete only when its permission, tenant/location scope, identity/unit projection and source revision/freshness are all verified. An unavailable, unauthorized, incomplete or stale required source makes the overall snapshot incomplete/stale; it must not be represented by an empty set that looks like a measured zero.

- Physical on-hand is the quantity for one `(business_id, location_id, inventory_item_id)`, not a product-alias sum. The canonical table in the reviewed chain is `business_stock_location_balances`, with `quantity_on_hand numeric(18,3)`, base unit from the canonical inventory item and a per-location `stock_revision`; `business_stock_control` is a legacy aggregate projection. The current `GET /inventory/stock` reads that aggregate projection and is **not** a location-availability endpoint. A future producer must enforce active membership, the existing effective Inventory read permission, tenant-scoped item/location joins and authorized location scope consistently at API and database/RLS boundaries. C5 has confirmed the data source, not the exact consumer-facing read contract or a permission-parity assertion; until those are pinned, the on-hand source cannot make a complete Module 3 snapshot.
- `sales_order_reservations` is a separate raw commitment source. Schema migrations 016/025/037/038/039 store reserved, fulfilled and released counters and append-only reservation events, with canonical item and line location, but the existing `GET /api/business/{business_id}/sales/orders` DTO omits item, location, unit and revision. It has no independently versioned per-line reservation-bucket revision or stale/freshness state; order-level `updated_at` is not a bucket revision. The API requires Owner/Admin plus `sales_markets:view` and `inventory_products:view`, whereas direct SELECT RLS on order, line and reservation-event tables checks only `sales_markets:view`. Thus the API and direct RLS paths have different audiences and neither is a pinned Module 3 producer. Missing/denied/unverifiable reads or revisions are incomplete/unavailable, never zero. A later source contract must choose an authorized projection and revision/freshness strategy, and specify counter-transition semantics before deriving any outstanding amount. C1/C2 own that proposal seam; no RLS/API correction is authorized here.
- `market_allocations` is separate from event-header visibility. The allocation endpoint and allocation-table RLS require `sales_markets:view` plus `inventory_products:view`; event-header RLS checks only `sales_markets:view`. The endpoint is tenant-scoped but omits allocation `location_id` and `updated_at`, and has no completeness/freshness signal. Rows are keyed by commercial product rather than canonical physical item, so a future projection must resolve each product to its tenant-owned inventory identity without multiplying aliases; missing or ambiguous mappings are incomplete. Rows have reserved, sold and released counters; `updated_at` is one shared row revision updated by reservation/sold writers, not an independent revision per counter. No released-quantity writer/revision or active-location semantics for existing allocation rows was identified. Therefore the current endpoint cannot provide complete, fresh, location-aware allocation observations. A later source contract must pin the projection, canonical item mapping, event-vs-allocation audience boundary, full release and location lifecycle, and freshness token. Until then this source is incomplete/unavailable and contributes no usable commitment result. Do not treat event-header visibility as allocation permission or `updated_at` alone as sufficient freshness.
- The current `aamaz_stocktake_reserved_quantity(business_id, inventory_item_id, location_id)` helper adds outstanding sales-order reservations and open market allocations. It is suitable for the stocktake stale-count guard, but it cannot supply the separate fields required here. It must not be mislabeled as either bucket or used to report both buckets without another source-level decomposition. It does not resolve the API/RLS mismatch, source-specific revision or freshness requirements above.
- `committed_production_work` means material explicitly committed by an approved production-work source, distinct from planning drafts, reservations, and stock issues. The existing `business_production_plan_drafts` rows are immutable planning drafts and explicitly create no reservation or material issue; they are **not** commitments. No authoritative committed-work source, source owner, lifecycle states, location attribution, unit rule or revision token is identified. These fields cannot be finalized without that owner/source definition. Until then this source is unavailable, contributes no commitment rows, and makes a requested complete snapshot incomplete. Do not return a fabricated zero or infer commitment from a draft/schedule.
- `required_by_date` and `required_quantity` are the consumer's explicit demand, not stock facts. A missing `location_id` means the consumer has not selected a source location. It must not be interpreted as permission to search all tenant locations or to promise availability across them.
- Quantities are exact decimal strings with their source unit. Zero is a known measured zero; a missing source, denied source, failed read, unsupported unit, or absent revision is unknown. No rounding, UOM conversion, cross-unit arithmetic, or allocation of aggregate stock among variants is defined here. Mismatched units make the snapshot incomplete.
- This proposal intentionally does not define a `usable_quantity`, `net_available_quantity` formula or shortfall-priority rule. The source owners must prove that commitment buckets are disjoint and non-duplicative before a later contract version can define any derived availability. Until then, consumers receive four separately statused observations and must not subtract, combine, or infer stock availability from them.

## 3. Read-only equipment interval input

No equipment identity/specification, capacity, downtime or scheduled-work table/API was found in the reviewed PR #103 migration/backend source. The source-of-truth owner for those records is **unresolved**. The following is therefore a **future producer contract**, not a claim that equipment records currently exist or that C5 owns an equipment ledger.

```text
EquipmentAvailabilityRequestV1 {
  window_start: RFC3339 instant with explicit offset,
  window_end: RFC3339 instant with explicit offset,  # greater than start
  location_ids: UUID[] | null,
  equipment_ids: UUID[] | null
}

EquipmentAvailabilityRowV1 {
  equipment_id: UUID,                 # tenant-owned immutable identity
  location_id: UUID | null,
  capacity_quantity: decimal-string | null,
  capacity_unit: namespaced string | null,
  interval_start: RFC3339 instant with explicit offset,
  interval_end: RFC3339 instant with explicit offset,
  downtime_blocks: [EquipmentBlockV1],
  scheduled_work_blocks: [EquipmentBlockV1],
  source_revision: opaque string | null,
  observed_at: RFC3339 instant | null,
  completeness: "complete" | "incomplete" | "stale"
}

EquipmentBlockV1 {
  source_record_id: UUID,
  interval_start: RFC3339 instant with explicit offset,
  interval_end: RFC3339 instant with explicit offset,
  occupied_capacity_quantity: decimal-string | null,
  capacity_unit: namespaced string | null,
  source_revision: opaque string | null
}
```

Intervals are represented as half-open `[start, end)` instants to avoid ambiguous adjacent boundaries. Capacity and occupied quantities must use the same source-defined unit; no cross-unit conversion or assumed machine rate is permitted. `null` capacity or unit means unknown, not zero or unlimited. A missing location is not globally available at all locations. Downtime and scheduled-work blocks remain distinct source facts; this contract does not calculate feasible run time, machine eligibility, yield, concurrency, overtime, or schedule placement.

Before implementation, C5 must confirm whether a source exists and identify its owner, or record that an owner/source proposal is still needed. The eventual source owner must identify the immutable equipment ID, tenant/location ownership, capacity unit and scale, interval semantics, downtime/scheduled-work source records, revision token, and effective caller permissions. Until an owner and source are established, the provider reports `production.equipment_capacity` as unavailable, and a downstream feasibility result must be incomplete rather than assuming unrestricted capacity.

## 4. Freshness, incompleteness and permission behavior

- Each independently changing source contributes a source revision. A source with no reliable revision/watermark reports `revision: null` and makes the snapshot incomplete; a stock-balance revision alone does not prove reservation or schedule freshness.
- `observed_at` records when the source read occurred. No age-based stale threshold is introduced by this proposal. A snapshot is stale when a required source revision is known to have changed after it was read or cannot be validated at the point of use.
- Stale or incomplete inputs cannot support a positive feasibility claim. The consumer must reload or present “availability not verified”; it must not substitute zero, unlimited capacity, or an older revision.
- A caller without the necessary source permission receives no protected rows. Combined responses must not disclose the existence, names, quantities, reasons or revision values of hidden source records. If a required provider cannot be read, return a generic incomplete-input outcome without identifying hidden records.
- Tenant, product, canonical item, location and equipment joins must be tenant-scoped. A cross-tenant or unauthorized location is rejected or produces no protected data without revealing that location's existence.

## 5. Explicit exclusions

This v0.3 proposal does not add or authorize:

- inventory/equipment schema, RLS policies, database grants, views, RPCs, FastAPI routes or UI;
- stock reservation, allocation, issue, transfer, adjustment, movement, costing or accounting writes;
- production job creation, schedule creation/movement, automatic replanning or Owner approval workflow;
- seasonal planning, capacity-based recommendations, and calendar-to-work behavior;
- computed net availability, reservation precedence, shortage tolerance or must-have policy;
- unit conversion, rounding, yield/wastage, machine eligibility, per-machine run-time derivation, working-hours interpretation or overtime;
- treating Core Calendar events as equipment downtime or schedule blocks;
- module entitlement/billing, hosted or connected runtime, or real-business data.

Any later Module 3 feasibility/recommendation or editable-replanning behavior remains subject to its readiness gate and separate implementation stage. Scheduled work remains unchanged until the Owner explicitly approves a proposed change. This contract groundwork does not begin that implementation.

## 6. Synthetic acceptance criteria for a future adapter

1. Two fictional tenants have disjoint products, physical items, locations, reservations, market events, equipment and revisions. Cross-tenant requests expose no rows.
2. Two commercial products linked to one canonical inventory item produce one physical on-hand quantity per location, not duplicated stock.
3. A fixture keeps Sales order reservations and Market allocations in separate arrays and never returns the combined stocktake reservation helper as either source. A commitment array can be complete only when the source owner has pinned its population, state transitions and revision/freshness semantics. Closed/cancelled allocations and fulfilled/released amounts are included or excluded only according to that approved source definition; until release semantics are verified, the Market source is incomplete.
4. A production-plan draft alone never appears as a committed material reservation. If no committed-work source exists, its source observation is unavailable, it contributes no commitment rows, and the snapshot is incomplete.
5. Known zero is serialized distinctly from unavailable/null. Missing required source, malformed response, unsupported unit, permission denial, or stale/missing revision never yields a complete availability result.
6. A required-quantity unit that differs from the canonical item's base unit is incomplete/rejected; no implicit conversion occurs.
7. Location filtering is tenant- and actor-authorized under the current tenant-level `inventory_products:view` RLS boundary. No per-location ACL exists in this source chain; a selected location narrows access but does not grant it. An unset requested location is not reported as available at every location.
8. Changing stock, reservation/allocation, or scheduled-work source revision after capture makes the snapshot stale; a refresh returns the new revision and quantities.
9. Equipment fixtures preserve capacity, downtime, and scheduled-work intervals as separate facts, validate increasing explicit-offset intervals and matching capacity units, and return incomplete when the equipment source or capacity is unknown.
10. Direct HTTP and database/RLS tests verify matching active-membership, module permission, tenant and location boundaries; unauthorized source rows remain undisclosed. Include on-hand RLS (`inventory_products:view`), the absence of a location ACL, and regression checks that the Sales API/RLS mismatch cannot be bypassed.
11. Read tests assert zero new rows or changes in stock movements, reservations, allocations, production schedules, sales, audit posting, costs and accounting entries.

PGlite or mocked adapter tests can verify serialization and deterministic fixture behavior only. Connected Auth/PostgREST/RLS and multi-session PostgreSQL acceptance remain separate gates.

## 7. Source map and dependency handoff

| Existing source | What it proves | Limitation for this contract |
| --- | --- | --- |
| `supabase/migrations/202611100038_stock_locations_and_transfers.sql` | Tenant-scoped physical-item/location balance with `quantity_on_hand`, `stock_revision` and `updated_at`; the balance has no unit column. Unit comes from canonical `business_inventory_items.base_unit` in migration 037. RLS requires tenant `inventory_products:view`; no per-location ACL exists. | Does not provide a complete connected availability API. |
| `supabase/migrations/202611060016_sales_order_stock_lifecycle.sql`, `202611070025_stock_unit_enforcement.sql`, `202611090037_shared_physical_inventory_identity.sql`, `202611100038_stock_locations_and_transfers.sql` and `202611100039_location_aware_stock_reservations.sql` | Order-line reservation, fulfillment and release counters; canonical item/location identity and append-only reservation history. | Sales API/RLS permissions differ; API DTO omits item/location/unit; no independent per-line bucket revision/freshness. |
| `supabase/migrations/202611090030_market_event_stock_workflow.sql` and `202611100038_stock_locations_and_transfers.sql` | Market allocation counters and tenant-scoped location attribution. | Event-header and allocation audiences differ; endpoint omits allocation location/revision; release writer, active-location lifecycle and complete freshness semantics are not pinned. |
| `supabase/migrations/202611100043_stocktake_workflow_rpcs.sql` | `aamaz_stocktake_reserved_quantity` and stocktake stale-count checks. | Helper is private to the RPC flow, not a public availability endpoint, and combines reservation sources. |
| `backend/inventory.py` | `GET /inventory/stock` reads `business_stock_control`, groups product aliases and returns stock revision. | This route is aggregate/legacy projection, not per-location commitment-aware availability. |
| `backend/production_plans.py` and `supabase/migrations/202611070022_production_plan_drafts.sql` | Recipe-backed, immutable, non-posting planning drafts and requirements. | Drafts do not reserve stock or establish equipment assignments/capacity. |
| PR #118 Core Calendar contract/source | Permission-filtered calendar projection boundary and date/instant representation. | Calendar is not the source of equipment capacity, downtime or scheduled production work; its source adapters remain separately reviewed. |
| PR #119 Product default lead time | Owner-approved nullable whole elapsed-minute product default. | Lead time is not run time, machine capacity, yield, downtime or scheduled-work availability; this exact source remains subject to integration and QA. |

### Missing-field and ownership register

| Input | Missing fields or unresolved semantics in current source | Responsible source owner / dependency | Current completeness |
| --- | --- | --- | --- |
| Physical on-hand | No general location-balance HTTP read; unit is on canonical item, not balance row. Tenant-level Inventory view RLS exists; no per-location ACL. | C5 owns source facts; C1 must pin caller-token adapter, tenant/module permission parity and location-filter behavior. | Per-location table fact can be read under RLS, but no integrated location snapshot API. |
| Sales reservation | Current API omits canonical item, location, unit and per-line revision. API requires Owner/Admin plus two view grants; direct table RLS is broader. No independent line-bucket revision/freshness. | C2 owns Sales facts; C1/C2 must reconcile DTO and API/RLS parity with a stable revision/watermark. | Unavailable/incomplete for a combined snapshot until resolved. |
| Market allocation | Current endpoint omits location and updated_at; release writer and active-location semantics are unverified. Row updated_at, if exposed, is shared across counters, not a per-counter revision. Event-header and allocation permissions differ. | C4 owns Market facts; C1/C4 must pin a scoped projection, release population and freshness semantics. | Unavailable/incomplete until required location, authorization and revision evidence is exposed and reviewed. |
| Committed production work | No authoritative commitment source or revision; planning drafts do not commit materials. | Source/ledger owner unresolved; C5's Module 3 lead role is not source ownership. | Unavailable/incomplete, never zero. |
| Equipment capacity, downtime and scheduled work | No equipment model/API, interval facts, permissions or revisions. | Equipment source/data owner unresolved. | Unavailable/incomplete; no feasibility claim. |
**C5 source mapping review:** [PR #118 comment #7479687801](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/118#issuecomment-7479687801), based on PR #106 `0a07961c4f2d4db048e6f116dc46027484ecaa1f`, and exact-head confirmation [PR #121 review #6219944029](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/121#pullrequestreview-6219944029). C5 confirms canonical location-balance fields and units, distinct order/market source records, non-commitment production drafts, and absence of a unified material API or equipment model.

**C2 sales-order source confirmation:** [Issue #34 comment #7479982323](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7479982323), bounded read-only review of PR #120 `632a547b3aed83a09d70e0d57475fcea3001544f`. It confirms the existing API counters and underlying canonical item/location fields, but no per-line reservation-bucket revision/freshness marker. API reads require Owner/Admin plus both `sales_markets:view` and `inventory_products:view`; table SELECT RLS currently checks only `sales_markets:view`. C2 does not confirm either path as satisfying the Module 3 contract. Permission parity, authorized projection route/DTO, and stable revision/freshness strategy remain unresolved.

**C4 market-allocation source confirmation:** [Issue #34 comment #7479978039](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7479978039) and [#7479978676](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7479978676), bounded read-only review of PR #120 `632a547b3aed83a09d70e0d57475fcea3001544f`. The event/allocation endpoint and allocation RLS require both view grants, while event-header RLS requires only `sales_markets:view`; these are separate audiences. The endpoint omits allocation location and `updated_at`, and has no completeness/freshness signal. The allocation row's `updated_at` is shared across quantities, not per quantity. The `released_quantity` writer/revision and active-location semantics remain unverified, so no complete allocation revision or population rule is defined.

The committed-work source and semantics, exact Sales/Market source-specific revision behavior, on-hand HTTP adapter, any future location-specific authorization model, and equipment data owner remain explicitly unresolved. The current on-hand table RLS requirement is known (`inventory_products:view`), but it is not a location-specific permission. No source-owner confirmation authorizes runtime work. C6 must independently review the exact corrected documentation head; the prior v0.3 review does not cover these changes, pin the contract, or authorize implementation.
