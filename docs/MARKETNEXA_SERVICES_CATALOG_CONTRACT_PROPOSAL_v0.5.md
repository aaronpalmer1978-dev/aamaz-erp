# MarketNexa Services Catalog Contract Proposal v0.5

**Status:** Draft proposal update reconciling C1's technical review #7399893371 and C4's POS review #7399875335 with the Owner's approved service-pricing rules in Issue #34 comment `#7183391707`. Nothing here is an approved database or API contract.
**Owner:** Codex 2. **Prepared:** 4 December 2026. **Supersedes:** proposal v0.4 at PR #49 head `6fbd6b6b389f97bd2cfa1856ef84f0b652d1bcc9` (which superseded v0.3, v0.2 and v0.1).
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
| `effective_on` | Required date. Proposed selection for an as-of date: consider versions with `effective_on <= as_of`, then select the latest effective date and terminal immutable revision for that date. Proposed write rule is `effective_on >= CURRENT_DATE`, matching the existing product-price RPC's no-backdating rule; C1 must confirm it for Services. |
| `amount` | Exact decimal represented as a string at the API boundary. For a fixed-price version, non-negative values are proposed; `0.00` represents an explicitly free service, as approved by the Owner. Negative values are invalid. Candidate storage is `numeric(14,2)` with a non-negative check, but exact precision/scale, decimal grammar, range and currency-scale rules require C1 confirmation. Existing product price's strict-positive check cannot be reused unchanged. |
| `currency_code` | Tenant currency snapshot or configured currency reference; source of truth and change behavior require C1 review. |
| `price_basis` | Candidate tenant-facing basis (`fixed`, `per_unit`, `per_time`); allowed values and quantity/UOM semantics require C1/C4/C5 review. This must not silently introduce unit conversion. “Quote required” is represented by the absence of an eligible fixed-price version, not a numeric price basis. |
| `tax_treatment_ref` | Optional future reference to Mod 7's approved tax contract; no local tax rules or rate calculation in this package. |
| `supersedes_price_id` | Nullable self-reference scoped to the same tenant, service and effective date; revisions preserve prior immutable versions. Proposed integrity: one root version per tenant/service/effective date and at most one child per predecessor; serialize competing writes with an advisory transaction lock or equivalent, and fail closed on a corrupt/ambiguous chain. These are candidate constraints pending C1 review. |
| `reason`, `idempotency_key`, `request_fingerprint`, `created_by`, `created_at` | Candidate append-only/audit/idempotency fields aligned with product-price versioning. Exact RPC invariants require C1 review. |

Each price version is immutable. Corrections/revisions create a linked version. Proposed `GET current?as_of=...` selection is the latest eligible `effective_on` date not later than `as_of`, followed by its terminal revision; no eligible version returns null. A duplicate root for the same date or an ambiguous revision branch is a conflict (409), not a tie broken by insertion time. Same-tenant/service/date relationships are mandatory in the proposed revision chain. A generic 409 with a safe message directing the caller to reload is the candidate response; exact database conflict mapping remains for C1 to pin. These are reviewable candidates, not a finalized contract. A sale must snapshot the selected version under the separate Mod 2 transaction contract. The catalog API must not create a sale or recognize revenue.

The Owner approved explicitly free services with a deliberate `$0` price and approved showing “Quote required” for a service with no fixed price. Staff discovery remains conditional on C1 confirming the applicable existing read grant; this proposal does not say every staff role can discover services. The proposed catalog projection represents an explicitly free fixed price as a price version whose amount is `"0.00"`; it represents no eligible fixed price as `price: null` and `pricing_status: "quote_required"`. Missing price is never coerced to zero. A fixed-price checkout waits until an eligible fixed price exists; this proposal does not implement checkout.

