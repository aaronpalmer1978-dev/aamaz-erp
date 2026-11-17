# Cross-Module Technical Specifications

**Status:** Draft backlog of documented contracts and evidence gaps, not an implementation grant. Owner-approved business rules remain unchanged while interfaces are specified.

| Contract | Classification | Required specification/evidence | Current status / safe work |
|---|---|---|---|
| Inventory API/RPC and location-aware posting | **Technical specification outstanding** | Stable request/response/error semantics, item/location IDs, idempotency-key scope, transaction/audit boundary, linked correction, denial and concurrency behavior | Issue #34 open. PR #32's 037 identity correction has scoped QA only; migrations 038–048 are outside that PR. Continue non-posting source review. |
| Universal units and conversion | **Technical specification outstanding** | Base units/dimensions, precision, rounding, immutable conversion snapshots, incompatible conversion rejection | D-41 and Issue #34. Use only current validated units. |
| Service consumables | **Technical specification outstanding** | Planned vs actual use, capture timing, canonical inventory identity, approval, correction/reversal and separation from service revenue | Milestone 2 sets business boundaries; full interface/acceptance remains open. |
| POS sale, tender and payment | **Technical specification outstanding** | Approved sale state, stock-effect trigger, split tenders, fees/variance, void/return behavior, settlement references and idempotency | Non-posting POS inspection may continue. Do not post against an unreviewed contract. |
| Operational-to-accounting event | **Technical specification outstanding** | Event envelope, account mapping ownership, balanced journal responsibility, once-only consumption, error/retry and linked corrections | Issue #34 open; D-05/D-06B/D-07 still govern professional policy gates. |
| VAR physical mapping and inheritance | **Technical specification outstanding** | Parent/VAR mode, canonical identity mapping, non-posting conversion, override inheritance/versioning and immutable job/sale snapshots | D-34/D-35 approved principles; conversion/precedence and integration not accepted. |
| Manufacturing/equipment | **Technical specification outstanding** | Stage graph, release snapshot, eligibility/lockout/return-to-service, substitutions and approved rework transitions | D-36/D-37/D-40. Design can continue; no actual production effect. |
| Support/Core integration | **Technical specification outstanding** | Production identity, operator MFA/revocation, ticket visibility, exact diagnostic scope/consent, safe file access and audit | PR #37 is synthetic local support; QA-05 independent retest pending. |
| International tax and FX | **Technical specification outstanding** | Jurisdiction rule versioning/approval plus transaction currency, FX rate snapshots, settlement and reporting contracts | No approved international rules or FX policy found; see financial-compliance documents. |
| Offline/emergency extension | **Technical specification outstanding** | Extension object, issuer, trigger, expiry, local queue/replay and conflict rules | No policy or offline contract found; no offline posts. |

## Coordination evidence

- [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34) is the current cross-workstream contract dependency. It explicitly preserves approved tenant isolation, idempotency, atomic audit and no-negative-stock safeguards and says not to re-ask approved D-08/D-18/D-30.
- PR #33 at `fee5811` has scoped QA-01/02 passes; this does not close combined integration.
- PR #32 at `d63fff0` has scoped QA-03 pass for the populated-history 037 correction only.
- PR #38 remains a stacked draft integration review, not combined acceptance.

A technical contract may close an implementation dependency without changing business policy. A CDR is needed only if a genuine unresolved business choice remains after checking these contracts and existing D/SO records.
