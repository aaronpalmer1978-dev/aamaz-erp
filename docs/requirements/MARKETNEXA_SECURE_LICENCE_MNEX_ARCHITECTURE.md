# MarketNexa Secure Licence (.MNEX) Architecture

**Status:** Owner-approved architecture design only. No implementation, key material, licence issuance, billing, activation, migration, hosted access, or pilot onboarding is authorized by this document.

**Decision evidence:** Issue #34 comments [#6995447114](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-6995447114), [#6995468695](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-6995468695), and [#6995558300](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-6995558300). The Owner-approved Requirements & Decisions Library remains authoritative for earlier policy. This design records no activation or implementation status change.

## 1. Purpose and scope

Specify a tenant-bound, encrypted and digitally signed `.MNEX` entitlement snapshot and its relationship to the future MarketNexa licensing service. The design covers standard paid subscriptions, selected-module trials, individually authorized full-access evaluations/pilots, custom module grants, individually approved Founding Partner lifetime grants, and emergency offline extensions. These grant types share secure issuance and verification infrastructure but do not share one commercial lifecycle.

The platform licensing service is the authority for current subscription/grant state. A `.MNEX` file is a signed, encrypted, versioned snapshot for installation/configuration and bounded offline verification; possession of the file alone never activates access or overrides current server state. Every protected action requires both an effective business entitlement and the authenticated user's permission, plus the normal tenant and action-specific authorization checks.

No licence can grant another tenant's data, elevate a staff role, bypass RLS, permit an unapproved stock/financial posting, or authorize a third-party service charge. Module 8 remains unassigned.

## 2. Requirement classification

| Class | Licensing rule |
|---|---|
| **CORE INVARIANT** | Tenant isolation, authenticated identity, least privilege, backend and database authorization, auditability, replay/idempotency controls, and historical data protection cannot be disabled by a licence. A module action requires both the tenant entitlement and user permission. A tenant user cannot grant entitlements to its own business. |
| **TENANT-CONFIGURABLE POLICY** | Per-tenant plan, selected modules, included-user allowance, billing period and effective dates are explicit, versioned licensing data issued through MarketNexa-controlled purchase/grant workflows; tenants cannot write their own authoritative entitlements. Tenant choices cannot weaken Core controls. |
| **PLATFORM-ISSUED GRANT** | The MarketNexa Platform Owner is authorized to grant special licences to any individually authorized business. Tenant Owner/Admin cannot grant or approve its own business entitlement. Any delegated issuer/support role and whether a second approver is required remain to be defined; deny delegated issuance until configured. Every grant targets one immutable tenant UUID and records issuer, approver, purpose, grant type, dates, module IDs, future-module policy, terms reference, and audit history. |
| **AAMAZ TENANT DEFAULT** | AAMAZ remains an Internal licence classification. No `.MNEX` is issued or activated by this design. |
| **FOUNDING PARTNER EXAMPLE** | Smiddy's 3D Prints is a proposed, individually considered Founding Partner, not a hard-coded exception or the only business eligible for special access. Any grant requires separate onboarding/issuance approval and written terms. No partner access or data use is authorized. |
| **FUTURE OPTIONAL CAPABILITY** | Licence billing/activation, signed files, trials, full-access evaluation licences, custom grants, Founding Partner grants, emergency offline response codes, self-hosted key operations, and automated billing are future capabilities. |

## 3. Grant and entitlement model

Represent a grant independently from a user's role and from the payment instrument. Use immutable platform, tenant, grant, licence, module-catalogue-version, installation and audit UUIDs; displayed codes are references, not relational keys.

### 3.1 Grant classes

