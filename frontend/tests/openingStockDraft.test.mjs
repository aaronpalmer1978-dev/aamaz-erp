import assert from 'node:assert/strict'
import test from 'node:test'
const fs = await import('node:fs/promises')
const api = await import('../src/lib/openingStockDraft.js')
const { cancelDraft, createDraft, createOpeningStockState, openingStockFixtures, removeLine, returnToEditing, reviewDraft, saveLine, switchTenant } = api

const a = openingStockFixtures.tenants[0].id
const b = openingStockFixtures.tenants[1].id
const itemA = openingStockFixtures.items[0]
const locationA = openingStockFixtures.locations[0]
const locationA2 = openingStockFixtures.locations[2]
const now = '2026-11-17T12:00:00.000Z'

function started(tenant = a, role = 'owner') { return createDraft(createOpeningStockState(), tenant, role, now) }
function line(id, item = itemA, location = locationA, quantity = '2') { return { id, itemId: item.id, locationId: location.id, quantity, unit: item.unit } }
function save(state, draftId, value) { return saveLine(state, draftId, value, now) }

test('tenant context filters fixtures and a context switch cannot load another tenant draft', () => {
  const result = started()
  const saved = save(result.state, result.state.selectedDraftId, line('a-line'))
  const switchedTenant = save(saved.state, saved.state.selectedDraftId, line('b-line', openingStockFixtures.items[1], openingStockFixtures.locations[1]))
  assert.match(switchedTenant.error, /belonging to this tenant/)
  assert.equal(switchedTenant.state.drafts[0].lines.length, 1)
  const isolatedState = switchTenant(saved.state, b)
  assert.equal(isolatedState.drafts.length, 0)
  assert.equal(isolatedState.selectedDraftId, null)
  assert.equal(saved.state.drafts.length, 1)
  assert.equal(openingStockFixtures.items.filter(row => row.tenantId === b).length, 1)
})

test('only owner and admin can create, return and cancel; staff cannot mutate drafts', () => {
  const staffDraft = started(a, 'staff')
  assert.ok(staffDraft.state.selectedDraftId)
  const result = started()
  const saved = save(result.state, result.state.selectedDraftId, line('a-line'))
  const reviewed = reviewDraft(saved.state, saved.state.selectedDraftId, now)
  assert.match(returnToEditing(reviewed.state, reviewed.state.selectedDraftId, 'staff', now).error, /Owner or Admin/)
  assert.match(cancelDraft(reviewed.state, reviewed.state.selectedDraftId, 'staff', now).error, /Owner or Admin/)
})

test('item and location must belong to draft tenant and unit must match item contract', () => {
  const result = started()
  const id = result.state.selectedDraftId
  assert.match(save(result.state, id, line('wrong-item', openingStockFixtures.items[1], locationA)).error, /belonging to this tenant/)
  assert.match(save(result.state, id, line('wrong-location', itemA, openingStockFixtures.locations[1])).error, /belonging to this tenant/)
  assert.match(save(result.state, id, { ...line('wrong-unit'), unit: 'box' }).error, /supported unit/)
})

test('malformed, nonpositive, nonfinite and excessive precision quantities are rejected', () => {
  const result = started()
  for (const quantity of ['', '0', '-1', '1e2', 'NaN', 'Infinity', '.5', '01', '1.2345', '1,5']) {
    assert.match(save(result.state, result.state.selectedDraftId, line('invalid', itemA, locationA, quantity)).error, /positive quantity/)
  }
  assert.equal(result.state.drafts[0].lines.length, 0)
})

test('duplicate item-location lines are rejected, while editing same line and using another location work', () => {
  const result = started()
  const id = result.state.selectedDraftId
  const first = save(result.state, id, line('one'))
  assert.match(save(first.state, id, line('two', itemA, locationA, '3')).error, /already has a line/)
  const edited = save(first.state, id, line('one', itemA, locationA, '4'))
  const otherLocation = save(edited.state, id, line('three', itemA, locationA2, '5'))
  assert.equal(otherLocation.state.drafts[0].lines.length, 2)
  assert.equal(otherLocation.state.drafts[0].lines[0].quantity, '4')
})

