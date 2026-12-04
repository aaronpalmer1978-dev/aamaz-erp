import assert from 'node:assert/strict'
import test from 'node:test'
import { emptyStocktakeState, loadStocktakeState, saveStocktakeState, createTemplate, updateTemplate, removeTemplate, createCountDraft, createCountDraftFromScope, editCount, editCountExplanation, addCountLine, removeCountLine, submitCountDraft, reviewCountDraft, approveCountDraft, returnCountDraftToEditing, createLinkedCorrectionDraft, cancelCountDraft, resetCountDraft, syntheticClosedStocktakeFixtures } from '../src/lib/stocktakeDrafts.js'
import { openingStockFixtures } from '../src/lib/openingStockDraft.js'

const [tenantA, tenantB] = openingStockFixtures.tenants
const itemA = openingStockFixtures.items[0]
const itemB = openingStockFixtures.items[1]
const [locA, locB, locA2] = openingStockFixtures.locations
const now = '2026-11-17T12:00:00.000Z'
const templateInput = (name = 'Cycle Count', item = itemA, location = locA) => ({ name, lines: [{ itemId: item.id, locationId: location.id, unit: item.unit }] })
function template(state, input = templateInput()) { return createTemplate(state, 'owner', input, now) }
function draftWithOneLine() {
  const created = template(emptyStocktakeState(tenantA.id))
  const drafted = createCountDraft(created.state, 'staff', created.state.templates[0].id, now)
  return { state: drafted.state, draft: drafted.state.drafts[0], line: drafted.state.drafts[0].lines[0] }
}

test('templates and drafts stay tenant-isolated when switching context', () => {
  const a = template(emptyStocktakeState(tenantA.id))
  assert.equal(a.state.templates.length, 1)
  assert.equal(createCountDraft(emptyStocktakeState(tenantB.id), 'owner', a.state.templates[0].id, now).error, 'Template not found in this tenant.')
  assert.equal(addCountLine(a.state, 'staff', a.state.selectedDraftId, itemB.id, locB.id, now).error, 'This stocktake draft is locked or unavailable.')
})

test('template creation validates role, name, tenant ownership and duplicate item-location scope', () => {
  const empty = emptyStocktakeState(tenantA.id)
  assert.match(createTemplate(empty, 'read_only', templateInput(), now).error, /cannot prepare/)
  assert.match(template(empty, templateInput('   ')).error, /template name/)
  assert.match(template(empty, { name: 'Bad tenant', lines: [{ itemId: itemB.id, locationId: locA.id, unit: itemB.unit }] }).error, /belong/)
  assert.match(template(empty, { name: 'Duplicate', lines: [templateInput().lines[0], templateInput().lines[0]] }).error, /twice/)
  assert.match(template(empty, { name: 'Wrong unit', lines: [{ itemId: itemA.id, locationId: locA.id, unit: 'box' }] }).error, /supported unit/)
  const created = template(empty)
  assert.match(template(created.state).error, /already exists/)
})

test('templates can be edited and only Owner/Admin can remove reusable templates', () => {
  const created = template(emptyStocktakeState(tenantA.id))
  const templateId = created.state.templates[0].id
  const edited = updateTemplate(created.state, 'staff', templateId, templateInput('Edited Scope', itemA, locA2), now)
  assert.equal(edited.state.templates[0].name, 'Edited Scope')
  assert.equal(edited.state.templates[0].lines[0].locationId, locA2.id)
  assert.match(removeTemplate(edited.state, 'staff', templateId, now).error, /Owner or Admin/)
  assert.equal(removeTemplate(edited.state, 'admin', templateId, now).state.templates.length, 0)
})

test('template reuse creates independent count drafts and does not mutate the reusable scope', () => {
  const created = template(emptyStocktakeState(tenantA.id))
  const id = created.state.templates[0].id
  const first = createCountDraft(created.state, 'staff', id, now)
  const counted = editCount(first.state, 'staff', first.state.selectedDraftId, first.state.drafts[0].lines[0].id, '3', now)
  const second = createCountDraft(counted.state, 'staff', id, now)
  assert.equal(second.state.drafts.length, 2)
  assert.equal(second.state.drafts[0].lines[0].countedQuantity, '3')
  assert.equal(second.state.drafts[1].lines[0].countedQuantity, '')
  assert.equal(second.state.templates[0].lines.length, 1)
})

