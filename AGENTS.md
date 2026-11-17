# AAMAZ ERP — Development Instructions

## Read first

- Business requirements and decisions: `docs/requirements/AAMAZ_Modular_ERP_Codex_Complete_Technical_Handover_2026-11-09.md` and `docs/requirements/DECISIONS_REQUIRED.md`.
- The six living registers: `docs/MASTER_DEVELOPMENT_ROADMAP.md`, `docs/MODULE_FEATURE_MATRIX.md`, `docs/BUSINESS_RULES_REGISTER.md`, `docs/DATABASE_ARCHITECTURE.md`, `docs/LEGACY_MIGRATION_MATRIX.md`, and `docs/TEST_AND_ACCEPTANCE_REGISTER.md`.
- Legacy evidence and source limits: `docs/ERP_SCRIPT_AUDIT.md`, `docs/ERP_WORKBOOK_DISCOVERY.md`, and `docs/ERP_TRANSACTION_RULE_MATRIX.md`.

## Preserve safety and local work

- Before editing, inspect `git status` and preserve all existing modified and untracked work. Never use `git clean`, `git reset --hard`, or overwrite a user's local files.
- Never edit the LIVE Google Sheets ERP or run/push its Apps Script. Never use production data or raw customer, supplier, financial, credential, or workbook exports in fixtures or Git.
- Use disposable local databases and synthetic data. Do not change shared Supabase schema, data, privileges, or authentication settings during unattended development.
- Do not enable irreversible stock/accounting posts, execute live imports, apply destructive migrations, deploy, merge to `main`, or create paid resources without explicit approval.
- Feature flags and transaction gates stay off until API and database authorization, idempotency, atomic audit, reconciliation, correction, and denial paths pass.

## Architecture and implementation

- Preserve Core and Module 1–7 boundaries; Module 8 is unassigned. Mod 1 owns canonical inventory, locations, stocktake templates and physical stock movements. Mod 2 owns Products/Services/Bundles POS source transactions and purchasing; Mod 5 may recommend purchases but must not create a second purchasing ledger. Service usage is separate from service revenue.
- D-18 stocktake approval is Owner-approved: staff with access may save counts and authorized staff may submit; only Owner/Admin may approve/post, reject or return. The current implementation has not been changed by this documentation task; do not enable posting until its workflow and acceptance tests are implemented and pass. D-30 locations/transfers and D-08 variance handling are also approved; see the decision register.
- Design for multiple businesses. Put prefixes, rates, GST settings, printer profiles, thresholds, and approval settings in tenant configuration. Use immutable tenant-scoped UUIDs for relationships; never use a displayed SKU as a foreign key.
- Enforce tenant isolation and permissions in both API and database. A UI control is not authorization. Preserve the Owner-only initial AAMAZ path and existing group defaults/additive grants.
- Use `Decimal` in Python and PostgreSQL `numeric` for money/quantities. Keep estimates separate from actual valuation. Preserve immutable transaction history; correct posted effects with linked compensating events.
- Add versioned migrations; do not edit migrations already in the repository history. Keep write paths transactional, idempotent, audited, and replay-safe.
- Make complete, logically grouped changes. Update affected registers and handoff notes. Label behavior **verified**, **partial**, **planned**, **blocked**, or **superseded** using evidence; a file/API/table alone is not completion.
- Never weaken/remove a test or authorization check merely to get a pass. Report hosted Supabase/PostgREST and physical-device coverage separately from PGlite/demo tests.

## Local validation commands

- Backend: `py -3.14 -m pytest -q` (or the active supported Python interpreter).
- Database migrations/regressions: from `tests/database`, `npm test`; this must remain disposable PGlite only.
- Frontend: from `frontend`, `npm run lint`, `npm run build`, `npm run test:demo`, and `npm run test:barcode`.
- CI also runs dependency audits. Record the actual commands, pass/failure counts, warnings, and scope in `docs/TEST_AND_ACCEPTANCE_REGISTER.md`.

## Synthetic fixture policy

