# Support workflows

**Proposed workflows; no service commitment.** All mutations use live permission checks, tenant-scoped references, version/retry protection, atomic audit and notification outbox from [ARCHITECTURE.md](ARCHITECTURE.md). Outbound delivery rechecks recipients. Internal notes and customer replies are separate immutable visibility types.

## Ticket taxonomy and state machine

Types: help/question, bug, feature request, access/account and suspected security incident. Categories identify module/component without requiring private business data. Customers select impact and urgency; operators set triaged priority with a reason. Security reports enter a restricted queue.

| Priority | Proposed meaning | Routing |
|---|---|---|
| P1 critical | Credible isolation/security breach, widespread outage or data-integrity risk | Immediate incident escalation during agreed coverage; investigate scope promptly |
| P2 high | Core pilot workflow blocked, no safe workaround | Lead triage and named owner |
| P3 normal | Partial defect/question with safe workaround | Assigned support queue |
| P4 low | Improvement, documentation or feature suggestion | Product/support review queue |

Priority is not incident severity or a guaranteed resolution time. Staffing, hours, acknowledgment and update targets need Owner approval; no 24/7 promise is made.

States: `new → triaged → in_progress → waiting_customer / waiting_internal → resolved → closed`. Waiting states return to in_progress; any unresolved escalation retains its ticket state and adds an incident link. Customer reply to waiting_customer resumes in_progress. Agent resolves with resolution evidence and customer-visible explanation. Customer may confirm closure; proposed lead closure after explicit follow-up requires approved idle policy. No automatic idle closure in the pilot until that policy is approved. Reopening returns resolved/closed to triaged with a reason and preserved history; proposed no fixed pilot reopen window. Leads control duplicate/spam closure with links/reasons. Never merge private threads across tenants.

## Ten complete workflows

| # / workflow | Steps and customer outcome | Permission and audit requirements |
|---|---|---|
| 1. Submit | Open Help & Support, search safe articles, choose type/module/impact, enter reproduction and optional quarantined attachments; receive reference and history | Active membership and submit permission; server derives requester/tenant; validate limits; atomically create ticket/event/outbox; audit accepted upload metadata |
| 2. Categorize/prioritize | Agent checks duplicates and impact, selects category/priority, assigns team/person and explains changes; credible critical reports enter incident flow | Assigned/team queue capability; optimistic version check prevents lost reassignment; audit old/new classification and reason; requester cannot lower operator incident severity |
| 3. Investigate | Review tenant-visible report and internal notes; correlate redacted error/release IDs; reproduce with synthetic data; request precise missing context; use consent broker only when necessary | Ticket access does not imply ERP access; audit views, notes, assignment and grant lifecycle; never copy raw records to development tools |
| 4. Update | Send customer-visible progress, safe workaround, next action and next expected update; waiting_customer clearly asks a question | Reply permission; safe rendering; recipient membership recheck; audit visibility and delivery state; retry sends once logically; failed delivery shown to agent |
| 5. Resolve/close | Verify fix/workaround against reported behavior, document version/evidence and customer instructions; mark resolved; customer confirms or approved closure process applies | Agent resolution permission; mandatory resolution code/explanation; audit transitions and customer response; closure revokes exceptional grants |
| 6. Reopen | Customer reports recurrence with reference/release ID; system preserves old resolution and returns to triage; creates related ticket only when separately justified | Requester/authorized tenant participant; no foreign reference lookup; audit reason/state; old grants stay revoked and require fresh consent |
| 7. Critical escalation | Agent creates incident, alerts lead/incident commander, preserves evidence and links tenant ticket; containment takes priority; sends safe acknowledgment | Incident capability and restricted security handling; severity decision, paging/ack and containment authority recorded; follow [INCIDENT_RESPONSE.md](INCIDENT_RESPONSE.md) |
| 8. Outage communication | Commander confirms affected components; communications owner publishes reviewed status notice through independent service; tenant tickets link public incident; post recovery verification | Public publishing permission separate from investigation; scrub names, IDs and exploits; audit approval, publication, corrections and final outcome; use alternate channel if app fails |
| 9. Bug → development | Agent reproduces, sanitizes steps/log IDs, creates proposed development task with expected/actual behavior, severity, release and acceptance tests; maintains private source link; tests fix before notifying customer | Restricted adapter credentials; no ticket body/attachments copied by default; audit linkage and sanitization review; developer cannot browse tenant source without separate authority; issue closure alone does not resolve ticket |
| 10. Feature → product review | Capture problem, desired outcome, frequency and workaround; group sanitized themes; product owner records accepted/discovery/deferred/declined with rationale; inform requester | Tenant sources stay private; no partner entitlement to delivery date; audit disposition and approved customer wording; roadmap decision never triggers implementation automatically |

## Notifications, content and failure handling

In-app history is authoritative. Proposed email contains reference, brief nonsensitive state and authenticated link only; no internal notes, attachments, diagnostic URLs or business record details. Preferences govern routine notices; security/operational notices require a separately approved mandatory-delivery policy. Do not infer consent from membership. An outbox records logical notification ID, delivery attempts and failure; webhook callbacks must be authenticated and replay-safe. Duplicate provider delivery must not duplicate ticket messages.

Knowledge articles/FAQs have owner, audience, version, reviewer, review date and archived replacement link. Publish generic synthetic examples only; tenant-specific articles require enforced tenant scope. Release announcements list version, user-visible effects, known issues and safe actions; maintenance notices state affected components, start/end with timezone, expected impact and next update. All are drafted/reviewed before publication. Maintenance completion is verified, not assumed when its time window ends.

If the ticket API fails, show a nonsensitive reference/correlation ID and the approved independent contact/status route. Do not silently discard drafts or claim submission succeeded. A lost response is retried with the same scoped idempotency key. If support is the failing component, operators reconcile queued reports after recovery without accepting unauthenticated email as tenant authorization.

## Workflow acceptance scenarios

Demonstrate the ten flows with synthetic data, including delivery failure/retry, stale concurrent transitions, closure/reopen, reassignment while a diagnostic grant exists, a security report hidden from ordinary queues, incident updates during total app outage and a sanitized bug/feature export. Verify tenant A never sees tenant B ticket counts, references, internal notes or messages through any channel. Evidence records versions, tester, actual outcome and remaining hosted gaps.
