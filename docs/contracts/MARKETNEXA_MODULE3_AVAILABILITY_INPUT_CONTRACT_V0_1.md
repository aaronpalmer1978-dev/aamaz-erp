# MarketNexa Module 3 Availability Inputs — Contract Proposal v0.2

**Status:** C5 source mapping is complete; C2/C4 source-owner facts are incorporated; C6 independent documentation review is pending. The proposal is not accepted, pinned, or approved for runtime use.

**Owner scope:** Issue #34 Owner direction #7479431879; Module 3 bounded lead authorization #7470116295.

**Requirements source:** PR #117, exact head `108db8cbe20ed0678bdb7d86eab1b69cf8da9b3c`; earlier calendar/planning matrix remains pinned to `d272ed11db36498117b8e4f121c45f93cc95a612`.

**Inventory source reviewed:** PR #103 exact head `2c788de2360da4f84dd367faf2fefbcd76929cbf`.

**C5 source/readiness review:** PR #106 exact head `0a07961c4f2d4db048e6f116dc46027484ecaa1f`, recorded in Issue #34 comment #7470171774.

**Core calendar source reviewed:** PR #118 exact head `0199feb9112c20889ff359c01985793d6fe22475`.
**Product lead-time dependency:** C2 PR #119 exact head `d001483bc6b4d77fca63a841c9286ca96654ba76`; pending integration and exact-head QA when this proposal was written.
**Sales and Market source review:** combined source PR #120 exact head `632a547b3aed83a09d70e0d57475fcea3001544f`; bounded source-owner confirmations from C2 (sales orders) and C4 (market allocations) are incorporated below. These confirm source facts, not permission to implement or a pinned consumer contract.

This is a read-only contract proposal for two later Module 3 input families: material availability and equipment interval availability. Seasonal planning, capacity-based recommendations, job scheduling/replanning, and calendar-to-work behavior remain in the later milestone. This proposal does not define a recommendation algorithm, prioritization policy, inventory posting, reservations, job scheduling, replanning writes, or a new database/API implementation. Source-owner review is required before any consumer treats these inputs as complete or authoritative.

## 1. Ownership and trust boundary

| Concern | Owner / source of truth |
| --- | --- |
| Shared DTO/version, authenticated adapter boundary, tenant and permission enforcement | C1 Core |
| Product, recipe, product lead-time and product identity | C2 master data; lead-time semantics remain the Owner-approved whole elapsed minutes contract |
| Physical-item balances, locations, and reservation/allocation source mapping | C5 Inventory, subject to exact source-field and permission confirmation |
| Sales-order commitment source facts and read permissions | C2 Sales; current API/RLS permission mismatch and missing source revision must be resolved before use |
| Market allocation source facts and read permissions | C4 Market POS; current projection omits required location/revision fields and does not establish complete release/freshness semantics |
| Equipment identity, capacity, downtime and scheduled-work data source owner | **Unresolved.** No source/model was found in the reviewed chain. C5 is the Module 3 lead and reviewer, but this does not establish ownership of an equipment data ledger. |
| Calendar entries and business-calendar configuration | Core Calendar; calendar remains a separate source and is not an equipment or inventory ledger |
| Independent contract and security review | C6, against an exact published source SHA |

Tenant and actor identity are derived from the existing authenticated business-membership context. A request-body tenant ID, role claim, location ID or selected product never grants access. Adapters use the caller's user-scoped token and existing API/RLS permissions. No service-role read, direct client RPC bypass, cross-tenant join, or new permission default is introduced.

