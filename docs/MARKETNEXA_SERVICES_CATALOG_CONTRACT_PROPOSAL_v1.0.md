# MarketNexa Services Catalog Contract Proposal v1.0

**Status:** Proposal-only, bounded fixed-price and tax-neutral contract candidate aligned to C1's pinned Core currency manifest v1.0.0 and Owner approval #7409156030. C1 published the exact manifest and source snapshot in PR #108 at `f94919205b97918bdea79b844ed1fe67a137f464`; C1 defined its canonical checksum bytes and verified the manifest SHA-256 and retained source snapshot. C6 core-artifact exact-head retest is requested but not yet recorded. C4's corrective finding #7409388050 on v0.9 is incorporated. C1's exact-head review #7409681786 confirmed currency alignment and requested the inactive-read clarification now recorded in this revision. C4/C6 v1.0 exact-head review and C1's final pin remain pending. This is not yet an approved shared Services database/API contract and does not authorize implementation.
**Owner:** Codex 2. **Prepared:** 4 December 2026. **Supersedes:** proposal v0.9 (which superseded v0.8, v0.7, v0.6, v0.5, v0.4, v0.3, v0.2 and v0.1).
**Scope:** Tenant-owned service definitions, catalog visibility, immutable fixed-price versions, and read/write API shape. Tax-neutral and fixed-price only. This is a proposal only: no migration, runtime endpoint, service transaction, posting, or shared policy is introduced. `per_unit`/`per_time` and Mod 7 tax/reference/display are expressly deferred.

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

## 3. Proposed data model (subject to C1 shared-contract and C4 POS review)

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

Suggested database constraints: `UNIQUE (business_id,id)`, a tenant-scoped case-folded unique index on `service_code`, `CHECK` constraints matching the above lengths/trim rules, and immutable `id`, `business_id`, and `created_at` on update. There must be no cascade delete of referenced services. An inactive service remains available to authorized management/detail and price-history reads, but is excluded from POS discovery and new-sale selection. A request specifically attempting new selection of an inactive service may receive the same generic 404 as an unknown service; ordinary authorized management/history reads must not return 404 solely because the service is inactive.

`visibility` is a proposed presentation field, not authorization. `point_of_sale` is the POS discovery value; `internal` is excluded from new-sale discovery. Public/anonymous catalog visibility is not part of v1. It cannot be added later as a presentation-only change because external exposure needs a separate authorization and security review. C5 review is not required for this revision because there is no UOM or inventory-consumable dependency; those remain separate future contracts.

### 3.2 Fixed-price version reference

Proposal: keep prices separate from the service definition and expose an optional effective price reference. Do not mutate a price in place or store an unversioned amount on `business_services`.

Candidate `business_service_price_versions` fields:

| Field | Proposed rule |
|---|---|
| `id`, `business_id`, `service_id` | UUID identity and tenant-scoped composite FK to `business_services(business_id,id)`. |
| `effective_on` | Required date. For an as-of read, select the latest version with `effective_on <= as_of`, then its terminal immutable revision. Reject backdated writes (`effective_on < CURRENT_DATE`), following the existing product-price RPC; do not introduce a tenant-timezone override just for Services. |
| `amount` | Candidate PostgreSQL `numeric(18,6)`, exposed only as an exact decimal string. The pinned Core currency manifest provides the supported code and scale; v1.0.0 currently contains AUD → 2 only. Validate that the amount has no fractional precision beyond that scale. Preserve that scale in responses (`"45"` for scale 0, `"45.00"` for scale 2, `"45.000"` for scale 3). Reject negative, exponent, NaN/infinity, binary-float inputs, and values beyond the numeric range. Serialize an approved free price as zero at the snapped scale (`"0"`, `"0.00"`, `"0.000"`, etc.). This replaces the unsuitable product `numeric(14,2)` pattern for a multi-scale currency contract. |
| `currency_code`, `currency_scale` | Proposed server behavior: resolve the canonical tenant `businesses.currency_code` against the exact pinned Core manifest at `docs/reference/currencies/marketnexa-currency-manifest-v1.0.0.json` (manifest version `1.0.0`, SHA-256 `ce52b8358d1905949b354ba005caac320694e0c6878d76e1d0932d4d18414bdf`) and derive the supported scale there; never accept client-selected currency or scale. The only supported entry is AUD → scale 2. Snapshot both values immutably on every price version. `currency_scale` is an integer constrained to **0–6 inclusive** at the API and proposed database boundary. Unknown/unsupported currency codes, missing registry entries, non-integer scales, or scales outside 0–6 fail closed; do not default, substitute or convert. |
| `price_basis` | `fixed` only is permitted in this bounded v1 contract. “Quote required” is represented by no currently eligible fixed-price version, not a numeric price basis. `per_unit` and `per_time` are excluded until the shared UOM/time contract is approved. Do not silently introduce unit conversion. |
| Tax fields | None in this tax-neutral v1 proposal. Mod 7 tax references, tax labels, inclusive/exclusive treatment, calculation and sale-time snapshots are deferred to the approved Mod 7 / Mod 2 contracts. |
| `supersedes_price_id` | Nullable self-reference scoped to the same tenant, service and effective date; revisions preserve prior immutable versions. Enforce one root per tenant/service/effective date and at most one child per predecessor; serialize writes with a transaction-scoped advisory lock keyed by tenant/service/effective date, with uniqueness as the final race guard. Fail closed on a corrupt/ambiguous chain. |
| `reason`, `idempotency_key`, `request_fingerprint`, `created_by`, `created_at` | Append-only/audit/idempotency fields aligned with the C1-reviewed price RPC pattern; implementation must preserve the exact replay and conflict behavior below. |

