# MarketNexa Milestone 2 — Approved Architecture and Requirements Amendment

**Date:** 10 November 2026 (Australia/Perth)
**Status:** Owner-approved requirements clarification; documentation only. The attached Milestone 2 v1.0 remains a candidate baseline and should be consolidated with this amendment before it is treated as a signed baseline.
**Scope:** Universal Products, Services, Bundles & Offers, canonical inventory, custom stocktakes, locations/transfers, approvals and integrated accounting boundaries. This amendment does not authorize implementation, migrations, tests, live postings or deployment.

## 1. Product architecture and ownership

MarketNexa is a universal multi-tenant ERP/POS. AAMAZ Creations is the first pilot tenant, not the global operating template. The visible POS sections are **Products**, **Services**, and **Bundles & Offers**, sharing checkout, tender and transaction history while preserving typed sale lines and fulfilment.

- **Mod 1 — Production & Inventory** owns physical inventory identities, location balances/movements, Stock Control templates/sessions, stock variance and transfer posting.
- **Mod 2 — POS & Business Transactions** owns product/service/bundle sales, tenders, fulfilment events, orders, purchasing and market reconciliation evidence. A POS page may link to a Stock Control session; it does not own another stocktake ledger.
- **Mod 6 — Accounting** owns the integrated double-entry ledger and financial reports. It consumes approved source events once.
- **Mod 7 — Tax** owns tenant-specific effective-dated tax rules and compliance outputs.

Every product, bundle component and service consumable references the same tenant-owned canonical physical inventory UUID when it represents the same item. Neither a service, bundle nor AAMAZ profile creates a competing stock balance.

## 2. Requirements retained or superseded

Existing identifiers remain traceable. The following replacement wording supersedes earlier machine/prize-only wording in M2-016, M2-025, M2-028–030 and M2-113/114. It does not delete the historical M2 decisions. GBM is retained as an AAMAZ acceptance example.

### M2-016 — General POS stocktakes

**Replacement:** Stock Control owns Full, Partial and Custom stocktake templates, count sessions, review, approval, posting and corrections. POS may open or link to an authorized stocktake/service reconciliation. POS must not create a separate general stocktake or inventory ledger. A submitted count is non-posting.

### M2-025 — Bundles and promotional pricing

**Replacement:** Support tenant-configurable fixed bundles, quantity/multi-buy and mix-and-match offers, product/service packages, time-limited and market-specific offers, clearance discounts, gift cards and prepaid service vouchers. Preserve typed component identity/quantity, sale-time price/discount/tax snapshots, eligibility and limits. Physical components follow their own fulfilment rules; service components follow their service rules. Discounts create no stock movement. Gift cards and vouchers require separate stored-value/entitlement lifecycles, not ordinary stock bundles. Revenue is recognized once under approved financial policy.

### M2-028 — Service sales

**Replacement:** Tenants may create, price, activate, archive and sell any number of services. A service may have zero or more physical consumables. Record its POS sale/tender once; service sale does not imply consumable usage. Do not require machine, ball colour, prize selection, physical token custody or handover fields.

### M2-029 — Service consumable accountability

**Replacement:** Configure actual-consumable capture per item at POS/issue, before delivery, at completion or later through Stock Control; mixed timing is supported within one service. Expected quantities are advisory only. Service usage is separate from service revenue. Optional equipment/token custody cannot create revenue, stock deduction or stored-value liability.

### M2-030 — Service and market reconciliation

**Replacement:** Keep product sales, bundle component issue, service sales/fulfilment, actual consumables, tender, fees and variances separately identifiable. Reconcile actual physical counts against all verified additions, transfers, returns and known non-service outflows. A match between service quantity and count-derived usage is evidence, not proof. Unattributed differences remain visible for Owner/Admin review; no sale or movement is fabricated.

### M2-113 — Universal services engine

