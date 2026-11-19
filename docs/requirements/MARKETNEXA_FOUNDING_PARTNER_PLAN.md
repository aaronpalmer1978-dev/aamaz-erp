# MarketNexa Founding Partner Plan

**Updated:** 9 November 2026
**Status:** Planning record only. No agreement, pilot tenant, access grant, public announcement, commission, ownership interest, data import or feature implementation is authorized by this document.

## Founding roles

- **Founding business and original creator:** AAMAZ Creations.
- **Founding testing, business development and promotion partner:** Smiddy's 3d Prints.
- **MarketNexa:** retain the existing product name and branding; preserve attribution to AAMAZ Creations as the original creator.

The Owner describes Smiddy's 3d Prints as an independent 3D-printing business that manufactures products, attends markets, and handles customer orders. It currently uses an early AAMAZ ERP spreadsheet version primarily for product pricing. This is planning context supplied by the Owner, not evidence from an inspection of Smiddy's records or workbook.

## Planned partner involvement

Subject to readiness and a separate pilot agreement, Smiddy's 3d Prints may:

- participate in real-world testing of the agreed pilot scope;
- give operational feedback and feature recommendations;
- assist with promotion and customer introductions;
- participate in demonstrations and future sales activities; and
- become a separate MarketNexa pilot tenant when the system is ready.

No partner account, pilot tenant, demonstration using partner records, access to AAMAZ data, or production action is implied by this plan.

## Approved subscription architecture and provisional assumptions

MarketNexa uses a per-business subscription model rather than charging separately for every user. Core includes three named users; additional active users may be charged monthly. Optional modules and discounted bundles, monthly/annual billing, and Trial, Standard, Complete, Internal and Founding Partner licence classifications are part of the approved product direction. Licence entitlements remain separate from staff roles and permissions. Tenant isolation and access security never depend solely on subscription status. Business data remains protected and exportable following cancellation, subject to an approved retention policy.

Planning prices are provisional: Core $19 AUD/month per business, additional active user $5 AUD/user/month, and annual billing equal to ten monthly payments. Module and bundle prices are not final. Price changes must be possible through effective-dated/configurable commercial records without restructuring operational data.

The Founding Partner classification is an approved licence category, but this does not grant Smiddy's 3d Prints a licence and is not exclusive to Smiddy's. The Owner-approved future licensing design supports individual grants to any specifically authorized business: paid subscriptions, selected-module trials, time-limited full-access trials/pilots, custom module grants and individually approved Founding Partner lifetime benefits. Every grant must name its tenant and module entitlements, expiry/review state and future-module rule. A trial never becomes permanent automatically. Workforce Management and Payroll & Wages remain separate entitlement entries. No billing, entitlement, payment or licence activation functionality is implemented or authorized by this planning update; the proposed architecture is in [Secure Licence (.MNEX) Architecture](MARKETNEXA_SECURE_LICENCE_MNEX_ARCHITECTURE.md).

## Proposed commercial recognition — unresolved

- Founding Partner licences are invitation-only and require an individual written agreement and grant approval. Smiddy's 3d Prints is the proposed first external Founding Partner, not an invited or licensed tenant; another specifically authorized business may receive an individually approved Founding Partner grant under its own written terms.
- Under an executed agreement, the complimentary lifetime licence is intended to cover everything MarketNexa itself normally charges for, including current/future modules, premium features, user licences, managed hosting and MarketNexa-provided services. Independent third-party vendor charges are excluded.
- Bespoke development obligations and ongoing testing/feedback responsibilities must be stated in the agreement; unlimited custom work is not implied. Transfer requires MarketNexa's written approval, subject to applicable law. No equity, ownership or automatic access is granted.
- The process for non-participation, including notice, cure period and any effect on licence status, remains unresolved and must be agreed before a licence is issued.
- Public founding-partner acknowledgement is proposed only subject to agreement on exact wording and permission to publish it.
- Sales commission terms are undecided.
- Any future ownership, equity or other ownership participation is undecided.

Only the licence architecture and scope above are recorded as Owner-approved direction. The Owner approved design of an encrypted, digitally signed, tenant-specific `.MNEX` snapshot and general-purpose platform-controlled grant categories; this is not a runtime feature or active entitlement. No written individual agreement, licence grant, pilot account, access permission, public announcement, commission, ownership interest or partner data processing is authorized by this planning document. These terms do not block Milestone 1.

## Pilot data and security requirements

1. Keep AAMAZ Creations and Smiddy's 3d Prints in separate tenant identities, configuration, records, identifiers, permissions and audit trails.
2. Before external onboarding, pass two-business acceptance tests for cross-tenant read/write denial, independent identifier configuration and tenant-scoped audit/API/database behavior. Use synthetic data for the second tenant until the partner separately authorizes any real data use.
3. Do not access, copy, import, upload, or otherwise process Smiddy's workbook or business data without its explicit authorization. Any later import requires a separately reviewed, approved mapping and a disposable/sanitized trial first.
4. A pilot tenant is created only after the agreed product scope is ready, its relevant security/regression tests pass, and onboarding terms and data handling are agreed.
5. Keep normal stock, financial, tax, production and live-system approval gates in force for both businesses. Partner status does not grant elevated privileges or bypass controls.

## Next business decisions

Before making external promises, document the complimentary licence scope/conditions and the wording/consent process for public acknowledgement. Decide whether to offer sales commission or any future ownership participation before representing either as agreed. The technical two-business acceptance gate can proceed with synthetic tenants after the existing Phase 0 approval gate is cleared.

## Source and privacy boundary

The partner description and proposed involvement above come from the Owner's 9 November 2026 instruction. No Smiddy's 3d Prints spreadsheet, source code, customer/order details, pricing rows, or other business data were accessed or imported for this plan.
