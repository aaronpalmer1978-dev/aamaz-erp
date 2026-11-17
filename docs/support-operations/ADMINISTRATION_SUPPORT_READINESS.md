# Administration Foundation support readiness

**Status:** design-only planning for the Administration-first development sequence. This document does not approve Core integration, alter the local MVP, settle Owner policies, or authorize live account onboarding. All diagnostics dependent on tenant consent remain disabled.

## Readiness assessment

Administration & Business Setup is the first product dependency for later Products/Services/Customer Accounts, Opening Inventory/Stocktakes, and Market POS workflows. Support therefore needs to explain setup clearly and classify setup failures before it needs broad module-specific troubleshooting. The existing Support MVP provides a local synthetic ticket, history, operator queue, private note, audit and help-content baseline; it does not yet integrate with Core identity, business setup APIs, persistent production storage, invitations, object storage, mail delivery or operator identity.

MarketNexa is the software platform; each business configures its own profile, country, tax, currency, units, documents and branding. AAMAZ-specific requirements must not become universal defaults. Platform branding remains MarketNexa; tenant UI may show the selected business's own logo/name within that business context. Smiddy's remains an independent proposed pilot and is not provisioned or onboarded by this plan. Generic articles stay tenant-neutral unless explicitly scoped and authorized.

Recommended first controlled support scope is text-only setup guidance and ticket intake, using a short approved knowledge base, safe correlation IDs, explicit tenant/user context, and internal manual escalation. Keep uploads and ERP diagnostics off. Operators may troubleshoot service health and sanitized error codes without viewing business records. Any future tenant configuration diagnostic requires a separate, exact, time-limited consent grant and fixed read-only broker; ordinary tenant roles and operator roles remain separate.

## Business onboarding support workflow

| Step | Business/user journey | Support response and escalation |
|---|---|---|
| 1. Account setup | Owner creates an account, selects business type/country and confirms the initial business identity through Core's approved flow. | Provide a preflight checklist and explain required fields. Support can inspect only onboarding stage and safe error/correlation metadata if the future policy allows it. Account activation, ownership transfer or identity verification is not a support-agent action. |
| 2. Business profile | Owner completes legal/display name, trading contact, address, timezone and locale. | Troubleshoot field-specific validation codes, normalization and save failures. Ask the Owner to confirm/edit the value in-app; do not request entire records in a ticket. Escalate repeatable server-side failures to Administration API owner with a sanitized reproduction. |
| 3. Logo and branding | Owner uploads a logo and sees preview/branding. | Check supported type/size guidance, browser/network stage and opaque upload reference. If uploads fail systemically, route to Storage/Platform Operations. Do not accept logo files by email or ticket until the separately approved quarantine/scanning path exists. |
| 4. Country, address and tax configuration | Owner configures locale, address rules and tax registration/settings relevant to the business. | Explain product field meanings and validation. Do not give legal/accounting/tax advice or infer registration. Escalate product defects to Administration; questions about legal obligations go to the Owner's qualified adviser. Preserve financial/tax safety approvals. |
| 5. User invitations | Owner invites a user; invitee accepts and joins the correct business. | Guide the Owner/invitee through the approved resend/expiry/recovery flow. Diagnose delivery, expiry or acceptance using an invitation reference and sanitized status codes only. Never ask for invite links, OTPs, passwords or tokens; never add a member or accept an invitation on another person's behalf. Mail-delivery incidents go to Platform Operations. |
| 6. Account access and permissions | User signs in and requests access; Owner/Admin manages membership and permissions under Core policy. | Separate authentication recovery from business authorization. Direct sign-in recovery to the identity provider's verified self-service route. Direct role changes to the authorized tenant Owner/Admin UI. Support can explain a denial code but cannot bypass it, impersonate a user, grant permissions or turn a platform-operator identity into a tenant member. |
| 7. Business document configuration | Owner configures document numbering/templates, required business fields and branding. | Use generic setup articles and validation codes. Ask the Owner to preview and confirm configuration in-app. Do not request generated invoices, customer/supplier documents or confidential template contents in tickets. Escalate rendering/storage failures to the relevant product/operations owner. |
| 8. Complete and validate | Owner completes the checklist and performs a harmless preview/test action. | Confirm the setup workflow's completion criteria, not the legal correctness of values. Resolve the ticket only after the user confirms the issue is fixed or the approved closure policy is followed. |

At every step: derive tenant and requester from verified Core identity, use a ticket reference plus safe correlation ID, state what information is needed and why, and give a workaround/next update. If setup blocks the whole business, escalate by impact; if there is suspected cross-tenant exposure, credential compromise or unsafe tax/financial mutation, stop ordinary troubleshooting and use the restricted incident path.