**Replacement:** Provide tenant-configurable service definitions/prices and zero or more consumable rules per service, all linked to canonical inventory identities. Sale revenue is recorded once; actual usage is a separate, auditable and idempotent transaction. GBM is one optional AAMAZ service profile, not a universal subsystem.

### M2-114 — Stocktake-linked consumable reconciliation

**Replacement:** Stock Control may create reusable templates from service consumable lists by copying item identities only. A count worksheet is non-posting. Reconciliation accounts for every relevant stock movement and produces reviewed service-use or inventory-variance candidates. Owner/Admin approval with a mandatory comment selects exactly one classification per quantity. Posting is idempotent; corrections are linked and audited.

## 3. New requirement identifiers

The original M2-001–115 identifiers remain unchanged. These additions extend the sequence; they do not renumber previous requirements.

### M2-116 — Tenant-configurable locations and atomic transfers

Every tenant starts with one default stock location and may enable more. Location names and use are tenant configuration. Staff with transfer permission may draft and submit a transfer; submission does not change stock. Only Owner/Admin may approve/post. Validate source availability and tenant/location identity. Debit source and credit destination atomically, preserve total business quantity/value, prevent duplicate posting, and retain audit/correction history. Transfers do not create sales or revenue.

### M2-117 — Approved stocktake variances and service attribution

No unexplained variance is auto-accepted. Owner/Admin approval requires an explanatory comment. Classify the effect as inventory adjustment unless Owner/Admin explicitly identifies and approves it as service consumption. If a quantity cannot be attributed among services, label it Unattributed/Unexplained until reviewed. Never post the same quantity as both a variance and service usage. A correction is a separate linked audited transaction.

### M2-118 — Integrated accounting source-event contract

Mod 2 owns operational sales, tenders, service fulfilment, consumable usage evidence, returns and purchasing source events. Mod 6 consumes each approved event once into the integrated double-entry ledger. Revenue, component cost, service cost, inventory adjustment, transfer, tax and settlement remain distinguishable. Journals balance, are idempotent and are corrected through linked entries. Tax and valuation follow approved tenant policies; no operational source event may be duplicated to create accounting effect.

## 4. GBM tenant example

AAMAZ sells 70 GBM Token services at $3 through POS ($210 service sales). POS creates no prize movement and requires no actual-play, ball, prize, loading or token-custody fields. AAMAZ later opens a saved Stock Control count for GBM prizes. With 150 opening Flexis, 20 known individual sales, no other applicable movement and 52 counted at close, 78 is a potential consumable quantity. If 78 GBM services were sold, display the match as evidence only. Owner/Admin reviews and comments, then approves one inventory adjustment or one service-consumable movement. Never post both; no second sale or revenue is created.

This scenario uses AAMAZ tenant settings (including $3 price and, where applicable, the previously approved $1.20 eligibility threshold). Other tenants need not use GBM, prizes, tiers, machines, tokens, 3D printing or AAMAZ identifiers.

## 5. D-08, D-18, D-30 and D-11 status

- **D-08 — Approved:** no automatic acceptance or numeric tolerance for unexplained variance. Owner/Admin approval requires a comment and one effect classification.
- **D-18 — Approved for stocktake/service usage:** staff with permission save counts; authorized staff submit; only Owner/Admin approve/post/reject/return. Pre-post is non-posting. Other action-specific role defaults remain open only where not already resolved.
- **D-30 — Approved and clarified:** one default location per tenant; Owner/Admin alone may create, rename/edit or deactivate locations. Authorized staff may view locations and request/submit transfers; only Owner/Admin may approve/post transfers. Creating or editing a location has no stock effect. Atomic transfers preserve the tenant total and are audited. The current local feature branch implements this through forward-only migration 038 and the API/UI; acceptance status is tracked in the current development registers.
- **D-11 — Approved architecture:** MarketNexa requires full integrated Xero-style accounting. This does not resolve accountant-dependent choices under D-05 (basis/valuation/COGS/close), D-06B (registered tax/BAS) or D-07 (refund/payment/settlement exceptions). AAMAZ remains not GST registered until verified.

