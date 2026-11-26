import assert from 'node:assert/strict'
import test from 'node:test'
import { emptyStocktakeState, createTemplate, createCountDraft, editCount, submitCountDraft, reviewCountDraft } from '../src/lib/stocktakeDrafts.js'
import { openingStockFixtures } from '../src/lib/openingStockDraft.js'
import { previewStocktakeDiscrepancies, syntheticExpectedStock, SYNTHETIC_EXPECTED_STOCK_VERSION } from '../src/lib/stocktakeDiscrepancyPreview.js'

const [tenantA, tenantB] = openingStockFixtures.tenants
const [itemA, itemB] = openingStockFixtures.items
const [locA, locB, locA2] = openingStockFixtures.locations
const now = '2026-11-18T00:00:00.000Z'

function makeDraft(tenant = tenantA, item = itemA, location = locA) {
  const template = createTemplate(emptyStocktakeState(tenant.id), 'owner', {
    name: 'Synthetic discrepancy preview',
    lines: [{ itemId: item.id, locationId: location.id, unit: item.unit }],
  }, now)
  const draftResult = createCountDraft(template.state, 'staff', template.state.templates[0].id, now)
  return draftResult.state.drafts[0]
}

function countedDraft(quantity, options = {}) {
  const draft = makeDraft()
  return {
    ...draft,
    expectedFixtureVersion: options.version ?? draft.expectedFixtureVersion,
    lines: [{ ...draft.lines[0], countedQuantity: quantity }],
  }
}

test('preview reports exact, positive, and negative differences without rounding drift', () => {
  const exact = previewStocktakeDiscrepancies(countedDraft('12'), tenantA.id, 'staff')
  assert.equal(exact.status, 'ready')
  assert.equal(exact.lines[0].status, 'match')
  assert.equal(exact.lines[0].difference, '0')
  assert.match(exact.feedback, /does not approve or post/)

  const surplus = previewStocktakeDiscrepancies(countedDraft('12.125'), tenantA.id, 'owner')
  assert.equal(surplus.lines[0].status, 'surplus')
  assert.equal(surplus.lines[0].difference, '0.125')
  assert.match(surplus.feedback, /authorized review; none are accepted or posted/)

  const shortage = previewStocktakeDiscrepancies(countedDraft('11.875'), tenantA.id, 'admin')
  assert.equal(shortage.lines[0].status, 'shortage')
  assert.equal(shortage.lines[0].difference, '-0.125')
})

test('preview preserves exact differences for quantities beyond JavaScript safe integers', () => {
  const quantity = '9007199254740993'
  const draft = countedDraft(quantity)
  const count = editCount(
    { ...emptyStocktakeState(tenantA.id), drafts: [draft], selectedDraftId: draft.id },
    'staff', draft.id, draft.lines[0].id, quantity, now,
  )
  assert.equal(count.error, undefined, 'the existing decimal draft contract accepts this finite integer quantity')

  const preview = previewStocktakeDiscrepancies(count.state.drafts[0], tenantA.id, 'staff')
  assert.equal(preview.status, 'ready')
  assert.equal(preview.lines[0].difference, '9007199254740981')
  assert.equal(preview.lines[0].status, 'surplus')
})

test('blank or malformed counts are invalid and stale fixture snapshots never compare', () => {
  for (const quantity of ['', '-1', '1e2', 'NaN', '1.2345', null]) {
    const preview = previewStocktakeDiscrepancies(countedDraft(quantity), tenantA.id, 'staff')
    assert.equal(preview.status, 'invalid')
    assert.equal(preview.lines.length, 0)
    assert.match(preview.feedback, /blank or invalid/)
  }
  const staleVersion = previewStocktakeDiscrepancies(countedDraft('12', { version: 'older-fixture-v0' }), tenantA.id, 'staff')
  assert.equal(staleVersion.status, 'stale')
  assert.equal(staleVersion.lines.length, 0)
  assert.match(staleVersion.feedback, /Recreate this draft/)

  const missingExpected = previewStocktakeDiscrepancies(countedDraft('12'), tenantA.id, 'staff', [])
  assert.equal(missingExpected.status, 'stale')
  assert.equal(missingExpected.lines.length, 0)
})

