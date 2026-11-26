# C5 Package A — Stage 2 Fixture Workflow

## Source and authority

This Codex 5 slice follows the Owner's section approval in Development Knowledge commit `6a9e22c8875feab4fe76cb1cde1ccda4545ba457` and Task Board commit `5968e553a710459df58ed42b6a433176375f6eee`. The feature branch retains the exact C5 P5 source and scoped Codex 6 PASS at PR #95 head `ba8c96f7634b3189abfb61b99bcad4bc94d6f857`, then synchronizes with C1's PR #97 combined reference `0603966c4eddb09593f8fc8c98e8838ea3d7ee52`.

The earlier P5 result remains separately reviewable: Issue #34 comment `#7178609986` records Codex 6's scoped PASS on PR #95. The PR #97 source check is requested in PR comment `#7182352386`; no completed QA-06 disposition was visible at the time of this implementation. The C5 Package A claim and C1 checkpoint questions are recorded in Issue #34 comment `#7182413373`.

## Fixture workflow

The local synthetic stocktake workbench now represents these state transitions:

1. Staff, Owner or Admin prepares and counts against tenant-owned synthetic items and locations.
2. A complete count is submitted into a tenant-local synthetic review queue. Submission locks the draft.
3. Owner/Admin reviews the submitted count, then separately approves it in the synthetic workflow. Approval is explicitly not posting.
4. A stale expected-fixture snapshot cannot pass review or approval. Owner/Admin can return a submitted or reviewed count for recount. The previous count lines, old fixture version and reason are retained as local recount history; current quantities are cleared and the new draft comparison uses the current synthetic fixture version.
5. Owner/Admin can create a linked correction draft only from a tenant-matched synthetic **closed, posted stocktake source fixture** with synthetic movement references. The new draft records that source fixture and reason and starts with blank counts. An approved-but-unposted review is not accepted as a correction source.
6. Owner/Admin can cancel an unfinished draft before approval, including a submitted or reviewed draft, with its state transition recorded locally.

Full, Quick and Custom location scope, blank-versus-zero counts, quantity validation, discrepancy previews, optional variance explanations, tenant-keyed browser storage, keyboard focus and local operation history remain supported. Persisted states validate tenant, item, location, correction-parent and nested recount-history membership.

## Integration gates and limits

This slice uses synthetic browser-local fixtures only. It does not call the PR #97 HTTP adapter, submit network requests, call database RPCs, write movements or balances, change reservations, or create payment/accounting events. No stocktake posting is implemented. “Submitted”, “reviewed” and “approved” describe local synthetic workflow states, not server-authorized production states. The linked correction draft is draft preparation; it does not claim a posted correction.

The pinned PR #97 contract records missing submit, recount, correction and location/transfer API routes and a current role mismatch: the source gates create/count to Owner/Admin and review/post to Admin, while approved Stage 2 direction requires Staff count/submit and Owner/Admin review/post. C1 owns those shared HTTP, security, role-parity and contract decisions. C5 will connect this UI only after C1 publishes the reviewed adapter and required checkpoints pass. Disposable PostgreSQL tests that can cause persistent synthetic stock effects remain behind the early independent C6 checkpoint for tenant/location isolation, API/database role parity, atomic audit/rollback, and one authorized effect on retry.

Migration 049, Opening Stock posting, valuation, new unit-conversion policy, hosted/live access, merge and deployment remain excluded.

## Developer acceptance

The focused stocktake suite covers submission permissions and completeness, Owner/Admin review and approval, locked state, tenant-isolated reload, stale return with recount history, correction-parent validation, and zero movement/balance/reservation/payment/accounting surfaces. Component assertions verify there is no fetch, Supabase, request or posting path in this local fixture workflow. These developer results do not replace C6 review of the exact Package A source head or the conditional early integration checkpoint.