The currently inspected production-plan read boundary requires active tenant membership and effective `production:view` and `inventory_products:view` access. That is not blanket permission to read Sales/Market commitment rows. Each provider must retain its source module's existing effective view permission, tenant RLS, and location checks. The current Sales order API requires Owner/Admin plus `sales_markets:view` and `inventory_products:view`, while direct SELECT RLS on its order, line and reservation-event tables checks `sales_markets:view` only. A direct PostgREST/RLS adapter would therefore expose a broader read path than the API; it is not an approved substitute. The current Market event/allocation endpoint and allocation-table RLS require `sales_markets:view` and `inventory_products:view`; however, event-header RLS alone checks only `sales_markets:view`, and must not be conflated with allocation access. The endpoint also omits required allocation fields and does not establish complete freshness. Until source-owner reconciliation pins equivalent API and database read boundaries, these source observations are unavailable for a complete Module 3 snapshot. If access is denied or cannot be verified, the source observation is unavailable and the aggregate snapshot incomplete, without returning protected rows or disclosing their existence. No new permission key or default is proposed.

## 2. Read-only material availability input

The provider returns physical-item facts by canonical inventory UUID and location. Commercial product/SKU aliases are references only; aliases sharing one physical item must not multiply the balance or commitments.

### Proposed request and response shape

The names below describe the versioned data contract, not an existing endpoint or SQL function. C5 must confirm the producer route/interface before implementation.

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
  balances: [MaterialBalanceV1],
  commitments: [MaterialCommitmentV1],
  requirements: [MaterialRequirementV1]
}

MaterialBalanceV1 {
  inventory_item_id: UUID,
  location_id: UUID,
  quantity_on_hand: decimal-string,
  unit: string,
  source_revision: opaque string | null
}

MaterialCommitmentV1 {
  source_key: "sales.order_commitments" | "market.event_allocations" | "production.work_commitments",
  source_record_id: UUID,
  inventory_item_id: UUID,
  location_id: UUID,
  quantity: decimal-string,
  unit: string,
  source_state: namespaced string,
  source_revision: opaque string | null
}

