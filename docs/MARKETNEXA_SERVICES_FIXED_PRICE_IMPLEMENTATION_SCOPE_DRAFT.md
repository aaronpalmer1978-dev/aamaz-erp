# MarketNexa Services Fixed-Price Implementation Scope — Planning Draft

**Status:** Internal planning draft only. **Not submitted for Owner approval.** Do not use this scope to begin implementation. Reconcile it against C1's authoritative Core currency metadata proposal after its source/version and supported code/scale manifest are published.

**Basis:** PR #49 v0.9 proposal; C1 source/manifest finding #7408837467 and C1→C9 handoff #7408921641; Owner-approved explicit-free/quote-required rules #7183391707 and currency-change rule #7408446880.

## Gate before this scope can be presented for approval

C1/Core must identify and publish the immutable currency metadata artifact/path and version or content hash, provenance/effective-date semantics, complete supported code/scale manifest, and exact validation/fail-closed rules. C1's latest finding and handoff (#7408887389, #7408921641) report that no such source or manifest has been located; no finalized source/manifest proposal is linked in the checked coordination record yet. The current `businesses.currency_code` field's alpha-3 shape check/default does not establish supported codes or scale. Until the source/manifest is pinned, currency-code support remains unverified, the shared Services contract is not final, and implementation must not start.

After that dependency is met, Codex 1 must review/pin the shared schema/API/security contract, C4 must confirm the POS consumer boundary, C6 must complete exact-head proposal QA, and the Owner must separately approve a bounded implementation package. This draft requests none of those approvals.

## Candidate files and layers (subject to repository ownership review)

| Layer | Candidate scope | Ownership/dependency |
|---|---|---|
| Database | New forward-only migration for tenant service definitions and immutable fixed-price versions; composite tenant keys/FKs, scale check 0–6, version-chain uniqueness, idempotency constraints, audit integration, RLS and narrow POS projection. Never edit historical migrations. | C2 could own Services-specific objects only after C1 approves the versioned contract, reserves the migration sequence, and confirms shared audit/RLS/RPC primitives and migration ownership. |
| Backend | New Services router/module, request/response schemas, tenant membership and existing permission checks, currency resolution from C1's pinned registry, exact decimal validation, list/detail/archive and price-history operations, guarded price-version write RPC adapter. | C2; registration in shared app/router files requires coordination with C1. FastAPI must forward caller JWT to PostgREST; no service-role bypass. |
| Frontend | Services catalog list/detail/create/edit/archive, fixed-price history/revision form, fixed-price-only POS read adapter. | C2 for module-owned files; shared navigation, package scripts, API clients and POS integration require owner coordination with C1/C4. |
| Tests and fixtures | Synthetic two-tenant API/database/RLS tests, price precision and currency-change cases, permission denials, audit/idempotency/revision races, frontend contract tests and POS projection fixtures. | C2 owns module tests; C1 supplies shared auth/RLS/PostgreSQL harness contract; C4 reviews POS assertions; C6 independently reviews exact source. |

Candidate paths are planning placeholders, not claims that these files or APIs currently exist. Final paths and migration sequence require a clean ownership check at approval time.

## Candidate contract shape

- **Definition and price records:** tenant-owned service definition; separate immutable fixed-price versions. Currency code and integer scale are server-derived and snapshotted from the pinned Core contract. Candidate amount storage remains `numeric(18,6)` with exact decimal-string API values and a scale bound of 0–6.
- **API:** tenant-scoped management list/detail/create/edit/archive; current/history reads; fixed-price create/revise with idempotency key. Request bodies cannot set tenant, currency, scale, audit identity or version IDs. Exact endpoint names remain subject to the final C1 contract.
- **Permissions:** reuse only the confirmed existing grants: management/history `inventory_products:view`, create `inventory_products:create`, edit/archive `inventory_products:edit`, price writes view + edit, and narrow active POS discovery `sales_markets:view`. Add no permission key or role default.
- **Audit/idempotency:** definition writes use authenticated tenant-scoped DML with atomic audit integration; price revisions use the reviewed guarded RPC pattern with actor from `auth.uid()`, serialized revision checks, immutable history, identical-request replay and generic conflict responses. Final use of shared functions is subject to C1 review.
- **RLS:** active membership, tenant match and mapped action enforced in the database as well as the API. POS read uses a narrow projection under `sales_markets:view`; that grant cannot expose the management table. Foreign tenant IDs fail indistinguishably from unknown IDs.
- **POS projection:** active and `point_of_sale` visible services only; returns exact catalog amount, tenant currency, snapped scale and `fixed` basis. A version is eligible only when its currency matches the current tenant configuration and effective-date/revision rules are met. No eligible version, including an old-currency-only revision after a tenant currency change, returns quote-required with `price: null`. An explicit zero is serialized at the snapped scale. No tax field or display assertion is defined.

## Regression and acceptance checks to propose

1. Two synthetic tenants: tenant-scoped service IDs, price history, foreign-reference denial and no cross-tenant listing or mutation.
2. JWT, active membership, Owner/Admin/Staff grants and direct PostgREST/RLS tests for each mapped operation, including denial without the mapped grant.
3. Currency source and registry tests only after C1 pins the artifact: supported-code lookup, scales 0–6, unknown/missing/malformed metadata fail-closed, client currency/scale rejection, exact scale validation, overflow and decimal-string serialization.
4. Scale-aware explicit-free cases (`"0"` through `"0.000000"`) distinct from quote-required/null; negative, excess precision, exponent and binary-float rejection.
5. Immutable currency/scale snapshot and tenant currency change: preserve old revision, suppress it from current POS, return quote-required until explicit new-currency pricing; prove no FX or historical relabeling.
6. Effective-date selection, immutable revision chain, duplicate/concurrent revision conflict, same-key replay, changed-payload conflict and atomic audit behavior.
7. POS narrow projection tests for visibility/status/permission boundary and absence of tax, line arithmetic, checkout writes, inventory, consumption or accounting effects.
8. Run module tests and repository build/lint; then exact-head independent C6 review. Connected local Supabase/PostgREST validation is separate and requires its own approved test handoff; hosted/production acceptance is out of scope here.

## Explicit exclusions

No Services runtime, table/migration, API, RLS policy, permission registry change, checkout or transaction write is authorized by this draft. Exclude `per_unit`/`per_time`, UOM/conversion, Mod 7 tax reference/display/calculation, orders/payments, service revenue/accounting, inventory consumables or movements, stock posting, service costing, hosted acceptance and production data.

Preserve the already approved policies: explicit free fixed prices are allowed; no eligible fixed price is quote-required; currency changes preserve old immutable revisions, suppress old-currency prices until explicitly repriced in the new currency, and never invoke automatic FX.
