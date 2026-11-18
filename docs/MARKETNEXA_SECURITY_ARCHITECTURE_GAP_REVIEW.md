# MarketNexa Security Architecture Gap Review — SEC-ARCH-01

**Status:** Read-only architecture review complete; independent Codex 6 review requested after publication.

**Reviewed source:** PR #67 planning branch, exact head `52e4be4e637787c58417b50179d264fa81850d7c`, plus its inherited application and migration files.

**Approved design:** Owner-approved Issue [#78](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/78), dated 18 November 2026.

**Scope:** Existing tenant/auth/RLS/API controls, business-address and country surfaces, policy-catalog trust/versioning, server-side enforcement, storage region and cross-border transfer controls. Static source review only.

This review does not implement controls, change policy, determine legal applicability, accept risk, or establish system-wide security, legal compliance or certification. References describe the reviewed repository source, not a hosted deployment. No hosted service, live database, business data or Google Sheet was accessed.

## Classification

- **Present in reviewed source (static):** code/schema is present, but this review did not execute it.
- **Partial / inconsistent:** some relevant controls exist, with a material boundary or evidence gap.
- **Design only / not found in reviewed source:** requirement is documented, but no corresponding implementation was found in the inspected backend, frontend or migrations.
- **Not verified:** static inspection does not prove deployed grants, runtime behavior, provider configuration or operational effectiveness.

No control below is classified as system-wide verified. This is consistent with the C7 assessment matrix in [`docs/MARKETNEXA_SECURITY_PRIVACY_ASSESSMENT.md`](MARKETNEXA_SECURITY_PRIVACY_ASSESSMENT.md).

## Findings

| Area | Existing evidence | Assessment and gap |
|---|---|---|
| Authentication and tenant context | FastAPI validates Supabase JWT signatures using JWKS, restricts algorithms, issuer, audience and required claims, and checks the token role (`backend/auth.py:28-60`). It reads the caller's active memberships and active businesses using the caller token (`backend/auth.py:63-116`). Tenant resource routes take a UUID business ID and use membership and permission checks before querying (`backend/users.py:219-269`; settings routes in `backend/main.py:119-142`). | **Present, partial evidence.** Static source supports the intended API boundary; runtime Auth/PostgREST behavior and deployed configuration were not tested here. Privileged MFA and session revocation are not established by this review. |
| Database tenant isolation | Migration 001 enables RLS for `businesses` and `business_memberships`; `aamaz_is_business_member` uses `auth.uid()`, an empty `search_path`, and revokes PUBLIC execution (`supabase/migrations/202611060001_initial_foundation.sql:108-179`). Business settings use RLS and an Owner/Admin update predicate (`supabase/migrations/202611060002_business_configuration.sql:30-63`). | **Partial / inconsistent.** The membership helper checks active membership but not `businesses.is_active` (`supabase/migrations/202611060001_initial_foundation.sql:108-123`); `businesses_select_member` calls that helper without an active-business predicate (`supabase/migrations/202611060001_initial_foundation.sql:146-152`). The API separately filters active businesses (`backend/auth.py:91-115`). The static audit also records that the member-permissions self-read branch does not check business activity (`docs/AUDIT.md:33-39`). Direct PostgREST access can therefore expose a wider metadata read surface than the API for inactive businesses. Actual deployed RLS/grants were not exercised. |
| Effective permissions across API and RLS | API resource handlers check module view/action permissions (`backend/main.py:119-142`; `backend/users.py:219-269`). SQL permission-override rows are readable but have no authenticated insert/update/delete grant in migration 003 (`supabase/migrations/202611060003_users_permissions.sql:102-124`). | **Partial / inconsistent.** Business-settings RLS grants authenticated users SELECT/UPDATE and limits writes by Owner/Admin role, while its read policy permits active members (`supabase/migrations/202611060002_business_configuration.sql:46-63`). It does not consult the API's effective module overrides. An authorized Owner/Admin calling PostgREST directly can therefore receive behavior different from the API's module-action decision. The existing static audit records this API/RLS mismatch (`docs/AUDIT.md:25-39`). Align the enforcement contract before claiming consistent module authorization. |
| Business profile and GST guard | The profile API accepts plain address fields and `gst_registered`; PATCH calls `require_module_action`, then forwards the caller JWT to `business_settings` (`backend/main.py:61-75, 86-101, 129-142`). The frontend sends settings to FastAPI (`frontend/src/components/BusinessSettings.tsx:43-88, 106-156, 170-215`). | **Partial / requires careful preservation.** `gst_registered` is an ordinary settings field in this source snapshot; there is no verified registration-evidence/effective-date activation workflow or separate explicit tax-activation RPC in the replayable migrations. Migration 002 also defaults GST registration to true and rate to 10% (`supabase/migrations/202611060002_business_configuration.sql:5-20`). The separate PR #40 migration package includes later tax-monitoring changes through 048, but it is unmerged and does not provide a replayable migration 049. The approved AAMAZ rule remains “not registered; no GST collection unless verified”; do not infer activation or change historical settings from this source review. |
| Structured address and country confirmation | `businesses` has a two-letter `country_code` with default `AU`; `business_settings` has address lines, suburb, free-text `state_region` and postcode (`supabase/migrations/202611060001_initial_foundation.sql:15-35`; `supabase/migrations/202611060002_business_configuration.sql:5-23`). The settings API has the same plain fields (`backend/main.py:61-75`). The UI renders free-text address fields and displays fixed `AUD · Australia/Perth` (`frontend/src/components/BusinessSettings.tsx:27-43, 249-252`). | **Design only / current structure insufficient.** No country field is part of the business-address form, no structured-address verification, country derivation/confirmation, provenance, effective dating or address-change impact record was found in the reviewed source. A postal address cannot currently drive a confirmed jurisdiction assessment. |
| Trusted jurisdiction policy catalog | Issue #78 requires versioned, signed/approved configuration packs with applicability status, source, version, effective date and approval history. | **Design only / not found in reviewed source.** No policy-pack/catalog tables, trust verification, release/rollback lifecycle or server-side applicability evaluator were found under `backend/`, `frontend/src/` or `supabase/migrations/`. `docs/MARKETNEXA_SECURITY_PRIVACY_ASSESSMENT.md` correctly records this as technical specification outstanding / implementation proposed, not authorized. |
| Storage region and cross-border transfer controls | The backend uses an environment-configured Supabase URL (`backend/auth.py:14-20, 28-30`); the frontend Supabase client separately reads environment configuration (`frontend/src/lib/supabase.ts:1-18`). No tenant-level storage-region or cross-border-transfer fields or enforcement surfaced in the reviewed code/migrations. No storage upload path surfaced in the reviewed backend/frontend search. | **Design only / not verified.** A single configured service URL is not evidence of a tenant-specific residency boundary. Provider region, object-storage location, backups, subprocessors, cross-border access/transfer inventory and contractual safeguards are not established by this code review. Do not silently select a region or move data. |
| Migration 049 provenance | The current source checkout has migrations through `202611090032_product_templates.sql`. The separate reviewed PR #40 source package publishes 033–048; its QA-08 is scoped to synthetic sequential replay through 048. The current source contains no `aamaz_update_business_profile` function or migration 049 SQL, although older architecture documentation describes it (`docs/DATABASE_ARCHITECTURE.md:359-373`). | **Engineering provenance gap.** The historical local-application note is not replayable source. Do not reconstruct or rely on migration 049's described behavior until its exact SQL/source revision is located and independently reviewed. This finding does not assert that the historical local database never had that migration. |

## Existing safeguards to preserve

- Keep the Issue #78 global privacy/security baseline applicable to every tenant; jurisdictional rules may supplement it but may not silently weaken it.
- Keep tenant isolation, least privilege, server/database enforcement, immutable internal IDs, permission enforcement and auditable changes as platform invariants.
- Do not use a country or postal address alone to declare legal applicability or compliance.
- Keep unknown, unsupported or unverified jurisdiction in a review-required state; restrict only a specifically gated feature after a future approved design.
- Do not download/execute security code from policy packs, silently relocate data, change retention/deletion, activate a new region or transfer personal data.
- Preserve the AAMAZ tenant default of not GST registered until registration and effective date are verified. The PR #67 source snapshot's older migration 002 default must not be treated as authorization to collect GST.

## Recommended next sequence

1. Codex 6 independently reviews this exact published document head and its source references; this is documentation/design QA only.
2. Codex 3 completes the separate SEC-OPS-01 operations review. C1 does not repeat that scope.
3. Codex 7 consolidates C1/C3 findings with its approved control matrix after both reviews, preserving the “proposed / not authorized” implementation state.
4. Before any jurisdiction-aware runtime milestone, obtain bounded Owner implementation scope, a reviewed shared enforcement/data contract, exact migration provenance where relied upon, and qualified jurisdiction-specific legal review. Keep migration 049 out of any reproducible-chain claim until its source is found.
5. Any future implementation must separately test API and direct PostgREST/RLS permissions, inactive-tenant denial, two-tenant isolation, address provenance/change history, policy-pack signature/version/rollback/fail-safe behavior, region/transfer controls, audit privacy and GST non-activation. Real PostgreSQL, hosted, production and legal evidence must remain distinct.

## Decisions and authorization

No new Owner business decision is required to complete this read-only architecture review. Issue #78 already approves the design direction. Runtime onboarding, schema/API changes, policy-catalog implementation, storage-region changes, data transfers, hosted testing and legal commitments remain gated by the existing approval process. No business rule or Owner approval is inferred here.

## Validation boundary

Reviewed source files and documentation only; used targeted text/code searches and line-level inspection. No application tests, migration replay, database query, service startup, hosted request, code change, schema change, policy change or business-data access was performed for this assessment.