test('Full, Quick, and Custom preparation preserve tenant and location scope', () => {
  const empty = emptyStocktakeState(tenantA.id)
  const full = createCountDraftFromScope(empty, 'staff', { mode: 'full', locationId: locA.id, lines: [{ itemId: itemA.id, locationId: locA.id }] }, now)
  assert.equal(full.error, undefined)
  assert.equal(full.state.drafts[0].preparationMode, 'full')
  assert.equal(full.state.drafts[0].locationId, locA.id)
  assert.equal(full.state.drafts[0].lines[0].locationId, locA.id)
  assert.equal(saveStocktakeState({ setItem: () => {} }, full.state, tenantA.id), true)
  assert.equal(loadStocktakeState({ getItem: () => JSON.stringify(full.state) }, tenantA.id).drafts[0].preparationMode, 'full')
  assert.match(createCountDraftFromScope(empty, 'staff', { mode: 'full', locationId: locA.id, lines: [] }, now).error, /at least one/)
  assert.match(createCountDraftFromScope(empty, 'staff', { mode: 'custom', lines: [null] }, now).error, /valid item and location lines/)
  assert.match(createCountDraftFromScope(empty, 'staff', { mode: 'quick', locationId: locA.id, lines: {} }, now).error, /valid item and location lines/)
  assert.match(createCountDraftFromScope(empty, 'staff', { mode: 'full', locationId: locA.id, lines: [{ itemId: itemA.id, locationId: locA.id }, { itemId: itemA.id, locationId: locA2.id }] }, now).error, /same item and location twice|Full preparation/)

  const quick = createCountDraftFromScope(empty, 'staff', { mode: 'quick', locationId: locA2.id, lines: [{ itemId: itemA.id }] }, now)
  assert.equal(quick.state.drafts[0].lines[0].locationId, locA2.id)
  assert.equal(quick.state.drafts[0].preparationMode, 'quick')
  assert.match(createCountDraftFromScope(empty, 'staff', { mode: 'quick', locationId: locB.id, lines: [{ itemId: itemA.id }] }, now).error, /belonging to this tenant/)

  const custom = createCountDraftFromScope(empty, 'staff', { mode: 'custom', lines: [{ itemId: itemA.id, locationId: locA.id }, { itemId: itemA.id, locationId: locA2.id }] }, now)
  assert.equal(custom.state.drafts[0].lines.length, 2)
  assert.equal(custom.state.drafts[0].locationId, null)
  assert.match(createCountDraftFromScope(emptyStocktakeState(tenantB.id), 'staff', { mode: 'custom', lines: [{ itemId: itemA.id, locationId: locA.id }] }, now).error, /belong to this tenant/)
})

test('count entry keeps blank distinct from explicit zero and records optional variance explanations', () => {
  const empty = emptyStocktakeState(tenantA.id)
  const prepared = createCountDraftFromScope(empty, 'staff', { mode: 'quick', locationId: locA.id, lines: [{ itemId: itemA.id }] }, now)
  const draft = prepared.state.drafts[0]
  const line = draft.lines[0]
  assert.equal(line.countedQuantity, '')
  assert.match(submitCountDraft(prepared.state, 'staff', draft.id, now).error, /every draft line/)
  const zero = editCount(prepared.state, 'staff', draft.id, line.id, '0', now)
  assert.equal(zero.state.drafts[0].lines[0].countedQuantity, '0')
  const explained = editCountExplanation(zero.state, 'staff', draft.id, line.id, 'Counted twice; shelf was empty.', now)
  assert.equal(explained.state.drafts[0].lines[0].varianceExplanation, 'Counted twice; shelf was empty.')
  assert.equal(explained.state.audit.at(-1).action, 'count-explanation-entered')
  assert.match(editCountExplanation(explained.state, 'staff', draft.id, line.id, 'x'.repeat(501), now).error, /500 characters/)
  const submitted = submitCountDraft(explained.state, 'staff', draft.id, now)
  assert.equal(submitted.state.drafts[0].status, 'submitted')
  const reviewed = reviewCountDraft(submitted.state, 'admin', draft.id, now)
  const approved = approveCountDraft(reviewed.state, 'owner', draft.id, now)
  assert.equal(approved.state.drafts[0].lines[0].countedQuantity, '0')
  assert.equal(approved.state.drafts[0].status, 'approved')
  assert.match(editCountExplanation(approved.state, 'staff', draft.id, line.id, '', now).error, /locked/)
  assert.equal(saveStocktakeState({ setItem: () => {} }, approved.state, tenantA.id), true)
})

