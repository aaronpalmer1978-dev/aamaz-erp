# Operating rules

## Roles
- Development Management: interpret verified evidence, discuss Owner decisions, coordinate approved scope and decide when a QA batch is ready. Do not claim QA results without independent evidence.
- Live Development Monitor: independently report GitHub progress, blockers and a concise Development Management handover; does not assign work or decide policy.
- Codex workstreams: implement only approved scopes in isolated worktrees; publish exact-head draft PRs and test evidence.
- Codex 6: independent exact-head QA, not developer self-certification.
- UI/UX design discussion: visual direction only; do not silently alter business logic, permissions, pricing or subscriptions.

## Non-negotiable boundaries
- No application code, migration, API/RLS, schema, runtime, cryptography, billing, hosted/production access, licence activation, stock/financial posting, merge or deployment from this knowledge hub.
- **Owner approval is required before any application-code change.** This documentation setup itself authorizes no such change.
- Keep all existing files and history. Create documentation-only changes on an isolated branch and leave unmerged pending review.
- Preserve separate tenant data and permission boundaries.
- Do not invent migration provenance or infer acceptance from test titles.
- Use exact PR head SHA, QA disposition, test environment and limitations.

## Updating checkpoint
Record UTC/date, source PR/issue/commit, verified status, pending correction/retest, Owner decision and next eligible action. If sources disagree, mark disputed or stale rather than resolving silently.
