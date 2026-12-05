# Development Monitor Contract

**Status:** Documentation contract only. It does not alter or schedule the existing MarketNexa Development Monitor automation. Any automation change needs separate authorization.

## Purpose and authority

The Monitor reads the Shared Codex Decision Requests register and relevant approved D/SO sources, then reports attention and conflict signals to the Owner and workstreams. It is read-only with respect to decisions.

The Monitor must not approve, reject, defer, rewrite or close a decision; change business policy; create an implementation authorization; or mark QA accepted. Only the Owner can approve policy. Codex may update request proposals under the CDR rules.

## Required request data

Read each CDR and the linked unresolved D/SO records listed in the CDR register. Keep canonical D/SO IDs as their original IDs; do not mint duplicate CDRs for them. Read these fields from each new CDR: ID, requesting Codex, affected modules, description, approved rules checked, why necessary, options/recommendation/consequences, development-blocked flag/scope, safe work, priority, date raised, optional review target, Owner decision and approval date, status, and implementation references.

Compare the request with the latest library, Business Rules Register, Decisions Required, module SO queue, approved requirements and referenced GitHub issue/PR records. A prior approved rule is not an open Owner request. Treat the 17 November PR #39 reconciliation addendum as a recap pending Owner acceptance; do not report its stated classifications as newly approved policy before that acceptance.

## Monitor reports

| Report | Trigger | Required output |
|---|---|---|
| New Owner decisions requiring attention | New/changed CDR in Needs Review or Awaiting Owner; include Proposed items explicitly routed for Owner review. Also report newly raised/changed linked D/SO decisions whose source marks them as requiring Owner action. | CDR ID, title, priority, date raised, requesting Codex/modules, decision summary, options/recommendation, safe work and linked rule checks. |
| Decisions currently blocking development | CDR has development blocked = Yes/Conditional and unresolved status, with blocked scope stated. | CDR ID, affected work, priority, unresolved status, safe work, current owner/action and implementation reference. Do not describe unrelated development as blocked. |
| Overdue unresolved requests | A CDR is unresolved and its explicit review target is past, or it exceeds an Owner-approved Monitor aging threshold. | CDR ID, target/threshold source, days overdue, priority, blocked scope and age. |
| Recently approved decisions | Owner approval date on a CDR or linked D/SO record falls within the Monitor's configured reporting window or since the last report. | CDR ID, Owner decision summary, approval date/evidence, affected modules and implementation/QA references. |
| Conflicts with existing policies | CDR option/recommendation or linked implementation appears to contradict an approved rule or superseded direction. | Both source references, exact conflict, status, affected scope and recommended human review. Never silently choose one source. |

## Overdue and recency rules

A CDR form may include an optional review target date. The Monitor may call a request overdue only when that date is populated from an Owner-approved target, or when an Owner-approved priority-aging threshold is configured. No such shared SLA/threshold was found in the reviewed evidence. Until one exists, show unresolved age without labelling it overdue and report that overdue logic is unconfigured.

The Monitor's recency window is operational configuration, not a business-policy decision. If it is not configured, report approvals since the previous successful Monitor run and include the explicit approval date.

## Conflict handling

1. Check approved policies and supersession notes before flagging a conflict.
2. Distinguish an old superseded statement from a live approved rule.
3. Distinguish policy conflict from implementation/QA status or missing technical specification.
4. If a proposal conflicts with approved policy, surface both sources and stop short of changing either request or policy.
5. Missing source evidence is reported as a reconciliation gap, not automatically converted into an Owner decision.
6. A recap marked pending Owner acceptance remains a source/provenance status. Do not convert it into approval, rejection or a policy conflict. Report the pending acceptance separately from technical, professional and implementation gates.

## Output and privacy

Reports contain decision metadata, safe summaries and links only. Do not read or expose tenant business data, customer/supplier records, financial data or credentials for decision monitoring. Keep report source timestamps and exact IDs so a human can verify each signal.

**Initial state:** CDR-20261117-001 is Awaiting Owner for emergency-extension duration, frequency and cumulative caps. It is a non-duplicate Owner choice and blocks only emergency-extension implementation/acceptance. Other unresolved decisions remain cross-referenced by their canonical D/SO IDs; the Monitor reports linked signals and avoids creating duplicates. PR #39 reconciliation-derived policies remain pending Owner acceptance until the Owner explicitly accepts the library.
