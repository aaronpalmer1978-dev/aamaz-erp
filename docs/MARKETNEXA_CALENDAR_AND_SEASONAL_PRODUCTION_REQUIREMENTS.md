# Business Calendar and seasonal production planning

Requirements from the Owner's product review. MarketNexa serves multiple businesses. AAMAZ is one tenant and its markets are an example workflow.

## Core Business Calendar

Core owns calendar configuration, saved views, selectable layers, location filters and reminders. Modules own their source records and publish dates that link back to them. Calendar visibility follows tenant, module and record permissions. Hiding a layer affects visibility only. Changes in the source record are reflected in the calendar.

Import public holidays by location using country and applicable regional settings, with a business default and site overrides. Preview imports and avoid duplicate entries on refresh. Support calendar-file imports and manual entries for other holidays, closures and unsupported regions. A business can mark a holiday informational or unavailable for scheduling. An availability block applies even when its layer is hidden.

| Source | Calendar events |
| --- | --- |
| Core | Public and custom holidays, closures, general reminders |
| Module 1 | Seasonal milestones, stocktakes and planned stock transfers |
| Module 2 | Market applications, bookings, trading dates, stall fee deadlines, expected market settlements, pickups, deliveries, service appointments and supplier delivery dates |
| Module 3 | Production jobs, planned completion, downtime and maintenance |
| Module 4 | Campaign and reporting milestones |
| Module 5 | Reorder-by dates and projected stock shortages |
| Module 6 | Customer invoice due dates, supplier bills, scheduled payments, expected receipts and close deadlines |
| Module 7 | BAS preparation, lodgement and payment dates, and scheduled tax changes |
| Workforce | Rosters, approved leave and timesheet deadlines |
| Payroll | Cutoffs, approvals and payday |
| Help and Support | Scheduled support sessions, follow-ups and maintenance notices |

Show payment direction for market fees and settlements. Link overlapping records so a stall fee represented by a supplier bill appears once as an amount due. Outstanding customer invoices show due dates and can become overdue. Preserve paid invoice history. Protect payroll and other restricted details with source permissions.

## Module 1 Seasonal Planning and product defaults

Businesses define their own seasonal plans, occasions, readiness dates and reminder offsets. Support multiple milestones such as researching ideas, finishing costing, approving a range and preparing stock. Recurring reminders follow the configured occasion date when it moves. Core displays milestones. Module 1 owns the seasonal product plan.

Authorised users can mark a new or existing product seasonal and link it to one or more business-defined plans. Reuse that product across seasons with its original SKU and history. Seasonal membership and sales availability are separate settings.

Product entry supplies the default production lead time. Where known, use batch duration, sellable yield, finishing and packing time, and recipe or eligible equipment to estimate what fits the required quantity. Lead time and production capacity are distinct inputs.

## Module 3 deadline-based production recommendations

Start from a Module 2 market or directly from a customer order, seasonal launch or replenishment deadline. Choose a ready-by date and time, products, desired quantities and priorities, including must-have items.

Recommend a feasible draft using usable stock, existing commitments, materials, equipment eligibility, batch yield, finishing time and available capacity before the deadline. Show quantities available, quantities to make, expected completion, shortfalls and the reasons. Allow the Owner to change priorities and recalculate. Owner approval is required before the draft becomes scheduled production or changes existing jobs.

With Module 4 subscribed, use relevant sales history, seasonal trends and campaign interest to help rank feasible work. Explain the evidence behind each recommendation. The planner works without Module 4.

## Delivery sequence and acceptance

Prioritise readiness, shortfall alerts and draft replanning in the initial planner. When a failure, delayed delivery, lost capacity or new stock commitment changes readiness, show what is affected, how many units are short and what can still be completed. Compare the suggested draft with the approved plan before applying changes.

Verify a constrained event where the full wish list cannot fit, a must-have override, an underlying capacity change that triggers a shortfall, and a revised draft that leaves the approved jobs in place until approval. Verify date and location visibility, source links and permissions, holiday import deduplication and availability, returning seasonal products, and planning both with and without Module 4.

Subsequent enhancements include comparing planning strategies, reusing previous event or season lists with fresh calculations, and reviewing planned, made, taken, sold and returned quantities. Changes to product defaults require business approval.

## Owner decision — PROD-LEAD-01

Store the optional product default lead time as whole elapsed minutes. Null means unset. An explicit zero means no lead-time delay. The product form may accept hours or days and convert them to whole elapsed minutes (one day is 24 elapsed hours). PROD-LEAD-01 saves and reloads this default. Module 3 handles working calendars, closures, equipment capacity and job scheduling separately. C1 confirms the Core contract boundary and a separate migration slot before implementation. Calendar migration 058 remains reserved for Calendar.