test('stale reviewed draft returns to correction with an audit note and preserves count history', () => {
  const prepared = createCountDraftFromScope(emptyStocktakeState(tenantA.id), 'staff', { mode: 'quick', locationId: locA.id, lines: [{ itemId: itemA.id }] }, now)
  const draft = prepared.state.drafts[0]
  const counted = editCount(prepared.state, 'staff', draft.id, draft.lines[0].id, '0', now)
  const submitted = submitCountDraft(counted.state, 'staff', draft.id, now)
  const staleSubmission = { ...submitted.state, drafts: submitted.state.drafts.map(row => ({ ...row, expectedFixtureVersion: 'old-fixture' })) }
  assert.match(reviewCountDraft(staleSubmission, 'owner', draft.id, now).error, /stale.*recount/)
  const reviewed = reviewCountDraft(submitted.state, 'owner', draft.id, now)
  const withStaleFixture = { ...reviewed.state, drafts: reviewed.state.drafts.map(row => ({ ...row, expectedFixtureVersion: 'old-fixture' })) }
  assert.equal(loadStocktakeState({ getItem: () => JSON.stringify(withStaleFixture) }, tenantA.id).drafts[0].status, 'reviewed')
  assert.match(approveCountDraft(withStaleFixture, 'admin', draft.id, now).error, /stale.*recount/)
  const returned = returnCountDraftToEditing(withStaleFixture, 'admin', draft.id, now, 'Expected fixture changed; recount before review.')
  assert.equal(returned.state.drafts[0].status, 'editing')
  assert.equal(returned.state.drafts[0].expectedFixtureVersion, 'synthetic-expected-stock-v1')
  assert.equal(returned.state.drafts[0].lines[0].countedQuantity, '')
  assert.equal(returned.state.drafts[0].recountNumber, 1)
  assert.equal(returned.state.drafts[0].recountHistory[0].lines[0].countedQuantity, '0')
  assert.equal(returned.state.drafts[0].recountHistory[0].expectedFixtureVersion, 'old-fixture')
  assert.equal(returned.state.drafts[0].reviewReturnReason, 'Expected fixture changed; recount before review.')
  assert.equal(returned.state.audit.at(-1).reason, 'Expected fixture changed; recount before review.')
  assert.equal(returned.state.audit.at(-1).recountNumber, 1)
  const corruptHistory = { ...returned.state, drafts: returned.state.drafts.map(row => ({ ...row, recountHistory: [{ ...row.recountHistory[0], lines: [{ ...row.recountHistory[0].lines[0], itemId: itemB.id }] }] })) }
  assert.equal(loadStocktakeState({ getItem: () => JSON.stringify(corruptHistory) }, tenantA.id).drafts.length, 0)
  const recounted = editCount(returned.state, 'staff', draft.id, draft.lines[0].id, '3', now)
  const resubmitted = submitCountDraft(recounted.state, 'staff', draft.id, now)
  assert.equal(resubmitted.state.drafts[0].lines[0].countedQuantity, '3')
  assert.equal(reviewCountDraft(resubmitted.state, 'owner', draft.id, now).state.drafts[0].status, 'reviewed')
  assert.match(returnCountDraftToEditing(withStaleFixture, 'staff', draft.id, now, 'Reason').error, /Owner or Admin/)
  assert.match(returnCountDraftToEditing(withStaleFixture, 'admin', draft.id, now, 'x'.repeat(501)).error, /500 characters/)
})