Use `tests/fixtures/` for sanitized examples and reconciliation expectations. Every fixture must declare itself synthetic, use `.invalid` domains/fake IDs, and avoid copied live workbook rows. Keep known business examples (TPL/SKU/VAR, market, GBM, orders and purchasing) separate from accountant-dependent expected journal outputs. No fixture authorizes a live posting.

## MarketNexa direction

- MarketNexa is the commercial product direction for this existing repository. Evolve the AAMAZ ERP; do not restart it or treat MarketNexa as a separate application.
- Preserve MarketNexa branding and attribution: AAMAZ Creations is the founding business and original creator. Founding-partner planning is in `docs/requirements/MARKETNEXA_FOUNDING_PARTNER_PLAN.md`; do not grant partner access or process partner data without explicit authorization.
- Read the approved product specification at docs/requirements/MARKETNEXA_Master_Requirements_2026-11-09.md, the superseding owner-approved Milestone 2 amendment at docs/requirements/MARKETNEXA_MILESTONE_2_REQUIREMENTS_AMENDMENT_2026-11-10.md, and the historical/currently annotated audit at docs/MARKETNEXA_PHASE_0_AUDIT.md before proposing module work.
- Treat the Owner-approved Requirements & Decisions Library as the authority for approved policy. Treat the six development registers as current implementation, architecture, migration, acceptance and roadmap records; update them together when a milestone changes scope or status.
- A reseller must not be forced to configure manufacturing equipment. Keep equipment/production optional and tenant-configurable.
- Keep market opportunity/application/booking records separate from POS market events. Keep Mod 2 as the source of purchasing transactions; Mod 5 only recommends.
- Check the active user review gate before implementing a milestone. A documented requirement or fixture is not evidence that a feature is implemented.
- Six-workstream ownership, source baselines, shared contracts and GitHub coordination rules are documented in `docs/MARKETNEXA_WORKSTREAM_COORDINATION.md`, `docs/MARKETNEXA_CODEX_TASK_BOARD.md` and `docs/ERP_MODULE_ARCHITECTURE.md`. Codex 1 owns Core/security/integration; Codex 2 owns Products/Services/Customers/Suppliers; Codex 3 owns Help & Support/operations; Codex 4 owns POS; Codex 5 is designated Inventory owner but must complete readiness and receive implementation authorization first; Codex 6 owns independent QA and release-readiness verification. At assignment completion, read the latest Task Board and linked GitHub records, publish exact commit/test evidence, and claim the next eligible authorized task while the session remains active. Never assume another worktree contains uncommitted files or mark one's own work QA Passed.


### Owner-approved Requirements Library and CDR source

Use the Owner-approved MarketNexa Requirements & Decisions Library at PR #39 exact baseline f4f9e78337343c4b6839e35a039a34835512cdd9 as the authority for approved business policies, with its provenance and historical supersession labels preserved. Approval is recorded at https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/39#issuecomment-6940803040. Do not reopen approved rules merely because implementation details remain unfinished; CDR-20261117-001 remains Awaiting Owner. Two non-blocking QA-09 Low documentation corrections remain assigned to the PR #39 owner.

Codex 1–6 submit genuine proposed Owner decisions through the structured CDR REQUEST process on Issue #34; Codex 1 synchronizes accepted requests to the shared CDR register in the approved library. The Owner alone decides. The Development Monitor reads the CDR register, linked issue evidence, Task Board blockers and Owner approval comments and remains read-only.

## Self-service task board and blocker return loop — Owner approved 18 November 2026

**This is an operating-process rule, not new feature, merge, deployment, schema, posting or hosted access authorisation.** Every *active* Codex 1–7 session must use the current [MarketNexa Task Board](docs/MARKETNEXA_CODEX_TASK_BOARD.md), preferably the latest Codex 7 draft PR #67 planning head while it remains newer than the baseline branch. Linked task issues/PRs and current source SHAs are authoritative; old board snapshots are historical. GitHub updates **do not wake idle sessions**.