## Proposed knowledge-base structure

Articles should be versioned, owned, reviewed, dated and tagged by product version, audience and setup step. Publish only generic instructions with synthetic examples; never put business-specific tax/legal advice or customer records in a shared article.

1. **Start here:** Administration setup checklist; roles and responsibilities; what support can/cannot change; safe ticket-submission guide.
2. **Business profile:** required fields; supported address/country formats; timezone/locale; save and validation errors; change history and safe correction procedure.
3. **Branding:** supported logo formats and size guidance; preview/cache issues; upload error codes; what to capture without sending the image.
4. **Country and tax setup:** field definitions and product validation only; where to get professional tax advice; explain that configuration acceptance does not verify legal compliance.
5. **Invitations and access:** send/resend, expiry, wrong account, already-member, invitation not received, sign-in recovery, role-denied explanation, Owner/Admin responsibility.
6. **Permissions:** role/capability overview from the approved Core matrix; access request path; why support cannot bypass Owner decisions; diagnosing a safe denial code.
7. **Business documents:** template setup, numbering/configuration preview, missing-field and rendering errors, safe test document practices; do not upload real output for troubleshooting.
8. **Service status and escalation:** current incident/maintenance notice, outage fallback, severity definitions and the approved support contact route.

Each troubleshooting article uses: symptom → safe checks → expected result → likely error codes → user-controlled fix → escalation bundle → prohibited secrets/data. A global “Never send passwords, reset links, invitation tokens, API keys, full tax identifiers or business documents” notice should appear near ticket submission and upload controls.

## Ticket categories and escalation model

Keep the implemented generic ticket workflow intact. For Administration-first integration, propose this support taxonomy as an additive API/data contract to reconcile against the final Core category enum:

| Ticket type | Proposed topic/subcategory |
|---|---|
| Help/question | Business onboarding; profile/address/locale; logo/branding; country/tax fields; business documents/templates |
| Access/account | Sign-in recovery; invitation delivery/acceptance; membership state; permission denied |
| Bug | Profile save; logo upload/preview; invitation lifecycle; permission evaluation; document configuration/rendering |
| Feature request | Administration setup usability or future account-management capability |
| Security report | Suspected account takeover, incorrect tenant membership, cross-tenant visibility, invitation/token exposure |

Store module/topic separately from type so later Administration subareas and the Owner-prioritized product modules can be filtered without turning each form into a new permission system. Customer impact is user-reported; operators set priority after triage. The support taxonomy does not approve any product permission or membership change.

| Priority | Example | Route |
|---|---|---|
| P1 / critical | Cross-tenant data exposure, account takeover, widespread auth/invitation outage, unsafe configuration mutation or data integrity risk | Immediately to restricted Security/Incident Commander and Platform Operations under approved coverage. Preserve evidence and avoid ticket detail in public channels. |
| P2 / high | Owner cannot complete onboarding or all business users are blocked, with no safe workaround | Administration lead plus the owning API/Auth/Storage service team; assign accountable owner and next-update time. |
| P3 / normal | One user or setup step fails, but a safe workaround exists | Assigned Support agent; escalate product defect with sanitized reproduction/correlation ID. |
| P4 / low | How-to question, cosmetic issue or improvement request | Knowledge-base response or product feedback queue; no delivery commitment. |

Priority is not a contractual response or resolution time. Exact coverage and paging targets remain SO-01/SO-07 Owner decisions. Suspected security incidents are not sent to the ordinary queue, even if reported as a low-impact help question.

## Ticket identity, visibility and attachment boundary

The integrated ticket contract should retain immutable server-derived `business_id` and requester user ID, verified module/topic, priority/status/version, customer-visible history and separately restricted operator audit. IDs in route/body fields never establish authorization. A scoped operator sees only assigned/team ticket data and the minimum business label/reference required for that ticket; no unrestricted tenant directory or cross-tenant search. Requester sees own tickets; tenant-wide Owner/Admin/delegate visibility remains subject to SO-02 rather than implied by a role name. Every read and mutation is reauthorized against current membership, assignment and capability; audit records actor kind, business/ticket, action, reason code, policy version, timestamp and correlation ID.

Support ticket attachments remain disabled in the local MVP. A future implementation must use private tenant-scoped object storage; server-generated opaque keys; size/type allowlists plus file-signature checks; quarantine and malware scanning before download; per-tenant quotas and expiry; no user-controlled object URL/path; authorization recheck on upload, scan, view and download; and audited metadata-only access. The attachment is bound to a particular ticket/message and inherits its visibility. No attachment content is copied to telemetry or issue trackers. Logo uploads in the Administration product require their own Storage lifecycle; a support attachment must not be used as a workaround for a failed logo upload.

