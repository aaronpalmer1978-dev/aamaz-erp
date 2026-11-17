# Incident response

**Proposed runbook; rehearsal only until staffing and authority are approved.** Do not contact partners, publish status, operate production or notify authorities under this assignment.

## Classification and responsibility

| Severity | Criteria | Proposed handling |
|---|---|---|
| SEV1 | Credible cross-tenant access, active compromise, widespread outage or integrity loss | Incident commander and security/operations escalation immediately during approved coverage; independent status communication |
| SEV2 | Major function unavailable to a subset; serious degradation or recovery risk | Named commander/technical lead; scoped customer updates; promote if impact expands |
| SEV3 | Limited defect with safe workaround; no known security/integrity impact | Ticket owner and routine defect handling; promote on new evidence |

Ticket priority and incident severity are separate fields. Treat suspected security exposure as restricted until assessed; uncertainty is recorded and does not justify publishing private evidence. Incident commander coordinates scope/decisions; technical lead diagnoses/contains; communications owner prepares reviewed notices; security lead controls sensitive evidence; scribe records UTC timeline and decisions. The Owner approves exceptional live/destructive actions and external commitments. During a solo pilot one person may fill several duties; record that limitation and nominate a fallback before onboarding. Do not pretend an unattended queue is 24/7 coverage.

Proposed exercise cadence: initial update within 30 minutes of confirmed impact and every 30 minutes for SEV1, hourly for SEV2; report no material change when appropriate. These are planning recommendations, not service promises. Coverage/response targets require SO-01 approval.

## Response sequence

1. **Detect and acknowledge.** Create incident ID from alert or credible report, acknowledge page, name commander, record detected time/source, environment/release, suspected scope and confidence. Link tenant tickets privately. Use fallback escalation if no acknowledgment; see [TECHNICAL_OPERATIONS.md](TECHNICAL_OPERATIONS.md).
2. **Assess.** Check safe probes, redacted logs, recent releases and provider health. Separate app/API/Auth/database/storage/notification failures. Establish affected components and tenants privately; do not infer healthy service from a single process health endpoint.
3. **Contain.** Use preapproved reversible controls where implemented: pause deployment, disable affected feature, stop compromised operator sessions/grants, quarantine files, restrict failing writes. Preserve evidence before changes when possible. No operator business-data bypass or unapproved ERP posting. Live restoration, credential changes and destructive operations require the applicable authorization.
4. **Communicate.** Publish reviewed generic impact and next update through the independent status channel; notify affected tenants through approved operational channels. Never expose business names/UUIDs, ticket details, unconfirmed causes or exploitable instructions. If status tooling fails, use a previously approved independent contact route and record manual publication evidence.
5. **Recover.** Verify compatible rollback or reviewed forward fix; use isolated restoration validation if recovery is necessary. Record version, data consistency point, all commands/actions by authorized responders and any potential loss window. Do not restore a shared database to fix one tenant without a reviewed cross-tenant recovery plan.
6. **Verify.** Test affected journeys, authorization, grants, queues, audit and reconciliation with safe synthetic checks. Confirm no duplicate notifications/posts, no revived access grants and no lost attachment mappings. Watch a proposed 30-minute stable period, adjusted by incident risk; commander explicitly records recovery evidence and residual risk.
7. **Close and learn.** Publish reviewed resolution and safe customer actions. Resolve linked tickets only when their individual impact is addressed. Complete a proposed review within five working days: timeline, impact/confidence, contributing conditions, detection/containment/recovery gaps, actual RPO/RTO, corrective tasks with owners/dates and regression evidence. No-blame review does not remove accountability for actions.

## Scenario playbooks

| Scenario | First safe response | Recovery evidence |
|---|---|---|
| Suspected tenant leakage | Restrict affected path/operator, revoke grants, preserve minimal restricted evidence; security lead investigates using authorized scope | Actual API/RLS/storage/browser denials across synthetic tenants, scope assessment, repaired cache/export path and approved communication |
| API/database outage | Confirm external probe, dependency/connection health and recent release; contain load/retry storm | Restored critical journeys, nonnegative inventory/reconciliation where relevant, stable latency/queues; no unsupported stock edits |
| Attachment malware/credential exposure | Quarantine object, revoke/proxy access, restrict evidence; arrange authorized credential rotation | Scan/access denial, tombstone/redaction, link/log exposure assessment and tenant communication |
| Bad deployment/schema mismatch | Halt rollout; compare artifact/schema compatibility; use approved feature disable/code rollback or forward repair | Migration and permission checks, replay/audit consistency, safe journeys and monitored stability |
| Backup failure/corruption | Flag recovery risk, preserve last good generation, avoid deleting history, inspect manifests | New verified backup plus isolated full restore; measured objectives, not only job success |
| Status/notification provider outage | Use approved independent route; queue deduplicated notices; do not mark delivered | Reconciled delivery states and consistent public timeline after provider recovery |

## Templates

Internal incident record: `ID | severity | commander/fallback | detected UTC | declared UTC | affected environment/components | private affected scope | confirmed facts/unknowns | customer impact | containment and authority | evidence references/access | action timeline | next update | recovery criteria | actual RPO/RTO | follow-up owners/dates`.

Public initial notice: “We are investigating [component] disruption starting [time and timezone]. You may experience [generic impact]. [Safe workaround if verified]. Next update by [time and timezone].”

Public recovery notice: “[Component] has recovered as of [time and timezone]. We verified [safe generic checks]. [Required user action or none]. We continue to monitor [remaining impact if any].” Never claim no data loss before reconciliation establishes it.

Security notification obligations, recipients and deadlines must be determined by authorized legal/security review using the incident facts. This design does not invent a statutory deadline or breach conclusion. Preserve evidence under approved hold authority, restrict access and record provenance; do not copy raw data into Git or public postmortems.