test('persisted preparation metadata and explanation remain structurally tenant-safe', () => {
  const prepared = createCountDraftFromScope(emptyStocktakeState(tenantA.id), 'staff', { mode: 'quick', locationId: locA.id, lines: [{ itemId: itemA.id }] }, now)
  const state = prepared.state
  const valid = state.drafts[0]
  const corruptions = [
    { ...state, drafts: [{ ...valid, preparationMode: 'unbounded' }] },
    { ...state, drafts: [{ ...valid, lines: [null] }] },
    { ...state, drafts: [{ ...valid, nextLineNumber: 1 }] },
    { ...state, drafts: [{ ...valid, locationId: locA2.id }] },
    { ...state, drafts: [{ ...valid, lines: [{ ...valid.lines[0], locationId: locA2.id }] }] },
    { ...state, drafts: [{ ...valid, lines: [{ ...valid.lines[0], varianceExplanation: { text: 'bad' } }] }] },
    { ...state, audit: [{ entityId: valid.id, action: 'draft-created-from-scope', at: now, reason: 'x'.repeat(501) }] },
  ]
  for (const corrupted of corruptions) assert.deepEqual(loadStocktakeState({ getItem: () => JSON.stringify(corrupted) }, tenantA.id), emptyStocktakeState(tenantA.id))
  assert.equal(loadStocktakeState({ getItem: () => JSON.stringify(state) }, tenantB.id).drafts.length, 0)
})

test('draft allocation skips IDs already present in restored local state', () => {
  const created = template(emptyStocktakeState(tenantA.id))
  const first = createCountDraft(created.state, 'staff', created.state.templates[0].id, now)
  const restoredWithStaleSequence = {
    ...first.state,
    drafts: first.state.drafts.map(draft => ({
      ...draft,
      id: 'stocktake-1',
      lines: draft.lines.map(line => ({ ...line, id: 'stocktake-1-line-1' })),
    })),
    selectedDraftId: 'stocktake-1',
    sequence: 0,
  }
  const next = createCountDraft(restoredWithStaleSequence, 'staff', created.state.templates[0].id, now)
  assert.equal(next.state.drafts[0].id, 'stocktake-1')
  assert.equal(next.state.drafts[1].id, 'stocktake-2')
  assert.equal(new Set(next.state.drafts.map(row => row.id)).size, 2)
  const storage = { setItem: () => {} }
  assert.equal(saveStocktakeState(storage, next.state, tenantA.id), true)
})

test('count entry accepts blank or nonnegative supported precision and rejects malformed quantities', () => {
  const { state, draft, line } = draftWithOneLine()
  for (const bad of ['-1', '1.2345', '1e2', 'NaN', 'Infinity', '.5', '01']) assert.match(editCount(state, 'staff', draft.id, line.id, bad, now).error, /nonnegative count/)
  assert.equal(editCount(state, 'staff', draft.id, line.id, '', now).state.drafts[0].lines[0].countedQuantity, '')
  assert.equal(editCount(state, 'staff', draft.id, line.id, '0.125', now).state.drafts[0].lines[0].countedQuantity, '0.125')
})

test('draft lines can be added and removed with ownership and duplicate checks', () => {
  const { state, draft } = draftWithOneLine()
  assert.match(addCountLine(state, 'staff', draft.id, itemA.id, locA.id, now).error, /already in the draft/)
  assert.match(addCountLine(state, 'staff', draft.id, itemB.id, locB.id, now).error, /belonging to this tenant/)
  const added = addCountLine(state, 'staff', draft.id, itemA.id, locA2.id, now)
  assert.equal(added.state.drafts[0].lines.length, 2)
  assert.equal(removeCountLine(added.state, 'staff', draft.id, added.state.drafts[0].lines[1].id, now).state.drafts[0].lines.length, 1)
})

test('removing a non-tail custom line and adding a new scope allocates a unique durable line ID', () => {
  const prepared = createCountDraftFromScope(emptyStocktakeState(tenantA.id), 'staff', {
    mode: 'custom',
    lines: [{ itemId: itemA.id, locationId: locA.id }, { itemId: itemA.id, locationId: locA2.id }],
  }, now)
  const draft = prepared.state.drafts[0]
  const removed = removeCountLine(prepared.state, 'staff', draft.id, draft.lines[0].id, now)
  const added = addCountLine(removed.state, 'staff', draft.id, itemA.id, locA.id, now)
  assert.equal(added.error, undefined)
  const updatedDraft = added.state.drafts[0]
  assert.deepEqual(updatedDraft.lines.map(line => line.id), [`${draft.id}-line-2`, `${draft.id}-line-3`])
  assert.equal(new Set(updatedDraft.lines.map(line => line.id)).size, updatedDraft.lines.length)

  const counted = editCount(added.state, 'staff', draft.id, `${draft.id}-line-3`, '6', now)
  const values = new Map()
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
  assert.equal(saveStocktakeState(storage, counted.state, tenantA.id), true)
  const recovered = loadStocktakeState(storage, tenantA.id)
  assert.equal(recovered.drafts[0].lines[1].countedQuantity, '6')
  assert.equal(recovered.drafts[0].nextLineNumber, 4)
})

