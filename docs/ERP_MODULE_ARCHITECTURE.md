# AAMAZ ERP module and package architecture

Updated 9 November 2026 (Australia/Perth). This is a product and dependency map, not an implemented licensing or installation mechanism.

## Packaging principle

AAMAZ should have one shared platform core and optional business modules. Modules may be licensed or packaged separately later, while using one tenant-aware product, stock, permission and audit foundation. Do not split the data store or duplicate core records just to create a sales package boundary. An installed/entitled module must be enforced in the user interface, API and database; hiding its menu alone is not access control.

The existing `module_key` permissions are user-access boundaries. They are not product licences. Module entitlement, offline activation, billing, grace periods, upgrades and whether modules ship as separate deployable bundles remain future design decisions.

## Proposed packages

| Package | Scope | Depends on |
| --- | --- | --- |
| Shared Core Platform (required) | Business setup; authentication and tenant isolation; role-group defaults plus Owner-granted individual permissions; product/customer/supplier identities; configuration and effective-dated assumptions; audit; module registry/entitlements; import/export and migration tools; backup and recovery controls | None |
| Mod 1 — Production & Inventory (base package) | Product and component catalogue; BOMs/recipes; product costing and price estimates; canonical units; stock balances and movement ledger; reservations; barcode labels; production plans, consumption, output and corrections | Shared Core |
| Mod 2 — POS & Business Transactions | Market calendar, events, bookings and stall details; event stock allocation; market and other-channel POS; online/manual/customer orders; invoices and payments; refunds and returns; cash/EFTPOS takings and variance reconciliation; purchasing and receiving; stocktakes; bank reconciliation | Core + Mod 1; Mod 6 for accounting results |
| Mod 3 — Production Automation | Print/production queues, smart scheduling, printer profiles/capacity and job dispatch | Core + Mod 1 |
| Mod 4 — Social Intelligence & Trends | Social-data imports/connectors; product and market trend analysis; forecasting; campaign and evidence tracking; cross-module dashboards | Core; Mod 1 and/or Mod 2 for ERP data signals |
| Mod 5 — Purchasing Automation | Reorder signals, suggested purchase drafts and purchasing workflow automation; uses the purchasing and receiving records owned by Mod 2 | Core + Mod 1 + Mod 2 |
| Mod 6 — Accounting | Chart of accounts; receivables/payables accounting; journals; P&L and other financial reports; controlled posting, corrections and period close; consumes reconciled transaction and bank data from Mod 2 | Core + Mod 2 |
| Mod 7 — GST & BAS | Tax codes and tax reports; GST reconciliation; BAS preparation/export and review history | Core + Mod 6; source transactions from Mod 2 |
| Mod 8 — Administration & Workspace (candidate only) | Possible home for workspace appearance preferences such as selectable colours; the Owner has suggested this, but has not confirmed Mod 8 scope or whether preferences are per-user or business-wide. | Core |

Online order processing belongs in Mod 2. External store or marketplace connectors can be optional integration add-ons if the Owner later wants to license connectors separately; they must feed the same Mod 2 order records rather than create a parallel inventory or invoice flow.

## Import destinations and workspace appearance

- The Owner wants the Data Import & Export area to ask which ERP workflow a file belongs to. A Social Intelligence import (for example, a Facebook CSV) belongs to Mod 4; a phone POS sales report belongs to Mod 2 Market Reconciliation. A shared Administration screen may route to those importers, but each destination module must own its file contract, validation, permissions and resulting records.
- A complete importer should select a destination, identify/confirm the source format, map columns, validate dates and totals, show duplicate and exception results, preview effects, and require a deliberate import action. Market imports must reconcile to an event/tender and stay non-posting until the business and accounting controls are ready. Social imports should retain source, time range and metric provenance. Do not silently treat unlike exports as the same format.
- The supplied Social Intelligence source archive contains a code-defined Facebook contract `fb-csv-v1`: it accepts Daily or Lifetime exports, requires `Post ID`, `Page ID`, `Publish time`, and `Date`, detects daily dates as `MM/DD/YYYY` and lifetime rows as the literal `Lifetime`, and requires `3-second video views` for Daily or `Views` for Lifetime. The old parser also caps files at 5,000 rows/200 columns, validates numeric metrics and duplicate page/post/period keys, and hashes/resumes imports. This is evidence of legacy behavior, not approval to retain every field or raw row in the new ERP.
- No phone POS CSV schema is present in the source archive. Before implementing import adapters, confirm the specific Facebook export/version and allowed fields/retention, and obtain sanitized header examples for the user's Facebook and phone POS exports. Do not use live customer or payment details in fixtures.
- Selectable program colours under Administration are a user-requested candidate for Mod 8. Decide whether the setting belongs to one user's preferences or the whole business and define accessible contrast before implementation. Keep the default theme usable without Mod 8.

## Cross-package completeness checklist

Before calling any package complete, verify:

1. The user-visible workflow covers setup, normal operation, exceptions, cancellation/correction and history; no screen is only a placeholder.
2. The module has explicit dependencies, feature-entitlement behavior, data ownership, lifecycle states and allowed role actions.
3. Tenant isolation and permissions are enforced in UI, API and database; sensitive changes and operational events are audited transactionally.
4. Money uses decimal arithmetic; stock changes use an append-only, reconcilable ledger; financial posting is balanced and correctable through linked reversals.
5. Synthetic acceptance and reconciliation tests cover success, duplicate commands, authorization, cross-business access, rollback, corrections and dependency-disabled behavior.
6. Migration/export, backup, restore and operational support needs are documented; live imports and external integrations remain separately authorized.
7. Module installation, upgrade, downgrade and entitlement expiry cannot strand data or bypass authorization.

## Current implementation mapping

- Existing app modules are navigation and permission groupings, not independently installable or licensed packages.
- Product, rate, recipe, stock, barcode, production-plan and procurement-plan foundations exist across draft branches/PRs. These are not yet a single accepted release.
- Product Costing, Market POS, Market Events, Market Reconciliation, production automation, Social Intelligence, posted accounting and GST/BAS remain incomplete or placeholders.
- The Owner has confirmed the immediate operational priority is product pricing, stock control and market events. Build dependencies as shared core + Mod 1 + Mod 2, while retaining later package boundaries.
- No package entitlement should be treated as authorization to post stock or money. Market posting, purchasing receiving and accounting/tax posting stay gated until their rules are implemented and tested.

## Owner decisions still needed

- Mod 8's candidate Administration & Workspace scope is unconfirmed; decide whether appearance preferences merit a licensable package or belong in shared Core, and whether colour choices are per-user or business-wide.
- Which exact Facebook export and phone POS CSV formats to support first; provide sanitized example files or header lists. Confirm whether the initial import flow only stages/reconciles data or also creates operational records after preview.
- Whether external online-store/marketplace connectors are included with POS or licensed as separate add-ons; the order-processing lifecycle remains in Mod 2 either way.
- Whether “installable” means separate deployment bundles, optional hosted features, or both; the hosting target and entitlement/licensing model.
- Any offline or grace-period behavior when a licence expires, upgrade compatibility guarantees, and whether module transfers between businesses are allowed.
- The outstanding market posting/approval, event allocation, void/return, tender and accounting rules tracked in `ERP_BACKLOG.md` and `ERP_TRANSACTION_RULE_MATRIX.md`.