1. **Paid subscription:** one business subscription with effective-dated plan, price, paid-through date, status, module entitlements, user-seat limits and renewal/cancellation events. The commercial lifecycle already approved in D-13 remains unchanged: three enabled users in the base, configurable modules/bundles and prices, monthly/annual terms, a 14-day standard trial, seven-day payment recovery, 30-day read-only grace and 90-day additional inactive retention, with the already approved cancellation/renewal protections. Billing implementation and provider are not part of this design.
2. **Selected-module trial/evaluation:** time-limited, tenant-bound grant listing exact module IDs and effective dates. Standard commercial trial duration remains the approved 14 days. Trial modules are not permanent and do not automatically become paid or Founding Partner entitlements.
3. **Full-access trial/pilot:** time-limited, individually approved grant that enumerates all included current module IDs from a versioned catalogue at issuance, including individually stated exceptions. It is not permanent. Future-module inclusion must be explicitly selected for that grant; missing selection blocks issuance. The grant must expire and must not auto-convert. Duration and delegated approver workflow for a special full-access evaluation remain Owner decisions.
4. **Custom module grant:** individually approved, time-bounded or explicitly lifetime grant that lists exact module IDs, dates, purpose, agreement reference, review point, and future-module policy. “Full access” is a set of explicit module entitlements, not an authorization bypass.
5. **Founding Partner lifetime benefit:** an individually approved, non-transferable tenant grant tied to executed written terms. The Owner-approved direction is lifetime access to MarketNexa-provided current and future eligible modules, premium features, user licences, managed hosting and services normally charged by MarketNexa; separately billed independent third-party charges are excluded. Workforce Management and Payroll & Wages remain separate entitlements and must have distinct module rows in the explicit grant manifest when covered by the written terms. The grant records its catalogue snapshot and future first-party module rule. No equity, ownership, unlimited bespoke development, automatic access, or partner data import is implied.

Workforce Management and Payroll & Wages are separate module catalogue entries and separate entitlement rows. They must never be collapsed into one entitlement or implicitly unlocked by a generic “all modules” flag; if covered by an individually approved grant, include each explicitly in its module manifest and apply the written terms. The approved Founding Partner direction covers MarketNexa-provided future eligible modules; the exact entitlement manifest is recorded when a specific agreement and grant are approved.

### 3.2 Future module semantics

Every grant stores a required, explicit future-module rule, for example `exclude`, `include_eligible_first_party`, or a versioned allow-list. No missing/null value may be interpreted as inclusion. At issuance, resolve “all current modules” against a pinned server-controlled catalogue version and persist the resulting module list. If a grant explicitly includes eligible future first-party modules, the server may derive later module eligibility only from the approved catalogue and grant rule, while preserving exclusions (including separately priced workforce/payroll modules unless explicitly included). Third-party products/services and their fees are never inferred as included.

Adding a module to the catalogue does not silently change historical paid plans, active trials, or custom grants. A future-inclusion grant is an explicit policy; eligibility and effective dates are versioned and auditable.

### 3.3 Server authorization predicate

For a request `(tenant, user, action, module, resource)`:

`allow = authenticated(user) AND active_membership(user, tenant) AND permission(user, action, resource) AND active_entitlement(tenant, module, action, time) AND tenant_scope(resource) AND other_action_controls(...)`

Evaluate on each backend operation, including background jobs, exports, reports and administrative APIs. Where direct PostgREST/RLS is allowed, database policies must enforce a compatible authoritative predicate and must fail closed if entitlement context/function configuration is unavailable. UI visibility, cached feature flags, a copied `.MNEX` file, or a request-supplied plan name is not authorization. Keep error handling non-disclosing and auditable.

For expiry/cancellation, preserve approved D-13 read-only/export access and retention behavior. Subscription status must not be used as the tenant-isolation mechanism or erase historical data.

## 4. `.MNEX` encrypted file format — proposed v1

This is a format specification only. Do not generate production keys or encrypt/decrypt a live licence during this task.

### 4.1 Encoding and cryptographic suite

