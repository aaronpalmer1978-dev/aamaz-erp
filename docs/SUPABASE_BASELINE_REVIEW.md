# Read-only Supabase baseline review

Reviewed project: `aamaz-erp-dev`, reference `xrccgebtrfccouvzalqm`, user-identified development URL `https://xrccgebtrfccouvzalqm.supabase.co`. Supabase reports ACTIVE_HEALTHY, PostgreSQL 17, Sydney region. Review date: 6 November 2026 (Australia/Perth).

Scope: project metadata, public-table schema, migration ledger, security advisories and two read-only PostgreSQL catalog queries for policy definitions/function ACLs. No application row contents, Auth user records, credential values or logs were fetched. Table metadata may include row estimates. No schema, data, privileges, authentication settings, migration records or deployment settings were changed.

## Findings

### Temporary access is absent

`public.business_temporary_access` is not present in the public table listing or `to_regclass` lookup. No temporary-access function is present among the AAMAZ public functions inspected. This supports the user's confirmation that the supplied SQL has not run and the need for the default-off gate in this PR.

### Existing schema is not represented in the migration ledger

The migration-list tool returned an empty migration list. Seven application tables already exist: businesses, memberships, settings, member permissions, invitations, access audit and user profiles. All seven have RLS enabled.

An empty ledger is not evidence that the schema is absent. It may have been created manually or outside the migration-tracking workflow. Do not automatically replay the repository foundation migrations: existing CREATE TABLE statements could conflict and partial/manual workflows need reconciliation first. Establish a non-destructive baseline of actual schema and migration history before automating database changes. Do not modify ledger entries merely to silence the difference.

### Profiles have no RLS policies

The security advisor reports RLS enabled with no policies for `public.aamaz_user_profiles`; `pg_policies` independently returns no profile policies. The repository's profile migration contains self-read and self-update policies, so this part of the live schema differs from the checked-in SQL.

This is not evidence that unauthenticated users can read profiles: RLS without policies normally denies ordinary client access. The privileged backend can still access profiles, which can mask the missing self-access policies. Confirm whether their removal was intentional before deciding whether to restore them.

Remediation reference: https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy

### Helper-function execute privileges are broader than intended

Effective privilege checks and function ACLs confirm explicit `anon` EXECUTE grants on:

- `aamaz_is_business_member(uuid)`
- `aamaz_can_manage_business_settings(uuid)`
- `aamaz_can_manage_users(uuid)`

The repository revokes PUBLIC execution on these functions but does not explicitly revoke anon. Explicit grants from default privileges can survive a PUBLIC revoke; this may explain the observed privileges without requiring later manual drift. A reviewed migration should address explicit role grants after verifying dependencies. These helpers intentionally support authenticated RLS; do not indiscriminately remove authenticated execution.

`aamaz_sync_auth_profile()` is also executable by PUBLIC, anon and authenticated. It returns trigger, so direct RPC executability alone does not establish a usable privilege-escalation path; remove unnecessary grants after evaluating its trigger behavior. Empty function search paths were present in the inspected AAMAZ functions.

The privileged mutation functions `aamaz_manage_access` and `aamaz_accept_invitation` are NOT executable by anon/authenticated. Their inspected ACLs allow postgres/service_role, preserving an important boundary.

Advisor references:

- https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable
- https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable

### Previously identified policy differences are present

The inspected settings-read policy permits active business members, while the backend's settings-read role list is narrower. Invitations and access-audit SELECT policies use the owner/admin helper. The member-permissions self-read branch requires active membership but does not independently require active business. These match the initial audit's concerns; resolve intended policy before changing grants or enabling temporary access.

### Leaked-password protection is disabled

The Auth security advisor reports compromised-password protection disabled. Enabling this is an authentication configuration change, not performed during this review. Evaluate its availability and account-creation/password-change behavior before enabling it.

Reference: https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection

## Next database milestone

1. Capture and compare complete schema, policy/function definitions, default privileges and constraints against GitHub. Metadata checks here do not prove full schema equivalence.
2. Reproduce the baseline in an isolated disposable environment with synthetic identities, not a copy of business/customer data.
3. Execute positive and negative RLS/RPC tests under realistic anon/authenticated/service identities, including transaction/audit rollback and concurrency.
4. Resolve profile ownership, explicit denial precedence, grant lifecycle and API/RLS policy decisions. Prepare additive, reviewable migrations and a migration-ledger plan.
5. Review the exact changes and validation before applying anything to a shared database. Keep the draft temporary-access SQL unapplied and the server flag false meanwhile.

Read-only catalog checks are not runtime authorization testing. No grant, invitation, user, membership, policy or migration was created, revoked, edited or deleted by this review.
