# Technical operations

**Design only, 10 November 2026.** No provider account, deployment, monitoring agent, paid resource or live recovery operation is authorized here. Recommendations below require provider, region, budget and data-scope review under D-12/D-20 before adoption.

## Recommended operating model

Use managed capabilities already available in the selected hosting platform for baseline logs/database metrics, a dedicated error service, an independent uptime/status provider and a verified backup process. Keep application availability, customer support and platform incident records linked by safe correlation IDs. PostgreSQL remains transaction authority; external tools receive sanitized signals, not ERP databases or ticket archives.

| Capability | Candidate / alternative | Evaluation and recommendation |
|---|---|---|
| Central errors | Sentry / hosting-native errors | Evaluate Sentry for frontend/backend release-correlated errors. Its documented scrubbing controls are useful, but validate client-side removal before transport; server scrubbing alone does not prevent initial disclosure. Disable bodies, query strings, identities and replay by default. |
| External uptime, alert routing, status | Better Stack / separate uptime provider plus status service | Evaluate a managed service to avoid building paging and public status infrastructure. Independence from the ERP hosting failure domain is essential. Review on-call/escalation and status capabilities against the selected plan; no pricing or availability promise. |
| Database metrics/backups | Supabase built-ins / selected PostgreSQL host plus reviewed backup tooling | Reuse provider facilities where appropriate, with independent verification. Database backups do not contain Storage API object bytes; attachment backups need a separate inventory/copy/restore process. |
| Ticketing | Native minimal domain / managed helpdesk | Native is recommended for tenant-auth integration. Reconsider a managed helpdesk if maintenance exceeds pilot capacity; demand verified tenant organization isolation, private notes, export/deletion controls, SSO and safe attachment handling. |
| Metrics/traces | Hosting-native metrics first / managed OpenTelemetry destination | Start with actionable availability/latency/database capacity signals. Defer a self-managed Grafana/Prometheus stack unless scale or hosting constraints justify its operating burden. |

