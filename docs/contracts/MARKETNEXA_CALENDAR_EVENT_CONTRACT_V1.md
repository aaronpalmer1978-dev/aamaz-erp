# MarketNexa Business Calendar Event Contract v1

**Status:** C1 proposal for CAL-CORE-01; cross-workstream review required before source adapters are enabled.
**Requirements source:** PR #117, exact head `108db8cbe20ed0678bdb7d86eab1b69cf8da9b3c`.
**Application baseline:** PR #115 exact head `ba0d2ee9c2532e3fa689b8a3ecbc3232f6440bbf`; application source `3e4f1332d8aa0435efedc1f802ce968c7eb80341`.
**Scope:** Local synthetic Core calendar foundation only. This proposal creates no module source ledger and authorizes no hosted access, financial/stock posting, production scheduling, external notifications, or external holiday service.

## 1. Invariants

1. Core owns tenant calendar configuration, user saved views, Core-authored holiday/closure entries, and the calendar projection interface.
2. Each module remains the sole owner of its source records. Core reads and links source references; it does not copy or mutate market bookings, products, supplier records, stocktakes, transfers, production jobs, invoices, or other module records.
3. Event discovery is permission-filtered on every read. A calendar layer, saved view, location filter, reminder, or client-supplied identifier never grants access.
4. Unauthorized source rows are omitted without revealing their existence or details. Source-provider failures must be surfaced as an incomplete calendar read; Core must not present a successful complete view after silently dropping a provider that failed.
5. Hiding a layer changes display only. It never deletes an event, changes an availability block, or changes a scheduling decision.
6. Calendar reads and reminders are informational. A deadline, fee, settlement estimate, or reminder is not a payment, stock movement, production schedule, or accounting transaction.

## 2. Versioned source projection

Each source module may register a read-only adapter after its owner reviews this contract. The adapter executes under the authenticated caller context and returns only source rows the caller may already read through that module's approved API/database permissions. It must not use a service-role credential to bypass source RLS.

```text
list_calendar_events_v1(
  business_id: UUID,                 # derived/validated by Core
  actor_user_id: UUID,               # derived from authenticated identity
  caller_access_token: opaque token, # forwarded only to approved user-scoped source APIs
  range_start: CalendarBoundary,
  range_end: CalendarBoundary,
  location_ids: UUID[] | null
) -> CalendarEventV1[]
```

The tenant and actor values come from FastAPI's authenticated membership context, never from an untrusted request body. The source adapter independently enforces its module's effective `can_view` permission, row-level access, tenant scope, and any source-specific location restrictions. The location parameter narrows results; it is not an authorization check.

### CalendarEventV1

| Field | Contract |
| --- | --- |
| `source_module` | Stable module namespace owned by the source module. |
| `source_record_type` | Namespaced source-record type, e.g. `mod2.market_booking`; no Core-owned copy. |
| `source_record_id` | Immutable source UUID/string, opaque to Core except for exact linking. |
| `source_event_key` | Stable event kind/key within a source record, e.g. a due-date milestone. |
| `layer_key` | Stable namespaced display layer key declared by the source module and configured per tenant. It affects projection visibility only; it grants no source permission. |
| `source_revision` | Source revision/updated token for refresh and stale-link detection. |
| `event_type` | Namespaced, versionable source event kind. |
| `title` | Short, non-sensitive display label. Do not return private notes, credentials, unnecessary customer details, or tax/accounting payloads. |
| `time_kind` | `all_day` or `instant`; exactly one temporal representation is present. |
| `start_date`, `end_date_exclusive` | ISO `YYYY-MM-DD` dates for all-day events. |
| `starts_at`, `ends_at` | RFC 3339 instants with an explicit offset for timed events. |
| `source_timezone` | Optional IANA zone supplied by the source when wall-clock context is material. |
| `location_id` | Canonical tenant location UUID or null for a business-wide event. Source owner validates tenant ownership and actor location access. |
| `blocks_availability` | Source-authored boolean. Its effect is independent of the selected display layer. |
| `related_source_refs` | Optional authorized links to other module records; Core does not infer equivalence from matching text, date, or amount. |
| `href` | Optional same-application relative path, validated by Core before rendering. |