test('review requires complete counts and locks contents until Owner/Admin returns to editing', () => {
  const { state, draft, line } = draftWithOneLine()
  assert.match(submitCountDraft(state, 'staff', draft.id, now).error, /every draft line/)
  assert.match(reviewCountDraft(state, 'owner', draft.id, now).error, /submitted/)
  const counted = editCount(state, 'staff', draft.id, line.id, '0', now)
  const submitted = submitCountDraft(counted.state, 'staff', draft.id, now)
  assert.equal(submitted.state.audit.at(-1).actorRole, 'staff')
  assert.match(reviewCountDraft(submitted.state, 'staff', draft.id, now).error, /Owner or Admin/)
  const reviewed = reviewCountDraft(submitted.state, 'owner', draft.id, now)
  assert.equal(reviewed.state.drafts[0].status, 'reviewed')
  assert.match(editCount(reviewed.state, 'staff', draft.id, line.id, '4', now).error, /locked/)
  assert.match(returnCountDraftToEditing(reviewed.state, 'staff', draft.id, now).error, /Owner or Admin/)
  const returned = returnCountDraftToEditing(reviewed.state, 'admin', draft.id, now)
  assert.equal(returned.state.drafts[0].status, 'editing')
  assert.equal(returned.state.drafts[0].lines[0].countedQuantity, '')
  assert.equal(returned.state.drafts[0].recountHistory.length, 1)
})

test('persisted reviewed drafts require at least one complete count and Staff cannot review', () => {
  const { state, draft, line } = draftWithOneLine()
  const counted = editCount(state, 'staff', draft.id, line.id, '2', now)
  const submitted = submitCountDraft(counted.state, 'staff', draft.id, now)
  const reviewed = reviewCountDraft(submitted.state, 'admin', draft.id, now)
  assert.equal(reviewed.state.drafts[0].status, 'reviewed')
  assert.equal(loadStocktakeState({ getItem: () => JSON.stringify(reviewed.state) }, tenantA.id).drafts[0].status, 'reviewed')

  const incomplete = { ...counted.state, drafts: [{ ...counted.state.drafts[0], status: 'reviewed', lines: [{ ...line, countedQuantity: '' }] }] }
  const incompleteSubmission = { ...counted.state, drafts: [{ ...counted.state.drafts[0], status: 'submitted', lines: [{ ...line, countedQuantity: '' }] }] }
  const incompleteApproval = { ...counted.state, drafts: [{ ...counted.state.drafts[0], status: 'approved', lines: [{ ...line, countedQuantity: '' }] }] }
  const empty = { ...counted.state, drafts: [{ ...counted.state.drafts[0], status: 'reviewed', lines: [] }] }
  for (const corrupted of [incomplete, incompleteSubmission, incompleteApproval, empty]) {
    assert.deepEqual(loadStocktakeState({ getItem: () => JSON.stringify(corrupted) }, tenantA.id), emptyStocktakeState(tenantA.id))
    assert.equal(saveStocktakeState({ setItem: () => assert.fail('incomplete reviewed state must not persist') }, corrupted, tenantA.id), false)
  }
  assert.match(reviewCountDraft(submitted.state, 'staff', draft.id, now).error, /Owner or Admin/)
})