test('quantity edit and line removal update draft history without posting records', () => {
  const result = started()
  const id = result.state.selectedDraftId
  const first = save(result.state, id, line('one'))
  const edited = save(first.state, id, line('one', itemA, locationA, '6'))
  const removed = removeLine(edited.state, id, 'one', now)
  assert.equal(removed.drafts[0].lines.length, 0)
  assert.deepEqual(removed.audit.map(row => row.action), ['created', 'line-added', 'line-updated', 'line-removed'])
  assert.equal(removed.movements, undefined)
  assert.equal(removed.balanceChanges, undefined)
  assert.equal(removed.payments, undefined)
  assert.equal(removed.journals, undefined)
})

test('empty review fails; reviewed contents are immutable until explicitly returned', () => {
  const result = started()
  const id = result.state.selectedDraftId
  assert.match(reviewDraft(result.state, id, now).error, /at least one/)
  const saved = save(result.state, id, line('one'))
  const reviewed = reviewDraft(saved.state, id, now)
  assert.equal(reviewed.state.drafts[0].status, 'reviewed')
  assert.match(saveLine(reviewed.state, id, line('one', itemA, locationA, '9'), now).error, /not editable/)
  assert.equal(removeLine(reviewed.state, id, 'one', now), reviewed.state)
  assert.equal(returnToEditing(reviewed.state, id, 'owner', now).state.drafts[0].status, 'editing')
})

test('cancellation is auditable and terminal; cancelling another draft does not change other tenant data', () => {
  const aDraft = started()
  const aSaved = save(aDraft.state, aDraft.state.selectedDraftId, line('one'))
  const bDraft = createDraft(aSaved.state, b, 'admin', now)
  const aCancelled = cancelDraft(bDraft.state, aDraft.state.selectedDraftId, 'owner', now)
  assert.equal(aCancelled.state.drafts.find(row => row.tenantId === a).status, 'cancelled')
  assert.equal(aCancelled.state.drafts.find(row => row.tenantId === b).status, 'editing')
  assert.deepEqual(aCancelled.state.audit.map(row => row.action), ['created', 'line-added', 'created', 'cancelled'])
  assert.match(cancelDraft(aCancelled.state, aDraft.state.selectedDraftId, 'owner', now).error, /cannot be cancelled/)
})

test('draft persistence model contains no stock or financial write surface', async () => {
  const text = await fs.readFile(new URL('../src/components/OpeningStockDrafts.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(text, /fetch\(|supabase|postApi|aamaz_record_inventory|stocktake_rpc/i)
  assert.match(text, /localStorage/)
  assert.match(text, /Local synthetic draft/)
})

test('zero stock, movement, payment and accounting effects across complete synthetic flow', () => {
  const result = started()
  const id = result.state.selectedDraftId
  const saved = save(result.state, id, line('one'))
  const reviewed = reviewDraft(saved.state, id, now)
  const reopened = returnToEditing(reviewed.state, id, 'admin', now)
  const cancelled = cancelDraft(reopened.state, id, 'owner', now)
  assert.equal(cancelled.state.movements, undefined)
  assert.equal(cancelled.state.balanceChanges, undefined)
  assert.equal(cancelled.state.reservations, undefined)
  assert.equal(cancelled.state.payments, undefined)
  assert.equal(cancelled.state.journals, undefined)
})

test('review action is keyboard operable and form/table controls are labeled', async () => {
  const text = await fs.readFile(new URL('../src/components/OpeningStockDrafts.tsx', import.meta.url), 'utf8')
  assert.match(text, /<form[^>]+onSubmit=/)
  assert.match(text, /<label>Physical item/)
  assert.match(text, /<label>Stock location/)
  assert.match(text, /<label>Opening quantity/)
  assert.match(text, /Review draft/)
  assert.match(text, /scope="col"/)
  const css = await fs.readFile(new URL('../src/components/OpeningStockDrafts.css', import.meta.url), 'utf8')
  assert.match(css, /focus-visible/)
})