Amounts, payment credentials, hidden source fields, and client-controlled permission claims are not part of the common v1 projection. A module that needs to show payment direction or another restricted field must propose its own explicitly permission-filtered extension.

The canonical event identity is `(business_id, source_module, source_record_type, source_record_id, source_event_key)`. A retry or refresh of the same identity updates/replaces its projection; it does not create a second event. Source revisions are compared only within that identity. Cross-record linking and canonical display of two distinct but related events require an explicit source relationship; Core will not guess that two records are duplicates.

## 3. Core API and permission boundary

Proposed endpoint:

```http
GET /api/business/{business_id}/calendar/events?from=...&to=...&location_id=...
```

Core date-only boundaries remain ISO dates. Instant boundaries must be RFC 3339 values with an explicit offset; a request range must use matching boundary kinds and be increasing. The event source receives these values unchanged and filters in its own source context. This read boundary does not decide how a UI converts date-only events into local display times.

- Use existing `get_current_user`, `get_current_business`, and effective module permission helpers.
- For Core-owned configuration/manual entries, use the existing `business_configuration` view/edit actions; do not add a new module key or broaden role defaults in this package.
- For module projections, enforce each source module's existing `can_view` permission and its database/RLS row checks. A user with no permission to a source sees no event from that source, even if the layer is enabled or a saved view selects it.
- Reads of one denied event must not disclose whether the source record exists. If a source adapter is unavailable or errors, return a clear incomplete/error result rather than silently showing a complete calendar.
- All paths use the caller's authenticated token. No service key, unauthenticated PostgREST access, or generic cross-module `SECURITY DEFINER` reader is allowed.
- Saved views are private to `(business_id, auth.uid())` by default. Sharing is out of v1 scope. RLS enforces active membership, tenant ownership, and caller ownership.
- Tenant layer configuration is stored per business. Owner/Admin editing uses the existing authorized business-configuration edit boundary. Layer configuration cannot grant source access.

## 4. Layers, saved views, and location filtering

- A layer has a tenant, stable layer key, source module, enabled state, and display label. Source modules propose their layer keys; Core does not invent source records.
- Every source event includes exactly one source-owned `layer_key`; Core returns it only if that key is enabled in the tenant configuration and the user has the source module's effective view permission.
- A user's saved view stores a label and validated filter preferences (selected layers and optional canonical location IDs). Date-range presets remain deferred until timezone/date-only display semantics are confirmed. A view cannot store or elevate role/module grants.
- Location filters use canonical location UUIDs from the owning source. A Core query filters events after source permission checks; the source adapter still checks any actor-specific location permission. A saved view can carry multiple location IDs; an explicit request filter narrows it to one.
- Unknown, inactive, cross-tenant, or unauthorized location IDs are rejected or produce no results without disclosing another tenant's location.
- Hiding a layer or selecting a saved view never changes `blocks_availability`, source records, or scheduling capacity.

## 5. Core-owned entries, holiday import, and reminders

