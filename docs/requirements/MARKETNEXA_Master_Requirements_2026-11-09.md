# MARKETNEXA
## Commercial Market Vendor Business Management Platform
### Master Product Requirements, Architecture and Development Handover
**Date:** 9 November 2026
**Status:** Approved product direction; implementation subject to repository audit
**Working name:** MarketNexa — provisional pending trademark and domain clearance
**First operating tenant:** AAMAZ Creations

> **Owner-approved correction dated 10 November 2026:** Apply [MarketNexa Milestone 2 Requirements Amendment](MARKETNEXA_MILESTONE_2_REQUIREMENTS_AMENDMENT_2026-11-10.md) wherever this earlier master document differs. It generalizes Products, Services, Bundles & Offers, places stocktake ownership in Stock Control, makes GBM an optional AAMAZ service profile, approves D-08/D-18/D-30 rules and confirms the integrated accounting architecture. The amendment updates requirements only and does not authorize implementation.

---

# 1. INSTRUCTIONS TO CODEX

This document consolidates the owner's approved product vision, business requirements, architecture decisions, security restrictions and implementation priorities.

**Do not immediately rewrite or replace the existing application.**

First:

1. Inspect the existing repository, database migrations, backend, frontend, tests and documentation.
2. Determine what is already implemented, partially implemented, untested or missing.
3. Preserve working code, existing migrations, approved security restrictions and completed milestones.
4. Compare the current implementation with this handover.
5. Identify architectural gaps, conflicts, dependencies and migration risks.
6. Update the permanent development registers.
7. Prepare a phased implementation plan with clear acceptance tests.
8. Present the findings and proposed first implementation stage for owner approval.

Do not claim that requirements have been implemented merely because they have been documented.

Do not modify the live AAMAZ Google Sheets ERP.

Do not deploy production database changes or enable live accounting postings without the appropriate approval.

**Development delivery rule:** Provide complete replacement files when modifying scripts or source files, not isolated snippets or patch fragments. Preserve the existing Git history and use reviewable commits.

---

# 2. PRODUCT IDENTITY AND PURPOSE

## 2.1 Working name

MarketNexa

Proposed positioning:

**From Market Stall to Business Success.**

This is a working name only. It has not been commercially cleared.

Do not prematurely rename existing repositories, package identifiers, Supabase projects or database objects merely to reflect the working name.

## 2.2 Product purpose

MarketNexa is a commercially licensable, multi-tenant business management platform designed primarily for market vendors.

It must help businesses manage the full market-vendor lifecycle:

- Discover and track market opportunities.
- Manage event applications, submissions and bookings.
- Record stall fees, deadlines and organiser communications.
- Purchase supplies and manage suppliers.
- Create products and calculate selling prices.
- Track raw materials, components, finished products and stock.
- Manage production and replenishment.
- Prepare stock and equipment for market events.
- Process market sales.
- Reconcile market revenue, fees, expenses and stock.
- Analyse product demand and market performance.
- Build and improve an online presence.
- Analyse social media performance, product trends and forecasts.
- Expand into customer orders, online sales and retail.
- Manage business finances and accounting.

The software must be approachable for a new market vendor while remaining capable of supporting a growing business.

## 2.3 Primary customers

- Market stallholders.
- Handmade-product businesses.
- Craft sellers and artists.
- 3D printing businesses.
- Candle, wax and resin businesses.
- Laser engraving and personalised-gift businesses.
- Clothing and sublimation businesses.
- Small manufacturers.
- Resellers and retail traders.
- Other small businesses operating through markets and additional sales channels.

Do not assume that all businesses manufacture products.

A reseller should be able to use MarketNexa without configuring machinery or production processes.

## 2.4 Commercial design principles

- Market-vendor-first workflows and navigation.
- One integrated business platform.
- Multi-tenant architecture.
- Industry-neutral core functionality.
- Optional advanced functionality where genuinely needed.
- Configurable pricing, costing, equipment and business rules.
- Strong permissions and tenant isolation.
- Auditability and historical financial integrity.
- Business-specific tax configuration.
- Ability to expand from markets into online and retail channels.
- AAMAZ is the first real-world tenant, not the definition of the product.

---

# 3. MARKET EVENTS AND BOOKING MANAGEMENT

This is a primary differentiator for MarketNexa.

## 3.1 Market event calendar

Provide a calendar showing:

- Potential markets.
- Applications being prepared.
- Applications submitted.
- Awaiting decisions.
- Approved bookings.
- Rejected or cancelled applications.
- Confirmed upcoming events.
- Completed events.
- Application deadlines.
- Payment deadlines.
- Preparation milestones.

Support calendar, list and status views.

## 3.2 Market event records

Each event should support:

- Event name and organiser.
- Venue and location.
- Event date and operating hours.
- Setup and pack-down times.
- Application opening and closing dates.
- Application submission date.
- Booking status.
- Approval/rejection status.
- Stall allocation and dimensions.
- Stall fees and deposits.
- Payment due dates and payment status.
- Insurance and permit requirements.
- Organiser contact information.
- Attachments and notes.
- Expected attendance and sales targets.
- Weather or market conditions where available or entered.
- Actual attendance and event performance.

## 3.3 Applications and submissions

Track:

- Application requirements.
- Required documents.
- Submission status.
- Follow-up dates.
- Approval decisions.
- Waitlists.
- Rejected applications.
- Resubmissions.
- Booking confirmations.

Initial implementation may use manually entered market opportunities and application tracking.

Future market discovery, organiser integrations and automated submissions should be supported architecturally, but must not be assumed available or automatically performed.

## 3.4 Reminders

Support reminders for:

- Application deadlines.
- Booking confirmations.
- Stall payments.
- Insurance renewals.
- Market preparation.
- Packing.
- Outstanding reconciliation.

Notifications must be configurable and must not claim delivery until the notification service confirms it.

---

# 4. SUPPLIERS, PURCHASING AND STOCK CONTROL

MarketNexa must manage both purchased finished goods and materials used to manufacture products.

## 4.1 Supplier management

Support:

- Supplier records.
- Supplier contact details.
- Supplier product catalogues.
- Supplier SKUs.
- Purchase prices.
- Purchase units.
- Lead times.
- Minimum order quantities.
- Preferred suppliers.
- Purchase orders.
- Partial receipts.
- Supplier returns.
- Supplier invoices and bills.
- Purchase price history.

Examples include filament, wax, resin, timber, vinyl, fabrics, packaging, hardware, blank shirts, cups and finished resale products.

No material category should be hardcoded to a specific industry.

## 4.2 Inventory types

Support configurable inventory classifications such as:

- Raw materials.
- Consumables.
- Components.
- Work in progress.
- Finished products.
- Purchased resale products.
- Packaging.
- Non-stock services.
- Reusable operating equipment and supplies.

The business must be able to define additional classifications where appropriate.

## 4.3 Inventory functions

- Stock on hand.
- Stock available.
- Stock reserved.
- Stock allocated to markets.
- Stock in production.
- Stock movements.
- Stocktakes.
- Adjustments.
- Damaged and quarantined stock.
- Supplier receipts.
- Production consumption.
- Finished-goods receipts.
- Market stock allocation and returns.
- Reorder points and replenishment recommendations.

Prevent negative stock in normal controlled transactions.

Use atomic reservations and idempotent inventory movements.

Do not deduct the same inventory more than once.

## 4.4 Purchasing discrepancies

Preserve the approved controls:

- Partial supplier receipts are supported.
- Damaged goods may be quarantined.
- Discrepancies require appropriate approval.
- Supplier bills must be matched against purchase orders and receipts where applicable.
- Variances require owner approval under the initial policy.
- Every adjustment must be auditable.

## 4.5 Supplier imports

Design for CSV and spreadsheet supplier catalogue imports.

Future supplier integrations should use adapters rather than hardcoded website-specific logic.

Supplier pricing must retain its source, currency, unit and effective date.

---

# 5. UNIVERSAL COST LIBRARY

The basic MarketNexa platform must include one universal costing system.

Do not create separate fundamental costing engines for 3D printing, candle making, laser engraving, sublimation or other industries.

## 5.1 Custom cost definitions

A business can create its own cost definitions using:

- Cost name.
- Category.
- Unit of measurement.
- Rate per unit.
- Rate source.
- Optional description.
- Effective date.
- Active/inactive status.

Example:

Cost name: PLA Filament
Unit: Kilogram
Rate: $35.00

Other examples:

- Electricity per kWh.
- Labour per hour.
- Wax per kilogram.
- Resin per gram.
- Vinyl per metre.
- Ink per millilitre.
- Packaging per item.
- Machine time per hour.
- Outsourced work per job.

## 5.2 Starter library

Provide optional predefined costs and measurement units.

Categories should include:

- Materials.
- Labour.
- Utilities.
- Equipment.
- Packaging.
- Overheads.
- Outsourced services.
- Other.

These are editable templates, not compulsory charges.

## 5.3 Measurement units

Support standard units for:

- Quantity.
- Weight.
- Volume.
- Length.
- Area.
- Time.
- Energy.
- Batch.
- Custom business-defined units.

Support compatible unit conversions.

For example, vinyl purchased per metre may be consumed per centimetre.

## 5.4 Rate sources

Support:

1. Manual rates.
2. Inventory-linked rates.
3. Calculated rates.

Examples:

Electricity = kWh consumed × electricity rate.

Machine time = operating hours × machine hourly rate.

Labour = labour hours × labour rate.

Inventory-linked costs must follow a defined costing policy rather than blindly using the latest supplier price.

Preserve historical cost rates and costing snapshots.

---

# 6. PRICING PROFILES

Each business must be able to create unlimited reusable pricing profiles.

A pricing profile defines which costs and calculations apply to a product or production process.

Examples for AAMAZ:

- 3D Printed Products.
- Gift Balloons.
- Heat Press Shirts.
- Sublimation Products.
- General Craft Products.

Examples for other tenants:

- Candle Making.
- Resin Products.
- Laser Engraving.
- Jewellery.
- Soap Making.
- Purchased Resale Products.

## 6.1 Profile functionality

- Select cost definitions from the shared Cost Library.
- Define required and optional cost inputs.
- Set quantities and allocation rules.
- Include equipment and labour where applicable.
- Support batch quantities and finished-unit yields.
- Support wastage.
- Support multiple production operations.
- Allow one product to combine multiple processes.
- Reuse profiles across products.
- Permit controlled product-specific overrides.
- Preserve profile versions.

## 6.2 Pricing calculations

Calculate:

- Material costs.
- Labour costs.
- Equipment costs.
- Electricity and utilities.
- Packaging.
- Overhead allocations.
- Other applicable costs.
- Batch cost.
- Finished-unit cost.
- Suggested selling price.
- Markup.
- Gross margin.
- Estimated profit.
- Wholesale pricing where configured.

Distinguish markup from gross margin.

Allow the authorised user to select the final selling price.

Use decimal-safe financial calculations and documented rounding rules.

Avoid double-counting shared costs.

Management costing and accounting inventory valuation must remain separate concepts.

---

# 7. EQUIPMENT LIBRARY AND MACHINE SPECIFICATIONS

MarketNexa must allow each tenant to register its own equipment.

Examples:

- 3D printers.
- Laser engravers.
- CNC machines.
- Heat presses.
- Sublimation equipment.
- Sewing machines.
- Cutting machines.
- Other production equipment.

## 7.1 Equipment records

Support:

- Equipment ID.
- Name and nickname.
- Manufacturer and model.
- Equipment category.
- Active/inactive status.
- Production capabilities.
- Supported materials.
- Maximum working dimensions or capacity.
- Power consumption.
- Hourly operating cost.
- Setup time.
- Maintenance requirements.
- Operating availability.
- Optional technical specifications.
- Optional custom attributes.

The system must support equipment-specific technical information without hardcoding every possible machine type into the shared database schema.

## 7.2 Product-specific equipment eligibility

When costing a product, the owner can select multiple machines capable of producing it.

