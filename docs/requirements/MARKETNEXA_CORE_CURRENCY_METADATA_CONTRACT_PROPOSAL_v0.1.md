> **Historical proposal notice (4 December 2026):** Superseded by [v0.2](MARKETNEXA_CORE_CURRENCY_METADATA_CONTRACT_PROPOSAL_v0.2.md) at PR #108. Owner approval #7409156030 now approves AUD → scale 2 only for initial Australian pilots. The current versioned data artifact is manifest v1.0.0; it is not runtime-enabled. Retained unchanged below as the provenance of the original proposal.

# MarketNexa Core Currency Metadata Contract Proposal v0.1

**Status:** Proposal only. This document identifies an authoritative upstream source and proposes registry versioning, validation and review controls. It does not establish a commercially supported-currency list, enable currencies, change tenant settings, or authorize runtime, schema, migration, API, accounting, tax, POS or deployment work.

**Owner:** Codex 1 — Core Platform and Integration  
**Prepared:** 4 December 2026 (Australia/Perth)  
**Related contract:** Services Catalog proposal v0.8, PR #49 at 9bf32abd983e373bb3a9410d66cd4103dede9ff1  
**Purpose:** Resolve the currency-metadata provenance dependency recorded in C1 review #7408837467 and Issue #34.

## 1. Finding: no MarketNexa registry exists in the reviewed source

The reviewed application source has no authoritative currency-code-to-scale registry or supported-currency manifest. The foundation migration at **supabase/migrations/202611060001_initial_foundation.sql:23–24** defines **businesses.currency_code** as text with an **AUD** default and a three-uppercase-letter shape check. That check validates syntax only; it does not determine whether a currency is supported or its minor-unit scale.

Accordingly:

- The current published Core source has **no declared MarketNexa platform-supported monetary currencies** in a registry.
- Existing business rows may contain AUD or another syntactically valid alpha-3 value. That is stored tenant data, not evidence that the currency is validated for transactional use.
- The Services v0.8 reference to a “versioned Core currency metadata registry” describes a prerequisite, not an existing implementation.
- Do not infer a platform allowlist from the AAMAZ AUD default, synthetic test examples, alpha-3 validation or an upstream ISO list.

## 2. Authoritative metadata source

### 2.1 Recommended upstream standard

Use **ISO 4217 currency and funds code data published by SIX**, the ISO 4217 Maintenance Agency, as the authoritative source for currency designations and the source minor-unit field.

- SIX Financial Data Standards page: https://www.six-group.com/en/products-services/financial-information/market-reference-data/data-standards.html
- SIX “List One: Current Currency & Funds” XML: https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/lists/list-one.xml
- ISO 4217 overview and reference to SIX maintenance: https://www.iso.org/iso-4217-currency-codes.html

SIX identifies itself as the ISO 4217 Maintenance Agency and publishes current and historical lists and amendments. ISO's overview describes ISO 4217's minor-unit relationship. List One includes current currency **and funds** entries; it is not, by itself, the MarketNexa commercial support list. Only current entries classified as currencies may be candidates for the monetary-currency manifest. Exclude funds, historic entries, non-currency codes and entries without a numeric minor unit. Do not derive a usable scale for an N.A./missing source value.

### 2.2 Source observation captured for this proposal

The official List One URL returned the following source bytes on 4 December 2026 (Perth):

- HTTP Last-Modified: 2026-12-04T10:26:43Z
- ETag: "b983-661cc4ffcde48"
- SHA-256 of retrieved XML bytes: 33139b438657d1cee116ba737807ea71d19d6de4b90f799a09c56f0cc6a1b0ff
- The AUD List One row reports numeric code 036 and minor unit 2.

This is provenance evidence for the source observation, **not** a committed registry release or approval of AUD as MarketNexa's only or globally supported currency. The URL is mutable; consumers must pin an immutable MarketNexa snapshot rather than read it at runtime.

## 3. Separate upstream data from MarketNexa support

The design must keep three concepts distinct:

1. **Upstream reference data:** ISO 4217 current currency/fund entries and the source minor-unit value.
2. **MarketNexa supported-currency manifest:** a reviewed subset of current currency entries that the application is prepared to use for monetary transactions.
3. **Tenant setting:** businesses.currency_code, which remains the canonical tenant currency source as already approved.

An upstream code being valid does not automatically make it commercially or operationally supported by MarketNexa. A tenant must not be assigned or changed to a code outside the active MarketNexa manifest. Existing tenant values must not be silently rewritten if they are outside a future manifest; such values must be surfaced for controlled review and new money-changing operations must fail closed until resolved.