- Encode the envelope and payload using deterministic/canonical CBOR (RFC 8949). Reject duplicate map keys, non-canonical encodings, unknown critical fields, unsupported versions and oversized inputs.
- Pin one versioned suite identifier, with no algorithm negotiation or fallback: RFC 9180 HPKE using DHKEM(X25519, HKDF-SHA256), HKDF-SHA256 key schedule, and AES-256-GCM AEAD for recipient encryption; independent Ed25519 signature over the canonical signed envelope. HPKE recipient keys and Ed25519 signing keys are different keypairs with different key IDs and purposes; never reuse an X25519 private key for signing. Use well-reviewed standards-conforming libraries; no bespoke primitives or proprietary crypto.
- The protected header is canonical CBOR and is passed as HPKE associated data. It includes format version, issuer, suite ID, signing-key ID, recipient installation-key ID, issue timestamp and payload type. Keep tenant identifiers, plan/grant details, module list, dates, agreement metadata and minimal business information inside the encrypted payload to reduce metadata exposure.
- The `.MNEX` issuer signs only with a key whose trust-bundle purpose is `mnex_licence_envelope_v1`. Define the exact signing input as the ASCII label `MarketNexa\0mnex/licence-envelope\0v1\0`, followed by an unsigned 64-bit big-endian byte length and the exact canonical CBOR bytes of `{protected, enc, ciphertext}`. The signature field is excluded. Verify that the key is active and allow-listed for this purpose, then verify Ed25519 over the exact received bytes before decrypting; HPKE-open using the exact protected header as AAD; then validate payload schema, tenant/install binding, validity, grant and module policy. No “repair”, fallback decoder or partial entitlement on errors.
- Reject invalid signatures, authentication tags, wrong recipient key, wrong tenant/installation, stale/replayed issuance where relevant, unknown/revoked signing key, unsupported version, expired/revoked grant, rollback detected by trusted state, malformed payload and extra module IDs not supported by the pinned grant/catalogue.

### 4.2 Logical envelope

```text
MNEX file = deterministic-CBOR {
  protected: {
    format: "MNEX", version: 1, issuer_id, suite_id,
    signing_key_id, recipient_installation_key_id, issued_at
  },
  enc: HPKE encapsulated key,
  ciphertext: AES-256-GCM ciphertext || authentication tag,
  signature: Ed25519Sign(
    issuer_key[purpose=mnex_licence_envelope_v1],
    ASCII("MarketNexa\0mnex/licence-envelope\0v1\0") || uint64_be(len(message)) || message
  )
}

message = exact canonical-CBOR bytes of {protected, enc, ciphertext}

decrypted payload = deterministic-CBOR {
  tenant_id, licence_id, grant_id, grant_type,
  catalogue_version, module_entitlements[], user_limit,
  issued_at, not_before, expires_at, paid_through?,
  future_module_policy, exclusions[], terms_reference?,
  offline_policy_version, snapshot_sequence, snapshot_hash
}
```

Fields marked `?` are optional only when the grant type permits them. Exact field tags, integer/time representation, canonicalization rules, max lengths and schema evolution are implementation prerequisites; unknown critical values fail closed. This conceptual field list is not a database schema or activation contract.

### 4.3 Key custody and lifecycle

- Keep platform issuer Ed25519 signing private keys in an approved managed KMS/HSM or equivalent isolated signing service; never in frontend code, repository, CI logs, tenant database, support workstation, or customer installation. A future self-hosted issuer/key model needs separate Owner approval and security assessment.
- Publish a pinned, authenticated trust bundle of signing public keys with key IDs, exactly one protocol purpose per key, validity windows, status and overlap/rotation policy. Licence-envelope issuer keys and emergency-response issuer keys are distinct keypairs; a key-purpose mismatch is rejected before signature verification. Purpose-specific typed framing is also required, so key separation is not the only domain-separation control. Key compromise triggers issuer-side revocation, key replacement, reissue and incident audit; never silently trust an unknown key.
- Generate two distinct installation keypairs per installation: an X25519 HPKE recipient keypair and an Ed25519 emergency-challenge signing keypair. The registration service binds the challenge signing public key and its key ID to the immutable installation/tenant/licence identity and the recipient public-key fingerprint, and verifies proof of possession. The challenge-signing private key is accepted only for `installation_emergency_challenge_v1`; it cannot decrypt licences. Keep both private keys in OS-protected storage; use TPM-backed hardware protection where available. Windows DPAPI/OS stores help protect at-rest material but do not defeat a local administrator, malware, a cloned disk, or a restorable VM snapshot. Never promise absolute device secrecy. Do not allow keypair interchange or key-purpose fallback.
- Rotate each key purpose independently with explicit key IDs, a bounded overlap, and active/revoked status checks. Revoke a device challenge-signing key with the registered installation; recovery/re-enrolment binds a new challenge-signing key to the installation's current recipient-key fingerprint and invalidates the former key. Provide documented recovery/re-enrolment and replacement-key reissue flow. Do not copy private installation keys between devices; a transfer or recovery is an audited re-enrolment that revokes the former keys, subject to an approved recovery policy.
- No key generation, storage, issuance or activation is performed for this design task.