test('Owner/Admin may create a linked correction draft only from a closed posted synthetic source fixture', () => {
  const { state, draft, line } = draftWithOneLine()
  const counted = editCount(state, 'staff', draft.id, line.id, '2', now)
  const submitted = submitCountDraft(counted.state, 'staff', draft.id, now)
  const reviewed = reviewCountDraft(submitted.state, 'admin', draft.id, now)
  assert.match(approveCountDraft(reviewed.state, 'staff', draft.id, now).error, /Owner or Admin/)
  const approved = approveCountDraft(reviewed.state, 'owner', draft.id, now)
  assert.equal(approved.state.audit.at(-1).toStatus, 'approved')
  const source = syntheticClosedStocktakeFixtures.find(row => row.tenantId === tenantA.id)
  assert.match(createLinkedCorrectionDraft(approved.state, 'staff', source.id, 'Correction', now).error, /Owner or Admin/)
  assert.match(createLinkedCorrectionDraft(approved.state, 'admin', draft.id, 'Recount shelf', now).error, /Closed posted stocktake fixture/)
  assert.match(createLinkedCorrectionDraft(approved.state, 'admin', source.id, '  ', now).error, /correction reason/)
  const correction = createLinkedCorrectionDraft(approved.state, 'admin', source.id, 'Recount shelf', now)
  const child = correction.state.drafts.find(row => row.id === correction.state.selectedDraftId)
  const collisionSafe = createLinkedCorrectionDraft({ ...approved.state, sequence: 1 }, 'owner', source.id, 'Avoid an occupied ID', now)
  assert.equal(collisionSafe.state.drafts.at(-1).id, 'stocktake-3')
  assert.equal(new Set(collisionSafe.state.drafts.map(row => row.id)).size, collisionSafe.state.drafts.length)
  assert.equal(child.correctionOfStocktakeId, source.id)
  assert.equal(child.correctionReason, 'Recount shelf')
  assert.equal(child.lines[0].countedQuantity, '')
  assert.equal(correction.state.audit.at(-1).relatedStocktakeFixtureId, source.id)
  assert.equal(loadStocktakeState({ getItem: () => JSON.stringify(correction.state) }, tenantA.id).drafts.length, 2)
  const foreignSource = syntheticClosedStocktakeFixtures.find(row => row.tenantId === tenantB.id)
  const corruptLink = { ...correction.state, drafts: correction.state.drafts.map(row => row.id === child.id ? { ...row, correctionOfStocktakeId: foreignSource.id } : row) }
  assert.equal(loadStocktakeState({ getItem: () => JSON.stringify(corruptLink) }, tenantA.id).drafts.length, 0)
  for (const field of ['movements', 'stockBalances', 'reservations', 'payments', 'journals', 'postedAt']) assert.equal(correction.state[field], undefined)
})

test('submission, review, approval, recount and linked correction recover from tenant-local storage', () => {
  const values = new Map()
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
  const prepared = createCountDraftFromScope(emptyStocktakeState(tenantA.id), 'staff', { mode: 'quick', locationId: locA.id, lines: [{ itemId: itemA.id }] }, now)
  const draft = prepared.state.drafts[0]
  const counted = editCount(prepared.state, 'staff', draft.id, draft.lines[0].id, '13', now)
  const submitted = submitCountDraft(counted.state, 'staff', draft.id, now)
  assert.equal(saveStocktakeState(storage, submitted.state, tenantA.id), true)
  const recoveredSubmission = loadStocktakeState(storage, tenantA.id)
  assert.equal(recoveredSubmission.drafts[0].status, 'submitted')
  const reviewed = reviewCountDraft(recoveredSubmission, 'owner', draft.id, now)
  assert.equal(saveStocktakeState(storage, reviewed.state, tenantA.id), true)
  const approved = approveCountDraft(loadStocktakeState(storage, tenantA.id), 'admin', draft.id, now)
  assert.equal(saveStocktakeState(storage, approved.state, tenantA.id), true)
  const source = syntheticClosedStocktakeFixtures.find(row => row.tenantId === tenantA.id)
  const correction = createLinkedCorrectionDraft(loadStocktakeState(storage, tenantA.id), 'owner', source.id, 'Recount after review', now)
  assert.equal(saveStocktakeState(storage, correction.state, tenantA.id), true)
  const recovered = loadStocktakeState(storage, tenantA.id)
  assert.deepEqual(recovered.drafts.map(row => row.status), ['approved', 'editing'])
  assert.equal(recovered.drafts[1].correctionOfStocktakeId, source.id)
  assert.equal(recovered.drafts[1].correctionReason, 'Recount after review')
  assert.equal(loadStocktakeState(storage, tenantB.id).drafts.length, 0)
})