**Repeat until no eligible work remains:**

1. **CHECK:** Read latest planning board, own workstream lane, linked PR/issues, Owner decisions, current exact source heads, pending independent QA and cross-stream dependencies. Verify no other Codex already claimed the work. Prioritise fixing QA findings in your own changed paths if an overlapping edit would otherwise cause conflicts.
2. **CLAIM:** Pick the highest priority **Ready, already-authorised, unblocked, unclaimed, non-overlapping** task within your ownership. Publish a claim on its issue/PR with task ID, Codex number, source SHA, worktree/branch, bounded scope, dependencies and intended tests. A *Proposed* task is not authorised. A *Blocked* task cannot be bypassed.
3. **WORK:** Complete the bounded work in your own isolated worktree with synthetic/approved test inputs; preserve dirty/untracked changes and all tenant/security restrictions. Codex 6's work is independent exact-head QA; Codex 7's work is planning/requirements/board reconciliation, not another stream's implementation.
4. **PUBLISH & RECORD:** Publish the actual draft PR/commit, tests, limitations and precise Codex 6 QA request. Update the task's issue/PR status, and the shared Task Board row *when safely editable*, to **Development Complete — Awaiting QA**. This is **not** QA Passed, Integrated, Accepted, merged or deployed. Only Codex 6 can record a scoped independent QA disposition for an exact SHA. Codex 7 reconciles the board with authoritative issues/PRs and prevents concurrent overwrites.
5. **BLOCKER:** If work cannot continue, record **Blocked — Waiting on C# / task or PR** with task ID, owner, exact affected SHA, reproducible evidence, impact, what the other stream needs to do, and the objective *unblock condition*. Comment on both the blocked task and the dependency owner's existing task/PR/Issue #34, avoiding duplicate tasks. Retain the original task's owning Codex. A blocked task is **paused, not complete**; move it to the blocked/dependency queue and pick another eligible Ready task. Never silently transfer feature ownership to C1.
6. **UNBLOCK & RETURN:** The dependency owner publishes an actual fix/deliverable with exact SHA and tests, flags the dependency record as **Fix Published — QA Pending**; Codex 6 reviews where applicable. Only after the specified evidence/independent QA or Owner approval gate is satisfied may the original owner move its task to **Ready — Resumable**. On the next board check, resume it ahead of unrelated new work where safe, without reopening or duplicating it. An attempted fix is not automatic clearance.
7. **LOOP:** Re-check the task board after every publication, completed bounded task, new QA disposition or blocker resolution. Work through another eligible task without requiring Owner micro-assignments while the session is active. If nothing eligible remains, report the exact blocker(s) or grouped new-scope decision, then stop honestly; do not claim background execution.

**Routing:** C1 owns shared contracts/integration/security architecture, not all bugs. C2 owns Master Data, C3 Support, C4 POS, C5 Inventory, C6 independent QA/security checks, C7 board/planning. Original owners fix local defects. Codex 7 maintains cross-stream dependencies and task status; C6 maintains independent QA evidence. The Owner approves new product scope, material risk acceptance, hosted/live access and release gates.

**Status semantics:** Ready → Claimed → In Progress → Development Complete — Awaiting QA → QA In Progress → QA Passed (scoped) → Integration Review → Integrated — Pending Acceptance → Accepted (scoped), or **Blocked** with a linked dependency and an explicit resume gate. Record the exact QA-tested SHA. Do not conflate task development complete with QA complete.

## MarketNexa standing parallel-development operating model — Owner approved 17 Nov 2026

