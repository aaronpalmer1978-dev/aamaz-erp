# Help & Support · Product and Development Blueprint

[Master blueprint](./PRODUCT_AND_DEVELOPMENT_BLUEPRINT.md) · Core → Help & Support · 26 November 2026 (Perth)

## Purpose and boundaries

Help & Support combines tenant-facing Help, tickets, knowledge base and announcements with a separate operator console and managed operational services. Tenant permissions, operator access and explicit diagnostic consent each govern their own actions. Audit and tenant isolation apply throughout.

| Section | Functions and subfunctions |
|---|---|
| Tenant Help | Discover and search knowledge, see scoped announcements, submit and follow tickets, reply and review resolution |
| Operator console | Triage and assign, distinguish public replies from private notes, track status and manage authorized communications |
| Diagnostics | Record Owner consent, select approved records and fields, issue scoped read-only access, expire access, require fresh consent for extension and audit use |
| Files | Uploads off initially. File types, size limits and retention require review before enablement |
| Operations | Coverage, incident escalation, recovery, communications, tooling, retention, service commitments and pilot readiness |

## Approved diagnostic workflow

```mermaid
flowchart LR
    Ticket["Ticket needs investigation"] --> Owner["Owner reviews access scope"]
    Owner -->|Consents| Grant["Scoped read-only grant"]
    Owner -->|Declines| Reply["Continue via ticket replies"]
    Grant --> End["Grant expires within one hour"]
    End -->|More access needed| Owner
```

| Actor | Authority |
|---|---|
| Ordinary member | See their own tickets |
| Specifically authorized Admin | See business-wide tickets for their tenant under the approved capability |
| Owner | See business-wide tickets for their tenant and consent to the diagnostic scope |
| Support operator | Read only consented records and fields while an eligible grant is active |

SO-02 evidence: [Owner approval](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7183453601). SO-03 evidence: [Owner approval](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7183522473).

## Dependencies and development requirements

Core identity and membership, tenant and operator authorization, expiry and revocation enforcement, and audit must support consent and access decisions. Modules supply only the approved diagnostic projection. Implementation scope, real-data access and independent security acceptance remain separately gated. Retention follows SO-04 and applicable professional review.

## Acceptance to specify before connected use

Verify own-ticket visibility and explicit Admin access, deny cross-tenant access and non-Owner consent, and preserve the tenant/operator boundary. Verify field and record restrictions, deny writes, enforce the one-hour maximum and require fresh consent for extensions. Verify expiry/revocation and audit evidence, and verify that uploads remain disabled. Link exact source and independent QA evidence for each result.

## Pilot support coverage

The pilot will use agreed Australia/Perth support hours with a named primary and backup contact. Tickets received outside those hours wait until the next staffed window. Agree the exact coverage hours, contacts and acknowledgement/update targets before making external commitments. [SO-01 Owner approval](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7183549959)

## Ticket closure and routine updates

A pilot ticket closes on customer confirmation or manual Support review. There is no automatic idle closure or fixed reopen deadline. Routine updates appear in the app, with optional brief email alerts. Customers sign in to see ticket details. Acceptance must cover both closure routes, reopen handling, email preferences and omission of ticket details from email. [SO-08 Owner approval](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7183592494)

## Pilot support commitment

Support is best-effort during agreed staffed hours. Track response times internally and use pilot results to inform later commitments. Formal SLAs, targets and remedies remain future decisions. [SO-09 Owner approval](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7183606465)

## Founding Partner pilot terms

The pilot includes guided setup, agreed workflow checks and best-effort support. Written terms define exclusions, third-party costs and exit/export. Agree workflows and scheduled feedback with each partner. Discuss missed participation before considering a change to pilot status. Individual terms and onboarding require their own approval and readiness evidence. [SO-06 / D-13 Owner approval](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7184815208)

## Incident authority and communications

The named primary responder or backup may take immediate reversible containment steps within a preapproved action list. Escalate anything outside that list. The named communications approver or backup approves customer-facing updates using verified facts from the incident responder. Before real operations, identify responders, approved actions, communication channels and recovery responsibility. [SO-07 Owner approval](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7184843131)

## Account recovery

Ordinary members use verified identity-provider recovery. The Owner or authorized Admin may help within existing membership permissions. If standard recovery fails for a business Owner, independently verify the request and require two authorized people to approve privileged recovery. Preserve MFA, audit and independent security acceptance. [SO-10 Owner approval](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7184895950)

## Remaining questionnaire sections

| Decision | Blueprint location |
|---|---|
| SO-01 operational details, SO-06 individual terms, future SO-09 commitments | Exact coverage details, partner-specific written terms and future contractual service commitments |
| SO-04, SO-05 | Retention, holds, providers and hosting |
| SO-07 and SO-10 operational details | Incident runbook details and independently verified recovery procedures |

[Canonical Support decisions](https://github.com/aaronpalmer1978-dev/aamaz-erp/blob/59a279c9dd78df5648d1caec2ff98132e83621c0/docs/support-operations/DECISIONS_REQUIRED.md)