Each price version is immutable. Corrections/revisions create a linked version. A duplicate root or competing revision is HTTP 409; a safe generic response directs the caller to reload current/history. Same key plus the same canonical request fingerprint replays the original immutable version with `replayed=true`; changed content conflicts and creates no price or audit row. The client keeps the same key when retrying an identical request. Authorization maps to 403, unknown/foreign service to indistinguishable 404, invalid values to 422, and database/upstream contract failures to 503; never expose raw SQL details or foreign identifiers. This records C1's reviewed technical behavior but does not approve runtime implementation. A sale must snapshot the selected version under the separate Mod 2 transaction contract. The catalog API must not create a sale or recognize revenue.

The Owner approved explicitly free services with a deliberate `$0` price and approved showing “Quote required” for a service with no fixed price. Staff POS discovery uses the existing `sales_markets:view` grant confirmed by C1; no Services key/default is added. The proposed catalog projection represents an explicitly free fixed price as a price version whose amount is zero serialized at its snapped currency scale (`"0"` for scale 0, `"0.00"` for scale 2, `"0.000"` for scale 3); it represents no eligible fixed price as `price: null` and `pricing_status: "quote_required"`. Missing price is never coerced to zero. A fixed-price checkout waits until an eligible fixed price exists; this proposal does not implement checkout.

**Pinned currency contract and approved support scope:** the canonical tenant source is `businesses.currency_code`. C1 has published Core Currency Manifest v1.0.0 at PR #108 exact head `f94919205b97918bdea79b844ed1fe67a137f464`. The exact artifact is `docs/reference/currencies/marketnexa-currency-manifest-v1.0.0.json`, SHA-256 `ce52b8358d1905949b354ba005caac320694e0c6878d76e1d0932d4d18414bdf`; the retained SIX List One source snapshot is `docs/reference/currencies/source/iso4217-list-one-2026-12-04-33139b438657d1cee116ba737807ea71d19d6de4b90f799a09c56f0cc6a1b0ff.xml`, raw SHA-256 `33139b438657d1cee116ba737807ea71d19d6de4b90f799a09c56f0cc6a1b0ff`. C1 verified the committed source bytes and AUD row. The manifest is an approved data artifact, not runtime-enabled. C1 defines the digest over strict UTF-8 without BOM, canonical LF, normalizing CRLF pairs to LF only (without parsing or reserializing JSON); bare CR, invalid UTF-8, and missing or multiple final LF are rejected. C6 confirmed the prior Git-blob digest but found Windows checkout EOL conversion; C1 published this correction at PR #108 head `f94919205b97918bdea79b844ed1fe67a137f464`, and its exact-head C6 retest remains pending. The v1.0 fixtures test the stated byte-normalization behavior; this is not runtime verification. Its only supported code is AUD → scale 2; general scale validation is an integer 0–6 inclusive. Other codes, missing/malformed entries and excess precision fail closed. The client cannot submit currency or scale; each immutable price snapshots the server-resolved code and scale.

