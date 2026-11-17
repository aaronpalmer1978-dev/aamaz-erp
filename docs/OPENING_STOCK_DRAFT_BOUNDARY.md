# C5-INV-02: Opening Stock Draft Boundary

This feature is a local synthetic draft, validation and review experience. The UI is exposed only when `VITE_DEMO_MODE=true`; its adapter uses two synthetic tenants and browser-local storage. Tenant and role selectors exist solely to exercise isolation and permission presentation. The adapter accepts only fixture item/location IDs belonging to the selected tenant and the item's exact supported unit.

Draft actions are audited in a local synthetic history. Review freezes the lines until an Owner/Admin explicitly returns the draft to editing. Cancellation is terminal and retained as a cancelled draft. These local records are not a substitute for the canonical business audit log and must not be promoted into production storage.

The feature has no backend route, Supabase call, shared schema, migration, stock movement, balance update, reservation, payment or accounting write. The UI does not call adjustment, transfer or stocktake APIs. There is no posting button. Browser storage is disposable demo state and can be cleared by the user; no recovery guarantee is implied.

Before future integration, Codex 1 must define an approved Opening Stock draft/post contract, tenant-derived authorization, transaction and idempotency rules, audit/correlation records, retry and correction behavior, and concurrency/reservation behavior. Codex 2 confirms item and unit snapshots; Codex 4 confirms availability semantics; Codex 3 defines consent-scoped support diagnostics and recovery guidance. Only validated units are accepted here; there is no conversion or rounding.

Run the local interface with the frontend demo mode (`VITE_DEMO_MODE=true`). Tests use deterministic synthetic fixtures and assert zero movement, balance, reservation, payment and journal effects. Separate Owner authorization is required for posting, valuation, accounting, shared migration/API work, hosted services, deployment or merge.