## 5. Licensing service and database trust boundaries

Conceptual future records (not migrations):

| Concept | Authority and minimum properties |
|---|---|
| Platform module catalogue + versions | Platform-owned, immutable version history; stable module ID, first-party/third-party classification, dependencies, eligibility, effective dates and separate WFM/Payroll entries. |
| Plan/pricing versions and subscription | Server-side commercial source of truth; immutable historical price/plan snapshots, tenant UUID, billing period, lifecycle events and idempotent provider-event references. |
| Entitlement grants + module entries | Platform-issued, tenant-bound grants with grant type, issuer/approver, exact module rows, dates, future-module rule, terms/purpose, revocation and append-only audit events. Tenant Owner/Admin cannot create or self-approve. |
| Installation registry | Tenant-bound installation UUID; separate X25519 HPKE recipient and Ed25519 challenge-signing public keys/key IDs with fixed purposes; recipient-key fingerprint binding; active/revoked state; proof-of-possession and creation/re-enrolment/revocation audit. Private keys are never stored here. |
| `.MNEX` issuance ledger | Licence/grant/install IDs, catalogue and format versions, snapshot sequence/hash, issue/expiry/revocation state, `mnex_licence_envelope_v1` signing key ID and audit; do not store private keys or unnecessary personal data. |
| Offline challenge/extension ledger | Challenge nonce/hash, tenant/licence/install binding, challenge key ID, requested function set, emergency case/reason, authorized issuer, response ID, issue/expiry, `mnex_emergency_response_v1` signer key ID, consumption/reconnect/revocation status and audit. Store only needed challenge metadata, not signing secrets. |
| Audit/outbox/webhook inbox | Append-only actor/action/tenant/source/time/result evidence; authenticated, signature-verified, replay-resistant, idempotent external events. Secrets and raw credentials are excluded/redacted. |

The MarketNexa Platform Owner may issue a special grant to an individually authorized tenant. Any delegated licensing/support issuer, approval separation, and specific use of platform service automation require a defined least-privilege policy before implementation. Only a restricted licensing authority/service may sign snapshots, approve exceptional extensions, revoke licences, or update entitlement state. Webhook processing, once a provider is selected, must verify provider signatures and event IDs and be idempotent. Tenant APIs cannot directly write authoritative entitlements. Database RLS/PostgREST and FastAPI must agree; a stale API flag cannot bypass RLS and RLS cannot grant access that the API denies. Direct DB roles, service keys and platform-owner operations require a separate reviewed privilege model.

Server revocation is authoritative online. A disconnected installation cannot learn about a newly issued revocation until it reconnects; the offline cache therefore has a bounded validity window, minimal allowed operations, and explicit risk disclosure.

## 6. Workflows

### 6.1 Issue, renew, expire, cancel and revoke

1. An authorized platform operator selects an existing immutable tenant and grant type; tenant identity is verified independently. A tenant's own Owner/Admin cannot self-award.
2. Select a versioned module set and required future-module rule; record grant purpose, terms/reference, effective dates, user limits if applicable, issuer, approver and audit. Missing required policy or unresolved authorization yields deny/no issuance.
3. For paid subscription, server subscription state changes only after a future approved billing workflow confirms the applicable event; this design does not select a payment provider or enable billing.
4. Generate the tenant/install-bound encrypted snapshot and sign it with the active signing key; register its hash, sequence and key IDs. Deliver only through an authenticated channel.
5. Online, every API/database action consults current authoritative entitlements and user permissions. Renewal creates a new versioned snapshot; it never mutates an older file.
6. Cancellation follows paid-through access and approved grace/retention. Expiry, revocation or plan changes remove disallowed live operations promptly online while preserving historical data and approved read-only/export paths. Append lifecycle events; do not delete prior snapshots or history.

