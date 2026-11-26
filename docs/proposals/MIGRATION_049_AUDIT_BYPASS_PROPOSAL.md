# Proposal — Close the Business Settings Audit Bypass

**Status:** Proposal only — no correction is authorized by this document.
**Owner direction:** “Prepare the proposal”; approval records are Task Board `165dd806` and Development Knowledge `a94673b`.
**Finding:** Codex 6 PR #91 review comment `#7177670065`, Medium — an authenticated direct PostgREST update can change business settings without the expected audit event.
**Reviewed source:** PR #91 commit `587a656599de162c69051499573bad0483fbbf2a`; combined migration baseline PR #40 exact head `ba978b8486d4979a4a5e5c064649b9a7fd150f75`.
**Boundary:** Migration 049 remains excluded from the integrated chain. This is not implementation approval and does not establish the provenance of the SQL file named migration 049 in PR #91.

## 1. Finding and affected writers

The audit gap is at the write boundary, not in the audit insert inside the proposed RPC.

| Writer/path | Current source evidence | Effect |
|---|---|---|
| Authenticated PostgREST `PATCH /rest/v1/business_settings` | Migration `202611060002_business_configuration.sql` grants authenticated `SELECT, UPDATE` (lines 61–63) and installs an Owner/Admin update RLS policy (lines 56–59). Migration `202611060011_temporary_access.sql` replaces it with a module-action update policy (lines 277–281). | An authorized client can update settings directly; that path does not call the new business-profile audit RPC. C6 reproduced a changed `contact_phone` with no corresponding audit event. |
| FastAPI `PATCH /api/business/{business_id}/settings` | `backend/main.py`: `BusinessSettingsUpdate` (around lines 61–78) includes `gst_registered`; `settings_request` (around lines 86–101) sends a direct PostgREST request; `update_business_settings` (around lines 129–142) checks API permission then calls `settings_request('PATCH', ...)`. | The normal application path also uses direct table update and therefore shares the audit gap. API authorization does not make this path auditable. |
| Proposed audited RPC | PR #91 adds `aamaz_update_business_profile(uuid,jsonb)` in `supabase/migrations/202611160049_audited_business_profile_update.sql`. It uses `auth.uid()`, active membership/business and Owner/Admin plus module-action checks, a field allowlist, row locks and an audit event containing changed field names. It deliberately excludes GST fields. | Provides a candidate audited write path, but by itself it does not remove the direct PostgREST/FastAPI table-write path. Its migration provenance and integration remain unresolved. |
| Tax-registration synchronization trigger | Migration `202611090036_tax_registration_monitor.sql` defines `aamaz_sync_legacy_gst_registration()` and its trigger; it synchronizes the compatibility `gst_registered` flag from a verified, effective registration profile. Its validation trigger rejects enabling the flag without a valid active profile. | This is a distinct database-controlled writer and safeguard. Preserve it; do not route generic profile updates around it or weaken it. |
| Initial settings provisioning | Migration `202611060002_business_configuration.sql` inserts a settings row for existing businesses. | Schema/provisioning write, not an application profile-edit path. No change proposed. |

`backend/product_costing.py` reads business settings; it is not an identified writer. The search of tracked backend and migrations found the settings insert and GST synchronization update above; the application PATCH is the other identified settings writer. Any additional service-role/background writer discovered during implementation must be inventoried and audited before changing privileges.

## 2. Previously approved rules that constrain the fix

- Tenant-scoped profile access; server-derived identity; active business and membership checks; database RLS remains authoritative.
- Business profile edits are Owner/Admin and require the configured `business_configuration` edit permission.
- GST registration must not be silently enabled. The migration-036 verified/effective registration safeguards and tax-profile workflow remain authoritative.
- The generic profile update RPC in PR #91 explicitly excludes tax activation. Do not add `gst_registered` to its allowlist or audit path as a shortcut.
- Preserve partial-update behavior, unrelated settings, audit privacy (field names, not contact values), and existing profile read compatibility.
- This proposal does not change the migration ordering decision, restore original AAMAZ data, or authorize use of hosted/live systems.