A machine being generally capable of a task does not automatically make it suitable for every product.

Validate relevant restrictions such as:

- Product dimensions.
- Required materials.
- Machine capabilities.
- Colour or process requirements.
- Capacity.
- Safety and operating restrictions.

Each eligible machine may have different:

- Production time.
- Material consumption.
- Material waste.
- Batch yield.
- Setup time.
- Electricity consumption.
- Operating cost.

These values must be stored against the relevant product/task/machine combination, not only against the machine itself.

---

# 8. MULTI-MACHINE PRODUCTION COST COMPARISON

Use Cyber Spider as an AAMAZ acceptance-test example.

A Cyber Spider may be producible on several different printers.

The owner must be able to tick which printers are eligible and nominate one as preferred.

The system compares each eligible machine's:

- Estimated time.
- Material usage.
- Waste.
- Energy cost.
- Equipment cost.
- Finished yield.
- Estimated cost per unit.

The lowest-cost machine may not be the fastest or lowest-waste machine.

Provide comparison views for:

- Lowest estimated cost.
- Fastest estimated production.
- Lowest material waste.
- Preferred machine.
- Alternative eligible machines.

Allow the same comparison mechanism for laser engravers, CNC machines, presses and other equipment.

Do not assume fixed machine speeds independent of product, material or process settings.

---

# 9. DEFAULT MACHINE SELECTION STRATEGY

**Approved default: Preferred Machine First.**

## 9.1 Selection rules

1. Load the product's production tasks.
2. Identify approved eligible equipment.
3. Validate mandatory capability restrictions.
4. Evaluate the preferred machine first.
5. Check availability, operating windows, maintenance, materials and deadline.
6. If suitable, recommend the preferred machine.
7. Otherwise evaluate approved alternatives.
8. Apply the tenant's fallback policy.
9. Record the proposed machine and estimated costs.
10. Apply required approvals before confirming production.

## 9.2 Default fallback

Recommend an approved alternative that can meet the deadline.

If several alternatives qualify, use the tenant's configured secondary priority.

Do not silently assign an ineligible machine.

If no machine qualifies, hold the job for review.

## 9.3 Owner approvals

Initially:

- Owner approval is required for substitution on confirmed production jobs.
- Draft jobs may receive alternative recommendations.
- No automatic physical machine start.
- No silent changes to confirmed production assignments.
- No automatic customer price change.
- Delegated approvals require explicit permissions.
- Cost-variance tolerances must be configurable.
- Initial automatic approval tolerance is zero until explicitly configured.

## 9.4 Pricing snapshots

Preserve:

- Original pricing profile.
- Cost definitions and rates.
- Preferred machine.
- Selected production machine.
- Estimated time.
- Estimated material consumption.
- Waste.
- Yield.
- Estimated unit cost.
- Quoted selling price.
- Approvals and changes.

Actual production results must be recorded separately.

---

# 10. SMART PRODUCTION AND REPLENISHMENT

The production system must support both manufacturing businesses and businesses that purchase stock for resale.

## 10.1 Demand sources

Generate replenishment requirements from:

- Customer orders.
- Online orders.
- Retail demand.
- Upcoming markets.
- Market stock targets.
- Historical sales.
- Demand forecasts.
- Manual stock requirements.

## 10.2 Manufacturing workflow

Support:

- Production requirements.
- Draft production jobs.
- Approved production jobs.
- Production tasks and operations.
- Material requirements.
- Equipment eligibility.
- Smart scheduling.
- Production start and completion.
- Partial completion.
- Failed production.
- Waste and scrap.
- Rework and retries.
- Finished stock receipt.

## 10.3 Scheduling

Consider:

- Approved eligible equipment.
- Preferred machine.
- Machine availability.
- Production duration.
- Maintenance.
- Operating windows.
- Staff availability.
- Material availability.
- Job priority.
- Customer due dates.
- Upcoming market dates.

Support configurable business operating schedules.

AAMAZ-specific roster restrictions must remain tenant configuration.

## 10.4 Failed production

Preserve the approved rule:

A failed quantity may generate a linked draft retry requirement.

Approval is required before release.

After approval, the retry may be scheduled automatically, subject to availability and constraints.

Never automatically start physical equipment.

Track actual consumption, failed quantity and good yield accurately.

## 10.5 Reseller workflow

Businesses that do not manufacture should receive purchasing and stock-replenishment recommendations rather than being forced into production queues.

---

# 11. MARKET PREPARATION

For each confirmed market event, support:

- Market-specific stock targets.
- Stock allocation.
- Packing lists.
- Equipment checklists.
- Required permits and documents.
- Setup requirements.
- Staff or helper assignments.
- Expected expenses.
- Expected revenue.
- Transport and logistical notes.
- Preparation progress.

Stock allocated to one event must remain correctly accounted for across the wider inventory system.

---

# 12. MARKET POINT OF SALE

Provide a fast, simple interface suitable for busy market stalls.

Support:

- Product selection.
- Quantity.
- Discounts.
- Multiple payment methods.
- Cash and electronic sales.
- Event-linked transactions.
- Refunds and corrections.
- Offline-capable operation as a future design consideration.
- Accurate stock deduction.
- Transaction history.

Avoid unnecessary data entry during a sale.

The market POS should be useful even to a business that has no manufacturing equipment.

---

# 13. MARKET RECONCILIATION

Market reconciliation is a core product feature, not an optional accounting extra.

Support:

- Event sales totals.
- Number of transactions.
- Average transaction value.
- Cash takings.
- Electronic takings.
- Refunds.
- Payment-provider fees.
- Stall fees.
- Event expenses.
- Provider credits.
- Opening stock.
- Stock sold.
- Returned stock.
- Damaged or missing stock.
- Reconciliation discrepancies.
- Event profitability.

Provide a clear workflow for reviewing, approving and closing a market event.

Do not allow accidental duplicate posting of sales or inventory movements.

Reconciliation corrections must be auditable.

---

# 14. SOCIAL MEDIA INTELLIGENCE AND ONLINE PRESENCE

