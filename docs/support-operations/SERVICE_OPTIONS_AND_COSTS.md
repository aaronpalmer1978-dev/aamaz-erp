# Monitoring and backup options and indicative costs

Research date: 16 November 2026 (Australia/Perth). **Planning only, not a quote or procurement approval.** Public vendor pages were read; no account, trial, hosted environment or customer data was used. Prices below are USD before tax unless noted. Reverify current checkout/region, billing interval, quotas, add-ons and terms immediately before selection. No AUD conversion is assumed.

## Options

| Option | Indicative pricing / verification status | Operating dependencies and recommendation |
|---|---|---|
| Supabase Pro for selected ERP database host | Current official page lists $25/month, first project included, Pro daily backups retained seven days. Additional projects start at $10/month and paid plans include $10/month compute credits; usage can add cost. Verified 16 Nov 2026 | Existing application fit, but provider/region/budget not approved. Baseline DB platform cost, not a new per-tenant support charge. Seven daily generations cannot meet 12 weekly/12 monthly/7 annual targets alone. [Pricing](https://supabase.com/pricing) |
| Supabase PITR | Current official backup table lists ~$100/month per seven days retention, ~$200 for 14 and ~$400 for 28. PITR replaces daily backups while enabled; restore makes the project inaccessible during recovery. Verified 16 Nov 2026 | Optional tighter DB recovery window; verify selected retention, invoice/compute and restore workflow. Does not replace long-retention independent copies or object backup. [Backup/PITR documentation](https://supabase.com/docs/guides/platform/backups) |
| Better Stack managed uptime/on-call/status | Current official pricing lists $34/responder/month or $29/responder/month with annual billing. Free tier is labelled for personal projects. Verified 16 Nov 2026 | Budget two responders for real fallback if both need responder licences; confirm included monitor/page quotas, region and add-ons. Commercial free-tier eligibility must be confirmed. [Pricing](https://betterstack.com/pricing) |
| Sentry error monitoring | Current official page lists Team at $29/month monthly or $26/month annual; event-based quotas/add-ons apply. Verified 16 Nov 2026 | Review actual quotas, retention and data region before choosing. Redact before export; disable replay/PII/body capture unless separately accepted. [Pricing](https://sentry.io/pricing/) |
| Cloudflare R2 Standard independent encrypted backup copy | Current official docs list Standard at $0.015/GB-month; request pricing and free allowances are usage-dependent. Verified 16 Nov 2026 | Candidate object destination only, not a managed backup/restore service. Add scheduling, manifests, encryption/key custody, source egress, API operations, retention and drill labor. Residency/contract compatibility requires approval. [Pricing](https://developers.cloudflare.com/r2/pricing/) |
| Hosting-native errors/metrics + independent uptime | Price **requires selected-host quotation/current verification** | Lower tool count; must prove redaction, release correlation, alert export and adequate retention. Same-host monitoring cannot be the only outage detector. |
| Self-managed monitoring/backup stack | Vendor licence may be zero; infrastructure and labor **not quoted** | Own patching, alert availability, capacity, credential security and recovery. Defer for pilot unless managed options fail requirements; no unsupported “free operations” claim. |

Database backups omit Storage API object bytes, so a complete support recovery plan must copy attachment objects separately and reconcile metadata. Provider project deletion also removes provider-held backups; an independent approved copy reduces shared-account loss risk. [Supabase backup scope](https://supabase.com/docs/guides/platform/backups)

## Illustrative budget, not an approved spend

Assumptions: one Pro project at its advertised base, one or two Better Stack responders, optional Sentry Team plan, 100 GB **total retained encrypted backup footprint**, R2 Standard storage before any free allowance and request costs. Gross storage estimate is `100 × $0.015 = $1.50/month`; generations and compression determine actual footprint. The retained footprint is not the size of one database backup multiplied by zero.

| Scenario | Arithmetic / indicative monthly subtotal |
|---|---|
| One responder, no Sentry/PITR | $25 + $34 + $1.50 = **$60.50** |
| One responder + Sentry Team, no PITR | $25 + $34 + $29 + $1.50 = **$89.50** monthly; $86.50 with annual Sentry equivalent |
| Two responders + Sentry Team, no PITR | $25 + $68 + $29 + $1.50 = **$123.50** monthly; $120.50 with annual Sentry, $113.50 with annual Better Stack, or $110.50 with both annual billing |
| Two responders + Sentry Team + seven-day PITR | Monthly-billed subtotal + approximately $100 = **$223.50**, before compute/usage adjustments |

These are combined planning subtotals, not complete hosting cost or a minimum production budget. Exclude frontend/API hosting, extra staging/restore projects, domain, email, scanner, source egress, backup requests, vault, tax/FX, usage overages and staff time. If database hosting already exists, its base is not incremental support spend. Annual billing lowers monthly equivalent but creates an annual commitment. Pricing and plan inclusions can change; verify checkout and contractual details before procurement.

Illustrative labor allowance for Owner capacity planning: two to four hours/week routine alert/backup/security review, plus a four-to-eight-hour quarterly recovery exercise; incident response and feature maintenance are additional. These are internal estimates, not provider charges or staffing commitments. A single Owner cannot promise continuous coverage without actual fallback capacity.

## Recovery feasibility and selection gates

Approved AAMAZ targets remain 24-hour RPO/RTO, quarterly restores, annual comprehensive exercise and 12 weekly/12 monthly/7 annual backups. A daily backup scheduled exactly every 24 hours can exceed RPO when delayed/failing; evaluate a more frequent consistent-copy schedule (proposed 12-hour independent snapshots) or PITR, with alerts on age from actual successful recovery points. Demonstrate rather than assume restore duration for DB, objects, Auth/config, permissions and application compatibility. Never enable retention deletion until hold/deletion authority is approved.

Before service selection record provider/region/subprocessors, identity/MFA, least-privilege API scopes, data sent/redaction, retention/deletion/exit, encryption/key recovery, vendor outage path, quotas/cost alerts, restore limitations and current written cost. Two managed vendors still share risk if both depend on the same account/email recovery; document that dependency. Public status must remain reachable if the ERP fails. D-12/D-20 and SO-04/05/07 gate live configuration and service commitments; D-13 governs how partner benefits and excluded third-party costs are represented.

Recommend host-native DB metrics/backups plus independent complete copies, managed external uptime/status, and one error tool chosen after a synthetic redaction evaluation. PITR is optional cost/capability evaluation; it does not by itself establish the approved recovery target or long-term retention. No service is selected or activated by this document.