### 6.2 Offline verification and standard 14-day limit

At the last successful online verification, cache only a signed entitlement snapshot and the minimum role/permission information needed by explicitly approved offline functions. This design creates no offline business operations: only functions separately authorized by an approved offline design may be available, and if none exist then no business function is enabled offline. Standard offline verification expires no later than 14 days from that successful check, as already approved. Freshness periods for cached business data are independently configured and can be shorter. Offline controls cannot refresh paid state or expand modules. On reconnection, revalidate revocation, subscription, membership, permissions, audit/outbox and data reconciliation before resuming online operations.

### 6.3 Emergency extension challenge/response

1. The device generates a cryptographically random one-time challenge containing a 256-bit nonce, tenant/licence/install IDs, recipient public-key fingerprint, current snapshot hash/sequence, last successful verification time and requested already-authorized offline function IDs. The installation signs the canonical challenge using its separately registered Ed25519 challenge-signing private key (never the X25519 HPKE recipient private key). The typed input is `MarketNexa\0mnex/emergency-challenge\0v1\0 || uint64_be(len(canonical_challenge)) || canonical_challenge`. The server checks the active key's `installation_emergency_challenge_v1` purpose and registration binding to this tenant, licence, installation and recipient-key fingerprint before accepting it.
2. An authenticated Support/licensing operator validates tenant identity, subscription/grant state, device registration, reason/case, requested functions and prior emergency history. The server does not accept an untrusted client assertion as evidence of entitlement.
3. A separately authorized licensing service produces a digitally signed response bound to the exact challenge hash, tenant, licence, installation signing-key ID and recipient-key fingerprint, nonce, snapshot hash, one-time response ID, allow-listed subset of functions that were already authorized offline, issue time, validity window, and signer key ID. It signs only with a distinct key whose trust-bundle purpose is `mnex_emergency_response_v1`, over `MarketNexa\0mnex/emergency-response\0v1\0 || uint64_be(len(canonical_response)) || canonical_response`. It cannot add modules, user permissions, tenants, transfer rights or a new paid entitlement.
4. The device verifies the pinned signature only when the signer key is active and allow-listed for `mnex_emergency_response_v1`, checks every binding, records the response ID as consumed in protected local state, and applies the code only to the matching outstanding challenge and pre-existing allowed functions. Licence-envelope keys and emergency-response keys are not interchangeable: cross-purpose verification must fail even if a signature is supplied in the other message type. Reuse, wrong-device copy, wrong-tenant use, modified function list, malformed signature or expired code fails closed.
5. At reconnection, the server records redemption/usage evidence, checks revocation and duplicate issuance, and reconciles operations. Support can revoke future use online and see an issuance audit; an offline device cannot receive revocation until reconnect.

The response duration, issuance frequency and cumulative extension caps remain unresolved under CDR-20261117-001. Do not fill those fields with a guessed duration, count or renewal policy. Pending resolution and implementation approval, emergency codes remain unavailable. They do not replace or silently reset the standard 14-day offline verification clock.

### 6.4 Founding Partner and other special grants

The same platform grant engine can issue special entitlements to any individually authorized business. Smiddy's is not special-cased in code or the database. A Founding Partner grant is issued only after separate individual approval, executed terms, tenant-isolation/onboarding gate, and future pilot readiness. Grant is non-transferable and tenant-bound; lifetime scope covers MarketNexa-provided eligible capabilities under explicit catalogue/future-module policy; vendor fees remain excluded. Full-access trials/pilots can be offered to other authorized businesses only as explicitly time-limited grants and never auto-convert. A trial must not become permanent through missing expiry or renewal defaults.