This is a fundamental part of MarketNexa's business-growth purpose.

The platform must help market vendors understand and improve their online presence.

## 14.1 Social platform data

Design for supported social platforms such as Facebook and Instagram, with extensibility for others.

Initial functionality should support manual CSV or spreadsheet imports where appropriate.

Future API integrations may be added through controlled connectors.

Do not assume every platform exposes identical metrics.

## 14.2 Social media analytics

Analyse available aggregate metrics such as:

- Reach.
- Impressions.
- Views.
- Engagement.
- Reactions.
- Comments.
- Shares.
- Followers and follower growth.
- Post performance.
- Content type.
- Publishing frequency.
- Campaign performance.
- Engagement rate.
- Period-over-period changes.

Calculate only metrics supported by the available data and clearly identify missing information.

## 14.3 Online presence dashboard

Provide:

- Social account performance summaries.
- Best-performing content.
- Growth trends.
- Engagement comparisons.
- Campaign analysis.
- Content performance by format.
- Recommended areas for improvement.
- Historical reporting.

Distinguish data-supported observations from recommendations and forecasts.

## 14.4 Social intelligence privacy

Preserve the approved restrictions:

- Aggregate performance data only in the initial implementation.
- No importing private messages or personal contact lists.
- Twelve-month raw-data retention target, subject to validated retention requirements.
- Controlled import approval.
- Owner-only approval for AAMAZ initially.
- Audit import source, period and timestamp.

## 14.5 Social performance scoring

Use a balanced approach incorporating volume and rate-based metrics.

Allow the user to select comparison periods.

Do not impose a fixed comparison period or final scoring formula until the calculation methodology has been approved and tested.

## 14.6 Product-to-content relationships

Support optional links between social campaigns/content and products.

This may help identify products receiving online interest.

Do not equate social engagement with confirmed sales or automatically treat a viral post as proven product demand.

---

# 15. PRODUCT DEMAND, TRENDING AND FORECASTING

MarketNexa must help vendors decide what to make, buy and take to upcoming markets.

## 15.1 Demand analysis

Use available information from:

- Market sales.
- Online sales.
- Retail sales.
- Customer orders.
- Stock movements.
- Event history.
- Seasonal patterns.
- Upcoming market commitments.
- Product-specific trends.
- Social media signals where relevant.

## 15.2 Market-specific intelligence

Analyse:

- Sales by market.
- Sales by product.
- Product quantities sold.
- Average transaction value.
- Event profitability.
- Product performance across events.
- Repeat market performance.
- Sell-through rates.
- Stock shortages.
- Unsold stock.
- Event-level demand patterns.

Provide market-based comparison periods, not only generic calendar windows.

## 15.3 Forecasting

Support:

- Expected product demand.
- Recommended market stock.
- Replenishment quantities.
- Production requirements.
- Purchasing recommendations.
- Demand trends.
- Seasonal patterns.
- Forecast confidence or uncertainty where supportable.

Forecasts must be labelled as estimates.

Do not invent confidence scores without a defined methodology.

## 15.4 External trend intelligence

Design for future analysis of broader product and market trends.

External trend sources must be identified and treated separately from the tenant's own sales data.

Social media interest may inform recommendations but should not replace actual sales history.

---

# 16. ONLINE SALES, RETAIL AND CUSTOMER ORDERS

MarketNexa must support growth beyond physical market stalls.

## 16.1 Sales channels

Support:

- Market sales.
- Manual customer orders.
- Online orders.
- Retail sales.
- Future external sales integrations.

All channels must use consistent product, inventory and financial transaction foundations.

## 16.2 Customer orders

Support:

- Customer records.
- Order creation.
- Order lines.
- Discounts.
- Deposits.
- Partial payments.
- Order status.
- Stock reservations.
- Production requirements.
- Fulfilment.
- Invoices and receipts.
- Refunds and corrections.

## 16.3 Inventory reservation policy

Preserve the approved behaviour:

- Orders may exceed current available stock.
- Reserve available quantities atomically.
- Generate linked shortage demand.
- Do not automatically expire or release reservations.
- Deduct stock on fulfilment exactly once.

## 16.4 Channel reporting

Provide consolidated and separate reporting for market, online, retail and manual customer-order sales.

Avoid double-counting sales when orders, payments, invoices and fulfilment events are linked.

---

# 17. ACCOUNTING AND FINANCIAL MANAGEMENT

MarketNexa should eventually provide integrated accounting capabilities comparable in scope to core small-business accounting workflows.

However, advanced accounting must be implemented in controlled stages.

## 17.1 Basic financial capabilities

- Sales reporting.
- Market reconciliation.
- Expense tracking.
- Supplier bills.
- Purchase records.
- Customer invoices.
- Payments.
- Deposits.
- Refunds.
- Customer credits.
- Accounts receivable.
- Accounts payable.
- Cash and bank reconciliation.
- Business profitability reports.

## 17.2 Accounting architecture

Plan for:

- Double-entry ledger.
- Chart of accounts.
- Journal entries.
- General ledger.
- Trial balance.
- Profit and loss.
- Balance sheet.
- Cash-flow reporting.
- Financial periods.
- Closing and corrections.
- Inventory valuation.
- Cost of goods sold.
- Work in progress.
- Scrap and production variances.

## 17.3 Accounting approval restrictions

The proposed accounting basis is accrual accounting with weighted-average inventory valuation.

This remains subject to accountant approval.

Do not activate live inventory valuation, cost-of-goods-sold posting or production accounting until the relevant accounting policies are approved.

Unresolved areas include revenue recognition, WIP, scrap, landed costs, period corrections and chart-of-accounts design.

Owner-only financial close initially.

## 17.4 Australian tax configuration

AAMAZ is currently not GST registered.

Do not automatically charge GST or issue GST tax invoices for AAMAZ.

Preserve the existing Google Sheets ERP independently; do not silently alter its historical tax configuration.

MarketNexa must support configurable tax jurisdictions, registration status and effective dates.

For Australian tenants, provide configurable GST turnover monitoring, including the general $75,000 registration threshold and applicable exceptions.

