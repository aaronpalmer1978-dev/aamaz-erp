# MarketNexa Core Currency Metadata Contract Proposal v0.2

**Status:** Owner-approved supported-currency data artifact and proposal-only technical contract. Owner approval #7409156030 selects AUD, scale 2, for the initial Australian pilots. The proposal pins this entry to an immutable SIX source snapshot and checksummed manifest. It does not enable runtime currency validation, change tenant settings, or authorize schema, migration, API, accounting, tax, POS, posting, hosted, merge or deployment work.

**Owner:** Codex 1 — Core Platform and Integration  
**Prepared:** 4 December 2026 (Australia/Perth)  
**Supersedes:** Proposal v0.1 in the immediately preceding PR #108 commit 116e927b1f07fe18e37909736811fdda0d4a53a0  
**Related contract:** Services Catalog v0.8, PR #49 at 9bf32abd983e373bb3a9410d66cd4103dede9ff1  
**Purpose:** Pin the approved initial currency metadata list and source provenance; preserve the separate implementation gate.

## 1. Existing source and approval

The application migration at **supabase/migrations/202611060001_initial_foundation.sql:23–24** defines businesses.currency_code as text with an AUD default and a three-uppercase-letter shape check. That validates syntax only; it does not enforce currency support or determine scale.

Owner approval #7409156030 selects **AUD → 2 only for the initial Australian pilots**. The approval also preserves the general integer scale validation range of 0–6 inclusive and fail-closed behavior. The approved list is now represented by the manifest v1.0.0 in this PR. It is a versioned data/contract artifact only and is **not runtime-enabled**.

Do not infer support for any other codes from alpha-3 validation, tenant data, synthetic examples or the upstream ISO source.

## 2. Authoritative upstream source and immutable snapshot

Use ISO 4217 currency metadata published by SIX Financial Information AG, the ISO 4217 Maintenance Agency:

- SIX standards page: https://www.six-group.com/en/products-services/financial-information/market-reference-data/data-standards.html
- SIX current List One XML: https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/lists/list-one.xml
- ISO 4217 overview: https://www.iso.org/iso-4217-currency-codes.html

List One includes current currencies and funds; the supported MarketNexa manifest is a separate explicit subset. The source is not consulted at runtime.

The exact source snapshot retained in this PR is:

- Path: **docs/reference/currencies/source/iso4217-list-one-2026-12-04-33139b438657d1cee116ba737807ea71d19d6de4b90f799a09c56f0cc6a1b0ff.xml**
- SHA-256 of raw 47,491-byte XML: **33139b438657d1cee116ba737807ea71d19d6de4b90f799a09c56f0cc6a1b0ff**
- Latest retrieval metadata: 2026-12-04T10:46:31Z; ETag b983-661cc96cf2042
- Verified source row: AUD, numeric code 036, minor unit 2

The upstream URL is mutable; the retained snapshot and hash identify the exact bytes used. The earlier v0.1 retrieval had the same raw-byte hash despite different HTTP ETag/Last-Modified metadata. PR #108 records the latest retrieval metadata and exact retained bytes.

## 3. Owner-approved MarketNexa manifest v1.0.0

- Path: **docs/reference/currencies/marketnexa-currency-manifest-v1.0.0.json**
- Manifest version: **1.0.0**
- SHA-256 over canonical UTF-8/LF manifest bytes: **ce52b8358d1905949b354ba005caac320694e0c6878d76e1d0932d4d18414bdf**
- Owner approval: Issue #34 comment #7409156030
- Status: owner-approved data artifact; **not runtime-enabled**

| Currency code | ISO numeric code | Minor-unit scale | Approved scope |
|---|---:|---:|---|
| AUD | 036 | 2 | Initial Australian pilots only |

### Checksum byte contract (C6 Low correction)

The SHA-256 above is defined over the exact manifest file bytes as stored in the Git blob after canonical newline handling: valid UTF-8, no byte-order mark (BOM), LF line endings only, and the existing single final LF. This is **not** generic JSON canonicalization: do not parse and reserialize JSON, reorder keys, change whitespace, or normalize any content other than CRLF pairs. Reject invalid UTF-8, a BOM, any remaining/bare CR, or a missing final LF. Hash the resulting UTF-8 bytes. Thus an LF checkout and a CRLF Windows checkout produce the same digest; any other byte change, including changing the AUD-only allowlist, changes the digest and requires a reviewed artifact update. The v1.0.0 manifest bytes, version and digest above remain unchanged.

PowerShell 7 verification for a checked-out copy (set the path as needed):

~~~powershell
$path = 'docs/reference/currencies/marketnexa-currency-manifest-v1.0.0.json'
$expected = 'ce52b8358d1905949b354ba005caac320694e0c6878d76e1d0932d4d18414bdf'
$raw = [IO.File]::ReadAllBytes($path)
if ($raw.Length -ge 3 -and $raw[0] -eq 0xEF -and $raw[1] -eq 0xBB -and $raw[2] -eq 0xBF) { throw 'UTF-8 BOM is not permitted' }
$utf8 = [Text.UTF8Encoding]::new($false, $true)
$text = $utf8.GetString($raw) # throws on invalid UTF-8
$text = $text.Replace("`r`n", "`n")
if ($text.Contains("`r")) { throw 'Bare CR is not permitted' }
if ($text.EndsWith("`n`n")) { throw 'Exactly one final LF is required' }
if (-not $text.EndsWith("`n")) { throw 'A final LF is required' }
$canonical = $utf8.GetBytes($text)
$actual = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($canonical)).ToLowerInvariant()
if ($actual -ne $expected) { throw "Manifest SHA-256 mismatch: $actual" }
$actual
~~~