test('Owner/Admin may reset or cancel unfinished drafts; recovery preserves cancelled history', () => {
  const { state, draft, line } = draftWithOneLine()
  const counted = editCount(state, 'staff', draft.id, line.id, '8', now)
  assert.match(resetCountDraft(counted.state, 'staff', draft.id, now).error, /Owner or Admin/)
  const reset = resetCountDraft(counted.state, 'owner', draft.id, now)
  assert.equal(reset.state.drafts[0].lines[0].countedQuantity, '')
  const cancelled = cancelCountDraft(counted.state, 'admin', draft.id, now)
  assert.equal(cancelled.state.drafts[0].status, 'cancelled')
  assert.match(cancelCountDraft(cancelled.state, 'admin', draft.id, now).error, /unfinished draft/)
  assert.deepEqual(cancelled.state.audit.map(row => row.action), ['template-created', 'draft-created-from-template', 'count-entered', 'draft-cancelled'])
  const submitted = submitCountDraft(counted.state, 'staff', draft.id, now)
  const cancelledSubmission = cancelCountDraft(submitted.state, 'owner', draft.id, now)
  assert.equal(cancelledSubmission.state.drafts[0].status, 'cancelled')
  assert.equal(cancelledSubmission.state.audit.at(-1).fromStatus, 'submitted')
})

test('local storage isolates tenants, recovers drafts, and fails closed on corrupt/spoofed data', () => {
  const values = new Map()
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
  const created = template(emptyStocktakeState(tenantA.id))
  const withDraft = createCountDraft(created.state, 'staff', created.state.templates[0].id, now)
  assert.equal(saveStocktakeState(storage, withDraft.state, tenantA.id), true)
  assert.equal(loadStocktakeState(storage, tenantA.id).drafts.length, 1)
  assert.equal(loadStocktakeState(storage, tenantB.id).drafts.length, 0)
  assert.equal(saveStocktakeState(storage, withDraft.state, tenantB.id), false)
  values.set(`marketnexa.synthetic.stocktakes.v1:${tenantB.id}`, JSON.stringify({ ...withDraft.state, tenantId: tenantB.id }))
  assert.equal(loadStocktakeState(storage, tenantB.id).drafts.length, 0)
  assert.equal(loadStocktakeState({ getItem: () => '{bad' }, tenantA.id).drafts.length, 0)
  assert.equal(saveStocktakeState({ setItem: () => { throw Error('quota') } }, emptyStocktakeState(tenantA.id), tenantA.id), false)
})

test('persisted stocktake state rejects malformed nested lines and cross-tenant item/location ownership', () => {
  const created = template(emptyStocktakeState(tenantA.id))
  const drafted = createCountDraft(created.state, 'staff', created.state.templates[0].id, now)
  const state = drafted.state
  const validLine = state.drafts[0].lines[0]
  const corruptions = [
    { ...state, templates: [null] },
    { ...state, templates: [{ ...state.templates[0], lines: {} }] },
    { ...state, templates: [{ ...state.templates[0], lines: [{ itemId: itemA.id }] }] },
    { ...state, templates: [{ ...state.templates[0], lines: [{ itemId: itemB.id, locationId: locA.id, unit: itemB.unit }] }] },
    { ...state, templates: [{ ...state.templates[0], lines: [{ itemId: itemA.id, locationId: locB.id, unit: itemA.unit }] }] },
    { ...state, drafts: [{ ...state.drafts[0], lines: [null] }] },
    { ...state, drafts: [{ ...state.drafts[0], lines: [{ ...validLine, itemId: itemB.id }] }] },
    { ...state, drafts: [{ ...state.drafts[0], lines: [{ ...validLine, locationId: locB.id }] }] },
    { ...state, drafts: [{ ...state.drafts[0], lines: [{ ...validLine, countedQuantity: '1e2' }] }] },
    { ...state, drafts: [{ ...state.drafts[0], lines: [validLine, { ...validLine, id: 'duplicate-line-id' }] }] },
    { ...state, selectedDraftId: 'missing-draft' },
    { ...state, audit: [{}] },
  ]
  for (const corrupted of corruptions) {
    assert.deepEqual(loadStocktakeState({ getItem: () => JSON.stringify(corrupted) }, tenantA.id), emptyStocktakeState(tenantA.id))
  }
  const emptyDraft = { ...state, drafts: [{ ...state.drafts[0], lines: [] }] }
  assert.equal(loadStocktakeState({ getItem: () => JSON.stringify(emptyDraft) }, tenantA.id).drafts[0].lines.length, 0)
  assert.equal(saveStocktakeState({ setItem: () => assert.fail('invalid state must not persist') }, corruptions[5], tenantA.id), false)
})