Monitor turnover rather than profit.

Do not automatically register a business for GST or submit BAS reports.

## 17.5 Payments

Support:

- Partial payments.
- Deposits.
- Unapplied customer credit.
- Controlled refunds.
- Manual reconciliation.
- Auditable payment corrections.

Numerical refund approval limits remain configurable and are not yet approved.

---

# 18. SPECIALISED BUSINESS EXTENSIONS

The shared MarketNexa core must remain industry-neutral.

AAMAZ-specific functionality may be delivered through optional extensions or tenant-specific configuration.

## 18.1 AAMAZ GBM functionality

AAMAZ operates a physical gumball prize machine.

The customer pays $3 per play, receives a reusable physical token, inserts it into the machine and receives a prize.

The token is recovered and reused.

It is not prepaid stored value and must not create a stored-value token liability.

Record the sale at payment and deduct the prize once when dispensed.

Support Minor, Major and Grand prize tiers and event-level reconciliation.

Do not hardcode this workflow into the shared commercial product catalogue or accounting engine.

## 18.2 Future specialised capabilities

Potential extensions include:

- Slicer file imports.
- Laser file integration.
- Automated machine status.
- Advanced production scheduling.
- Material nesting optimisation.
- Industry-specific manufacturing calculations.
- External supplier integrations.
- Online storefront integrations.
- External accounting integrations.

These must extend the common core rather than create competing product, stock or costing systems.

---

# 19. SECURITY, USERS AND COMMERCIAL MULTI-TENANCY

Security is a release-blocking requirement.

## 19.1 Tenant isolation

- Every tenant-owned record must be isolated.
- Use appropriate database Row Level Security.
- Enforce tenant context on the backend.
- Never trust client-supplied tenant identifiers without authorisation.
- Validate permissions server-side.
- Default to deny when access is not explicitly granted.

## 19.2 User and role management

Preserve the existing reviewed work involving:

- Authentication.
- Access management.
- Users.
- Invitation onboarding.
- User profiles.
- Temporary roles.
- Permission checks.

Owner-only invitations initially.

Temporary roles must expire correctly and be revocable.

Do not enable additional users until the relevant security tests pass.

## 19.3 Audit

Audit sensitive changes including:

- Role assignments.
- Temporary access.
- Financial approvals.
- Stock adjustments.
- Pricing changes.
- Equipment eligibility changes.
- Machine substitutions.
- Production overrides.
- Reconciliation closure.
- Accounting corrections.

## 19.4 Commercial licensing

**Owner-approved licensing architecture (9 November 2026; implementation remains future scope):**

The per-business Core subscription below supersedes the earlier wording in the technical handover that Core is “not a paid module”: Core remains the required, non-optional platform foundation, while each subscribed business pays the Core subscription price.

- Charge per business subscription, not per user. The Core Platform subscription is per business and includes three named users; additional active users may be charged monthly.
- Offer optional paid modules and discounted module bundles, with monthly and annual billing options.
- Support the licence classifications Trial, Standard, Complete, Internal and Founding Partner.
- Keep licence entitlements separate from staff roles and permissions. Entitlements may gate module availability, but tenant isolation and access security must never depend solely on subscription status.
- Protect and make business data exportable after cancellation, subject to an Owner-approved retention policy. Cancellation must not silently destroy business or compliance records.
- Keep prices and entitlements effective-dated/configurable so future price changes do not require database restructuring.

**Provisional pricing assumptions only:** Core $19 AUD/month per business; three named users included; additional active users $5 AUD/user/month; annual billing equal to ten monthly payments. Module and bundle prices are provisional and not final commercial offers.

### Subscription and entitlement lifecycle — Owner-approved

- Maintain one subscription per business/tenant. Three **enabled** users are included; additional enabled users are billable, while disabled users are not. Count subscription seats independently from staff roles and permissions.
- Core includes administration, user permissions, basic product catalogue, simple costing, customer directory, basic reports, and CSV import/export. Optional modules are independently selectable; essential shared dependencies are included without requiring an unrelated module subscription. Offer individual modules and discounted bundles.
- Support monthly and annual billing with configurable annual discounts. Subscriptions renew automatically unless the customer cancels renewal.
- Provide advance annual-renewal notifications; the exact notice schedule is a future implementation detail. A customer may cancel renewal at any time and retains normal access through the paid-through date.
- Apply upgrades immediately with a prorated charge. Schedule downgrades for the end of the paid billing period. Apply price increases only at renewal, with advance notice and protection for existing agreements.
- Preserve historical price versions and subscription events. Billing operations must be idempotent and must prevent duplicate charges.

### Trial, payment recovery, cancellation and retention — Owner-approved

- Offer a 14-day free trial with three enabled users and a selectable set of trial modules. The exact trial module set remains open.
- When a trial expires without conversion, allow 30 days of read-only grace, followed by 90 additional days of inactive data retention.
- A paid customer who cancels renewal retains normal access until the paid-through date, then receives the same 30-day read-only grace and 90-day inactive retention period.
- Failed payments receive a 7-day recovery window with normal access and controlled retry attempts. If unresolved, continue to read-only grace and then inactive retention. Retry frequency and communications remain implementation details to define against the selected payment provider.
- Data deletion requires advance notices, a legal-retention check and an auditable deletion process. The exact notice schedule and legal-hold workflow must be defined before production deletion is enabled.

### Internal and Founding Partner licences — Owner-approved direction

- AAMAZ Creations uses an **Internal** licence classification.
- Founding Partner licences are invitation-only and require an individual written agreement. Smiddy's 3d Prints is the proposed first external Founding Partner; this records a proposal, not an invitation, grant, access permission or data-processing authorization.
- Under an executed Founding Partner agreement, the complimentary lifetime licence is intended to cover everything MarketNexa itself normally charges for: current and future modules, premium features, user licences, managed hosting and MarketNexa-provided services. Independent third-party vendor charges are excluded.
- Bespoke development obligations, testing and feedback responsibilities must be specified in the individual agreement; unlimited custom work is not implied. Transfer requires MarketNexa's written approval, subject to applicable law. No equity, ownership interest or automatic access is granted.
- The procedure for non-participation, including notice, cure period and any effect on Founding Partner status, remains unresolved and must be settled in the agreement before any licence is issued.