The verifier changes line endings only; it does not alter or write the file. Before consumer adoption, verify the committed LF blob and a synthetic CRLF rendering yield the same declared digest. The declared digest remains the SHA-256 of the canonical LF bytes, independent of core.autocrlf and checkout settings.

No other code is present in v1.0.0. All other codes remain unsupported unless added through a separately reviewed and approved manifest version.

The manifest preserves the broader representation rule: valid currency scales are integers from **0–6 inclusive**. That is a general scale bound for the proposed exact-decimal representation, not a claim that every scale or ISO code is supported. The manifest's current supported set contains only AUD at scale 2.

## 4. Tenant currency and historical behavior

The approved canonical tenant currency remains businesses.currency_code, resolved server-side. This proposal does not change that source or any tenant's setting.

Immutable price versions retain their recorded currency code and scale. Following the Owner-approved currency-change rule, old-currency prices are suppressed from current POS eligibility until a new-currency price is explicitly entered. Do not rewrite or relabel historical prices and do not apply FX conversion.

The data artifact does not define accounting valuation, FX rates, cash rounding, tax treatment, GST/BAS, or financial reporting conversion.

## 5. Contract and fail-closed requirements

Any future consumer must pin the exact manifest version and checksum; it must not fetch “latest” source data or silently use another version. Core must keep the same pinned release available to API and database/RPC consumers.

When implementation is separately authorized, validation must:

- Require an exact supported code in the pinned MarketNexa manifest; alpha-3 syntax alone is insufficient.
- Validate the source-derived scale as an integer from 0 through 6 inclusive.
- Use exact decimal strings, reject excess fractional precision and avoid floating-point money, exponent notation, NaN/infinity and silent rounding.
- Fail closed on unsupported/missing code, missing or malformed entry/version, checksum mismatch, missing/non-integer/out-of-range scale, or amount with excess precision. Do not default to AUD, infer scale, substitute a code, fetch upstream at runtime or convert by FX.
- Preserve historical reads from immutable transaction snapshots so registry updates cannot reinterpret recorded amounts.
- Block new money-changing operations and POS price eligibility if the pinned manifest is unavailable or invalid, while emitting a safe operational diagnostic.

These are contract requirements only. No application or database enforcement was implemented in this PR.

## 6. Reproducible future updates

Each future manifest revision must include the exact upstream snapshot URL/list, retrieval time, effective amendment metadata where available, source ETag/Last-Modified, raw-source SHA-256, deterministic transformation version, full supported-code-to-scale table, and normalized-manifest checksum.

A reviewed update must show a deterministic old/new manifest diff, additions/removals, scale changes, validation evidence and exact version/hash. No automatic upstream refresh is allowed. Keep prior snapshots and manifest versions for reproducibility. Adding currencies requires an explicit reviewed release; the current v1.0.0 contains AUD only.

## 7. Cross-stream alignment and acceptance evidence

- **C1/Core:** owns the currency metadata contract, artifact version and fail-closed consumer behavior.
- **C2/Services:** align Services v0.9 to the exact manifest version/hash and AUD-only initial pilot scope. Keep fixed-price-only, tax-neutral and preserve v0.8 pricing and currency-change rules.
- **C4/POS:** consume only a pinned supported code; maintain scale-aware zero versus quote-required and old-currency suppression.
- **C5/Inventory:** no UOM, conversion, valuation or inventory dependency is added.
- **Mod 6/Accounting:** review before any cross-currency journal or reporting behavior relies on this metadata; the manifest does not decide FX or accounting policy.
- **Mod 7/Tax:** tax references, rates, rounding and jurisdiction rules remain outside this contract.
- **C6:** independently review the exact PR #108 head for source/manifest hash integrity, single-entry allowlist, Owner-scope fidelity and preservation of the 0–6 scale bound. Proposal/data QA is not runtime acceptance.
- **C9:** assemble the Owner approval and exact artifact/source evidence in the final approval packet.

Evidence completed for this update: the SIX XML was retrieved and its AUD row parsed in memory; its raw bytes matched the proposal's pinned SHA; the committed source snapshot's base64 bytes were verified identical; the manifest content and SHA-256 were verified; the current PR diff was checked for the expected paths. No repository application tests, runtime checks, migration or database operation were performed.

## 8. Next actions and approval boundary

1. C2 aligns Services v0.9 to manifest v1.0.0 and its exact SHA-256.
2. C4 and C6 review the updated exact source head; C9 assembles the final approval packet.
3. C1 does not activate currencies or implement runtime validation until separately authorized.

The approved initial supported list is **AUD → 2 only for the initial Australian pilots**. This data artifact does not activate runtime enforcement, change tenant settings, or authorize schema, migration, API, checkout, tax, inventory, accounting, posting, hosted, merge or deployment work.
