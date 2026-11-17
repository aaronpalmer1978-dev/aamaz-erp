# International Currencies

**Status:** Draft consolidation for Owner review. Locale/profile fields are documented; transactional foreign-currency and FX accounting behavior is not.

## Approved profile direction

| Classification | Requirement | Source |
|---|---|---|
| **Owner-approved policy** | Business profile supports ISO alpha-2 country codes, ISO alpha-3 currency codes, valid IANA time zones and a region/subdivision. Australia includes ACT, NSW, NT, QLD, SA, TAS, VIC and WA; other countries are not forced through Australian region rules. | Business Rules Register; Database Architecture |
| **Owner-approved policy** | AAMAZ profile defaults are AU, AUD and Australia/Perth. Country selection does not itself change currency, time zone or tax; those fields are set explicitly. | Business Rules Register; Test & Acceptance Register |
| **Previously discussed direction requiring source reconciliation** | Registration identifiers should be jurisdiction-aware; ABN must not be assumed to be the only identifier worldwide. The Database Architecture wording is a proposed extension, not proof of a completed global registration model. | Database Architecture |

## What is not established

| Classification | Open requirement | Consequence |
|---|---|---|
| **Technical specification outstanding** | No tenant functional/base currency, transaction currency, supported currency pairs, exchange-rate source/time, rate approval, historical FX snapshot, realized/unrealized gain/loss, settlement match, reporting or foreign-currency rounding is defined. | Profile validation does not specify multi-currency invoicing, payment, valuation or reporting. Do not infer conversions or accounting behavior. |
| **Professional/accountant/legal approval required** | FX accounting, tax conversion, reporting and settlement for live journals, invoices or returns need qualified approval for the affected business and jurisdiction. | Keep affected behavior in design or non-posting simulation until reviewed. |
| **Genuine Owner decision required** | If transactional multi-currency is intended, identify the first use cases and acceptable settlement/reporting outcomes before engineering fixes its scope. | No new question is raised for profile-only country/currency configuration, which is already documented. |
| **Previously discussed direction requiring source reconciliation** | The current request calls for international currencies, but no detailed FX decision or past conversation evidence was available. Add exact scope and source references before calling additional behavior approved. | Do not turn a profile field or provisional AUD price into global FX policy. |
| **Implementation or QA blocker** | Local A1 profile evidence does not validate FX calculations, foreign-currency accounting or hosted behavior. | Do not claim transactional multi-currency support based on profile acceptance. |

**Sources:** [Business Rules Register](../../../BUSINESS_RULES_REGISTER.md), [Database Architecture](../../../DATABASE_ARCHITECTURE.md), [Test & Acceptance Register](../../../TEST_AND_ACCEPTANCE_REGISTER.md), [DECISIONS_REQUIRED.md](../../DECISIONS_REQUIRED.md).