Subscription billing, payment processing, licence activation, entitlement enforcement, cancellation workflows and automated provisioning are not implemented or authorized by this requirements update. Do not activate subscription functionality until its commercial and data-retention requirements are accepted and tested.

Do not rely on frontend-only entitlement enforcement.

Branding remains future scope. Subscription plans, entitlements and billing belong in the future commercialisation milestone, after core operational workflows and security acceptance.

## 19.5 Hosting, customer storage and third-party integrations

The following are proposed future architecture requirements, not current implementation or authorization to connect external services.

### Hosting and storage models

- Design for a MarketNexa-managed cloud application and PostgreSQL database.
- Allow a tenant to connect Google Drive, OneDrive or an equivalent provider for approved documents, exports and backup copies. These file services must never replace PostgreSQL as the authoritative transactional database.
- Keep optional customer-owned server/cloud deployment with its own PostgreSQL database as a future deployment model. Self-hosting requires a separate design for tenant/security configuration, backups and restore, upgrades, support, and licensing before it can be offered.
- Keep tenant boundaries, authorization, audit and transaction integrity mandatory in each supported deployment. Do not imply that connecting a storage provider alone provides a complete backup or restore capability.

### Integration framework

Plan a reusable, tenant-isolated framework with OAuth/API authentication, secure secret references, per-tenant connection settings and permission scopes, signed webhook verification, idempotent event handling, retry/backoff and failure queues, external-to-internal product/order identifier mappings, synchronization logs and reconciliation, explicit read-only versus write-enabled modes, and independent enable/disable controls for each connector. Default new connections to read-only; any external write behavior requires separately authorized scopes, tested source-event semantics and an auditable enablement.

### Candidate provider evaluation

Investigate Etsy, Shopify, WooCommerce and eBay; Square Terminal and Stripe Terminal; Google Drive and OneDrive; shipping and label providers; Xero, MYOB and QuickBooks; email, calendar and approved social media services; and barcode scanners, receipt printers and supported POS equipment. Evaluate current provider APIs, commercial permissions, regional availability, fees, rate limits, data access and write limitations before implementation. A candidate list is not a commitment to support every provider.

### Licensing implications

Basic integrations may be included with the appropriate paid module. Premium automation and self-hosted support may have separate charges. These are proposed packaging rules only; module assignments, included connectors and all integration/self-hosting prices remain provisional until separately agreed. Do not restructure operational data to change prices.

No external developer application, live connection, credential, webhook or billing feature may be registered or activated as part of this planning requirement.

---

# 20. TECHNOLOGY AND EXISTING REPOSITORY

Current agreed technology:

**Frontend:** React, TypeScript and Vite.

**Backend:** Python and FastAPI.

**Database:** PostgreSQL through Supabase.

**Clients:** Windows and Android through responsive web/PWA architecture.

**Development:** VS Code, Git, GitHub and Codex.

Existing repository/workspace:

`AAMAZ-Development/aamaz-erp`

Do not assume the current repository already implements the new commercial requirements.

Inspect the actual code before proposing changes.

Preserve completed milestones and existing security-related migrations.

Do not rename the repository merely because the product's working name is MarketNexa.

---

# 21. BACKUPS, RELIABILITY AND DATA INTEGRITY

Approved recovery targets:

- Target recovery point objective: 24 hours.
- Target recovery time objective: 24 hours.
- Quarterly restore tests.
- Annual recovery exercise.
- Retention target of 12 weekly, 12 monthly and 7 annual backups.

Validate the feasibility, costs and infrastructure support for these targets.

Do not claim the recovery requirements are satisfied until restore testing confirms them.

Use transactional and idempotent operations for:

- Stock reservations.
- Sales posting.
- Payments.
- Inventory deductions.
- Supplier receipts.
- Production completion.
- Market reconciliation.
- Accounting entries.

Prevent duplicate financial and inventory postings.

---

# 22. USER EXPERIENCE AND NAVIGATION

MarketNexa must feel designed for market vendors.

The primary dashboard should prioritise:

- Upcoming markets.
- Application deadlines.
- Booking approvals.
- Stall payments due.
- Stock shortages.
- Production and purchasing requirements.
- Market preparation.
- Outstanding reconciliation.
- Recent market performance.
- Social media performance.
- Product demand and trends.
- Business growth indicators.

Proposed navigation:

1. Dashboard.
2. Markets & Events.
3. Products & Inventory.
4. Suppliers & Purchasing.
5. Costing & Pricing.
6. Production & Replenishment.
7. Sales & POS.
8. Social & Business Intelligence.
9. Finance & Accounting.
10. Business Settings & Administration.

Use clear forms, searchable dropdowns, guided workflows and concise validation messages.

Avoid exposing complex ERP terminology unnecessarily to new vendors.

Support responsive layouts for desktop and mobile.

---

# 23. DEVELOPMENT PRIORITIES

Do not treat these phases as instructions to disregard technical dependencies.

## Phase 0 — Repository and architecture audit

- Inspect existing work.
- Validate security foundations.
- Review database architecture.
- Identify missing and conflicting requirements.
- Update permanent project registers.
- Produce a dependency-aware implementation plan.

## Phase 1 — Secure commercial foundation

- Multi-tenancy.
- Business configuration.
- Authentication.
- Roles and permissions.
- Audit.
- Product identity and basic navigation.

## Phase 2 — Market management foundation

- Event records.
- Calendar.
- Applications.
- Booking statuses.
- Deadlines.
- Fees and payments.
- Market dashboard.

## Phase 3 — Products, suppliers and stock

- Product catalogue.
- Supplier catalogue.
- Purchasing.
- Material inventory.
- Finished inventory.
- Stock movements.
- Stocktake.
- Reservations.

## Phase 4 — Costing and production

