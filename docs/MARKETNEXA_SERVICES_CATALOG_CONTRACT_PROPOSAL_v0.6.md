# MarketNexa Services Catalog Contract Proposal v0.6

**Status:** Draft proposal incorporating C1 technical response #7400067222, C4 POS findings #7399875335 and the Owner's approved service-pricing rules #7183391707. This is still not an approved database/API contract or implementation authorization.
**Owner:** Codex 2. **Prepared:** 4 December 2026. **Supersedes:** proposal v0.5 at PR #49 head `dd1cc4f4ad42e09644057676d8a964656d77200c` (which superseded v0.4, v0.3, v0.2 and v0.1).
**Scope:** Tenant-owned service definitions, catalog visibility, references to service price records, and read/write API shape. This is a proposal only: no migration, runtime endpoint, service transaction, posting, or shared policy is introduced.

## 1. Requirements and source alignment

The Owner-approved MarketNexa Requirements Library (approved at PR #39, source `f4f9e78337343c4b6839e35a039a34835512cdd9`) defines a universal tenant-configurable product/service/bundle platform. The approved Milestone 2 amendment states that tenants can create, price, activate, archive and sell services; a service can have zero or more physical consumables; a service sale/tender is recorded once; a sale does not imply consumable use; and GBM is only an optional AAMAZ example. The amendment assigns service sales and fulfilment to Mod 2, physical inventory identity/movements to Mod 1, accounting to Mod 6, and tax to Mod 7.

This proposal follows the existing `business_products` and `business_product_price_versions` patterns where they are applicable: UUID identity, immutable `business_id`, tenant-scoped uniqueness, append-only price history, explicit effective date, membership/module authorization, soft archive, and audit history. The current source has no canonical `business_services` table or service-specific API. Existing product pricing and product costing are not service price or service costing contracts.

Read-only source inspection included the latest available Codex 1 worktree at committed base `03c4fadd27ad686b7fac9cdb3674d4bb8c5d973e` with its unpublished changes left untouched, the Codex 2 Product/Customer/Supplier migrations and APIs, the approved Requirements Library at PR #39, and the Owner-approved Milestone 2 amendment. The Codex 1 checkout was dirty as expected; the contract is based on source files only and does not import that unpublished code. No service catalog table or route was found in the inspected API/migration/frontend source. Product variant work remains a separate C1-owned identity concern and does not supply a Services contract.

## 2. Boundary rules

- A service definition describes an offer. It is not a product, stock item, sale, order, tender, booking, invoice, inventory movement, accounting event, or service-consumption record.
- A service can be offered without consumables. No inventory item, location, stock balance, expected usage, or posting field belongs on the service identity row.
- Service revenue, service fulfilment, optional physical consumable use, tax treatment and accounting are separate typed records owned by their respective approved contracts. This proposal creates none of those records.
- GBM, prizes, machines, tokens, 3D printing and manufacturing equipment are not required fields or global enumerations.
- A price response is catalog information only. It is not a tax determination, checkout snapshot, receivable, tender, revenue event, or accounting instruction.
- Anonymous/public catalog exposure is outside v1 and requires a separate approved security and publication contract. No visibility value bypasses authentication, tenant membership or RLS.

## 3. Proposed data model (subject to C1/C4/C5 review)

### 3.1 `business_services`

| Field | Proposed type / rule | Purpose |
|---|---|---|
| `id` | UUID primary key, generated | Stable service identity; never use a displayed code as a relationship key. |
| `business_id` | UUID, required, immutable FK to `businesses` | Tenant owner; composite unique `(business_id,id)` supports tenant-safe foreign keys. |
| `service_code` | text, required, trimmed, 1–64 chars; unique case-insensitively within business | Human-facing tenant identifier; may be changed only subject to history/reference review. |
| `service_name` | text, required, trimmed, 1–160 chars | Universal display name. |
| `description` | nullable text, max 2,000 chars | Optional tenant-authored description. |
| `category`, `sub_category` | nullable trimmed text, max 100 chars each | Tenant-defined classifications; no global industry-specific enum. |
| `visibility` | proposed v1 enum `internal`, `point_of_sale`; default `internal` | Intended authenticated discovery surface only. Anonymous/public-catalog exposure is deferred to a separately approved contract. |
| `is_active` | boolean, default true | Availability state; set false to archive/deactivate without deleting history. |
| `created_at`, `updated_at` | timestamptz | Standard record timestamps. |

Suggested database constraints: `UNIQUE (business_id,id)`, a tenant-scoped case-folded unique index on `service_code`, `CHECK` constraints matching the above lengths/trim rules, and immutable `id`, `business_id`, and `created_at` on update. There must be no cascade delete of referenced services. A service that is inactive remains readable in authorized historical contexts, but cannot be selected for a new catalog sale by default; the exact historical/API rule requires C1/C4 agreement.

`visibility` is a proposed presentation field, not authorization. `point_of_sale` is the POS discovery value; `internal` is excluded from new-sale discovery. Public/anonymous catalog visibility is not part of v1. It cannot be added later as a presentation-only change because external exposure needs a separate authorization and security review.

### 3.2 Service price reference

Proposal: keep prices separate from the service definition and expose an optional effective price reference. Do not mutate a price in place or store an unversioned amount on `business_services`.

Candidate `business_service_price_versions` fields:

| Field | Proposed rule |
|---|---|
| `id`, `business_id`, `service_id` | UUID identity and tenant-scoped composite FK to `business_services(business_id,id)`. |
| `effective_on` | Required date. For an as-of read, select the latest version with `effective_on <= as_of`, then its terminal immutable revision. Reject backdated writes (`effective_on < CURRENT_DATE`), following the existing product-price RPC; do not introduce a tenant-timezone override just for Services. |
| `amount` | PostgreSQL `numeric(14,2)`, exposed as a decimal string with exactly two fractional digits; valid range `0.00` through `999999999999.99`. Reject negative, exponent, NaN/infinity, binary-float inputs and more than two fractional places. The approved deliberate free price is `"0.00"`. The existing product price's strict-positive constraint cannot be reused unchanged; Services requires a non-negative check. |
| `currency_code` | Snapshot an immutable code on each price version. When the canonical tenant currency setting exists, require the submitted code to match it; do not convert currencies or reinterpret history. The authoritative tenant setting/field and behavior when it is absent are unresolved; see the currency gate below. |
| `price_basis` | Only `fixed` is specified for v1 executable consumers. “Quote required” is represented by no eligible fixed-price version, not a numeric price basis. `per_unit` and `per_time` remain unavailable to consumers until the shared UOM contract defines units, quantity semantics, precision/rounding and time units. Do not silently introduce unit conversion. |
| `tax_treatment_ref` | Optional future reference to Mod 7's approved tax contract; no local tax rules or rate calculation in this package. |
| `supersedes_price_id` | Nullable self-reference scoped to the same tenant, service and effective date; revisions preserve prior immutable versions. Enforce one root per tenant/service/effective date and at most one child per predecessor; serialize writes with a transaction-scoped advisory lock keyed by tenant/service/effective date, with uniqueness as the final race guard. Fail closed on a corrupt/ambiguous chain. |
| `reason`, `idempotency_key`, `request_fingerprint`, `created_by`, `created_at` | Append-only/audit/idempotency fields aligned with the C1-reviewed price RPC pattern; implementation must preserve the exact replay and conflict behavior below. |

Each price version is immutable. Corrections/revisions create a linked version. A duplicate root or competing revision is HTTP 409; a safe generic response directs the caller to reload current/history. Same key plus the same canonical request fingerprint replays the original immutable version with `replayed=true`; changed content conflicts and creates no price or audit row. The client keeps the same key when retrying an identical request. Authorization maps to 403, unknown/foreign service to indistinguishable 404, invalid values to 422, and database/upstream contract failures to 503; never expose raw SQL details or foreign identifiers. This records C1's reviewed technical behavior but does not approve runtime implementation. A sale must snapshot the selected version under the separate Mod 2 transaction contract. The catalog API must not create a sale or recognize revenue.

The Owner approved explicitly free services with a deliberate `$0` price and approved showing “Quote required” for a service with no fixed price. Staff POS discovery uses the existing `sales_markets:view` grant confirmed by C1; no Services key/default is added. The proposed catalog projection represents an explicitly free fixed price as a price version whose amount is `"0.00"`; it represents no eligible fixed price as `price: null` and `pricing_status: "quote_required"`. Missing price is never coerced to zero. A fixed-price checkout waits until an eligible fixed price exists; this proposal does not implement checkout.

**Open cross-contract gates:** canonical tenant currency field and missing-setting behavior; support for zero- or three-decimal currencies or any rule beyond the current two-decimal convention; non-fixed `per_unit`/`per_time` meaning and UOM/time semantics; and Mod 7's tax reference and price tax/display treatment. Currency configuration blocks enabling price writes when no canonical tenant currency can be verified and leaves multi-minor-unit currency support undefined. UOM blocks non-fixed price consumers and quantity interpretation. Tax blocks tax-aware POS/invoice behavior only. These are not resolved by this proposal and must not be inferred from product pricing.

## 4. Proposed API surface

All paths are tenant-scoped and authenticated: `/api/business/{business_id}/services`. The business ID in the route is a selector, not proof of access. Every operation must validate active membership, business status, module permissions, and database RLS independently. Responses must not reveal whether a foreign-tenant service UUID exists: return the same not-found result as an unknown ID.

| Method / path | Purpose | Proposed permission |
|---|---|---|
| `GET /services` | Management list/search and page tenant services. Stable order `(service_name ASC, id ASC)`; support `q`, `include_inactive` (default false), `visibility`, `limit` (1–200), `offset` (>=0). | `inventory_products:view`. |
| `GET /services/pos` (narrow projection) | Discover active tenant services with `visibility=point_of_sale` only. Must not expose the whole service table to a caller with only the POS read grant, and cannot rely solely on FastAPI filtering over a broader RLS policy. | `sales_markets:view`. |
| `POST /services` | Create a service definition only; no price, inventory or transaction side effect. | `inventory_products:create`. |
| `GET /services/{service_id}` | Read one service. | `inventory_products:view`. |
| `PATCH /services/{service_id}` | Edit supplied descriptive/configuration fields; reject empty patch, null required fields, or tenant/identity changes. | `inventory_products:edit`. |
| `POST /services/{service_id}/archive` | Soft archive/deactivate. No deletion or side effect on completed transactions. | `inventory_products:edit`. |
| `POST /services/{service_id}/pricing` | Create/revise immutable fixed-price version, including explicit `0.00`; separate from definition write. | `inventory_products:view` + `inventory_products:edit`. |
| `GET /services/{service_id}/pricing/current?as_of=YYYY-MM-DD` | Read effective price reference as of a date. | `inventory_products:view`. |
| `GET /services/{service_id}/pricing/history?limit=1..100` | Read append-only price versions. | `inventory_products:view`. |

This proposal uses only the existing module/action grants confirmed by C1 in response #7400067222. The narrow POS discovery projection is authorized by `sales_markets:view`; Staff discovery is available through that existing grant, not through a new Services key or role default. Management and price-history reads use `inventory_products:view`; service create uses `inventory_products:create`; service edit/archive uses `inventory_products:edit`; price writes use `inventory_products:view` plus `inventory_products:edit`. Under existing defaults, Owner has registered actions; Admin, Manager and Staff have view defaults but no catalog write actions by role implication. Owner-controlled explicit grants remain available. No new permission key or role default is proposed.

**Ownership boundary:** FastAPI REST is the external interface. After a separate shared-contract approval, C2 owns the Services-specific routes and service tables/RPC implementation. C1 reviews the shared permission, tenant, audit, idempotency and RPC patterns; C4 owns the POS consumer/projection review. This ownership note does not authorize runtime implementation.

### 4.1 Create request / response example

Synthetic tenant and record IDs below use UUID-shaped placeholders and do not identify real businesses.

```http
POST /api/business/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/services
Authorization: Bearer <synthetic-user-jwt>
Content-Type: application/json
```

```json
{
  "service_code": "REPAIR-01",
  "service_name": "Small item repair",
  "description": "Assessment and repair service",
  "category": "Repair",
  "sub_category": "Small items",
  "visibility": "point_of_sale",
  "is_active": true
}
```

```json
{
  "service": {
    "id": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    "business_id": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    "service_code": "REPAIR-01",
    "service_name": "Small item repair",
    "description": "Assessment and repair service",
    "category": "Repair",
    "sub_category": "Small items",
    "visibility": "point_of_sale",
    "is_active": true,
    "created_at": "2026-12-04T08:00:00Z",
    "updated_at": "2026-12-04T08:00:00Z"
  }
}
```

The server supplies UUID, tenant, and timestamps. The client may not supply or change `id`, `business_id`, `created_at`, `updated_at`, price IDs, inventory IDs, tax rules, or accounting fields. Unknown properties are rejected.

### 4.2 POS discovery projection (proposal only)

For new-sale discovery the caller requests the narrow POS projection of active services with `visibility=point_of_sale`; the existing `sales_markets:view` grant is checked at the API and database projection/RLS boundary. A member without this grant is denied. The projection is:

```json
{
  "id": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  "service_code": "REPAIR-01",
  "service_name": "Small item repair",
  "description": "Assessment and repair service",
  "category": "Repair",
  "is_active": true,
  "visibility": "point_of_sale",
  "pricing_status": "fixed_price",
  "price": {
    "id": "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    "effective_on": "2026-12-04",
    "amount": "45.00",
    "currency_code": "AUD",
    "price_basis": "fixed"
  }
}
```

The POS projection omits `tax_treatment_ref`; tax ownership and any sale-time tax snapshot belong to the separate Mod 7 / Mod 2 contracts. POS may display the exact catalog amount, currency and basis but this contract defines no quantity interpretation, line total, conversion, tax calculation, fulfilment, or transaction write. The Owner-approved zero-price and quote-required display rules are represented below. `fixed` is the only price basis currently specified for an executable consumer; `per_unit` and `per_time` remain unavailable until the shared UOM contract approves their semantics.

For a service with no eligible fixed-price version, the proposed discovery projection is explicit:

```json
{
  "id": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  "service_code": "REPAIR-QUOTE",
  "service_name": "Specialist repair assessment",
  "is_active": true,
  "visibility": "point_of_sale",
  "pricing_status": "quote_required",
  "price": null
}
```

This follows the Owner's approved display rule: a member with `sales_markets:view` can discover the service, while fixed-price checkout must wait for a price. The catalog does not create a quote, order or sale. An explicit free fixed price instead has `pricing_status: "fixed_price"` and an amount of `"0.00"`; it is distinct from `price: null`.

### 4.3 Management list / price examples

```json
{
  "services": [
    {
      "id": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      "business_id": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      "service_code": "REPAIR-01",
      "service_name": "Small item repair",
      "description": "Assessment and repair service",
      "category": "Repair",
      "sub_category": "Small items",
      "visibility": "point_of_sale",
      "is_active": true,
      "created_at": "2026-12-04T08:00:00Z",
      "updated_at": "2026-12-04T08:00:00Z"
    }
  ],
  "limit": 50,
  "offset": 0,
  "has_more": false
}
```

Candidate price request (not yet an approved sale price or tax contract):

```json
{
  "effective_on": "2026-12-04",
  "amount": "45.00",
  "currency_code": "AUD",
  "price_basis": "fixed",
  "tax_treatment_ref": null,
  "reason": "Initial synthetic catalog price",
  "idempotency_key": "synthetic-service-price-001"
}
```

Candidate response:

```json
{
  "price": {
    "id": "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    "business_id": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    "service_id": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    "effective_on": "2026-12-04",
    "amount": "45.00",
    "currency_code": "AUD",
    "price_basis": "fixed",
    "tax_treatment_ref": null,
    "supersedes_price_id": null,
    "created_at": "2026-12-04T08:05:00Z"
  }
}
```

The `AUD` values above are synthetic examples only; they do not identify the canonical tenant currency field, which remains a Core/Business Setup dependency.

## 5. Validation and errors

- Trim text at the API boundary; reject blank required values. Enforce the field limits above in both API and database.
- `service_code` is case-insensitively unique within a tenant. A duplicate returns `409`; the same code in another tenant is allowed.
- Validate `visibility` against the reviewed enum. Reject unsupported enum values rather than silently coercing them.
- Reject unknown JSON fields, empty updates, attempts to change UUID/tenant/timestamps, and null for required fields.
- Use exact decimal strings for amount: `numeric(14,2)`, range `0.00`–`999999999999.99`, at most two fractional places, canonical response with two fractional digits. Reject negative values, exponent notation, NaN/infinity, and binary-float inputs. The Owner-approved explicit free price is `"0.00"`; no price version is not zero and returns the quote-required projection. Currency must match the configured tenant currency when available and be snapshotted; the canonical setting and missing-setting behavior remain open. Any future tax reference is owned by Mod 7 (Tax). Codex 7 is the Development Planner, not the tax owner.
- Reject price writes with `effective_on < CURRENT_DATE`; no tenant-local date override is proposed. Reads use latest eligible effective date and terminal revision as described above.
- Validate price records point to an active service in the same tenant and, if a tax reference is supplied, to a tax record in the same tenant. Enforce with composite tenant FKs and transactional RPC checks.
- Responses: `401` unauthenticated; `403` authenticated but no membership/permission; `404` unknown, inactive-for-new-selection, or foreign-tenant service (indistinguishable); `409` duplicate code/idempotency conflict, competing root/revision, or date conflict using a safe generic reload message; `422` invalid shape/field/range; `503` database/upstream contract failure. Do not include another tenant's IDs, existence details or raw SQL errors.
- For idempotent price creation, same key + same canonical request returns the original version with `replayed=true`; same key + changed request returns `409` and creates no price/audit row. A retry of the same request must retain the same key.

## 6. Tenant isolation, permissions, audit, history

1. Every service and price has immutable `business_id`. Price-to-service relationships use `(business_id, service_id)` composite foreign keys; cross-tenant references fail at the database boundary.
2. Enable RLS on both tables. Policies check authenticated `auth.uid()` through the active membership and reviewed module authorization functions. No anon access and no client-supplied service-role credentials.
3. API resolves route business and membership before querying. Database RLS independently applies the same tenant/permission boundary. Missing membership and insufficient action are denied before any write.
4. Do not disclose foreign-tenant existence: foreign service UUID reads/patch/archive/pricing return the same safe not-found response as nonexistent UUIDs. A client cannot submit an arbitrary `business_id` or attach a price to a service outside the selected tenant.
5. **Proposed API/security boundary per C1 technical response:** browser calls tenant-scoped FastAPI REST only. FastAPI resolves active membership and forwards the caller JWT to PostgREST. Reads use explicit tenant filters plus RLS. Definition writes use authenticated caller PostgREST DML only where RLS checks active membership and the mapped create/edit grant and an audit trigger writes to the tenant audit ledger in the same transaction; archive is a soft state change. Price-version writes use a restricted authenticated RPC for locking, idempotency, revision checks, insert and atomic audit; revoke client table INSERT/UPDATE/DELETE and grant authenticated EXECUTE only to the guarded function, deriving actor from `auth.uid()` and using a fixed empty `search_path`. The POS discovery projection is secured separately by `sales_markets:view` at the API and RLS/narrow-view-or-RPC boundary; do not rely on FastAPI filtering over a broader table grant. These technical details are incorporated from C1 but remain subject to shared-contract approval. Avoid logging descriptions or unnecessary personal data.
6. No hard delete. Deactivate/archive the definition, preserve its UUID, price versions and audit. Historical source transactions retain a snapshot of service code/name and selected price/tax references under the separate Mod 2 sale contract; later edits or archive cannot rewrite them.
7. Denials are not to be recorded in a write audit table via a privileged bypass unless C1's security audit policy explicitly approves that mechanism. Application logs must avoid sensitive request bodies and cross-tenant existence details.

## 7. Explicitly separate future contracts

Not part of this proposal: service sale lines and tenders; orders/payments/receipts/refunds; tax calculations/snapshots; revenue/accounting events; service costing; bookings/scheduling; service-consumable definitions; expected-consumption estimates; actual consumption capture; inventory transfers/adjustments; stocktake templates, approval or posting; UOM conversion; vouchers/stored value; anonymous customer-facing service search; and equipment/printer configuration.

Any future service-consumable relation must point to the canonical tenant-owned physical inventory UUID and must not create a second product/stock identity or balance. Actual usage is separate from service sale and requires the approved Mod 1/2 workflow. Service Catalog CRUD alone must have no stock, financial, tax, or accounting side effects.

## 8. Review questions and requested decisions

| Reviewer | Questions / required confirmation |
|---|---|
| Codex 1 (contract owner) | C1 technical response #7400067222 is incorporated: existing permission mapping, numeric(14,2) non-negative representation, no-backdating, effective-date selection, revision locking/idempotency/conflict response, FastAPI/PostgREST/RPC split, audit and RLS guidance. Confirm any remaining discrepancy. Canonical tenant currency field and behavior when it is absent remain open with Core/Business Setup; currency conversion and 0/3-decimal support remain unsupported. |
| Codex 4 (POS) | Confirm the v0.6 narrow POS projection: active + point_of_sale only under `sales_markets:view`; free fixed price `0.00` versus quote-required `price: null`; no checkout, arithmetic, tax, quantity/UOM, fulfillment or transaction write. |
| Codex 5 / UOM owner | C5's inventory separation review (#6964148295) remains non-blocking. C1/C5 must define non-fixed basis semantics, unit IDs, quantity precision/rounding and time units before `per_unit`/`per_time` can be consumed. This blocks those consumers only; v1 executable pricing remains fixed-basis. |
| Mod 7 (Tax) contract owner | Define any future tax reference shape and how service prices become tax snapshots. No tax class, rate, inclusive/exclusive choice, or calculation is selected here. Codex 7 is the Development Planner and does not own tax policy. |
| Owner | The zero-price and quote-required display policies are approved in Issue #34 comment `#7183391707`; no repeat decision is requested here. |
| Codex 6 (independent QA) | Independently review v0.6 and its synthetic fixtures at the exact PR head, including the confirmed permission mapping, fixed-price `0.00` projection, quote-required/null projection and proposal-only/posting boundaries. C6's PASS at v0.4 does not transfer to v0.6. |

**Implementation gate:** C1/C4/C5 review and an explicit versioned shared contract are required before Codex 2 creates tables, production APIs or runtime behavior. The unresolved canonical tenant currency and UOM boundaries must remain disabled for runtime cases until their owning contracts are pinned. The explicit-free/quote-required business policy is already approved. Hosted or live-system validation is not covered.