## 4. Owner decision required: initial supported-currency manifest

No approved commercial support list was found. C1 must not select one on the Owner's behalf. The supported-code-to-scale manifest therefore remains **empty/unapproved** until the Owner selects a scope.

| Option | Proposed initial manifest | Consequence |
|---|---|---|
| A — Australia-first (recommended for the first pilots, **not approved**) | AUD → 2 only. The source observation above confirms the metadata value; the Owner must still approve MarketNexa support. | Narrow first release for the currently identified Australian pilot businesses. Any tenant wanting another currency must wait for a reviewed manifest update. |
| B — Owner-selected launch shortlist | Owner specifies the ISO alphabetic codes; Core verifies each code and source scale, then publishes the exact manifest. | Supports intended initial customers without enabling all global codes. Requires the Owner to provide or approve the list. |
| C — Broad standard-derived support | Include every current List One entry classified as a currency with a numeric scale from 0–6, excluding funds, historic, non-currency, missing-scale and out-of-range entries. Publish the full generated code-to-scale table for approval before enablement. | Broadest initial support, but materially expands currency-format, localization, testing, accounting and support obligations. ISO metadata alone does not certify tax, legal, payment-provider, cash-rounding or accounting support. |

**No option is active.** Option A is a recommendation only, based on a conservative pilot scope; it is not an AAMAZ-wide or MarketNexa-wide setting. Owner choice is needed before Core can publish a non-empty supported manifest or C1 can finalize the Services contract. This is a business/commercial support decision, distinct from the technical selection of ISO 4217/SIX as the metadata source.

### 4.1 Manifest state today

| Currency code | Source scale | MarketNexa status |
|---|---:|---|
| *(no codes approved)* | — | No platform support manifest currently exists. |

Candidate example only: AUD → 2, verified in the source observation above. This row is not part of an enabled manifest and must not be consumed as production configuration.

## 5. Proposed release and versioning model

After Owner selection and separate implementation authorization, Core should publish a versioned manifest generated from an immutable upstream snapshot. Do not implement this proposal yet.

Each release should include:

- A stable manifest schema version and monotonically increasing MarketNexa release identifier.
- Upstream source name, exact URL, list name, retrieval timestamp, source effective/amendment date when available, HTTP ETag/Last-Modified when available, and SHA-256 of the exact raw source bytes.
- A retained copy or durable immutable artifact reference for the exact upstream snapshot, subject to source-use terms.
- A deterministic generator version and reproducible transformation rules.
- The complete MarketNexa-supported currency entries: alphabetic code, numeric code, source classification, integer scale, supported status and effective date.
- A release checksum over the normalized manifest.

Illustrative future artifact paths (proposal only):

- docs/reference/currencies/source/iso4217-list-one-<snapshot-id>.xml
- shared/currency/registry/marketnexa-currencies-v<release>.json

A consumer must pin the exact MarketNexa manifest release and checksum in its contract/build. No component may fetch “latest” upstream data at runtime. The active manifest release must be explicit and consistent across FastAPI, database/RPC validation and frontend display metadata.

Registry updates should be proposed as a reviewed change containing the new upstream snapshot identity, old/new normalized manifest diff, code/scale additions or removals, deterministic generation evidence and regression results. Activation is explicit and effective-dated; updates must not silently change tenant currency settings or mutate historical records. Retain previous releases so a build and historical support decision can be reproduced.

The existing Services direction remains intact: tenant currency comes from businesses.currency_code; price revisions snapshot currency code and scale; historical currency values are immutable. The Owner-approved rule continues to suppress old-currency price revisions from current POS eligibility after a tenant currency change until a new-currency price is explicitly entered; do not relabel or FX-convert history.

## 6. Validation and fail-closed behavior

The future manifest contract should require:

- Exact uppercase alpha-3 currency code lookup; no alpha-3 syntax-only fallback.
- A current currency entry and an explicitly enabled MarketNexa support entry.
- An integer minor-unit scale in the approved contract range **0–6 inclusive**. The bound is a MarketNexa storage/API constraint for the proposed numeric(18,6) representation, not an assertion that ISO supports every scale or every code in the range is commercially supported.
- Exact decimal-string arithmetic and fractional precision no greater than the pinned scale. No binary floating-point money inputs, exponent notation, NaN/infinity or silent rounding.
- Unsupported or missing code, absent entry, malformed/unknown manifest version, checksum mismatch, missing/non-integer scale, out-of-range scale or amount with excess fractional precision to fail closed for new price and other money-changing operations. Do not default to AUD, infer scale from currency code, use a live network fallback, substitute another code or FX-convert.
- Historical reads to use immutable transaction snapshots, including recorded code/scale, rather than reinterpreting old amounts using the active registry.