- Core may own manual holiday/closure entries and their availability flag. These are distinct from module events and remain tenant-scoped, auditable, and soft-archived rather than silently deleted.
- Import is preview-before-save and idempotent. The Owner requirements call for public-holiday sources selected by country, applicable region, and locality, with a business default and site/location overrides; calendar-file import and manual entry are the fallback for unsupported jurisdictions and local exceptions. The future source model should use one MarketNexa calendar with source-scoped records, not separate country calendars. A business default applies where no location override is configured. Whether an override replaces or augments the default, and how multiple locations are combined in a business-wide view, remains an explicit design decision before runtime.
- **Official-source approach (proposal only; no provider is selected, contacted, or implemented here):** use a versioned jurisdiction/source catalogue and provider adapters that normalize official-source dates into preview rows. Candidate authoritative source families, checked 7 December 2026, are: Australia—[Fair Work Ombudsman state/territory listings](https://www.fairwork.gov.au/employment-conditions/public-holidays), with the relevant [state/territory government source](https://www.nsw.gov.au/about-nsw/public-holidays) authoritative for jurisdictional and regional exceptions; United Kingdom—the [GOV.UK Bank Holidays API](https://www.api.gov.uk/gds/bank-holidays/) for England and Wales, Scotland, and Northern Ireland; United States—the [U.S. Office of Personnel Management federal-holiday calendar](https://www.opm.gov/policy-data-oversight/pay-leave/federal-holidays/) as a federal-only baseline, with official state/local government sources for regional exceptions; Italy—the national holidays defined by applicable law as published in [Normattiva](https://www.normattiva.it/), with each Comune's official calendar for municipality-specific holidays such as patron-saint days. These sources have different coverage; a federal or national source must never be represented as complete for state, regional, municipal, tribal, or other local exceptions it does not cover. Fair Work's listing is a consolidated discovery source based on jurisdiction lists, not a substitute for the responsible jurisdiction's official notice where a local exception applies. No unified official machine-readable national-and-local source was verified for Italy.
- A source selector should carry an ISO country code, a source-defined region identifier where applicable, and a stable locality/municipality identifier when required. The source catalogue must declare coverage boundaries, provenance/attribution, retrieval/version metadata, and the source's last verified date. Unsupported or incomplete coverage remains visibly incomplete and can be supplemented by a user-supplied RFC 5545 iCalendar file or manual entries. Provider-specific identifiers must not be guessed from free-text location names.
- Preview-before-save must show additions, changes, unchanged rows, source omissions/removals, and conflicts. Refresh must be idempotent and prevent duplicates. Do not silently delete a holiday because a source omits it, or overwrite a manually changed record; the source-omission and manual-edit conflict outcomes require an approved rule. Re-importing the same `(business_id, import_source_id, external_uid, occurrence_key)` updates/reports the same item instead of duplicating it; the source fingerprint/version and retrieval time are retained for audit and reconciliation.
- Each holiday/closure must support the business's approved distinction between informational and unavailable-for-scheduling. No default classification is assumed by this proposal: a classification must be explicit, tenant-scoped, and auditable. A block remains effective when its display layer is hidden. Until a separately approved scheduler consumes it, this flag has no scheduling or production effect.
- Holiday/closure `blocks_availability` is independent from layer visibility and is consumed only by a separately authorized scheduling contract. This package does not schedule or move jobs.
- A reminder is a Core display reminder linked to a source-event identity and revision. At each read, Core rechecks source visibility; reminders for inaccessible source events are omitted. A hidden layer does not revoke the source record or its availability effect.
- No email, SMS, push, or external notification is sent by v1. Reminder delivery remains disabled until its channel, consent and retry rules are approved. The calendar may display due reminders once a source event is authorized and visible.

## 6. Open gates to resolve or explicitly defer

The PR #117 review on Issue #34 comment `7469103333` identifies unresolved implementation choices. The safe initial proposal is:

1. **Time zone/date-only behavior:** use the existing tenant IANA time zone for display; timed events are instants; all-day events remain ISO dates and are never shifted by UTC conversion; no per-location time zone in v1. Confirm this interpretation before calendar UI formatting or reminder due-time calculations.
2. **Official holiday source and refresh:** the candidate source families above are research inputs, not selected providers. Before implementation, approve the specific official source/feed for each supported country/region/locality, supported geographic coverage and stable location identifiers, attribution/usage terms, refresh cadence, source version/fingerprint handling, and behavior for source omissions, changed dates, collisions with manual entries, and location overrides. No source is treated as comprehensive beyond its declared coverage.
3. **Override resolution:** approve whether a location override replaces or augments the business default and how multiple locations combine in a business-wide view. The business must explicitly classify each holiday as informational or unavailable-for-scheduling using the existing `business_configuration:edit` permission; no classification default or new permission key is inferred.
4. **Reminder channel:** in-app calendar display only; no outbound notifications until the Owner approves a channel and its consent/retry controls.
5. **Source types and permission evidence:** C2, C4 and C5 must review their source event types, link identities, required read permissions, location rules, revision token and source API/RLS enforcement before each adapter is enabled.
6. **Cross-record dedupe:** exact source-identity retries are idempotent. Business-level linking (e.g. a market fee represented by a supplier bill) must use a reviewed explicit link; Core must not collapse records based on inferred similarity.

If any gate is unresolved, that portion remains disabled; it must not be guessed or presented as accepted.

## 7. Proposed ownership and paths

| Area | Owner | Proposed paths |
| --- | --- | --- |
| Core event contract, shared permission/API integration, migration ordering | C1 | `docs/contracts/MARKETNEXA_CALENDAR_EVENT_CONTRACT_V1.md`, `backend/business_calendar.py`, `backend/main.py`, `supabase/migrations/202612070058_business_calendar_core.sql`, Core tests |
| Product/supplier/customer/service event source and source RLS | C2 | Existing C2 module-owned files only; do not edit C1 migration or Core route |
| Market application/booking/deadline source projections and links | C4 | Existing C4 module-owned files only; no fee/payment posting |
| Stocktake/transfer/season/source projections and location enforcement | C5 | Existing C5 module-owned files only; no stock posting changes |
| Task Board synchronization | C7 | Existing PR #107 single-writer path |
| Independent acceptance/security review | C6 | Exact published source SHA only |

Migration `058` holds the Calendar foundation after PR #115 source migration `057`; migration `059` is separately reserved for the approved PROD-LEAD-01 product default. Migration `060` is a forward-only correction aligning the Calendar layer write policies with the API's existing view-plus-edit checks; it does not change saved-view permissions. PROD-LEAD-01 stores optional whole elapsed minutes (null = unset, zero = no delay; one day = 24 elapsed hours) and does not schedule work. No product lead-time field or migration is included in this Calendar slice. No historical migration is edited.

## 8. CAL-CORE-01 acceptance evidence

The eventual implementation must include local synthetic tests for:

1. Two tenants with disjoint events, layers, saved views, holidays, imports, and locations; cross-tenant reads/writes denied.
2. Owner/Admin calendar configuration and manual entry permissions; Staff and other roles follow the existing business-configuration view/edit contract.
3. A caller with permission for one source but not another receives only the authorized source rows; direct HTTP/RLS reads do not expose omitted records.
4. Stale/inactive membership, disabled tenant, unknown module, malformed source response, and unavailable provider fail closed.
5. Save/reopen a user view; validate location IDs; filter by location without elevating access.
6. Repeat a holiday import and refresh: no duplicate; changed source previews update; malformed file and conflict do not partially write.
7. Hide a layer containing an availability block: source/block state remains unchanged and scheduling input remains blocked where a separately approved scheduler consumes it.
8. Reminder appears only while its source event is visible; source revocation/inactivation hides it; layer visibility does not change source authorization.
9. Exact-link retries are idempotent; distinct records are not merged unless an explicit approved source link exists.

PGlite or mocked API results are unit/regression evidence only. Direct RLS, tenant isolation, and source authorization require the applicable local database/Auth path; connected/hosted or real-business testing is a separate approval gate.

## 9. Current C1 implementation slice

Migration `202612070058_business_calendar_core.sql` adds tenant-scoped display-layer configuration and private per-user saved-view filters. FastAPI provides `/layers`, `/views`, and the guarded `/events` adapter boundary in `backend/business_calendar.py`; `backend/main.py` registers the router. Layer create/edit reuses existing `business_configuration` view/edit checks. Saved views are limited to their active authenticated member and cannot encode permissions. The adapter registry is empty until source owners publish a reviewed adapter; if a user can view an enabled layer whose provider is unavailable, Core returns an incomplete-source error instead of pretending the calendar is complete. No source event, holiday/import, reminder, availability, scheduling, payment, stock or accounting ledger is created by this slice.
