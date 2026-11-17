# International Currencies

**Status:** Draft consolidation for Owner review. The international currency direction is recorded in an **Owner-discussion recap — pending PR #39 Owner acceptance**. It does not approve a rate source or FX accounting policy. See the [reconciliation addendum](../OWNER_DISCUSSION_RECONCILIATION_2026-11-17.md).

## Approved profile and transaction direction

| Classification | Requirement | Source and evidence status |
|---|---|---|
| **Owner-approved policy** | Business profile supports ISO alpha-2 country codes, ISO alpha-3 currency codes, valid IANA time zones and a region/subdivision. Australia includes ACT, NSW, NT, QLD, SA, TAS, VIC and WA; other countries are not forced through Australian region rules. | Business Rules Register; Database Architecture |
| **Owner-approved policy** | AAMAZ profile defaults are AU, AUD and Australia/Perth. Country selection does not itself change currency, time zone or tax; those fields are set explicitly. | Business Rules Register; Test & Acceptance Register |
| **Owner-approved policy** | Each business Owner chooses the functional/default currency and may enable additional allowed transaction currencies. Preserve historic amounts and exchange-rate snapshots with provenance/source and time. Conversions, settlements and FX differences follow a reviewed accounting policy. | PR #39 reconciliation recap; pending Owner acceptance. This does not approve specific currencies, pairs, rates, providers or journals. |
| **Previously discussed direction requiring source reconciliation** | Registration identifiers should be jurisdiction-aware; ABN must not be assumed to be the only identifier worldwide. The Database Architecture wording is a proposed extension, not proof of a completed global registration model. | Database Architecture |

## Remaining specifications and approvals

| Classification | Open requirement | Consequence |
|---|---|---|
| **Technical specification outstanding** | Define approved exchange-rate source, provenance and freshness; rate selection/approval; supported pairs; rate snapshots; functional-currency change process; transaction, conversion and settlement matching; reporting; precision/rounding; and realized/unrealized FX event contracts. | Profile fields do not prove multi-currency invoicing, payment, valuation or reporting. Do not infer conversions or rate behavior. |
| **Professional/accountant/legal approval required** | Approve FX accounting, tax conversion, reporting and settlement for live journals, invoices or returns for the affected business and jurisdiction. | Keep affected behavior in design or non-posting simulation until reviewed. |
| **Implementation or QA blocker** | Existing profile validation does not validate FX calculations, foreign-currency accounting, hosted behavior or accepted multi-currency workflows. | Do not claim transactional multi-currency support based on profile acceptance. |
| **Future enhancement** | External currency-rate connectors and automated FX updates require their own specification and controls. | An external rate feed cannot be introduced as an implicit policy or accounting approval. |

The functional/default currency selection is a per-business Owner setting within the stated architecture direction; the system's supported methods for changing it, accounting effects and audit path remain technical and professional gates. This is not an unanswered decision about whether international currency support belongs in the product.

**Sources:** [Owner Discussion Reconciliation addendum](../OWNER_DISCUSSION_RECONCILIATION_2026-11-17.md), [Business Rules Register](../../../BUSINESS_RULES_REGISTER.md), [Database Architecture](../../../DATABASE_ARCHITECTURE.md), [Test & Acceptance Register](../../../TEST_AND_ACCEPTANCE_REGISTER.md), [DECISIONS_REQUIRED.md](../../DECISIONS_REQUIRED.md).