SourceObservationV1 {
  source_key: namespaced string,
  state: "available" | "unavailable" | "stale",
  revision: opaque string | null,
  observed_at: RFC3339 instant | null
}
```

### Source observations and current-source limitations

The envelope reports source observations and raw facts, not a computed “available” quantity. The proposed inputs are `inventory.location_balance`, `sales.order_commitments`, `market.event_allocations`, `production.work_commitments`, and `production.equipment_capacity`. These names do not assert that a compatible read API exists. An unavailable, unauthorized, incomplete or stale required source makes the overall snapshot incomplete/stale; it must not be represented by an empty set that looks like a measured zero.

- A balance is the physical quantity for one `(business_id, location_id, inventory_item_id)`, not a product-alias sum. The canonical table in the reviewed chain is `business_stock_location_balances`; `business_stock_control` is a legacy aggregate projection. The current `GET /inventory/stock` reads the aggregate projection and is **not** a location-availability endpoint.
- `sales.order_commitments` is a proposed source for outstanding sales-order reservation facts. Migration 037 adds canonical `inventory_item_id`; migration 038 adds line `location_id`; migration 039 applies location-aware reservation rules. The existing `GET /api/business/{business_id}/sales/orders` response includes reserved, fulfilled and released counters but omits canonical item ID, location, unit and source revision. The line and reservation-event tables contain identity/history, but no independent per-line revision for the three counters and no stale/freshness marker is emitted. Outstanding quantity may be derived as reserved minus fulfilled minus released only after the source projection and transition semantics are pinned. The API requires Owner/Admin plus `sales_markets:view` and `inventory_products:view`; current direct table SELECT RLS checks only `sales_markets:view`. Consequently, neither the current API DTO nor direct PostgREST/RLS is a complete approved adapter path. Until C2/C1 reconcile the permission parity, projection and revision/freshness strategy, this source is unavailable/incomplete for a complete snapshot; do not infer zero or treat append-only event history as a pinned revision contract.
- `market.event_allocations` is a distinct proposed commitment source. Migration 038 adds canonical tenant-scoped `location_id`; allocation rows contain reserved, sold and released quantities plus `created_at` and `updated_at`. The current event/allocation endpoint scopes by tenant and checks `sales_markets:view` plus `inventory_products:view`, but omits allocation `location_id` and `updated_at` and exposes no completeness/freshness signal. Allocation-table RLS also requires both grants; event-header RLS requires only `sales_markets:view`, so event visibility does not grant allocation visibility. Reservation and sold writers update the allocation row's shared `updated_at`, but it is not a separate revision per quantity; no release-quantity writer/revision was identified. Active-location semantics for existing allocations are not exposed. Therefore the current endpoint cannot provide a complete, fresh, location-aware allocation observation. Until C4/C1 pins the projection, release and active-location semantics, and freshness behavior, this source is unavailable/incomplete for a complete snapshot. Do not treat `updated_at` alone as a complete revision for fields whose write path is unidentified.
- The current `aamaz_stocktake_reserved_quantity(business_id, inventory_item_id, location_id)` helper adds outstanding sales-order reservations and open market allocations. It is suitable for the stocktake stale-count guard, but it cannot supply the separate fields required here. It must not be mislabeled as either bucket or used to report both buckets without another source-level decomposition. It does not resolve the API/RLS mismatch, source-specific revision or freshness requirements above.
- `production.work_commitments` means material explicitly committed by an approved production-work source. The existing `business_production_plan_drafts` rows are immutable planning drafts and explicitly create no reservation or material issue; they are **not** commitments. Until a source owner identifies an authoritative committed-work source and revision token, this source is `unavailable`, contributes no commitment rows, and makes the snapshot incomplete. Do not return a fabricated zero.
- `required_by_date` and `required_quantity` are the consumer's explicit demand, not stock facts. A missing `location_id` means the consumer has not selected a source location. It must not be interpreted as permission to search all tenant locations or to promise availability across them.
- Quantities are exact decimal strings with their source unit. Zero is a known measured zero; a missing source, denied source, failed read, unsupported unit, or absent revision is unknown. No rounding, UOM conversion, cross-unit arithmetic, or allocation of aggregate stock among variants is defined here. Mismatched units make the snapshot incomplete.
- This proposal intentionally does not define a `net_available_quantity` formula or shortfall-priority rule. C5 must verify that the component commitment buckets are disjoint and non-duplicative before a later contract version can define derived availability.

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

This v0.1 proposal does not add or authorize:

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
3. A fixture with order reservations and open market allocations returns separate commitment records and source revisions; no precomputed combined reservation is mislabeled as either source. Closed/cancelled event allocations and fulfilled/released amounts are excluded by the source definition.
4. A production-plan draft alone never appears as a committed material reservation. If no committed-work source exists, its source observation is unavailable, it contributes no commitment rows, and the snapshot is incomplete.
5. Known zero is serialized distinctly from unavailable/null. Missing required source, malformed response, unsupported unit, permission denial, or stale/missing revision never yields a complete availability result.
6. A required-quantity unit that differs from the canonical item's base unit is incomplete/rejected; no implicit conversion occurs.
7. Location filtering is tenant- and actor-authorized. An unset requested location is not reported as available at every location.
8. Changing stock, reservation/allocation, or scheduled-work source revision after capture makes the snapshot stale; a refresh returns the new revision and quantities.
9. Equipment fixtures preserve capacity, downtime, and scheduled-work intervals as separate facts, validate increasing explicit-offset intervals and matching capacity units, and return incomplete when the equipment source or capacity is unknown.
10. Direct HTTP and database/RLS tests verify the same module permission, active-membership, tenant and location boundaries; unauthorized source rows remain undisclosed.
11. Read tests assert zero new rows or changes in stock movements, reservations, allocations, production schedules, sales, audit posting, costs and accounting entries.

PGlite or mocked adapter tests can verify serialization and deterministic fixture behavior only. Connected Auth/PostgREST/RLS and multi-session PostgreSQL acceptance remain separate gates.

## 7. Source map and dependency handoff

| Existing source | What it proves | Limitation for this contract |
| --- | --- | --- |
| `supabase/migrations/202611100038_stock_locations_and_transfers.sql` | Tenant-scoped location balances with canonical physical-item ID, on-hand quantity, stock unit and location stock revision. | Does not provide a complete connected availability API. |
| `supabase/migrations/202611060016_sales_order_stock_lifecycle.sql` and `202611100039_location_aware_stock_reservations.sql` | Order-line reservation, fulfillment and release quantities; location-aware reservation rules and reservation event history. | Required-date semantics, a general user-facing location read, source-specific revision and source permission contract are not pinned. |
| `supabase/migrations/202611090030_market_event_stock_workflow.sql` and `202611100038_stock_locations_and_transfers.sql` | Market event allocations and sales quantity history; location attribution is added to allocation records. | Current consumer reads are event-scoped; source permission, commitment snapshot and source-specific revision are not pinned. |
| `supabase/migrations/202611100043_stocktake_workflow_rpcs.sql` | `aamaz_stocktake_reserved_quantity` and stocktake stale-count checks. | Helper is private to the RPC flow, not a public availability endpoint, and combines reservation sources. |
| `backend/inventory.py` | `GET /inventory/stock` reads `business_stock_control`, groups product aliases and returns stock revision. | This route is aggregate/legacy projection, not per-location commitment-aware availability. |
| `backend/production_plans.py` and `supabase/migrations/202611070022_production_plan_drafts.sql` | Recipe-backed, immutable, non-posting planning drafts and requirements. | Drafts do not reserve stock or establish equipment assignments/capacity. |
| PR #118 Core Calendar contract/source | Permission-filtered calendar projection boundary and date/instant representation. | Calendar is not the source of equipment capacity, downtime or scheduled production work; its source adapters remain separately reviewed. |
| PR #119 Product default lead time | Owner-approved nullable whole elapsed-minute product default. | Lead time is not run time, machine capacity, yield, downtime or scheduled-work availability; this exact source remains subject to integration and QA. |

**C5 source mapping review:** [PR #118 comment #7479687801](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/118#issuecomment-7479687801), based on PR #106 `0a07961c4f2d4db048e6f116dc46027484ecaa1f`, and exact-head confirmation [PR #121 review #6219944029](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/121#pullrequestreview-6219944029). C5 confirms canonical location-balance fields and units, distinct order/market source records, non-commitment production drafts, and absence of a unified material API or equipment model.

**C2 sales-order source confirmation:** [Issue #34 comment #7479982323](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7479982323), bounded read-only review of PR #120 `632a547b3aed83a09d70e0d57475fcea3001544f`. It confirms the current order API fields, canonical item/location identity in the underlying schema, lack of a per-line reservation-bucket revision/freshness marker, and the API-versus-RLS permission mismatch described above. C2 does not confirm the existing source as satisfying the Module 3 contract. The API/database permission parity, projection route/DTO and stable revision/freshness strategy remain unresolved.

**C4 market-allocation source confirmation:** [Issue #34 comment #7479978039](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7479978039) and [#7479978676](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7479978676), bounded read-only review of PR #120 `632a547b3aed83a09d70e0d57475fcea3001544f`. It confirms `location_id` and row `updated_at` exist in allocation schema. The event/allocation endpoint and allocation RLS require both view grants, while event-header RLS requires only `sales_markets:view`; these are separate audiences. The consumer response omits allocation location and revision and has no freshness signal. `updated_at` is shared across row fields, not per quantity; the `released_quantity` writer/revision and active-location semantics remain unverified, so it is not accepted as a complete revision token.

The committed-work source and semantics, exact source-specific revision behavior, and equipment data owner remain explicitly unresolved. No source-owner confirmation authorizes runtime work. C6 should independently check tenant isolation, null/stale handling and the updated source/permission claims after source reconciliation; the current proposal is not pinned.