**Technical/contract questions still open:** which existing read grant authorizes management/POS service discovery (C1 identified `inventory_products:view` and `sales_markets:view` as existing keys but did not map either to Services); view/write/archive/price permission mapping without adding a key/default; exact amount precision/scale, decimal grammar/range and currency-scale validation; write-date rule; revision-chain constraints/locking; stable conflict codes/body; REST/PostgREST versus RPC ownership and atomic audit; exact RLS predicates and DML grants; price-basis meanings and quantity/UOM behavior; currency snapshot/configuration behavior; and Mod 7's tax reference and price tax/display treatment. Until pinned, authorization, boundary, concurrency and recovery tests cannot fully specify runtime behavior. Do not infer these from product pricing.

## 4. Proposed API surface

All paths are tenant-scoped and authenticated: `/api/business/{business_id}/services`. The business ID in the route is a selector, not proof of access. Every operation must validate active membership, business status, module permissions, and database RLS independently. Responses must not reveal whether a foreign-tenant service UUID exists: return the same not-found result as an unknown ID.

| Method / path | Purpose | Proposed permission |
|---|---|---|
| `GET /services` | Filter/search and page tenant services. Stable order `(service_name ASC, id ASC)`; support `q`, `include_inactive` (default false), `visibility`, `limit` (1–200), `offset` (>=0). New-sale discovery explicitly uses `visibility=point_of_sale` and active services only; inactive/historical reads are a separate authorized management/history use. | Existing generic module/action permission registry; exact registered module/action mapping must be confirmed by C1. |
| `POST /services` | Create a service definition only; no price, inventory or transaction side effect. | Existing generic module/action permission registry; exact registered module/action mapping must be confirmed by C1. |
| `GET /services/{service_id}` | Read one service. | Existing generic module/action permission registry; exact registered module/action mapping must be confirmed by C1. |
| `PATCH /services/{service_id}` | Edit supplied descriptive/configuration fields; reject empty patch, null required fields, or tenant/identity changes. | Existing generic module/action permission registry; exact registered module/action mapping must be confirmed by C1. |
| `POST /services/{service_id}/archive` | Soft archive/deactivate. No deletion or side effect on completed transactions. | Existing generic module/action permission registry; archive action mapping must be confirmed by C1. |
| `POST /services/{service_id}/pricing` | Proposed create/revise price version; separate from definition write. | Existing generic module/action permission registry; price action mapping must be confirmed by C1. |
| `GET /services/{service_id}/pricing/current?as_of=YYYY-MM-DD` | Read effective price reference as of a date. | Existing generic module/action permission registry; exact registered module/action mapping must be confirmed by C1. |
| `GET /services/{service_id}/pricing/history?limit=1..100` | Read append-only price versions. | Existing generic module/action permission registry; exact registered module/action mapping must be confirmed by C1. |

This proposal introduces no permission key, module key, or role default. C1 confirmed that `inventory_products` and `sales_markets` are existing module keys and that the generic registry supports module/action grants, but did not confirm which existing read grant authorizes Services management or POS discovery. Candidate existing grants for C1 to map are `inventory_products:view` for catalog access and/or `sales_markets:view` for POS discovery; neither mapping is claimed as approved here. Staff discovery is conditional on the member having the existing read grant C1 confirms. Do not assume `services_catalog.*` exists, add a permission key, or imply any Owner/Admin/Staff default from this proposal.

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
    "created_at": "2026-11-17T08:00:00Z",
    "updated_at": "2026-11-17T08:00:00Z"
  }
}
```

The server supplies UUID, tenant, and timestamps. The client may not supply or change `id`, `business_id`, `created_at`, `updated_at`, price IDs, inventory IDs, tax rules, or accounting fields. Unknown properties are rejected.

### 4.2 POS discovery projection (proposal only)

For new-sale discovery the caller requests active services with `visibility=point_of_sale`. A member, including Staff, may discover matching services only if C1 confirms the existing read grant that authorizes the Services/POS catalog read and the member holds that grant. The permission mapping is unresolved; no role receives a new or implied default. The candidate read projection is:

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
    "effective_on": "2026-11-17",
    "amount": "45.00",
    "currency_code": "AUD",
    "price_basis": "fixed"
  }
}
```