## Safe diagnostics and audit requirements

Diagnostics should be split into two classes:

- **Operational metadata, no tenant-record access:** application release, service health, dependency health, coarse error code, timestamp, random correlation ID and aggregate latency/failure counters. Redact before export; suppress tenant/user identifiers from public health and ordinary telemetry.
- **Tenant-scoped setup evidence, disabled by default:** fixed, bounded fields retrieved only by an approved server-side diagnostic broker after separate Owner consent. No direct operator database browsing or arbitrary PostgREST query. Every field set and selector must be allowlisted and reviewed.

| Failure area | Potential minimum diagnostic fields after approval | Always exclude |
|---|---|---|
| Profile update | operation code, allowlisted validation field names, error class/code, app/schema version, request correlation ID, timestamp | Submitted field values, full profile, address, phone, emails, tax numbers, request/response body |
| Logo upload | opaque upload reference, stage (authorize/transfer/scan/commit/preview), reason code, declared/detected MIME, size bucket, release and correlation ID | Image bytes, public/signed URL, object key, filename/path, EXIF, account tokens, unrestricted checksum export |
| Invitation | opaque invitation ID, lifecycle state, expiry/resend timestamps, mail provider result code and delivery attempt count | Invitation URL/token, recipient address, message body, SMTP credentials/provider payload, OTP/password/reset link |
| Membership/permission | opaque membership reference, active flag, approved role enum, module/action permission key, policy version, allow/deny code and timestamp | Session/JWT claims beyond required actor, password/MFA material, unrelated memberships, full permission table or other tenant identities |
| Document configuration | opaque template ID/type, schema/version, validation code, preview/render stage, correlation ID | Template body, generated document bytes, customer/supplier data, account balances, full object paths or signed URLs |

Consent-dependent diagnostics must bind to verified business, ticket, named operator, purpose, immutable field-set hash and expiry. Require current authorized tenant Owner approval after step-up; deny if Owner/membership/operator authority changes, the grant expires/revokes, ticket closes/reassignment invalidates the approved scope, or audit persistence is unavailable. This is a future approved workflow; existing implementation has no such route and remains disabled. Consent is not an ordinary tenant permission, Support ticket visibility does not imply consent, and no diagnostic grant grants write access.

Audit accepted and denied support actions with event ID, verified actor kind/ID, business/ticket reference, action, authorization policy version, timestamp, correlation ID, idempotency/replay result and safe reason code. For any future diagnostic use also record request/decision/grant/revoke/expiry and each attempted read with field-set version, scope hash, outcome and row count. Never place field values, tokens, URLs or raw note/message bodies in generic audit. Mutations and detailed audit must commit atomically; audit failure denies the action. Security audit is append-only and restricted; customer-safe ticket history is a separate projection.

## Account recovery and incident handling

- **User forgot password/cannot complete MFA:** direct them to the identity provider's verified recovery flow. Support does not collect credentials, forward reset links or disable MFA.
- **Invitation expired/wrong email/already accepted:** the verified invitee and authorized business Owner use the approved resend/cancel path. Verify identity via Core Auth; do not accept invitations or change email on their behalf.
- **Owner locked out or suspected account takeover:** classify as a security incident. Use an Owner-approved, independent identity-verification and dual-control recovery process; freeze risky membership changes where an approved control exists. Never promote an operator to tenant Owner or change ownership through a support ticket.
- **Permission denied:** report the safe denial code and route the requested role/action to the tenant Owner/Admin. Operators cannot grant membership or silently override a database/API denial.
- **Logo/document upload outage:** use service health and opaque references; avoid requesting files via email. Escalate broader failure to Storage/Platform Operations and publish a reviewed status notice through an independent channel only if approved.

Every incident gets a severity, accountable commander, affected-service scope, customer-safe update, private evidence record, recovery verification and post-incident review. Public notices omit tenant names, personal information, exploit detail and configuration evidence.

## Operational readiness by pilot stage

### AAMAZ internal pilot minimum

