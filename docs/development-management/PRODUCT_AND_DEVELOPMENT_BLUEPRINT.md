# MarketNexa Product and Development Blueprint

**Master structure · 26 November 2026 (Perth) · Documentation draft**

MarketNexa is a multi-tenant ERP and POS. AAMAZ Creations is the first pilot business. Smiddy's 3D Prints is a proposed independent Founding Partner pilot. This blueprint maps the full planned product, including deferred capabilities. The linked sources control approved policy, implementation scope, QA and release status.

## Owner priority · Integrated AAMAZ operational ERP

The primary programme is **Shared Core Platform, Mod 1 Production & Inventory, Mod 2 POS & Business Transactions, and Mod 3 Production Automation**. Integrate these for AAMAZ Creations, then conduct controlled pilot acceptance. Defer other development unless essential to a primary workflow or pilot safety. Preserve authorized work already under way, subscription/module boundaries and all security, financial, implementation, migration, hosted, QA, merge, deployment and release gates. [Owner direction](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7184895950)

| Planning package | Requirements and functions | Acceptance checkpoints |
|---|---|---|
| Core foundation | Business setup, profiles, gated invitations, permissions/entitlements, settings, import/export, audit, operational recovery | Verify tenant and action isolation, explicit deny, dated grant/revocation, audit, migration rehearsal and recovery. Keep proposed permission details within approved design scope. |
| Product and stock | Complete Package B product/TPL and supplier catalogue to draft procurement; Package A stocktake adapter and workflow; canonical units, variants, recipes, location stock, transfers and corrections | Verify integration, stock identity and role parity, exact-once effects, stale counts, rollback and real PostgreSQL concurrency. Resolve actual variant defaults and conversion at the affected stage. |
| Orders, purchasing and POS | Customer/supplier, ordering, quote/service/bundle handling, fulfilment, market POS, PO and receipts, invoicing, tender, refunds and reconciliation | Preserve approved posting boundaries; validate stock reservation and fulfilment, receipts and refunds, idempotent event linkage and reconciliation. Resolve required source-event and professional treatment before financial effects. |
| Production automation | Version-pinned recipe plans, equipment/maintenance/roster eligibility, queue, scheduling, dispatch, actual yield and controlled rework/retry | Verify safety and scheduling constraints, partial failure, approved release, stock consumption/output linkage and no duplicate effects. |
| AAMAZ integration and controlled acceptance | Rehearse product-to-stock, order-to-cash, market close, procure-to-receive, stock correction and manufacture-to-fulfil; prove pilot support and recovery | Require compatible integrated source, independent QA, disposable DB evidence, connected auth and isolation, migration/import rehearsal, reconciliation, verified recovery and explicit Owner scope at each restricted gate. |

Accounting and Tax work is limited to the supported source-event interfaces and reviewed treatment necessary for the primary workflows. Support and Operations work is limited to pilot safety and existing approved scope. Confirm each dependency before expanding work.

[Help & Support chapter](./BLUEPRINT_HELP_AND_SUPPORT.md)

## Source map

