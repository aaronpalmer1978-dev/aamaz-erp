# Pilot support plan

**Synthetic planning only.** AAMAZ Creations is the founding business and primary pilot. Smiddy's 3D Prints is a proposed external Founding Partner and second pilot, not an active tenant. No business account, invitation, partner communication, agreement, data access or import occurs in this assignment.

## Onboarding checklist

| Gate | Evidence needed | Accountable role / current state |
|---|---|---|
| Pilot scope and agreement | Written supported journeys/exclusions, data handling, support channel/hours, participants, exit/export process and partner terms | Owner; pending external onboarding |
| Synthetic environment | Distinct tenant UUIDs/configuration/users, `.invalid` contacts, no copied workbook rows | Implementation lead; planned only by this package |
| Product readiness | Relevant Stage 2/current scope accepted with known limitations; reseller path requires no manufacturing setup | Codex 1/product owner; external evidence required |
| Tenant isolation | Hosted isolated Auth→browser/API→PostgREST/RLS/storage positive/negative tests, including final locations/stocktake contracts | Security/test lead; Codex 2 records hosted and transfer gaps |
| Support capability | Ten workflows rehearsed; named primary/fallback; private notes/attachments verified; public outage route works while app is down | Support lead; not implemented |
| Consent/security | Owner consent/revoke/expiry and operator disable demonstrated; no automatic operator business access | Security lead; not implemented |
| Recovery/release | Verified complete backup/restore, measured target capability, rollback exercise and incident tabletop | Operations/Owner; not established |
| Data authorization | Separate explicit permission before any real Smiddy's data use; approved sanitization/mapping/trial if later needed | Owner and partner; not granted |
| Final go/no-go | Owner records evidence links, residual risks, accepted scope and onboarding authorization | Owner; **NO-GO until gates pass** |

Use proposed labels `SYNTHETIC-AAMAZ-PILOT` and `SYNTHETIC-PARTNER-PILOT`, with contacts `owner-a@pilot.invalid` and `owner-b@pilot.invalid` in future fixtures. They are examples, not created identities. Both tenants get independent tickets, identifiers, prices, permissions and attachment keys, even when visible SKU labels overlap. Partner status supplies neither access to AAMAZ nor operator privileges. Support terms do not imply unlimited bespoke work, delivery dates, third-party cost coverage or a licence grant.

## Practical reporting and feedback loop

Recommended pilot process: agreed one-to-one orientation with synthetic examples; demonstrate Help entry, own history, safe attachment preparation, urgency versus confirmed priority, outage route and consent/revocation. Primary support operator triages during approved hours, names next action and update time, and reviews unresolved blockers with product/operations. Proposed weekly feedback review groups sanitized themes; communicate actual dispositions without promising features. Frequency and coverage need agreement before external participation.

Issue template: `SYNTHETIC | tenant label | app/release | module | expected behavior | actual behavior | minimal reproduction | frequency | impact/workaround | UTC event time and local timezone | safe correlation ID | sanitized attachment | permission to contact | requested priority`. Never request passwords, tokens, entire databases or real customer spreadsheets.

Feedback template: `SYNTHETIC | role/journey | problem and frequency | outcome sought | current workaround/time cost | usability/accessibility/device observations | proposed improvement | acceptable alternative | product disposition/reason | next review`. Keep raw partner feedback private; obtain separate permission for quotations/public attribution.

Incident escalation: customer submits through agreed channel and checks independent status; operator verifies identity without exposing records, assesses P1/SEV1 criteria and pages the named commander/fallback. If the app is down, use the agreed independent contact route; unauthenticated reports can trigger safe infrastructure checks but cannot grant business access or authorize account changes. Do not invent an email address/phone number before the Owner designates it.

## Known-issues register

These are evidence gaps/dependencies, not newly discovered production incidents. No fake issue is represented as an observed defect.

| ID | Known limitation / source | Impact and safe treatment | Exit evidence / owner |
|---|---|---|---|
| PS-01 | Support system is design only | No real support uploads or external service promise | Implement/rehearse support MVP; support lead |
| PS-02 | Codex 2 reports hosted Auth/PostgREST unverified | Local mocks/PGlite cannot establish external readiness | Isolated hosted end-to-end denial/positive controls; security/test lead |
| PS-03 | Accelerator baseline lacks active location/Stage 2 contracts | No accepted cross-tenant transfer/stocktake coverage | Integrate final reviewed contracts and run actual adapters; Codex 1/2 integration owners |
| PS-04 | Recovery/provider/cost capability unverified | AAMAZ 24-hour targets are not demonstrated guarantees | Full restore with measured RPO/RTO; operations/Owner |
| PS-05 | Partner agreement/support/data terms pending | Smiddy's onboarding remains blocked | Signed scope/terms and separate authorization; Owner |
| PS-06 | Retention and operator consent details proposed | No real ticket/attachment collection until policy approval | SO-02/SO-03/SO-04 decisions and enforcement evidence; security/Owner |

For each new pilot issue record: `ID | synthetic tenant | first seen/release | severity | safe reproduction | supported scope | workaround | ticket/development/incident links | owner | next review | fix version | retest evidence | customer disposition | status`. Do not duplicate the canonical ERP development registers; future integration owners reconcile accepted issues there.

## Acceptance support criteria

Before external pilot onboarding, both synthetic tenants must complete submit→reply→resolve→reopen, bug and feature routing, private operator triage, rejected foreign-ticket/file access, notification retry and complete history. Prove staff/Owner distinctions, no internal-note leakage, operator revocation and consent expiry, attachment quarantine, incident paging/fallback and public outage update outside the app. Restore tickets/files/audit without reviving grants or notifications. Demonstrate approved product workflows with final schema and real authenticated transport. Have named support coverage, accepted terms/retention, measured recovery capability and an Owner-signed readiness record.

Product financial/tax/stock safety gates remain in force. No support acceptance grants permission for live imports, postings or production cutover. Additional independent businesses must pass the same gates; AAMAZ defaults and Founding Partner participation are not global support policy.