## 3. Recommended correction

After migration 049 provenance and sequence are resolved and a separate implementation approval is recorded, close the bypass at the database privilege boundary and route the authenticated application update through a narrowly scoped audited RPC.

1. **Revoke direct authenticated table UPDATE** on `public.business_settings`; retain SELECT grants and existing read RLS. Keep privileged server/schema writers explicit and documented. Do not rely on hiding the table or a frontend-only restriction.
2. **Use one audited non-tax profile mutation path.** FastAPI validates its request, forwards the caller JWT to the approved RPC, and returns the established response shape (or re-reads through the caller's authorized SELECT path). The RPC derives the actor from `auth.uid()` rather than accepting a caller-supplied actor ID.
3. **Keep an explicit field allowlist and partial-update semantics.** Unsupported fields fail closed; absent fields remain unchanged; nullable/required-field behavior remains consistent with the current API contract.
4. **Keep GST/tax registration separate.** Remove GST activation from the generic profile PATCH contract only as part of a reviewed API compatibility change. The existing tax-registration activation path must remain separately authorized and must continue to satisfy migration-036 verification/effective-date triggers. No GST state change should occur through generic profile editing.
5. **Harden the RPC boundary.** Revoke execution from PUBLIC/anon, grant only the intended authenticated role, keep a fixed/empty `search_path`, verify active tenant membership, business status, role and module action inside the transaction, lock the relevant rows, and insert the redacted audit event atomically with the update. Errors must roll back the profile mutation.
6. **Review every legitimate writer.** Schema provisioning and the migration-036 trigger remain necessary. Any future service-role writer must use a documented audited path or a database-enforced audit mechanism; do not grant broad client UPDATE to preserve an undocumented writer.

This preserves API/RLS parity and prevents direct authenticated PostgREST from bypassing the audit event. It changes a database permission and the FastAPI write adapter, so it requires integration tests and a forward-only migration; it is not a documentation-only runtime correction.

## 4. Alternatives and trade-offs

| Option | Benefits | Risks / reason not recommended as primary |
|---|---|---|
| Revoke direct authenticated UPDATE; route FastAPI through audited RPC (recommended) | One explicit authenticated write path; database privilege denies direct table PATCH; audit and profile update are atomic; RLS SELECT remains. | Requires careful RPC grant/check review and an API compatibility change. Privileged service-role writers remain trusted and must be inventoried. |
| Add a database trigger that audits every permitted direct UPDATE | Covers PostgREST and other table writers without requiring each client to call an RPC. | Leaves multiple mutation paths and policy validation distributed across triggers/RLS/API; must reliably identify actor and redact values; trigger ordering with migration-036 GST synchronization and audit failure rollback needs proof. Could be considered if a required supported writer cannot call the RPC. |
| Change only the FastAPI route to call the RPC | Fixes the normal application route with a smaller API change. | Direct authenticated PostgREST remains a demonstrated bypass; does not resolve C6's database/API enforcement gap. Not sufficient alone. |
| Keep direct UPDATE and accept missing audit for some writes | No compatibility changes. | Leaves the independently reproduced audit gap and inconsistent audit history. Reject. |

## 5. Security and compatibility risks

- **Privilege regression:** revoking UPDATE too early breaks the current FastAPI PATCH until it is switched to the RPC. Deploy together atomically as one reviewed package; test authenticated Owner/Admin writes and Staff/unauthorized denial.
- **Privilege escalation:** a SECURITY DEFINER RPC can bypass table RLS. It must perform its own actor, tenant, active-business, role, module-action and field checks; never trust client-supplied actor/business context alone.
- **Tenant crossing:** validate `p_business_id` against `auth.uid()` membership inside the function and test two tenants, including inactive business/membership and an identifier belonging to the other tenant.
- **GST activation:** generic `BusinessSettingsUpdate` currently contains `gst_registered`. Do not silently drop a client-requested field or continue writing it through a different path. Version/validate the API behavior and verify the separate tax workflow and migration-036 triggers remain intact.
- **Audit privacy:** do not store email, phone, ABN or other submitted values in audit JSON; record changed field names, actor, tenant, entity and timestamp. Test both normal update and failure rollback.
- **Legacy compatibility:** existing authenticated clients or admin tools that PATCH the table directly will receive permission errors. Inventory and document supported writers; provide no temporary broad-grant fallback.
- **Function privileges:** explicit execute grants, fixed search path, safe function owner and public/anon denial must be verified on PostgreSQL, not inferred from source or PGlite.
- **Transaction semantics:** profile/settings changes spanning `businesses` and `business_settings` plus audit row must be one transaction. A failed audit insert must roll back both tables.

## 6. Migration history and provenance implications

- The known ordered/replayable integration baseline is migrations 001–048 from PR #40. Migration 037 has its separately reviewed trigger-aware correction; do not edit it again here.
- PR #91 proposes a file named `202611160049_audited_business_profile_update.sql`, but the Task Board and permanent Development Knowledge say its source/provenance is not established. The SQL present in a draft PR is not proof that it is the original applied migration or that it matches any local application record.
- Keep migration 049 out of PR #97 and all integrated manifests. Do not overwrite, renumber, reconstruct or amend the historical file. Do not claim a reproducible chain through 049.
- If the correction is later approved, first establish whether 049 exists in any relevant local baseline and recover its exact source/hash. The corrective permission/API change must be a new forward-only migration after the verified chain. Its filename/sequence cannot be assigned safely until the 049 provenance/reconciliation decision is resolved; it may need a later sequence than 050 if intervening migrations are established.
- Migration must run atomically. No historical profile values or audit history may be rewritten. Upgrade tests must prove existing settings rows and migration-036 tax behavior remain intact.
- No migration from this proposal has been created or applied.

## 7. Independent Codex 6 acceptance plan (future implementation gate)

Codex 6 should review an exact implementation SHA independently and run the following against disposable PostgreSQL initialized through the verified sequence:

1. Confirm `authenticated` can SELECT only rows allowed by current RLS but cannot directly PATCH `business_settings`, even for an otherwise authorized Owner. Confirm no row or audit history changes on denial.
2. Confirm Owner and Admin with the approved edit action can update allowed non-tax fields only through the FastAPI-to-RPC path; Staff, inactive membership, inactive business and cross-tenant actor/business pairs are denied at API and RPC/RLS boundaries.
3. Confirm a partial update leaves every omitted field unchanged, one successful request creates one redacted audit record, and submitted contact/ABN values do not appear in audit JSON.
4. Force audit insert/update failure and confirm all related writes roll back together. Retry the same request and verify consistent state and documented audit behavior.
5. Confirm generic PATCH rejects/does not activate `gst_registered`; a missing, unverified, future-effective or expired registration cannot turn GST on. Confirm the valid, separately authorized tax workflow still synchronizes the compatibility flag correctly.
6. Inspect function privileges, owner, `SECURITY DEFINER`, fixed search path, policies and grants directly in PostgreSQL. Verify PUBLIC/anon cannot execute the write RPC and no direct PostgREST alternate write remains.
7. Apply from a populated synthetic pre-correction database; compare business/profile values, membership, RLS, tax profile, migration history and audit history before/after. Test transaction rollback and repeatability.
8. Run the full backend, database, frontend and regression suites on the combined source. Distinguish real PostgreSQL/API/RLS evidence from PGlite or mocked tests. No hosted or live-data testing.

**Acceptance result:** C6 records Pass/Corrections Required/Blocked against the exact head and scope. A pass is not migration deployment, hosted validation, production readiness or permission to enable tax or financial posting.

## 8. Current decision / next action

No additional business decision is needed to prepare this proposal. The implementation remains gated on: (a) a verified migration-049 provenance/reconciliation outcome, (b) separate Owner approval to implement the permission/API correction, and (c) an available isolated PostgreSQL test target with safe credentials for the exact disposable database. Until those gates pass, retain the present source behavior and report the audit bypass as a known Medium finding; do not label it fixed.