| Source | What it governs |
|---|---|
| [Module Architecture][arch] and [approved Milestone 2 amendment][m2] | Module names, boundaries and amendments to earlier ownership |
| [Requirements Library][lib] and [Business Rules Register][rules] | Requirements, approved policy, provenance and supersession |
| [Feature Matrix][features] and [Master Development Roadmap][road] | Feature inventory and delivery dependencies |
| [Decisions Required][decisions], [shared CDRs][cdr], [Support decisions][support] and [Issue #34][issue] | Owner decisions and approval evidence |
| [Task Board][board], [Test and Acceptance Register][tests] and [Development Knowledge](./README.md) | Workstream coordination, implementation evidence and acceptance gates |

## Product map

```mermaid
flowchart TB
    Core["Core platform"] --> Inv["Mod 1 · Production & Inventory"]
    Core --> Sales["Mod 2 · POS & Business Transactions"]
    Inv --> Sales
    Inv --> Prod["Mod 3 · Production Automation"]
    Sales --> Prod
    Sales --> Insights["Mod 4 · Social Intelligence & Trends"]
    Inv --> Purchase["Mod 5 · Purchasing Automation"]
    Sales --> Purchase
    Sales --> Ledger["Mod 6 · Accounting"]
    Sales --> Tax["Mod 7 · GST & BAS"]
    Ledger --> Tax
```

Arrows show key inputs. All modules use Core identity, entitlements, user permissions and audit. Mod 5 recommendations feed the existing Mod 2 purchase-order workflow. Mod 3 actual production effects use Mod 1 inventory. Mod 7 owns tax policy and consumes source events for compliance.

## Section and function hierarchy

| Module and purpose | Sections → functions and subfunctions | Boundaries and dependencies |
|---|---|---|
| **Core Platform** · Business setup and common controls | **Business setup** → profile, onboarding, settings, effective-dated rates, identifiers, document templates, workspace and dashboards. **Access** → authentication, membership, invitations, profiles, role defaults, individual overrides, temporary grants, previews, confirmation and audit. **Commercial** → entitlements, subscriptions, trials, recovery/grace, .MNEX, special grants and offline extensions. **Data and integrations** → import templates, dry-run, validation, history and reversal, export, shared jobs, notifications, attachments, file storage and optional connectors. **Operations** → support, incident response, privacy, backups and recovery. | Common identity and controls. Each import destination owns domain validation. Entitlements and member permissions both apply. |
| **Mod 1 · Production & Inventory** · Catalog, costing and physical stock | **Product workspace** → TPL estimates and promotion, commercial SKUs, VARs and options, components, archive and barcode labels. **Costing and recipes** → BOM versions, units and conversions, pricing profiles, yield and material/labour/equipment costs. **Stock Control** → canonical item links, balances, opening stock, reservations, locations, transfer requests/posting, Full/Quick/Custom counts and correction history. **Manufacturing foundation** → configurations, equipment eligibility, plan inputs, material consumption, output, quality and rework. | Owns physical identities and stock effects, including service use and stocktake variances. Mod 2 supplies sales and receipt sources. Mod 3 owns scheduling and dispatch. |
| **Mod 2 · POS & Business Transactions** · Commercial and purchasing transactions | **Directories** → customers, suppliers, supplier products and pack mappings. **Sales** → online/manual orders, history, POS product/service/bundle discovery, quotes, pricing and discounts, tenders, fulfilment, invoices and payments, returns and credits. **Services** → catalog, price state, delivery and optional actual-use capture. **Markets** → opportunity/calendar, application, booking, event creation, allocation, sales review, fees and closeout. **Purchasing** → PO preparation/approval, split receipts, receipt exceptions and bills. **Reconciliation** → tender/provider/bank import, settlement and variances. | Uses Mod 1 stock and sends approved financial source events to Mod 6. Uses Mod 7 tax rules. POS can link to Stock Control. Mod 2 owns the PO, even when Mod 5 supplies a recommendation. |
| **Mod 3 · Production Automation** · Plan, schedule and execute | **Capacity** → printers/equipment, capabilities, operating setup, materials, rosters, maintenance and downtime. **Queue and schedule** → version-pinned plans, approved work, allowed slots, dispatch and exception handling. **Execution** → start, pause, complete, fail, actual yield, partial failure, retry and requeue. **Quality** → safety gates, inspection, rework and escalation. | Consumes Mod 1 recipes and eligibility and Mod 2 demand signals. Stock effects go through Mod 1. Automatic scheduling follows approved work and operating limits. |
| **Mod 4 · Social Intelligence & Trends** · Evidence and decision support | **Import** → staging, CSV mapping, source permissions, review and replay checks. **Analysis** → product attribution, daily/lifetime windows, social and sales trends, campaign evidence, forecast confidence and dashboards. **Outputs** → reviewed insights and controlled exports. | Reads approved Core, Mod 1 and Mod 2 signals. Outputs are advisory. |
| **Mod 5 · Purchasing Automation** · Procurement planning | **Signals** → available/reserved/incoming stock, demand, lead times, supplier minima and price freshness. **Recommendations** → compare suppliers, draft quantities and unit mappings, review and approval. **Handoff** → submit an authorized recommendation into Mod 2's PO workflow. | Depends on Mod 1 stock and Mod 2 supplier/purchasing history. |
| **Mod 6 · Accounting** · Integrated financial ledger and reporting | **Foundation** → chart and mappings, period control, journal drafts and approval. **Posting** → approved event bridge, GL, receivables/payables, bank reconciliation, credit and reversal. **Reporting** → statements, P&L, balance sheet, cash flow, trial balance and close. | Owns double-entry posting. Uses approved source events and Mod 7 tax treatment. Professional approval gates valuation and live financial effects. |
| **Mod 7 · GST & BAS** · Tax rules and compliance | **Tax profile** → entity/group scope, registration, dated rates/classes and jurisdiction packs. **Transaction treatment** → tax determination, immutable snapshots, tax invoices and corrections. **Compliance** → turnover monitoring, GST reconciliation, BAS workpapers, review and export. International tax/FX interfaces require jurisdiction-specific validation. | Consumes Mod 2 sources and reconciles against Mod 6. Core hosts shared tenant and rule infrastructure. |
| **Module 8** · Unassigned | Reserved in the architecture. | Future scope remains an Owner decision if proposed. |

### Cross-product capabilities

- **Help & Support / Operations:** In-app Help, tickets, knowledge base and announcements, with a separate operator console. Expand under Core and link each affected module. Sections include tenant and operator workflows, authority/consent, diagnostic grants and files, coverage, communications, incidents, recovery, privacy, providers and pilot terms.
- **Workforce Management** and **Payroll & Wages:** Separately purchasable planned products. Maintain separate chapters and entitlements without assigning module numbers. Workforce coverage to elaborate includes staff, rosters, time and approvals. Payroll coverage to elaborate includes approved time inputs, wages/pay runs, reporting and financial handoff. Treat detailed scope and jurisdiction-specific requirements as pending source reconciliation. Bundle commercial details remain deferred.
- **Optional integrations and later product scope:** Track external commerce, terminals, shipping, social, files, calendar/email and accounting connectors against their receiving workflows. Record proposed extensions such as portals, CRM, loyalty, stored value, traceability and international expansion under the relevant section with their approval status.

## End-to-end workflow index

| Workflow | Route to expand |
|---|---|
| Business onboarding and access | Core profile and membership → entitlement and permission checks → workspace setup → guided data import → audit and pilot acceptance |
| Product creation to available stock | Mod 1 costing/TPL → sellable product and real variants → recipe/equipment pin → Mod 3 schedule and execution → Mod 1 stock/output and variance |
| Order to cash | Mod 2 order or checkout → Mod 1 reserve/fulfil as applicable → Mod 2 tender, invoice or settlement → Mod 6 approved event posting and Mod 7 compliance |
| Market to reconciled takings | Mod 2 opportunity and booking → event allocation → product/service/bundle sale → close and variance review → accounting handoff |
| Reorder to supplier payment | Mod 1/2 signals → Mod 5 draft recommendation → Mod 2 PO, receipts and bill match → Mod 6 payable and settlement → Mod 7 tax reconciliation |
| Physical count and correction | Mod 1 count creation → authorized count/submit → Owner/Admin review or recount → approved posting → linked correction and traceable effect |
| Insight to decision | Mod 4 authorized import → attribution and analysis → human review → advisory output |
| Ticket to closure | Core Support ticket → authorized visibility → triage → Owner-approved diagnostics when eligible → reply/resolve → retention and audit |
| Workforce to wages | Workforce approved time → separately entitled Payroll processing → approved accounting handoff. Detailed workflow remains to be validated. |

```mermaid
flowchart LR
    Create["Owner/Admin opens count"] --> Count["Authorized Staff count and submit"]
    Count --> Review["Owner/Admin reviews"]
    Review -->|Recount| Count
    Review -->|Approve| Post["Owner/Admin posts"]
    Post -->|Correction needed| Fix["Linked correction"]
```

```mermaid
flowchart LR
    Order["Order or POS sale"] --> Fulfil["Stock or service fulfilment"]
    Order --> Tender["Tender and reconciliation"]
    Fulfil --> Event["Approved source event"]
    Tender --> Event
    Event --> Ledger["Accounting and tax outputs"]
```

These diagrams describe functional handoffs. The module chapters will document event timing, exceptions and approvals at each step.

## Decision and acceptance map

| Area | Approved baseline to carry forward | Open decisions and acceptance dependencies |
|---|---|---|
| Core | PERM-01–05, protected actions, explicit deny, Owner-only permission administration, entitlements separate from permissions. CDR-20261117-001 emergency caps approved. | Action-specific defaults and sensitive confirmations where still material, lawful retention, D-12/13/14/20 choices. Verify tenant and permission parity, expiry/revocation, audit and recovery. |
| Mod 1 | D-08, D-18, D-30 and Stocktake Option A. One canonical balance per tracked item/location and linked corrections. | D-24/26/32/34/35/38/41 where still open. Verify UOM, stale review, exact-once stock effect, audit rollback, isolation and real PostgreSQL concurrency. |
| Mod 2 | Approved D-04/15/17 rules and Services $0/Quote required. Approved GBM example remains tenant-specific. | D-07 and D-33, grouped durable POS and Services scope. Verify checkout/refund/receipt retries, review authority, inventory and event linkage and reconciliation. |
| Mod 3 | D-16 approval before retry release, eligibility before scheduling, controlled physical start. | D-36/37/39/40 and affected D-38 rules. Verify pinning, allowed time windows, material/equipment constraints, partial failures, rework and no duplicate effects. |
| Mod 4 | D-09 privacy and advisory-only insights. Preserve documented D-10 decisions. | Remaining D-10/28/31 choices. Verify replay-safe imports, access, attribution, accurate denominators and reviewed export. |
| Mod 5 | Recommendations and draft planning use the single Mod 2 purchasing workflow. | D-42 and forecast choices. Verify unit mapping, transparent assumptions, authorization and idempotent handoff. |
| Mod 6 | Integrated architecture under D-11, balanced journals, linked corrections and source-event deduplication. | D-05/07/38 and professional sign-off. Verify source-to-ledger reconciliation, balance, reversals and period boundaries. |
| Mod 7 | Advisory monitor, verified registration facts before tax activation and effective-dated treatment. | D-06A/B, international packs and professional approval. Verify unknown facts, version dates, rounding, transaction snapshots and period reconciliation. |
| Support | Hybrid Support model. SO-02 ticket visibility and diagnostic consent approved. | SO-01 and SO-03–10. Verify tenant/operator authorization, privacy, expiry/revocation, audit and readiness before real data. |
| Workforce and Payroll | Separate subscriptions and entitlement boundaries. | Reconcile detailed requirements, permissions and professional payroll rules. Verify cross-module data minimization, permission and entitlement parity and approval boundaries. |

## Chapter template and questionnaire placement

Each module chapter will expand this master map in the same order:

1. Purpose, owner, boundaries and source references.
2. Sections → functions → subfunctions, with status and canonical requirement references.
3. Workflow diagrams, actors, decisions, exception paths and data handoffs.
4. Dependencies and ownership of source records, effects and corrections.
5. Approved rules with source links.
6. Remaining Owner decisions at the affected function using the existing ID and approval record.
7. Permission matrix for viewing, creating, editing, approving, posting, reversing and administering sensitive actions.
8. Development requirements and separate implementation authorization reference.
9. Testing, acceptance evidence and environment scope.
10. Release dependencies and evidence still required.

The first questionnaire placements are **Mod 2 → Sales → Services → Price state** ([approved][serviceapproval]), **Core → Commercial → Offline access → Emergency extensions** ([approved][cdrapproval]), and **Core → Help & Support → Tickets → Visibility and diagnostic consent** ([SO-02 approved][so02]). The next Support form belongs at **Core → Help & Support → Diagnostics → Grant scope, duration and files** (SO-03).

Use the blueprint for review and printing. The canonical registers and Issue #34 remain the evidence for decisions. Business approval, implementation authorization, independent QA and release authorization remain separate. Expand each chapter as its questionnaires and requirements are reconciled with Development Management.

[arch]: https://github.com/aaronpalmer1978-dev/aamaz-erp/blob/codex/marketnexa-development-planning-20261117/docs/ERP_MODULE_ARCHITECTURE.md
[m2]: https://github.com/aaronpalmer1978-dev/aamaz-erp/blob/codex/marketnexa-development-planning-20261117/docs/requirements/MARKETNEXA_MILESTONE_2_REQUIREMENTS_AMENDMENT_2026-11-10.md
[lib]: https://github.com/aaronpalmer1978-dev/aamaz-erp/tree/f4f9e78337343c4b6839e35a039a34835512cdd9/docs/requirements/library
[rules]: https://github.com/aaronpalmer1978-dev/aamaz-erp/blob/codex/marketnexa-development-planning-20261117/docs/BUSINESS_RULES_REGISTER.md
[features]: https://github.com/aaronpalmer1978-dev/aamaz-erp/blob/codex/marketnexa-development-planning-20261117/docs/MODULE_FEATURE_MATRIX.md
[road]: https://github.com/aaronpalmer1978-dev/aamaz-erp/blob/codex/marketnexa-development-planning-20261117/docs/MASTER_DEVELOPMENT_ROADMAP.md
[decisions]: https://github.com/aaronpalmer1978-dev/aamaz-erp/blob/codex/marketnexa-development-planning-20261117/docs/requirements/DECISIONS_REQUIRED.md
[cdr]: https://github.com/aaronpalmer1978-dev/aamaz-erp/blob/f4f9e78337343c4b6839e35a039a34835512cdd9/docs/requirements/library/CODEX_DECISION_REQUESTS.md
[support]: https://github.com/aaronpalmer1978-dev/aamaz-erp/blob/59a279c9dd78df5648d1caec2ff98132e83621c0/docs/support-operations/DECISIONS_REQUIRED.md
[issue]: https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34
[board]: https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/67
[tests]: https://github.com/aaronpalmer1978-dev/aamaz-erp/blob/codex/marketnexa-development-planning-20261117/docs/TEST_AND_ACCEPTANCE_REGISTER.md
[serviceapproval]: https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/49#issuecomment-7183391707
[cdrapproval]: https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7183421189
[so02]: https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7183453601

[Phase 1 · AAMAZ Operational ERP](./PHASE_1_OPERATIONAL_ERP.md) is the primary development programme for Shared Core and Modules 1–3. It contains the function progress register, proposed Codex launch sequence, workflow acceptance and pilot readiness.