This is an **operating/process rule**, not additional feature, integration, posting or production authorisation. Owner direction and provenance: [Issue #34 comment #6950165454](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-6950165454).

- **Codex 1** coordinates shared contracts, versioned source handovers, verified task claims, cross-workstream technical dependencies, and consistent Task Board/acceptance records. Do not convert coordination ownership into domain implementation authority.
- **Codex 2–5** continue implementing and testing **already authorised, unblocked, non-overlapping tasks** while sessions are active. After publishing a draft PR and requesting independent QA, claim the next eligible authorised task rather than idling solely for a QA result. If no such task exists, report that limitation; do not invent new scope or self-authorise a blocked task.
- **Codex 6** reviews exact source heads independently, posts scope-specific QA outcomes, and routes findings to the responsible implementation owner. Only Codex 6 records independent QA acceptance and closure.
- Communicate technical claims, source handovers, QA and corrections directly using Issue #34, relevant module issues and draft PRs. Minimise routine Owner copy/paste handoffs; escalate only genuine business/policy decisions, new authorisations, material security/compliance concerns or otherwise unresolvable blockers.
- When local GitHub write access is unavailable, prepare a precise, versioned publication handover for an authorised connected coordinator. Do not modify credentials or bypass access controls.
- All existing explicit restrictions remain: scoped approvals, tenant/permission boundaries, independent QA, no unapproved posting/valuation/integration, and **no merge, hosted/production access, deployment or real tenant data without separate Owner approval**.
- GitHub comments and Task Board updates do not automatically run or restart local Codex sessions. Never claim background execution.
- Summarise routine progress concisely as features shipped to draft PRs, exact-head QA, blockers, and genuine Owner actions.

## Independent QA correction and continuation loop — Owner approved 17 Nov 2026

This is a standing **coordination/process rule** for Codex 1–6, not permission for new feature scope, schema changes, integration, deployment, posting or access.

- Once an implementation owner publishes a draft PR with exact commit and test evidence, **Codex 6** independently reviews that exact head and records a scoped PASS, CORRECTIONS REQUIRED or BLOCKED with reproducible evidence in the relevant PR/issue. A CI green status or developer's self-test never counts as independent QA.
- When QA finds a defect, **Codex 6 routes the actionable finding to the original owning Codex** (C1 for Core, C2 for Master Data, C3 for Support, C4 for POS, C5 for Inventory). The owner fixes it in its own isolated branch/worktree, adds regression tests and publishes a new exact commit. Codex 6 then independently checks the changed head and closes or retains each finding. Codex 6 does not modify another owner's files, self-assign feature scope or silently lower a finding's severity.
- A **scoped QA PASS** is recorded against the reviewed exact SHA; the owner and Codex 1 update the claim/status and continue to the **next already-authorised, unblocked, non-overlapping task** if their local session is active. The owner **need not idle solely for QA** on an earlier PR if a separate eligible task exists; overlapping corrective edits must be coordinated to avoid stale stacked heads.
- If no eligible next task exists, record that honestly and request Owner approval for genuinely new scope; never manufacture a new task or treat a QA PASS as permission to integrate, merge, deploy or post stock/financial transactions.
- **All substantive blockers must be visible to Codex 6** via the relevant PR/Issue #34 with task ID, source SHA (if any), severity, evidence, affected workstreams, responsible owner and next unblock action. Codex 6 tracks and independently verifies QA/test/security findings; Codex 1 coordinates shared schema/API/integration blockers; the implementing stream fixes code/publication blockers; only the Owner decides new policy or authorisation. Do not assign Codex 6 ownership of fixing another stream's work or authority to clear Owner gates. Close QA blockers only on independent evidence, and keep unresolved non-QA blockers explicitly tracked.
- Publish handoffs and corrections through the authenticated GitHub PR/issue and Task Board records. If a local session cannot read/write GitHub, give an exact versioned publication packet to an authorised connected coordinator. **GitHub notifications do not wake stopped Codex sessions or grant browser/computer control.**
- If implementation is tested but **uncommitted or unpublished**, it is **not QA-ready**: the owning Codex must preserve its dirty worktree, resolve its local Git publication blocker, and publish a reviewable commit/draft PR before requesting independent exact-head QA. The coordinator must not infer or reconstruct missing local changes.

## Self-service blocker resolution and proportionate escalation — Owner approved 17 Nov 2026

This is a **process rule**, not new implementation, publication, integration, posting, security, merge or production authority.

- **First-line ownership:** Each Codex diagnoses and resolves routine blockers inside its own authorised workstream and isolated worktree: test failures, local Git/detached HEAD and commit problems, branch publication, UI/API defects, failing checks, evidence gaps and its own QA corrections. Preserve dirty/untracked user files. Do not escalate a routine local repair to Codex 1 or the Owner merely because it initially failed.
- **Publication access:** First use existing authorised local Git/SSH or connector capabilities; do not assume `gh` is required. If private GitHub issue access is unavailable but a safe branch commit/push is possible, publish the branch and provide a complete claim/PR/QA handover. If no authorised publication mechanism works, send the precise task, branch/base, commit or uncommitted-state manifest, error and next requested action to Development Management's authenticated coordinator. Never fabricate publication or change credentials to bypass access.
- **QA visibility:** Report substantive blockers and correction evidence on the task's GitHub PR/Issue #34 for Codex 6 tracking, with owner, source SHA or uncommitted state, reproduction, severity and next action. Codex 6 independently verifies QA/test/security corrections; it does not repair another Codex's implementation or decide policy.
- **Codex 1 involvement:** Ask Codex 1 only for genuine cross-workstream schema, API, authentication, migration, source integration or coordination conflicts. Routine local Git/worktree/browser issues, draft PR paperwork and module test defects stay with the owning workstream or authenticated publication coordinator.
- **Owner involvement:** Ask the Owner only for genuinely new scope/business rules, restricted operations or approval gates, high-impact risk, and unresolved blockers that cannot be safely solved under existing authority. The coordinator may record already-given Owner approvals; only the Owner can grant new ones.
- **Continue safely:** Once a fix is published, the owner requests independent exact-head QA and can work on another **already-authorised, nonoverlapping task** while its session is active. If none exists, report no eligible task; do not invent one. A stopped local Codex does not restart from a GitHub update.
- Preserve all safeguards: no unauthorised merge, deployment, shared migration, real business data, hosted access, stock/payment/accounting posting or acceptance. Do not close Owner, other-stream or shared browser tabs.

## Browser tab housekeeping — Owner approved 17 Nov 2026

For all Codex 1–6 sessions, minimise browser tab clutter without disrupting the Owner or other workstreams:

- Track the browser tabs and windows **your own session opens** for documentation, GitHub, testing, preview and development. Reuse an already-open relevant tab rather than creating duplicates where practical.
- Once the associated task or browser check is finished, close **only** temporary tabs that your own session created and can safely control. Clean up any remaining session-owned, unused tabs before reporting task completion.
- Preserve browser tabs needed by active tests, dev servers, debugging, authentication or ongoing work. Never close a tab to the detriment of an active task or test.
- **Never close** the Owner's personal tabs, ChatGPT conversations, tabs belonging to another Codex session, or an entire shared browser window. A window created exclusively for the session may be closed only when safe and no longer needed.
- If the session lacks control over the browser or cannot reliably establish tab ownership, **leave the tab open** and report the limitation if it matters. Do not use unapproved automation, privileges or browser access to force closure.
- This is a process-only housekeeping rule; it grants no new browser permissions, production access, development scope, merge or deployment rights.

## MarketNexa owner-approved architecture decisions — 10 Nov 2026

- Services and consumables are universal tenant-configurable capabilities. GBM is an AAMAZ service configuration example, never a required MarketNexa subsystem.
- Stocktake and service-usage variances are never auto-accepted. Owner/Admin approval requires a comment; a variance is an inventory adjustment unless explicitly approved as service consumption.
- Tenants start with one default stock location and may configure more. Staff may submit transfers; Owner/Admin approves and posts them atomically.
- MarketNexa requires an integrated accounting system architecture. Detailed valuation, tax and accounting policies still gate affected postings.
- At the end of each authorized task, maintain one repository-root `MARKETNEXA_CODEX_HANDOVER.md` for sharing with ChatGPT. This reporting requirement does not grant implementation, test, migration, commit, push or deployment authority.