## 7. Threat model and proposed attack tests

| Threat | Required controls | Proposed test (synthetic only) | Residual limitation |
|---|---|---|---|
| Forged/modified `.MNEX` or cross-protocol signature | Verify Ed25519 before decrypt; AEAD tag; strict schema/suite; licence-purpose key allow-list and typed signature framing; fail closed | Flip every header/payload/ciphertext/tag/signature field; unknown key/suite/version; attempt emergency key for `.MNEX` and `.MNEX` key for emergency response; verify both purpose rejection and signature failure | Compromised signing authority can issue valid grants; needs incident response. |
| File copied to another tenant/device | Encrypted to registered installation key; tenant/install UUID and key binding in payload; server checks tenant | Copy between two synthetic tenants/devices; swap tenant/licence IDs | Device administrator may clone installation key/state if OS/hardware permits. |
| Unsubscribed module via UI/API/job/export/RLS | Server-authoritative module entitlement AND user permission at every path; matching database checks | Remove module from plan and test UI, REST/API, background job, export and direct RLS/PostgREST | Offline access cannot observe a newly changed entitlement until reconnect/expiry. |
| Tenant self-award / privilege escalation | Restricted platform issuer; tenant cannot write grants; role permission remains independent | Tenant Owner/Admin attempts create/approve grant; Staff attempts module action | Platform operator compromise requires strong access controls and audit. |
| Trial becomes permanent / future module implicitly unlocked | Required expiry, explicit future-module policy, catalogue version; no auto-conversion | Expire selected/full trial; add a catalogue module; confirm deny unless explicit policy | Product policy for special trial durations/catalogue eligibility remains open. |
| Cancellation/revocation rollback | Server version/sequence/revocation checks, append-only events, short revalidation; protected state | Restore old file/cache; replay stale signed snapshot online; verify denied | A fully offline client may not know about revocation during its approved offline window. |
| Emergency challenge/code replay/copy/forgery | 256-bit one-time nonce; separately registered Ed25519 installation challenge-signing key (distinct from X25519 recipient key); emergency-purpose-only issuer key; typed purpose framing; tenant/install/snapshot binding; consumed ledger | Replay response, copy to a second device, alter tenant/function list, expire, duplicate issuance, sign challenge with recipient key, sign/verify with a licence-purpose key, or cross-verify a licence envelope as an emergency response and vice versa | Local state rollback/cloning can defeat software-only one-time state; TPM/hardware-backed counter can reduce but not eliminate risks. |
| Clock rollback | Server time anchor, monotonic elapsed time where supported, protected persisted high-water mark, reject impossible rollback and require reconnect | Move wall clock backward/forward; restore old snapshot/VM checkpoint | No universal trusted clock/monotonic counter is guaranteed on ordinary customer PCs. |
| Key theft/rotation failure | KMS/HSM signing key, limited access, key IDs, overlap/revocation, audit, incident/reissue procedure | Unknown/revoked signer, rotated trust bundle, compromised-key drill | Recovery depends on future provider, HSM and operational approvals. |
| Cross-tenant metadata leakage | Encrypt tenant/grant details; minimize public header and logs; RLS | Inspect file metadata/logs and query adjacent tenant grant IDs | Issuer/recipient key identifiers and file size may remain visible. |

Tests are acceptance requirements, not test results. No test or cryptographic code was executed/created for this design-only task. In particular, cross-purpose verification must assert both an explicit key-purpose rejection and a failed signature check for licence-envelope versus emergency-response messages in both directions.

## 8. Open Owner decisions and dependencies

These are unresolved implementation/commercial questions only; approved policy above is not reopened.