test('tenant, item, and location membership are checked before exposing expected quantities', () => {
  const tenantMismatch = previewStocktakeDiscrepancies(countedDraft('12'), tenantB.id, 'owner')
  assert.equal(tenantMismatch.status, 'unavailable')
  assert.equal(tenantMismatch.lines.length, 0)

  const foreignItemDraft = { ...countedDraft('1'), lines: [{ ...countedDraft('1').lines[0], itemId: itemB.id }] }
  const foreignLocationDraft = { ...countedDraft('1'), lines: [{ ...countedDraft('1').lines[0], locationId: locB.id }] }
  assert.equal(previewStocktakeDiscrepancies(foreignItemDraft, tenantA.id, 'staff').status, 'stale')
  assert.equal(previewStocktakeDiscrepancies(foreignLocationDraft, tenantA.id, 'staff').status, 'stale')
  assert.equal(previewStocktakeDiscrepancies(countedDraft('4'), tenantA.id, 'staff').lines[0].expectedQuantity, '12')
  assert.equal(syntheticExpectedStock.some(row => row.tenantId === tenantB.id && row.itemId === itemB.id && row.locationId === locA2.id), false)
})

test('role boundary exposes the read-only preview only to authorized stocktake roles', () => {
  for (const role of ['owner', 'admin', 'staff']) assert.equal(previewStocktakeDiscrepancies(countedDraft('12'), tenantA.id, role).status, 'ready')
  for (const role of ['read_only', 'guest', '']) assert.equal(previewStocktakeDiscrepancies(countedDraft('12'), tenantA.id, role).status, 'unavailable')
})

test('reviewed counts remain locked and preview is pure with zero side effects', () => {
  const draft = makeDraft()
  const state = createTemplate(emptyStocktakeState(tenantA.id), 'owner', { name: 'other', lines: [{ itemId: itemA.id, locationId: locA.id, unit: itemA.unit }] }, now).state
  const populated = createCountDraft(state, 'staff', state.templates[0].id, now)
  const count = editCount(populated.state, 'staff', populated.state.selectedDraftId, populated.state.drafts[0].lines[0].id, '13', now)
  const submitted = submitCountDraft(count.state, 'staff', count.state.selectedDraftId, now)
  const reviewed = reviewCountDraft(submitted.state, 'owner', count.state.selectedDraftId, now)
  assert.equal(reviewed.state.drafts[0].status, 'reviewed')
  assert.match(editCount(reviewed.state, 'staff', reviewed.state.selectedDraftId, reviewed.state.drafts[0].lines[0].id, '12', now).error, /locked/)

  const before = structuredClone(reviewed.state)
  const preview = previewStocktakeDiscrepancies(reviewed.state.drafts[0], tenantA.id, 'staff')
  assert.equal(preview.lines[0].difference, '1')
  assert.deepEqual(reviewed.state, before)
  for (const field of ['movements', 'stockBalances', 'reservations', 'payments', 'journals', 'submissions', 'postedAt']) assert.equal(reviewed.state[field], undefined)
  assert.equal(SYNTHETIC_EXPECTED_STOCK_VERSION, reviewed.state.drafts[0].expectedFixtureVersion)
  assert.equal(draft.tenantId, tenantA.id)
})

test('UI labels fixture expected values and remains local, accessible, and non-posting', async () => {
  const fs = await import('node:fs/promises')
  const component = await fs.readFile(new URL('../src/components/SyntheticStocktakes.tsx', import.meta.url), 'utf8')
  const preview = await fs.readFile(new URL('../src/lib/stocktakeDiscrepancyPreview.js', import.meta.url), 'utf8')
  assert.match(component, /Expected<br\/>\(synthetic fixture\)/)
  assert.match(component, /aria-live="polite"/)
  assert.match(component, /Non-posting discrepancy preview/)
  assert.doesNotMatch(component, /fetch\(|supabase|request\(|postStocktake|submitStocktake/i)
  assert.doesNotMatch(preview, /fetch\(|supabase|inventoryBalance|stockBalances/i)
  assert.match(preview, /syntheticExpectedStock/)
  assert.match(preview, /none are accepted or posted/)
})