- Universal Cost Library.
- Pricing Profiles.
- Equipment Library.
- Product-specific equipment eligibility.
- Preferred Machine First.
- Machine cost comparisons.
- Production tasks.
- Smart queue.
- Replenishment.

## Phase 5 — Market sales and reconciliation

- Market preparation.
- POS.
- Event-linked sales.
- Stock movements.
- Reconciliation.
- Profitability.

## Phase 6 — Intelligence and online presence

- Social media CSV imports.
- Social performance dashboard.
- Product trending.
- Market performance.
- Demand forecasting.
- Purchasing and production recommendations.

## Phase 7 — Business expansion

- Customer orders.
- Online sales.
- Retail channels.
- Advanced invoicing.
- Purchasing integration.
- Accounting and financial reporting.

## Phase 8 — Commercial readiness

- Licensing.
- Entitlements.
- Tenant branding.
- Backup validation.
- Performance testing.
- Security review.
- Onboarding.
- Documentation.
- Commercial deployment preparation.

Deliver vertical, usable workflows rather than building every database table before any user-facing capability exists.

---

# 24. PERMANENT PROJECT REGISTERS

Review and update the following files, preserving their existing content and history:

1. `MASTER_DEVELOPMENT_ROADMAP.md`
2. `MODULE_FEATURE_MATRIX.md`
3. `BUSINESS_RULES_REGISTER.md`
4. `DATABASE_ARCHITECTURE.md`
5. `LEGACY_MIGRATION_MATRIX.md`
6. `TEST_AND_ACCEPTANCE_REGISTER.md`

Also review:

`docs/requirements/DECISIONS_REQUIRED.md`

Record decisions, open questions, dependencies, test criteria, implementation status and migration implications.

If a file does not exist, report that before creating a replacement.

Do not silently overwrite prior approved requirements.

---

# 25. ACCEPTANCE TESTING

At minimum, design tests for:

- Tenant isolation.
- User permissions.
- Temporary role expiry.
- Market application status changes.
- Event booking and fee tracking.
- Supplier purchasing and partial receipts.
- Stock reservation and negative-stock prevention.
- Unit conversions.
- Custom cost definitions.
- Multiple pricing profiles.
- Multiple eligible machines per product.
- Preferred Machine First.
- Equipment incompatibility.
- Different machine speeds and waste.
- Production approval and substitution.
- Historical pricing snapshots.
- Failed production and retries.
- Market stock allocation and returns.
- POS transaction posting.
- Market reconciliation and closure.
- Social CSV import validation.
- Social metric calculation.
- Product trending.
- Demand forecasts.
- Online and retail inventory consistency.
- Payment and invoice integrity.
- Accounting posting restrictions.
- Backup restoration.

Use realistic AAMAZ scenarios and additional non-AAMAZ businesses.

At least one test tenant must be a reseller with no production equipment.

At least one must be a manufacturer using multiple machines.

---

# 26. OPEN DECISIONS — DO NOT INVENT FINAL ANSWERS

The following still require explicit approval or further technical design:

- Final commercial name and trademark clearance.
- Final module and bundle prices; the stated Core, additional-user and annual pricing figures are provisional assumptions only.
- Subscription cancellation, suspension, downgrade and business-data export/retention periods and process.
- Founding Partner licence scope and conditions, public acknowledgement wording/consent, and any sales commission or ownership participation.
- Payment provider and retry/notification implementation details; annual-renewal and price-change notice lead times; exact trial module selection; final module/bundle contents and discounts; data-retention legal-hold workflow; and Founding Partner non-participation notice/cure/remedy.
- Final external market-discovery integration approach.
- Social media scoring formula.
- Forecasting models and confidence methodology.
- Machine cost-variance tolerance values.
- Advanced delegated approval limits.
- Final accounting policies.
- Full tax implementation and jurisdiction rules.
- Online storefront integration priorities.
- Offline POS synchronisation strategy.
- Advanced machine integrations.
- Detailed commercial hosting and recovery costs.
- Initial deployment model/provider/region and supported customer-owned storage providers.
- Self-hosting support scope and operating requirements.
- Provider-specific integration order, commercial permissions, regional availability, fees, API limits and read/write scopes.
- Which basic integrations are included in which modules, and the prices for premium automation or self-hosted support.

Record these as unresolved.

Do not allow unresolved future features to block an otherwise safe and useful first release unless they are direct dependencies.

---

# 27. REQUIRED FIRST RESPONSE FROM CODEX

Before implementing code, provide:

1. **Repository assessment:** What currently exists and works.
2. **Requirements gap analysis:** What MarketNexa requires that is missing.
3. **Architecture assessment:** What can be reused and what needs modification.
4. **Security assessment:** Existing protections and unresolved risks.
5. **Database assessment:** Proposed schema additions and migration implications.
6. **Documentation updates:** Registers updated or proposed changes.
7. **Prioritised implementation plan:** Small, testable milestones.
8. **First recommended development task:** Exact files and tests involved.
9. **Risks and decisions:** Items requiring owner approval.

Do not begin a broad rewrite.

Do not alter production systems.

Do not modify the live Google Sheets ERP.

**The objective is to turn the existing development project into MarketNexa through controlled evolution, not to restart development unnecessarily.**

---

# Owner Addendum — Shared Inventory, GBM Services and Custom Reconciliation

**Added:** 9 November 2026 (Australia/Perth) from the Owner's follow-up requirements. This addendum supplements the earlier master requirements; it does not authorize implementation, stock posting, financial posting, migration, or changes to shared/production systems.

## A. Shared physical inventory

One immutable tenant-owned physical inventory identity may support direct market POS sales, online and retail sales, bundles/kits, GBM prize fulfilment, other service consumables, production, and assembly. One physical item has one authoritative stock balance and movement history. Commercial products may have distinct prices, categories, sales channels, and service/GBM context while referencing that item without duplicating physical quantities or movements. Preserve TPL, parent SKU, VAR, and historical transaction relationships through stable internal UUIDs and explicit mapping; never merge by name or displayed identifier alone.

## B–C. GBM play service and direct sales