## 6. Acceptance criteria and implementation dependencies

1. Verify tenant isolation and permissions across two synthetic tenants for services, items, templates, locations and transfer/reconciliation records.
2. Prove a retail product, bundle component and service consumable share one physical inventory identity without duplicate balances.
3. Exercise all service capture timings, including mixed timing; suggested usage alone never posts.
4. Create/version/edit/duplicate/archive templates; distinguish blank from zero; preserve units and item snapshots; allow draft edits and keep submitted snapshots immutable.
5. Reconcile counts after retail sales, bundle issue, receipts, transfers, returns and earlier service usage. Unexplained differences remain flagged.
6. Owner/Admin approval requires a comment; unauthorized and duplicate posting attempts fail. Service usage and inventory variance cannot double-post.
7. Location transfers are atomic/idempotent; source and destination legs net to zero business-total change.
8. Corrections reference the posted source; audit rollback is atomic. Negative stock is rejected.
9. POS service sale revenue is recorded once; service usage, bundle component movements and stored-value events do not create duplicate revenue.
10. Integrated accounting acceptance requires balanced, idempotent journals and distinct source classifications; no live posting until D-05/D-06B/D-07 are resolved and approved.

Dependencies: migration 037 canonical item UUID → forward-only location extension → Stock Control templates/approval → typed POS/services and inventory fulfillment → service-use reconciliation → Mod 6 event bridge / Mod 7 tax snapshots. Existing migrations 001–037 remain unchanged.

## 8. Stored-value decision gate

Fixed bundles, discounts and product/service packages can be developed without a gift-card ledger. Gift cards and prepaid service vouchers must remain disabled until D-33 resolves liability recognition, revenue/tax timing at issue versus redemption, expiry/transferability, partial redemption, refund/cancellation, lost credentials, breakage/unredeemed balance treatment and exception authority. The technical design must use separate immutable issue, redemption, fulfilment and cancellation events and derive balances from them; it must never duplicate revenue or directly edit a stored balance. D-33 is a policy gate, not a blocker to ordinary bundles/offers.

## 7. Implementation status

- Migration 037: canonical tenant physical-item identity is present locally for the single-location model; no GBM-specific SQL.
- Current backend/frontend/migrations: no GBM-specific runtime workflow, universal Services Engine or custom template manager was found in this review.
- Stocktake: selected-item foundation only; template and Owner/Admin final workflow are not complete.
- Locations/transfers: approved design only; schema/API/tests absent.
- Accounting: account catalog and balanced journal drafts exist; posted GL, event bridge, AR/AP, bank reconciliation and statements are incomplete.

### 9. Stage 1 implementation addendum — 10 November 2026

The following supersedes the earlier implementation-status statements in sections 5 and 7 for the authorized location/transfer Stage 1 only. It does not authorize or claim completion of stocktake templates, services, POS, accounting or later stages.

- Forward-only migration `202611100038_stock_locations_and_transfers.sql` adds tenant-owned locations, location balances and audited transfer requests/movements while preserving migration 037.
- Location create/rename/deactivate is enforced as Owner/Admin-only in FastAPI and database RPC. Staff and Managers are denied by database permission checks; location management creates no quantity. Default locations cannot be deactivated and locations with stock or open transfers cannot be deactivated.
- Authorized staff may view location data and may draft/submit transfers only with the required inventory action grant. Submission changes no stock. Owner/Admin alone may approve/post, reject, return or create a correction draft.
- Local synthetic PGlite and API permission evidence is recorded in `tests/database/stock-locations-transfers.test.mjs` and `tests/test_inventory_locations.py`. PGlite is sequential and does not establish independent-session PostgreSQL concurrency or hosted Supabase behavior.
