# Requirements delivery handover

## Owner decision

The Owner agreed to the requirements tracking, milestone separation and QA approach below on 7 December 2026 (Perth). C9 owns delivery coordination and assignments.

- Reconcile PR #117's current requirements with the Task Board and QA coverage. Keep the original calendar QA plan scoped to its reviewed commit. Track POS, dispatch, accounting exports, customer self-service and traceability separately, with an owner, dependencies, acceptance checks and delivery status for each.
- Classify requirements by the milestone that needs them. The first AAMAZ parallel run covers business setup, creating a product and comparing its saved price with Google Sheets. Offline POS belongs under the first live-market milestone. Dispatch belongs under the shipped-order trial. Record when other features are required or deferred. Base milestone progress counts on the rows explicitly marked as required.
- Apply D-07 and other approvals to the specific behaviours they affect. Planning for offline cash capture, pending-sync visibility and duplicate prevention can proceed. Identify dependencies separately for refunds, settlement handling, stock effects and accounting exports.
- Add acceptance scenarios for a partial refund on a partially dispatched order, and a provider payout that arrives after market close with a fee mismatch. Specify what happens to order, stock, payment and reconciliation records. Bring business-rule decisions back to the Owner.
- Put a short current-status view at the top of the Task Board, showing owners, blockers, next actions and links to evidence. Retain dated history.
- Put the runtime decision first in the Owner queue. Runtime authorisation remains a separate decision under Issue #34 comment #7448350752. Connected testing depends on C8 verifying the required host RAM and enforceable memory limits, followed by C6 connected QA before real AAMAZ data entry.

This decision records the delivery approach. Existing implementation, runtime and release approvals apply.

## Parallel delivery follow-ups

- C9 coordinates C1 and C5 to define Module 3 interfaces for material availability net of existing commitments and for equipment capacity and downtime. Run contract definition alongside calendar QA. Record owners, source contracts and acceptance checks before dependent implementation.
- Batch routine Task Board edits into fewer review requests, preserving dated history and independent QA for changes affecting acceptance or delivery gates. Prioritise C6 application reviews and identify affected checks when pinned bases change.
- Plan one pinned integration candidate. Include the independently reviewed PR #116 demo fixture correction when appropriate and verify the combined build. Existing merge and release approval gates apply.
- Publish two provisional targets with assumptions and remaining gates: the AAMAZ setup/product/pricing parallel run and the first live market run. Keep dates provisional until estimates and dependency checks support them.

Agreement to run both delivery tracks leaves the Option A runtime decision open pending explicit Owner approval on Issue #34. The earlier recommendation default applies to the missing-features review.