The POS projection omits `tax_treatment_ref`; tax ownership and any sale-time tax snapshot belong to the separate Mod 7 / Mod 2 contracts. POS may display the exact catalog amount, currency and basis but this contract defines no quantity interpretation, line total, conversion, tax calculation, fulfilment, or transaction write. The Owner-approved zero-price and quote-required display rules are represented below; the runtime projection and fixed-price checkout integration still need C1/C4 review. `fixed`, `per_unit`, and `per_time` remain candidate price-basis labels only until C1/C5 and UOM review approve their semantics.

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

This follows the Owner's approved display rule: a member with the C1-confirmed existing read grant can discover the service, while fixed-price checkout must wait for a price. The catalog does not create a quote, order or sale. An explicit free fixed price instead has `pricing_status: "fixed_price"` and an amount of `"0.00"`; it is distinct from `price: null`.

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
      "created_at": "2026-11-17T08:00:00Z",
      "updated_at": "2026-11-17T08:00:00Z"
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
  "effective_on": "2026-11-17",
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
    "effective_on": "2026-11-17",
    "amount": "45.00",
    "currency_code": "AUD",
    "price_basis": "fixed",
    "tax_treatment_ref": null,
    "supersedes_price_id": null,
    "created_at": "2026-11-17T08:05:00Z"
  }
}
```

## 5. Validation and errors

- Trim text at the API boundary; reject blank required values. Enforce the field limits above in both API and database.
- `service_code` is case-insensitively unique within a tenant. A duplicate returns `409`; the same code in another tenant is allowed.
- Validate `visibility` against the reviewed enum. Reject unsupported enum values rather than silently coercing them.
- Reject unknown JSON fields, empty updates, attempts to change UUID/tenant/timestamps, and null for required fields.
- Use exact decimal strings for amount. The Owner-approved policy permits an explicit free fixed price of `"0.00"`; negative amounts are invalid. Precision/scale and stored/API representation remain subject to C1 review. No price version is not zero: return the quote-required projection described above. Any future tax reference is owned by Mod 7 (Tax). Codex 7 is the Development Planner, not the tax owner. Never use binary floating-point for money.
- Validate price records point to an active service in the same tenant and, if a tax reference is supplied, to a tax record in the same tenant. Enforce with composite tenant FKs and transactional RPC checks.
- Proposed errors: `401` unauthenticated; `403` authenticated but no membership/permission; `404` unknown, inactive-for-new-selection, or foreign-tenant service (indistinguishable); `409` duplicate code/idempotency conflict or ambiguous effective-date/revision conflict; `422` invalid shape/field/range; `503` unavailable dependency or malformed upstream response. Exact pricing conflict mapping remains subject to C1 review. Do not include another tenant's IDs or existence in error details.
- For idempotent price creation, same key + same canonical request returns the original version; same key + different request returns a conflict. This behavior is proposed for review and must align with existing RPC conventions.

## 6. Tenant isolation, permissions, audit, history

1. Every service and price has immutable `business_id`. Price-to-service relationships use `(business_id, service_id)` composite foreign keys; cross-tenant references fail at the database boundary.
2. Enable RLS on both tables. Policies check authenticated `auth.uid()` through the active membership and reviewed module authorization functions. No anon access and no client-supplied service-role credentials.
3. API resolves route business and membership before querying. Database RLS independently applies the same tenant/permission boundary. Missing membership and insufficient action are denied before any write.
4. Do not disclose foreign-tenant existence: foreign service UUID reads/patch/archive/pricing return the same safe not-found response as nonexistent UUIDs. A client cannot submit an arbitrary `business_id` or attach a price to a service outside the selected tenant.
5. **Candidate write boundary for C1 review:** FastAPI REST is the external interface. Reads use tenant-filtered PostgREST with the caller JWT and RLS. Service definition CRUD is proposed through caller-JWT PostgREST writes with database audit triggers that commit in the same transaction. Price-version create/revision is proposed through a restricted authenticated RPC that performs idempotency, locking and chain checks and writes its audit event atomically; direct client table DML for price versions is revoked. C1 must confirm this split, actual `business_audit_events` contract and trigger/RPC grants before it is treated as an implementation contract. Avoid logging descriptions or unnecessary personal data.
6. No hard delete. Deactivate/archive the definition, preserve its UUID, price versions and audit. Historical source transactions retain a snapshot of service code/name and selected price/tax references under the separate Mod 2 sale contract; later edits or archive cannot rewrite them.
7. Denials are not to be recorded in a write audit table via a privileged bypass unless C1's security audit policy explicitly approves that mechanism. Application logs must avoid sensitive request bodies and cross-tenant existence details.

## 7. Explicitly separate future contracts

Not part of this proposal: service sale lines and tenders; orders/payments/receipts/refunds; tax calculations/snapshots; revenue/accounting events; service costing; bookings/scheduling; service-consumable definitions; expected-consumption estimates; actual consumption capture; inventory transfers/adjustments; stocktake templates, approval or posting; UOM conversion; vouchers/stored value; anonymous customer-facing service search; and equipment/printer configuration.

Any future service-consumable relation must point to the canonical tenant-owned physical inventory UUID and must not create a second product/stock identity or balance. Actual usage is separate from service sale and requires the approved Mod 1/2 workflow. Service Catalog CRUD alone must have no stock, financial, tax, or accounting side effects.

## 8. Review questions and requested decisions

| Reviewer | Questions / required confirmation |
|---|---|
| Codex 1 (contract owner) | Review v0.5's reconciliation of C1 review #7399893371. Pin which existing read grant governs management and POS discovery (`inventory_products:view`, `sales_markets:view`, or another already-registered grant), exact view/write/archive/price mapping without new keys/defaults, amount precision/scale and currency-scale rules, no-backdating write date, immutable revision constraints/locking, stable conflict response, FastAPI/PostgREST/RPC ownership, atomic audit, RLS predicates and table DML grants. These block executable authorization, money-boundary, concurrency and recovery tests. |
| Codex 4 (POS) | Review the v0.5 POS projections and conditional staff discovery wording against C4 review #7399875335: fixed-price `0.00` projection, quote-required `price: null`, and discovery only with C1-confirmed existing read grant. Confirm no checkout, arithmetic, tax, quantity/UOM, fulfillment or transaction write is implied. |
| Codex 5 (Inventory) | Completed bounded v0.3 review at Issue #34 comment `#6964148295`: no blocking Inventory-boundary finding. v0.5 does not change that boundary. Any future consumable relation must remain separate and use canonical tenant-owned physical identity under a separate approved contract. |
| Mod 7 (Tax) contract owner | Define any future tax reference shape and how service prices become tax snapshots. No tax class, rate, inclusive/exclusive choice, or calculation is selected here. Codex 7 is the Development Planner and does not own tax policy. |
| Owner | The zero-price and quote-required display policies are approved in Issue #34 comment `#7183391707`; no repeat decision is requested here. Any later question about a different business policy must be routed through the existing decision process. |
| Codex 6 (independent QA) | Retest v0.5 and the synthetic fixtures at its exact PR head, including conditional permission wording, explicit `0.00` POS projection, quote-required/null projection and proposal-only/posting boundaries. Earlier v0.3 interim evidence is not an exact-head disposition. |

**Implementation gate:** C1/C4/C5 review and an explicit versioned shared contract are required before Codex 2 creates tables, production APIs, permission keys or runtime behavior. Separate Owner approval remains required for unresolved business policy. Hosted or live-system validation is not covered.
