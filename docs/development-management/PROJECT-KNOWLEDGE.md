# Project knowledge — stable context and historical distinctions

This is a **summary, not a new approval**. Source: the historical extraction of the Design Stage 2 Stocktake conversation (10–19 Nov 2026), which itself states that some collapsed messages, links, and attached documents were not fully inspectable. Recheck the approved requirements library and original Owner decision comments for authoritative wording.

## Platform
MarketNexa is a universal multi-tenant ERP; AAMAZ Creations is the founding business and pilot, not a hardcoded app mode. Smiddy's 3D Prints is a **proposed** separate Founding Partner/pilot, not an onboarded or activated tenant. AAMAZ GBM is tenant-specific service/event functionality, not mandatory standard POS behavior. Preserve the existing AAMAZ Google Sheets ERP until controlled cutover is independently validated.

The target stack is React/TypeScript, FastAPI/Python, PostgreSQL with hosted Supabase Auth/PostgREST/RLS. Business/tenant identity and permissions are server-derived and default-deny; products, variants, locations, users, stock, finance, settings, attachments and audit trails are tenant-isolated. Canonical inventory identities and movements must not be replaced by an independent stocktake ledger.

## Stocktake — historical approved direction
- Full, Quick and Custom stocktake; authorized staff count and submit non-posting evidence; Owner/Admin review, approve and post controlled adjustments.
- Physical variant identity may own separate stock from its commercial parent SKU; **parent-only physical stock rule was superseded**. Parent aggregate counts must never be silently allocated among tracked variants or double-counted.
- Count by location and tracked variant. Quick subsets are allowed without invented allocations.
- Stale reviewed counts require safe return/recount; tracking-mode conversion must preserve canonical ledger; corrections to posted stocktake are linked, compensating and auditable without rewriting history.
- Protect immutable evidence, idempotent posting, tenant/location permissions and investigation of discrepancies.
- Exact field-level contracts, closure/reopening semantics, conversion rounding, barcode assistance and advanced lot/serial controls are **not established by this historical extraction alone**. Consult approved D-08/D-18/D-30/D-34 policy text and named tests before implementation.

## Scope and approval distinctions
The 10 Nov 646-row, 15-module scope catalogue was **proposed**, not blanket-approved. A later six-stage local delivery plan is planning, not blanket Stage 3+ authorization. D-34 approved *local Stage 2 work only* with no hosted/production/live-data, Stage 3, merge or deployment authorization. OA-06 authorized five bounded test/documentation packages only. The PR #39 requirements library is the reference for approved policies, not an automatic grant for unresolved additions.

## Workstreams (later allocation supersedes earlier)
C1 Core/security/integration/Stocktake; C2 Product/Services/Customers; C3 Support & Operations (Inventory moved away); C4 POS & Events; C5 Inventory/drafts/opening stock/preview; C6 independent exact-head QA; C7 Planning/Task Board. Isolated worktrees, unchanged history, and Owner-gated implementation/deployment remain mandatory. The Task Board tracks authority; it cannot create new scope.

## Subscription, support, international architecture
Workforce Management and Payroll & Wages are separately purchasable entitlements; future combined pricing/marketing deferred until working modules. Subscription AND user-permission checks are server-authoritative, including direct API access and cancellation. Hybrid Support: in-app help/tickets/knowledge/announcements, separate operator console, consent-limited support access, monitoring/backup/recovery; exact support policy decisions remain open.

International platform settings (country/currency/time zone/tax status) must not hardcode Australian taxation as global rules; tax changes need versioned, effective-dated, human-reviewed policies and specialist validation. No production legal/tax compliance certification is implied.

## .MNEX historical design
Encrypted/signed tenant-bound snapshots supplement, not replace, server authority. HPKE recipient versus installation challenge-signing keys and licence versus emergency signature purposes are distinct. Offline entitlement is owner-controlled, default-off, bounded at 14 days, with selected provisional functions and encrypted, idempotent sync. Inventory freshness is separate from licence validity. Emergency extension must only extend pre-existing rights; duration/frequency/cumulative caps await Owner decision `CDR-20261117-001`. Founding Partner benefits require individually approved grants, not Smiddy-specific hardcoding.

## Pilot and recovery warning
The historical extraction reports an **A1 connected business-profile test that touched non-synthetic data and failed restoration (18/19 checks)**. This is a historical report, not an independently verified present incident. Connected testing was stopped pending recovery understanding; never infer that live data can be used for synthetic testing. External pilots require isolation, recovery, support readiness, partner terms and explicit Owner activation.

## Documentation and design
Separate visual design from process/security policy. Preserve already approved UI direction; do not silently redesign workflows. The full UI design pack belongs at the end of the visual-design discussion. Keep approved decisions, historical reports, independently tested results and current state distinct.

Authoritative coordination entry: [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34). Refer to [current checkpoint](CURRENT-STATE.md) for post-historical PR results.