- **AAMAZ GBM default:** each paid play is a $3 service-revenue event. Reusable physical tokens may be tracked as optional operating equipment, not merchandise or stored value; custody tracking is not required for POS sale, and issue/insertion/recovery/loss/replacement creates no additional revenue.
- A prize is handed over separately and is a physical consumable used to fulfil the GBM service. Do not create a retail sale, retail revenue, or a second customer transaction for the prize. Record the prize's actual inventory cost and Minor/Major/Grand classification; deduct the shared physical item once when approved consumption is recorded.
- A GBM-eligible item can also be sold directly at its normal POS price. The example prices ($3 Flexi T-Rex and $12 Crystal Dragon) are illustrative product prices. A direct sale records its own sale price and one stock deduction. A GBM prize use records service consumption, not a fictional product sale. Both uses share one physical stock identity.
- Preserve the AAMAZ $1.20 per-finished-prize estimated-cost eligibility safeguard as tenant configuration. It is never a universal valuation, cost cap, or selling price. An authorised exception preserves actual cost, retail price and physical identity.
- **AAMAZ GBM service recipe default:** one expected prize per paid play. Keep this configurable for other businesses/services. If the physical prize SKU is unknown, report tier-level evidence as estimated; do not fabricate an item-level movement.

## D. General-purpose Custom Stocktake Builder (Mod 1)

Businesses can save reusable stocktake templates and use them to select products, categories, stock types, locations, or event allocations. Support full or partial counts; opening and closing quantities; blank distinct from zero; draft/recount revisions; review and variance approval; individually selected lines; exactly-once posting of approved movements; close/lock; and linked, audited correction transactions. The model must support resellers, manufacturers, market vendors and service businesses. Stocktake approval authority and exact multi-location transfer/reservation semantics remain governed by the decision register; do not infer them from this requirement.

## E. POS-aware GBM stocktake reconciliation

At a market, calculate draft/inferred GBM consumable usage from opening quantity, known additions/transfers/returns and other authorised movements, direct POS sales, damage/write-offs, and closing count. Example: 15 opening − 2 direct POS sales − 7 closing = 6 inferred GBM consumables when no other movements exist. Account for all known movements before calculating the residual. Do not deduct direct POS sales twice, silently classify an unexplained shortage as GBM use, or post inferred usage automatically. Show the calculation and evidence for review; unresolved variance stays visible and unreconciled.

## F. Market reconciliation for products, services and consumables (Mod 2)

Keep separate sections for product sales, services performed, consumables used, tender reconciliation, market fees/expenses, and variances/approvals. Link a service record to the relevant Custom Stocktake. For the AAMAZ GBM example, 76 paid plays at $3 produce $228 service revenue and 76 expected prizes at one prize per play. Compare recorded plays to inferred/confirmed consumable usage: 76 plays and 66 accounted prizes shows a discrepancy of 10 for investigation. Do not fabricate product movements, revenue, or a forced balancing entry. Reconciliation references the source service/POS transaction; it never records revenue a second time. Service profitability is actual recognised service revenue less actual consumed-item costs and attributable costs, under the accountant-approved valuation policy.

## G. General-purpose service and consumable model

Services are not GBM-specific. Tenants may configure service prices, labour and equipment requirements, multiple consumables, expected and actual usage, estimated and actual costs, and profitability reporting. Mod 2 owns the service transaction and revenue source; Mod 1 owns consumable identities and stock movements; Mod 3 owns equipment scheduling/execution where required. Keep actual service usage distinct from direct product sales.

## H. General equipment and production scheduling (Mod 3)

Retain the universal equipment library, equipment capabilities, product/task eligibility, Preferred Machine First scheduling, approval before required alternatives, operator-aware scheduling, simple and advanced modes, repeating rosters, maintenance/unavailability, partial failures and approved retries. AAMAZ's 56-day roster is tenant data/configuration, not a global rule. Generalise equipment beyond 3D printers. Never start a physical machine automatically without explicit authorization. Preserve tenant-configurable capability, operator, approval, scheduling and maintenance rules.

## I. Reporting and forecasting

Keep direct product sales separate from service-consumable usage while allowing both to contribute to total physical stock demand. Distinguish retail sales quantities/revenue, service quantities/revenue, consumables used by service, product-level GBM prize usage, actual consumable costs, market-level service profitability, replenishment needs, and demand by channel and consumption type. Do not count service consumables as retail product sales performance. Forecasts remain advisory, show their evidence/window, and do not authorize postings.

## Part 3. Existing module architecture retained

- **Core:** Platform and Administration.
- **Module 1:** Product Management, Costing and Inventory.
- **Module 2:** Markets, POS and Business Transactions.
- **Module 3:** Production Management and Automation.
- **Module 4:** Social Intelligence, Trending and Forecasting.
- **Module 5:** Purchasing Automation and Replenishment.
- **Module 6:** Accounting and Financial Reporting.
- **Module 7:** Tax Compliance, GST and BAS.
- **Module 8:** Unassigned.

AAMAZ is the first tenant, not the universal operating model. Do not duplicate authoritative ledgers between modules.

## Part 4. Review, conflicts and approval boundary

Preserve earlier approved rules unless this Owner addendum or the later 10 November amendment explicitly clarifies them. The GBM terminology means one paid GBM play/service revenue event; the reusable coin itself is not merchandise, custody is optional, and the prize is service consumption rather than a retail sale. D-08 (no automatic variance acceptance/tolerance), D-18 (authorized staff may enter/submit; Owner/Admin approve/post/reject/return), D-30 (default tenant location plus optional locations and Owner/Admin atomic transfer approval) and D-11 (integrated accounting architecture) are approved decisions; use `docs/requirements/DECISIONS_REQUIRED.md` for remaining policy gates D-05/D-06B/D-07 and D-33. Shared physical inventory identity is implemented locally in migration 037. Before stock posting or accounting treatment goes live, require the applicable controls, approved accountant rules and API/database/replay/reconciliation tests. This addendum and the 10 November amendment are requirements updates only; they do not authorize Milestone 2 implementation, migration, testing, posting or deployment.
