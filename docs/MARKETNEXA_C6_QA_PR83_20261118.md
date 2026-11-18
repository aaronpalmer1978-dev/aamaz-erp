# Codex 6 QA Record — PR #83 SEC-ARCH-01

**Reviewed source:** PR #83 exact head `3c5c9643a6be95c36a8579c613cb6b6d736dd6c8` (merge commit; PR #67 baseline parent `aec5c209fe03091b261f68dc08dc7518753b07cc`).

**Queue context checked:** PR #67 latest head `48b77bcf5f7e3f81c7557686f5a488abe36b4c9f`; live PR #35 / `AGENTS.md` head `22f2350b9904fc10acdc735df67b3f8927f1af6a`. The Board identifies PR #83 as a high-priority independent security review and says C1 owns remediation. The separate #48 PASS packet is already present at exact head `74b700e4c85a8c8af62a94840cab957dfdb1f528`; this review did not repeat that task.

**Disposition: CORRECTIONS REQUIRED — HIGH.** The report's overall call for an API/PostgREST permission review is justified, but its business-settings evidence cites a superseded migration policy and misses a reproducible direct-RLS bypass when the API temporary-access feature flag is disabled. The inactive-business metadata issue remains reproducible.

## Findings

### High — active temporary grants bypass the API feature gate through direct RLS

`backend/auth.py` defaults `temporary_access_enabled` to `false`. `backend/users.py` only loads and applies temporary grants when that flag is enabled (`resolve_effective_permissions`). In contrast, the SQL `aamaz_has_module_view_access` helper and `business_settings_read_authorized` policy apply active grant rows without consulting the API feature flag (`supabase/migrations/202611060011_temporary_access.sql`). A synthetic `read_only` member with an active `business_configuration` temporary grant returned one `business_settings` row through the authenticated database role while the API feature flag remained at its false default. This is a direct API/PostgREST permission mismatch and needs an explicit fail-closed contract/remediation from C1.

This reproduction used only PGlite and synthetic IDs/data; it does not establish hosted Supabase configuration or deployed behavior.

### Medium — report describes a superseded business-settings policy

The report says migration 002's broad active-member read and Owner/Admin update policies are the effective RLS boundary. Migration 011 already drops both policies and replaces them with `aamaz_has_module_view_access` / `aamaz_has_module_action_access`; migration 027 later updates those helpers. Those later migrations are present in both the report's cited PR #67 `52e4be4...` source and the reviewed PR #83 tree. The existing database regression confirms that an ungranted read-only member cannot read settings, and that explicit edit denial is enforced directly in RLS. Correct the report's source references and conclusion; retain the separately reproduced feature-flag discrepancy above.

### Medium — inactive-business metadata remains directly readable

Migration 001's `businesses_select_member` policy calls `aamaz_is_business_member` without checking `businesses.is_active`. Migration 003's own-membership permission-row branch also omits an active-business predicate. In a synthetic fixture with an active membership to an inactive business, direct authenticated reads returned the inactive business row and one own permission row. The final settings RLS and module helper correctly returned no settings row for that inactive business. The API separately filters inactive businesses. This is the scoped inactive-business metadata gap described in the C1 report; it remains a C1 remediation item.

## Independent verification

Environment: Windows isolated PR #83 worktree; Node `v24.22.0`, npm `11.19.1`; local PGlite PostgreSQL WASM only; no hosted service, real tenant data, or external database.

- `npm ci` in `tests/database`: passed; one package installed, zero audit findings.
- `npm test` in `tests/database`: passed; all 12 scripts exited successfully and emitted 455 passing assertion lines. The scripts replayed migrations 001–032 and used synthetic data only.
- Targeted inactive-business probe: inactive business row visible (1), own permission row visible (1), business-settings row hidden (0).
- Targeted temporary-grant probe: SQL module helper allowed (true), direct business-settings row visible (1), while backend `temporary_access_enabled` default is false.
- `git diff --check aec5c209fe03091b261f68dc08dc7518753b07cc..3c5c9643a6be95c36a8579c613cb6b6d736dd6c8`: passed.

## Scope limits and routing

No application source, schema, policy, or migration was changed. This QA record is documentation-only. C1 owns correcting the permission contract and the SEC-ARCH report in its own workstream; Codex 6 must retest the exact corrected head. No Owner policy decision is needed to classify these technical discrepancies. No hosted or production acceptance is claimed.

The GitHub issue/PR comment connection was unavailable in this session, so no formal claim or PR comment is asserted. This versioned record is a publication handover for an authorized coordinator to attach to PR #83 / Issue #34 and reconcile against the latest board.