- Administration articles and ticket categories reviewed against actual shipped setup flows and error codes.
- Named primary and fallback support owners, approved support hours and an independent outage/recovery contact route.
- Verified authentication, tenant isolation and Owner/Admin permissions at API and PostgreSQL/RLS layers; synthetic AAMAZ/second-tenant IDOR tests on profile, invite, membership, logo metadata and document config.
- Error reporting tested with synthetic failures and redaction assertions; request/correlation IDs connect logs to ticket without sending tenant values to external telemetry.
- Backup/restore test includes business setup/configuration, membership/permission, Auth dependencies and logo/document objects as applicable; demonstrate approved AAMAZ 24-hour RPO/RTO targets and required backup generations before real operational reliance. Storage objects and identity-provider recovery must be verified separately from database backup claims.
- Account recovery and incident tabletop covers Owner lockout, compromised invite, bad membership grant, failed logo storage and bad document-template release. No unsupported manual admin override.
- Start text-only; keep attachment and consent-dependent diagnostics off. Owner signs the readiness gate before real tenant support data is collected.

### Smiddy's 3D Prints external pilot gate

Smiddy's remains proposed and unprovisioned. Do not create an account, inspect data, contact the business or start onboarding under this plan. Before a separately authorized onboarding, require a signed pilot/support/data scope, named authorized Owner and contacts, approved data retention/deletion, tenant-isolation proof, independent operator identity and revocation, reviewed articles for its applicable setup journey, support hours/escalation contacts, recovery/incident evidence, and an Owner go/no-go. Use synthetic archetypes until then; partner participation does not imply platform/operator access or unlimited support.

## Dependencies on Codex 1 and integration gates

1. Stable reviewed Core checkpoint for Administration schema/API/auth, including business creation/status, profile settings, country/tax config, membership/invitation lifecycle, role/permission resolution, logo/object storage and business document configuration.
2. Current migration inventory/target migration ledger review. Support migration numbering remains unallocated; do not infer a free sequence from the local Support branch.
3. FastAPI dependency/router registration and React navigation/menu permission contract. Support entry must be available to authorized business users without exposing administration APIs or tenant data through the UI.
4. Core Auth identity and recovery contracts: verified JWT, live business membership, Owner/Admin actions, invitation resend/expiry and account recovery; no local synthetic token path in deployable artifacts.
5. PostgreSQL RLS/fixed commands, tenant-safe references, storage access controls, audit conventions, idempotency and API error/correlation contract. Revalidate Support API/category names against Codex 1's selected checkpoint.
6. Product-owned safe failure codes and operator runbooks for Auth, PostgREST, FastAPI, Storage, invitation mail and document rendering.
7. Codex 2 independently tests tenant isolation, onboarding security, support authorization and recovery/incident acceptance after an approved integration diff exists.

Codex 3 must not implement any of these Core changes or copy Codex 1 files. This plan adds no Support routes, schema, migration or UI behavior.

## Outstanding Owner decisions

| Decision | Recommended safe pilot default (proposal only) | Gate |
|---|---|---|
| SO-01 coverage and targets | Published Australia/Perth business hours with named primary/fallback; no 24/7 claim and no unapproved response SLA. | Before onboarding or support promises. |
| SO-02 ticket visibility | Requester sees own tickets; Owner oversight; Admin access only if narrowly scoped and expressly approved; no implicit staff-wide sharing. | Before authorization acceptance. |
| SO-03 diagnostics and attachments | Both off. If later enabled, Owner-only fresh consent for exact read-only fields, short expiry and auditable revoke; attachments only after quarantine/scan controls. | Before any access/upload. |
| SO-04 retention/deletion | No invented duration; minimize fields and approve separate ticket, audit, telemetry, identity and object-retention rules before real data. | Before collecting real support data. |
| SO-05 tooling/hosting | No provider connection or purchase. Use redacted local synthetic tests; choose region/vendor only after data-scope and cost review. | Before external telemetry/storage. |
| SO-06 pilot terms | AAMAZ internal scope first; Smiddy's remains unprovisioned until separate signed scope and go/no-go. | Before external onboarding. |
| SO-07 incident authority/recovery | Named commander/fallback, dual-control Owner recovery, no operator Owner promotion, verify recovery rather than claim it. | Before operational pilot. |
| SO-08 notifications/closure | In-app authoritative history; no outbound notification or automatic idle closure until approved delivery and closure policy. | Before real customer notices/automation. |
| SO-09 commercial SLAs | Best-effort scoped pilot, no contractual SLA, credits or feature delivery promise. | Commercial expansion. |
| SO-10 account/Owner recovery | Provider-verified self-service for members; Owner/Admin controls ordinary membership; Owner lockout requires independently verified, dual-control recovery with a separate audit trail. | Before any production recovery procedure. |

SO-01–SO-10 are unresolved policy decisions. The defaults above are recommendations only and do not override canonical D-series decisions or authorize integration, account creation, service purchase or deployment.