| Decision/dependency | Status | Can design continue? | Required before |
|---|---|---|---|
| CDR-20261117-001: emergency extension duration, issuance frequency and cumulative caps | Awaiting Owner; do not invent values | Yes | Any emergency-code implementation or issuance |
| Platform special-grant authority: delegated issuer/support roles, whether a second approver is needed, and limits on delegation | Platform Owner authority to grant special licences to any individually authorized business is approved; delegation and separation of duties remain open | Yes; deny delegated issuance until policy exists | Any delegated grant/recovery workflow; Platform Owner-only design can proceed |
| Selected modules and exact duration for special time-limited full-access trials/pilots | Open; standard 14-day commercial trial remains approved | Yes | Trial product configuration and pilot issuance |
| Future module inclusion for each grant; explicit WFM and Payroll module rows in future Founding Partner grants | The grant must state include/exclude explicitly. Approved Founding Partner direction covers MarketNexa-provided future eligible modules; individual written terms/issuance remain incomplete | Yes | Grant templates/catalogue configuration and any Founding Partner issue |
| Secure installation key storage/recovery/transfer across Windows local and future self-hosted deployments | Technical design required by environment; self-host key authority is future scope | Yes | Installation registration and recoverable file format implementation |
| Payment provider/webhook/retry details, trial module set, exact bundle catalog/prices, notice schedules and legal hold/deletion operations | Existing D-13 open items | Yes | Commercial billing/activation and production lifecycle |
| Founding Partner written terms: bespoke work, participation/non-participation remedy, support scope and public acknowledgement wording; commission/equity remain undecided | Existing planning open items; no actual grant approved | Yes | Smiddy's invitation, issuance, public promotion or partner access |
| C6 independent architecture/security review | Required, pending exact-head review after preserving PR #84 queue priority | Yes | Security design acceptance before implementation planning advances to activation |
| Existing PR #84 security implementation and exact-head QA | Separate active work; do not change or treat design as its QA | Yes | Any integration/activation depending on its security corrections |

## 9. Implementation dependencies and acceptance gates

Future implementation should proceed only under a separate Owner-authorized task and after the relevant decisions are resolved:

1. Establish a versioned module catalogue and server-side grant/entitlement authority without coupling it to tenant roles.
2. Approve grant authority/separation of duties and plan/trial definitions; implement append-only grant/audit lifecycle and tenant checks.
3. Implement online entitlement checks across FastAPI, asynchronous work, exports and RLS/PostgREST. Prove disabled module denies through each path, while permission is tested independently.
4. Implement crypto with vetted libraries and fixed RFC 9180/Ed25519 suite; keep X25519 recipient keys, installation challenge-signing keys, licence-envelope signing keys and emergency-response signing keys distinct. Enforce exact typed/domain-separated signing inputs and trust-bundle key-purpose allow-lists; test cross-purpose rejection in both directions, canonical encoding, recipient binding, rotation/revocation and no secrets in clients/logs. Run external security review before issuing real licences.
5. Implement standard online renewal/cancellation/expiry only after billing and legal-retention decisions; preserve approved grace and data export.
6. Add bounded offline snapshot verification with the existing 14-day limit; test stale entitlement, role changes, revocation delay, clock manipulation, backup rollback and duplicate operations.
7. Add emergency code workflow only after CDR-20261117-001 resolves; no emergency response may expand grant modules or functions.
8. Add special grants/Founding Partner only after individual written terms, per-grant future-module settings, tenant-isolation acceptance and the separately approved onboarding/access gate.
9. Codex 6 performs independent exact-head architecture/security and regression review. Local synthetic evidence cannot be described as hosted PostgREST/RLS or production acceptance.

## 10. Current implementation status

**Verified in reviewed source:** no commercial entitlement, subscription billing, `.MNEX` format, crypto/key service, emergency extension or licence activation implementation was found in the reviewed licensing/architecture records. This document is a proposed security architecture based on Owner-approved design direction, not proof of code behavior.

**Not performed:** no application code, cryptographic implementation, key creation, database/migration, payment setup, licence issuance/activation, partner onboarding, hosted access, test execution, merge or deployment.

**Related records:** [DECISIONS_REQUIRED.md](DECISIONS_REQUIRED.md), [DATABASE_ARCHITECTURE.md](../DATABASE_ARCHITECTURE.md), and [MARKETNEXA_FOUNDING_PARTNER_PLAN.md](MARKETNEXA_FOUNDING_PARTNER_PLAN.md).