**Currency change behavior (Owner decision #7408446880):** historical revisions retain their original code, scale and amount. If a tenant changes currency under a future manifest that supports the new code, old-currency revisions are suppressed from current POS eligibility, so the service is quote-required until a fixed price is explicitly entered in the new supported currency. No automatic FX conversion or historical relabeling occurs. Under the currently pinned v1.0.0 manifest, AUD is the only supported code. An unsupported tenant currency/change fails closed and the POS projection shows `pricing_status: "quote_required"` with `price: null`; no new price can be entered for an unsupported code. A different-currency repricing scenario becomes eligible only after a later reviewed manifest supports that code and an explicit supported-currency price is entered. Any later currency addition requires a separately reviewed and pinned Core manifest release. This paragraph records the approved rule without authorizing tenant-setting changes or runtime implementation.

**Remaining cross-contract gates:** the currency metadata provenance and approved initial AUD → 2 support entry are pinned as proposal inputs, but the Services shared schema/API/security contract still requires C1 review and approval. C4 must confirm the POS consumer boundary and C6 must independently review this exact proposal/fixture head. `per_unit`/`per_time` UOM semantics remain deferred with C5 and block only non-fixed pricing/quantity consumers; this v1.0 candidate permits fixed basis only, so no C5 UOM review is needed unless the scope changes. Mod 7 tax reference/display remains deferred and blocks tax-bearing fields, tax-inclusive/exclusive labels, tax-aware POS/invoice display and tax snapshots; this candidate is tax-neutral and defines none of them. These boundaries do not reopen the Owner-approved free-price, quote-required or currency-change policies.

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
| `POST /services/{service_id}/pricing` | Create/revise immutable fixed-price version, including explicit zero serialized at the snapped currency scale; separate from definition write. | `inventory_products:view` + `inventory_products:edit`. |
| `GET /services/{service_id}/pricing/current?as_of=YYYY-MM-DD` | Read effective price reference as of a date. | `inventory_products:view`. |
| `GET /services/{service_id}/pricing/history?limit=1..100` | Read append-only price versions. | `inventory_products:view`. |

When authorized, `GET /services` can include archived/inactive records with `include_inactive=true`; `GET /services/{service_id}` and price current/history reads can retrieve them with their immutable history. `GET /services/pos` omits inactive records. A downstream request to select an inactive service for a new sale may return generic `404`, indistinguishable from an unknown service; this selection-only result does not apply to management or history reads.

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
    "currency_scale": 2,
    "price_basis": "fixed"
  }
}
```

The v1 data projection contains only the exact catalog amount, currency code and currency scale; it has no tax reference or tax label. It defines no user-facing tax display, inclusive/exclusive meaning, line arithmetic, conversion, tax calculation, fulfilment, or transaction write. Mod 7 tax/display integration and sale-time snapshots belong to separate Mod 7 / Mod 2 contracts. The Owner-approved distinction between explicit free price and quote-required catalog state is represented below. `fixed` is the only permitted basis in this contract; `per_unit` and `per_time` are deferred until the shared UOM contract approves their semantics.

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

This follows the Owner's approved display rule: a member with `sales_markets:view` can discover the service, while fixed-price checkout must wait for a price. The catalog does not create a quote, order or sale. An explicit free fixed price instead has `pricing_status: "fixed_price"` and an amount of zero serialized at its currency scale (this AUD/scale-2 example uses `"0.00"`); it is distinct from `price: null`.

When the tenant currency changes, an old-currency price remains in history but is not eligible for the current POS projection. If a tenant changes currency under a future manifest release that supports the new code, any old-currency revision is suppressed from current POS eligibility and the service is quote-required until a fixed price is explicitly entered in the new supported currency. Under manifest v1.0.0, only AUD is supported, so an unsupported tenant currency/change fails closed and shows quote-required/no-price; no non-AUD price can be entered. No conversion or relabeling of the AUD revision occurs.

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

Candidate fixed-price request (proposal example only):

```json
{
  "effective_on": "2026-12-04",
  "amount": "45.00",
  "price_basis": "fixed",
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
    "currency_scale": 2,
    "price_basis": "fixed",
    "supersedes_price_id": null,
    "created_at": "2026-12-04T08:05:00Z"
  }
}
```

The `AUD` values above are synthetic examples aligned with the Owner-approved AUD → 2 entry in Core Currency Manifest v1.0.0 (PR #108 exact head `f94919205b97918bdea79b844ed1fe67a137f464`; artifact SHA-256 `ce52b8358d1905949b354ba005caac320694e0c6878d76e1d0932d4d18414bdf`). Currency is resolved server-side from `businesses.currency_code` through the pinned artifact; the client submits neither currency nor scale. The artifact is not runtime-enabled.

## 5. Validation and errors

- Trim text at the API boundary; reject blank required values. Enforce the field limits above in both API and database.
- `service_code` is case-insensitively unique within a tenant. A duplicate returns `409`; the same code in another tenant is allowed.
- Validate `visibility` against the reviewed enum. Reject unsupported enum values rather than silently coercing them.
- Reject unknown JSON fields, empty updates, attempts to change UUID/tenant/timestamps, and null for required fields.
- Use exact decimal strings for amount in candidate `numeric(18,6)` storage. Resolve `businesses.currency_code` server-side against the exact pinned Core manifest v1.0.0 (PR #108 exact head `f94919205b97918bdea79b844ed1fe67a137f464`; SHA-256 `ce52b8358d1905949b354ba005caac320694e0c6878d76e1d0932d4d18414bdf`), whose only supported entry is AUD → 2. Require an integer `currency_scale` from 0 through 6 inclusive at both API and proposed database boundaries; fail closed for any unsupported code (including all non-AUD codes in v1.0.0), missing/malformed registry data, invalid scale or excess precision. The manifest artifact is not runtime-enabled; runtime price writes remain disabled pending shared-contract approval and separate implementation authorization. Snapshot code and scale on the immutable version. Reject client-supplied currency/scale, amount with excess fractional precision, out-of-range values, exponent notation, NaN/infinity, binary-float input and negative values. Canonical output and zero amounts preserve the snapped scale (`"0"` through `"0.000000"` for scale 0 through 6). No eligible version is not zero and returns the quote-required projection. A currency change suppresses old-currency revisions until an explicit new-currency price is entered; never relabel or FX-convert history. Mod 7 tax/reference/display is excluded, and Codex 7 is the Development Planner, not the tax owner.
- Reject price writes with `effective_on < CURRENT_DATE`; no tenant-local date override is proposed. Reads use latest eligible effective date and terminal revision as described above.
- New price writes must target an active service in the same tenant. Historical immutable price versions remain attached to and readable with an inactive service. Enforce tenant relationships with composite FKs and transactional RPC checks. This proposal has no tax reference field.
- Responses: `401` unauthenticated; `403` authenticated but no membership/permission; `404` unknown or foreign-tenant service for protected reads/writes, or an inactive service only when a new-sale selection is attempted (indistinguishable from unknown); authorized management/detail/history reads return inactive services normally; `409` duplicate code/idempotency conflict, competing root/revision, or date conflict using a safe generic reload message; `422` invalid shape/field/range; `503` database/upstream contract failure. Do not include another tenant's IDs, existence details or raw SQL errors.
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
| Codex 1 (contract owner) | Currency alignment was confirmed in exact-head review #7409681786. Recheck this correction: inactive services remain readable through authorized management/detail and price-history GETs, are omitted from POS discovery, and return generic 404 only on a new-sale selection attempt. Final shared contract pin remains pending. |
| Codex 4 (POS) | Confirm the v1.0 correction from finding #7409388050: exact manifest pin, AUD-only scope, unsupported-currency fail-closed with quote-required/no-price, and no NZD eligibility. Also review the narrow active/POS-visible projection under `sales_markets:view`, currency/scale snapshots and suppression of old-currency prices after a tenant currency change, free fixed price versus quote-required, zero serialized at snapped scale, and the absence of tax, arithmetic, checkout, UOM and transaction behavior. |
| Codex 5 / UOM owner | No UOM behavior is introduced. `per_unit`/`per_time` remain excluded pending a separate shared UOM contract. C5 review is needed only if the scope later adds UOM or inventory-consumable dependencies. |
| Mod 7 (Tax) contract owner | Tax/reference/display is explicitly deferred. Define a future tenant-scoped reference and tax/display contract separately; this proposal chooses no tax class, rate, inclusive/exclusive choice, label or calculation. Codex 7 is the Development Planner, not the tax owner. |
| Owner | Zero-price and quote-required policy remains approved in #7183391707. Currency-change behavior is approved in #7408446880: preserve original currency/scale/history, suppress old-currency price from current POS eligibility until explicit re-entry in the new currency, and prohibit automatic FX. |
| Codex 6 (independent QA) | Request exact-head review of the v1.0 proposal/fixtures only. Earlier version-scoped PASS results do not transfer to v1.0 and are not runtime or connected acceptance. |

**Implementation gate:** C1 must approve and pin a versioned shared contract before C2 creates tables, migrations, production APIs or runtime behavior. C4 reviews the POS consumer boundary. This proposal is limited to fixed-price, tax-neutral behavior; no C5 review is required for this revision because it adds no UOM or inventory-consumable dependency. Non-fixed UOM and Mod 7 tax/reference/display remain deferred. The explicit-free/quote-required and currency-change policies are approved; no hosted/live validation or runtime acceptance is covered.

**Separate Owner approval gate:** [`MARKETNEXA_SERVICES_FIXED_PRICE_IMPLEMENTATION_SCOPE_DRAFT.md`](MARKETNEXA_SERVICES_FIXED_PRICE_IMPLEMENTATION_SCOPE_DRAFT.md) is a planning draft only and is not submitted for approval. It may be returned to the Owner for separate scope review after the v1.0 exact-head contract review is complete, but remains not authorized for implementation. The pinned Core manifest does not itself approve runtime/schema work. A bounded runtime package then requires separate explicit Owner approval.