Primary references checked 10 November 2026: [Sentry sensitive-data controls](https://docs.sentry.io/platforms/javascript/data-management/sensitive-data/), [Sentry default scrubbing changes](https://sentry.io/changelog/default-event-pii-fields-scrubbed/), [Better Stack uptime documentation](https://betterstack.com/docs/uptime/frequently-asked-questions/), [Better Stack status resource API](https://betterstack.com/docs/uptime/api/get-a-single-status-page-resource/), [Supabase database backups](https://supabase.com/docs/guides/platform/backups), [Supabase restore-to-new-project exclusions](https://supabase.com/docs/guides/platform/clone-project). The Sentry sensitive-data page could not be fetched by the research tool; the accessible official changelog supports the scrubbing recommendation. Vendor terms/features change; recheck before procurement. No external service was trialed or configured.

Selection checklist: region/residency, subprocessors, access controls/MFA, encryption, audit/export, contractual retention/deletion, redaction, support response, independent failure domains, quotas, egress/storage cost, backup scope and exit procedure. Owner approves the tradeoff; do not assume a free tier satisfies recovery or privacy requirements.

## Signal and alert catalogue

Thresholds below are **proposed initial engineering settings** for rehearsal, not SLAs; tune after a measured baseline. Use server UTC, environment/release/component labels and pseudonymous correlation IDs. Avoid tenant IDs as public/high-cardinality metric labels.

| Signal | Collection / proposed trigger | Route / evidence |
|---|---|---|
| App and API availability | External safe endpoint every minute; two consecutive failures confirmed from a second vantage where supported | Critical page to operations; independent incident reference |
| API errors/latency | Error ratio above 5% over 5 minutes with minimum 20 requests, or p95 above 2 seconds for 10 minutes | Operations; retain denominator, release and dependency timing; low-volume synthetic failure alerts separately |
| Frontend failures | Sanitized unhandled error groups, safe route/release/browser family | Support/development; page only when correlated with blocked critical journeys |
| Database health | Connections above 80% capacity, storage above 80%, sustained lock waits/deadlocks, failed transactions, replication/backup lag where available | Operations; warning then critical escalation as exhaustion approaches; no raw SQL parameters |
| Auth/security | Foreign-ID probes, unusual operator reads/exports, repeated consent denials, revoked-session use, privilege changes | Restricted security queue; credible cross-tenant disclosure is critical regardless of volume |
| Notifications/background jobs | Oldest pending age above 15 minutes, dead letters, scan queue stalled above 10 minutes | Support operations; quarantine stays closed on scanner outage |
| Backup/recovery | Missing expected backup, checksum/inventory mismatch, last verified recovery point older than 24 hours for AAMAZ target | Critical recovery risk to operations/Owner; a job success flag alone is insufficient |
| Alerting itself | Scheduled test alert/ack and heartbeat for monitoring/export jobs | Lead investigates missing heartbeat; maintain independent contact fallback |

Group by incident fingerprint, suppress duplicate pages and use maintenance windows narrowly. Never silence security/backup-risk alerts merely because a deployment is planned. Each alert needs an accountable primary, fallback, runbook, acknowledgment and expiry. Proposal: page fallback after 10 minutes unacknowledged, then Owner after a further 10; these are rehearsal parameters, subject to approved coverage and actual named staffing.

Liveness discloses no configuration or dependency details. Restricted readiness can check database connectivity without querying tenant records; expensive diagnostics require operator permissions. Separate environment projects/keys; synthetic checks must never create real sales, stock movements or emails. Logging loss must be visible rather than mistaken for healthy operation.

## Backup and recovery design

Preserve approved AAMAZ targets: **24-hour RPO and 24-hour RTO**, quarterly restore drills, annual comprehensive exercise, and 12 weekly/12 monthly/7 annual backups. These are tenant targets, not a universal contractual guarantee. D-12 still requires approved provider/region/cost and demonstrated ability. Other tenants need their own approved objectives; support-content retention remains separate and unresolved.

Inventory database rows/schema/RLS/grants/functions; attachment bytes and metadata; Auth configuration/identity restoration behavior; deployed code/artifacts/migrations; provider settings/DNS; secrets references and recovery credentials; audit/outbox; provider integrations. Keep secrets in an approved vault, never the repository or ordinary backup manifests. Encrypt backups and isolate deletion credentials from application credentials. Keep an access-controlled independent copy in an approved location. Backup retention/deletion jobs remain disabled until approved; no automatic purge is introduced by this plan.

Proposed daily procedure: record start/end, source environment/version, consistency point, encrypted location, checksum and object manifest; verify readable artifact and completeness; alert on missing/failed/stale backups. Track weekly/monthly/annual generations explicitly, not by assuming daily provider retention meets the target. Object/database consistency needs a coordinated snapshot or a manifest with documented reconciliation gaps. Provider PITR is an option to evaluate against cost and measured recovery goals, not an approved purchase.

Quarterly drill in a separately authorized isolated target: restore database plus objects/config, validate checksums and row/object inventory, apply correct versioned application, test Auth/RLS/grants, tenant isolation, critical read workflows and safe synthetic write/retry/audit behavior. Disable email/webhooks/billing/automation; invalidate restored operator sessions and exceptional grants and suppress old outbox replay. Reconcile deletion tombstones and holds. Measure RPO from the latest recovered consistent point relative to the simulated failure time; measure RTO from incident start to verified usable service, including configuration and authorization checks. Record actual values, failures and follow-up owner/date. Annual exercise includes lost-provider credentials, external dependencies and operator handover. A checksum check is not a restore test.

No tenant-only restore is assumed safe in a shared database. Restore to isolation, compare tenant-scoped dependencies and obtain a reviewed reconciliation/correction plan before selective recovery. Do not overwrite other tenants or immutable stock/financial history. Any live recovery is a separately authorized incident action.

## Release and rollback

Future release owner records application/schema versions, artifact hash, dependency changes, feature flags, tests and known limitations. Require isolated browser→API→Auth→PostgREST/storage acceptance; direct cross-tenant denials; audit/idempotency/concurrency; backup/recovery evidence; migration compatibility and rollback rehearsal. Codex 2 test evidence is input, not automatic release approval.

Use forward-compatible expand/contract changes where possible. Reserve migration identifiers only after Codex 1 integration review. Keep dangerous/unfinished flows off. Release announcements and maintenance notices are reviewed and timezone-explicit. After release, verify safe synthetic journeys, error rates, queues and tenant isolation before completion.

Rollback trigger examples: credible isolation failure, duplicate posting, corruption, critical journey failure or sustained severe errors. Halt rollout, disable affected flags or writes through approved controls, record incident and compare last-known-good artifact/schema compatibility. Code rollback does not undo committed database effects; never run destructive down migrations or restore over a shared database as a routine rollback. Prefer compatible code rollback or reviewed forward repair and linked operational corrections. Owner authorization is required for any future deployment/live data action; this assignment performs none.