test('all draft/template actions produce no movement, balance, reservation, payment or journal surfaces', () => {
  const { state, draft, line } = draftWithOneLine()
  const counted = editCount(state, 'staff', draft.id, line.id, '2', now)
  const submitted = submitCountDraft(counted.state, 'staff', draft.id, now)
  const reviewed = reviewCountDraft(submitted.state, 'owner', draft.id, now)
  const approved = approveCountDraft(reviewed.state, 'owner', draft.id, now)
  for (const field of ['movements', 'stockBalances', 'reservations', 'payments', 'journals', 'submissions', 'postedAt']) assert.equal(approved.state[field], undefined)
  const scoped = createCountDraftFromScope(emptyStocktakeState(tenantA.id), 'staff', { mode: 'quick', locationId: locA.id, lines: [{ itemId: itemA.id }] }, now)
  for (const field of ['movements', 'stockBalances', 'reservations', 'payments', 'journals', 'submissions', 'postedAt']) assert.equal(scoped.state[field], undefined)
})

test('synthetic stocktake UI has no network write or live API path and exposes keyboard labels', async () => {
  const fs = await import('node:fs/promises')
  const component = await fs.readFile(new URL('../src/components/SyntheticStocktakes.tsx', import.meta.url), 'utf8')
  const app = await fs.readFile(new URL('../src/App.tsx', import.meta.url), 'utf8')
  const css = await fs.readFile(new URL('../src/components/SyntheticStocktakes.css', import.meta.url), 'utf8')
  assert.doesNotMatch(component, /fetch\(|supabase|request\(|submitStocktake|postStocktake/i)
  assert.match(app, /page === 'Inventory Draft Workbench' && demoMode/)
  assert.match(component, /<form onSubmit=/)
  assert.match(component, /canApprovePreparation/)
  assert.match(component, /Submit counts for review/)
  assert.match(component, /Review submitted counts/)
  assert.match(component, /Approve review/)
  assert.match(component, /Create linked correction draft/)
  assert.match(component, /syntheticClosedStocktakeFixtures/)
  assert.match(component, /closed and posted synthetic source fixture/)
  assert.match(component, /Cancel submitted draft/)
  assert.match(component, /Cancel reviewed draft/)
  assert.match(component, /disabled={!allowed \|\| !draft\.lines\.length/)
  assert.match(component, /disabled={!canApprovePreparation}/)
  assert.match(component, /Recount history/)
  assert.match(component, /Local workflow audit/)
  assert.match(component, /<legend>/)
  assert.match(component, /aria-label=/)
  assert.match(component, /scope="col"/)
  assert.match(component, /Preparation scope/)
  assert.match(component, /value="full"/)
  assert.match(component, /value="quick"/)
  assert.match(component, /value="custom"/)
  assert.match(component, /blank means not counted; zero is a counted quantity/)
  assert.match(component, /Unresolved discrepancy summary/)
  assert.match(component, /no values are allocated across variants/)
  assert.match(component, /Optional variance explanation/)
  assert.match(component, /Return stale draft for recount/)
  assert.match(component, /onBlur=\{\(\) => commitCount/)
  assert.match(component, /hasPendingCount/)
  assert.match(css, /focus-visible/)
  assert.match(css, /grid-template-columns: minmax\(0, .9fr\) minmax\(0, 1.4fr\)/)
  assert.match(css, /\.synthetic-table-wrap \{ min-width: 0; max-width: 100%; overflow-x: auto/)
  assert.match(css, /min-width: 500px/)
  const workbench = await fs.readFile(new URL('../src/components/SyntheticInventoryWorkbench.tsx', import.meta.url), 'utf8')
  assert.match(workbench, /role="tablist"/)
  assert.match(workbench, /ArrowRight/)
  assert.match(workbench, /OpeningStockDrafts/)
  assert.match(workbench, /SyntheticStocktakes/)
  assert.match(workbench, /onTenantChange={setTenantId}/)
  assert.match(workbench, /onRoleChange={setRole}/)
  assert.doesNotMatch(workbench, /fetch\(|supabase|\.post\(/i)
})