A missing or invalid manifest must block relevant money writes and POS price eligibility. Core should emit a safe operational diagnostic without exposing unrelated-tenant details or sensitive data. The proposal does not specify broader accounting, tax, conversion or cash-rounding behavior.

## 7. Cross-workstream impact and alignment

| Owner | Impact / action |
|---|---|
| **C1 — Core** | Own the authoritative registry contract, manifest release identity, availability/failure behavior and future publication/review path. Pin the approved manifest version/checksum before downstream contract approval. |
| **C2 — Services** | Align Services v0.9 to this contract dependency and the Owner-selected supported manifest. Preserve fixed-price-only, tax-neutral scope and v0.8 exact-decimal, scale 0–6 and currency-change rules. Do not add an invented code list. No runtime/schema work is authorized. |
| **C4 — POS** | Consume only pinned manifest-supported codes; keep fixed_price zero at snapped scale distinct from quote_required; preserve old-currency suppression. No checkout, tax, stock or posting behavior is added. |
| **C5 — Inventory/UOM** | No new UOM, conversion, stock valuation or inventory dependency. Currency display may use the shared pinned metadata after the appropriate contract review. |
| **Mod 6 — Accounting** | Review manifest/code snapshots before any cross-currency journal or financial-report behavior is designed. Currency metadata does not determine valuation, FX, rate sources, accounting policy or reporting translation. |
| **Mod 7 — Tax** | Remains separately owned; ISO currency minor units do not define tax treatment, GST/BAS, tax rounding or jurisdiction rules. |
| **C6 — Independent QA** | Review the exact Core proposal source and, after Owner scope choice and future implementation authorization, test manifest integrity, deterministic generation, amount scale validation, fail-closed behavior and snapshot preservation. Proposal review does not equal runtime acceptance. |
| **C9 — Development Management** | Assemble the proposal, source evidence and Owner decision request into the approval packet; do not mark the manifest or Services contract approved before the decision and required reviews. |

## 8. Evidence and acceptance plan (future, not executed)

Before this contract can be pinned:

1. Owner selects Option A, B or C, or supplies another explicit supported-code list.
2. Core publishes an immutable SIX List One source snapshot identity and complete supported-code-to-scale manifest for that choice.
3. C1, C2 and C4 review the exact manifest version and consumer contract; Mod 6 reviews currency handling before any accounting transaction contract relies on it. C5 is not a gate while UOM/consumables remain excluded.
4. C6 independently verifies the exact proposal and fixture at the pinned source SHA.

Future automated evidence should cover:

- Same upstream bytes produce the same normalized manifest and checksum.
- Duplicate codes, duplicate/conflicting metadata, funds/historic entries in the supported set, invalid code shape, missing scale, N.A., non-integer scale, scale below 0/above 6, and checksum/version mismatches fail validation.
- The supported-code allowlist is an explicit subset; adding a code requires a reviewed manifest change.
- Scale 0, 2, 3 and 6 examples validate exact decimal strings; excess fractional digits, floats, exponents, negatives where disallowed and numeric overflow are rejected without rounding.
- Currency/scale snapshots survive a registry update and tenant currency change; old Services prices remain suppressed from current POS eligibility until explicitly repriced, with no FX.
- Missing registry data blocks new price writes but does not corrupt or reinterpret historical reads.
- Identical pinned version/hash in API and database consumers yields consistent allow/deny decisions; tenant isolation is maintained.

**Evidence actually completed for this proposal:** read-only source inspection; official SIX List One XML retrieval and in-memory AUD-row parsing; SHA-256/HTTP metadata capture above; repository and published-code search; review of PR #49 v0.8 and Issue #34. No repository application tests, registry build, runtime, migration or database operation was performed.

## 9. Required next actions

1. **Owner:** decide which commercial currency support scope to enable initially, or provide the exact allowlist.
2. **C9:** assemble the proposal, source evidence and Owner decision request into the final review packet.
3. **C2:** align the next Services proposal revision to the pinned Core manifest contract after Owner choice; do not treat this proposal PR or C6's v0.8 PASS as contract approval.
4. **C1/C4/C6:** review exact subsequent source versions and preserve the separation between proposal approval, implementation authorization and runtime acceptance.

Until those gates are cleared, PR #49 remains proposal-only and C1 will not pin a final currency metadata contract. No supported currency list is active by this proposal.
