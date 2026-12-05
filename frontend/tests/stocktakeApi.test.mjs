import test from 'node:test'
import assert from 'node:assert/strict'
import { createStocktakeAdapter, StocktakeApiError } from '../src/lib/stocktakeApi.ts'
import {
  allTargetsCounted, canPostRecord, canReviewRecord, canSubmitRecord, getStocktakeCapabilities,
  IdempotencyKeyCache, locationScopeIsValid, optionsForTenant, stocktakeTargets, targetsUseKnownLocations, validateStocktakeCount,
} from '../src/lib/stocktakeWorkflow.ts'

const businessId = 'tenant-a'
const response = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body })
function fixture(overrides = {}) {
  const requests = []
  const api = createStocktakeAdapter({
    businessId,
    getAccessToken: async () => 'synthetic-token',
    baseUrl: 'http://local.test',
    writesEnabled: true,
    fetchImpl: async (url, init = {}) => {
      requests.push({ url: String(url), init })
      return response({ stocktake_id: 'take-1', status: 'draft' })
    },
    ...overrides,
  })
  return { api, requests }
}

test('read paths use the tenant-scoped inventory adapter and bearer token', async () => {
  const { api, requests } = fixture()
  await api.listProducts()
  await api.listStocktakes()
  await api.getStatus()
  assert.deepEqual(requests.map(row => row.url), [
    'http://local.test/api/business/tenant-a/inventory/products',
    'http://local.test/api/business/tenant-a/inventory/stocktakes',
    'http://local.test/api/business/tenant-a/inventory/status',
  ])
  assert.equal(requests[0].init.headers.Authorization, 'Bearer synthetic-token')
})

test('location and template read selections use only the pinned tenant-scoped routes and discard foreign rows', async () => {
  const requests = []
  const api = createStocktakeAdapter({
    businessId, getAccessToken: async () => 'synthetic-token', baseUrl: 'http://local.test',
    fetchImpl: async url => {
      requests.push(String(url))
      if (String(url).endsWith('/locations')) return response({ locations: [
        { id: 'loc-a', business_id: 'tenant-a', name: 'Main', is_default: true, is_active: true },
        { id: 'loc-b', business_id: 'tenant-b', name: 'Foreign', is_default: true, is_active: true },
        { id: 'loc-missing-tenant', name: 'Malformed', is_active: true },
      ], limit: 200 })
      return response({ templates: [
        { id: 'tpl-a', business_id: 'tenant-a', name: 'Weekly', is_archived: false, revisions: [
          { id: 'rev-a', business_id: 'tenant-a', template_id: 'tpl-a', revision_no: 2 },
          { id: 'rev-foreign', business_id: 'tenant-b', template_id: 'tpl-a', revision_no: 3 },
          { id: 'rev-wrong-template', business_id: 'tenant-a', template_id: 'tpl-b', revision_no: 4 },
        ] },
        { id: 'tpl-b', business_id: 'tenant-b', name: 'Foreign', is_archived: false, revisions: [] },
      ], limit: 200 })
    },
  })

  const locations = await api.listLocations()
  const templates = await api.listTemplates()
  assert.deepEqual(requests, [
    'http://local.test/api/business/tenant-a/inventory/locations',
    'http://local.test/api/business/tenant-a/inventory/stocktake-templates',
  ])
  assert.deepEqual(locations.locations.map(location => location.id), ['loc-a'])
  assert.deepEqual(templates.templates.map(template => template.id), ['tpl-a'])
  assert.deepEqual(templates.templates[0].revisions.map(revision => revision.id), ['rev-a'])
})

test('mutations default closed and send no request', async () => {
  let requests = 0
  const api = createStocktakeAdapter({
    businessId, getAccessToken: async () => 'synthetic-token', writesEnabled: false,
    fetchImpl: async () => { requests += 1; return response({}) },
  })
  const mutations = [
    () => api.create({ workflowType: 'full', productIds: ['p1'], locationIds: ['loc1'], idempotencyKey: 'key-1' }),
    () => api.saveLineCount('take-1', 'line-1', '1', 'line-key'),
    () => api.saveObservationCount('take-1', 'obs-1', '1', 'obs-key'),
    () => api.submit('take-1', 'submit-key'),
    () => api.review('take-1', 'approve', '', 'review-key'),
    () => api.post('take-1', 'post-key'),
    () => api.createCorrection('take-1', 'approved synthetic reason', 'correction-key'),
  ]
  for (const mutation of mutations) await assert.rejects(mutation(), /gated pending C6/)
  assert.equal(requests, 0)
})

test('create posts the pinned V2 request, selected tenant products, locations and idempotency key', async () => {
  const { api, requests } = fixture()
  await api.create({ workflowType: 'quick', productIds: ['p1', 'p2'], locationIds: ['l1', 'l2'], idempotencyKey: 'create-1' })
  assert.equal(requests[0].url, 'http://local.test/api/business/tenant-a/inventory/stocktakes')
  assert.equal(requests[0].init.method, 'POST')
  assert.deepEqual(JSON.parse(requests[0].init.body), {
    workflow_version: 2, workflow_type: 'quick', product_ids: ['p1', 'p2'], location_ids: ['l1', 'l2'], idempotency_key: 'create-1',
  })
})

test('create requires unique tenant-scoped selections and a revision for custom mode', async () => {
  const { api, requests } = fixture()
  assert.throws(() => api.create({ workflowType: 'full', productIds: ['p1', 'p1'], locationIds: ['l1'], idempotencyKey: 'k' }), /unique tracked products/)
  assert.throws(() => api.create({ workflowType: 'quick', productIds: ['p1'], locationIds: [], idempotencyKey: 'k' }), /location-scoped/)
  assert.throws(() => api.create({ workflowType: 'custom', productIds: ['p1'], locationIds: ['l1'], idempotencyKey: 'k' }), /template revision/)
  assert.equal(requests.length, 0)
})

test('custom create references the supplied pinned template revision only', async () => {
  const { api, requests } = fixture()
  await api.create({ workflowType: 'custom', productIds: ['p1'], locationIds: ['l1'], templateRevisionId: 'rev-1', idempotencyKey: 'custom-1' })
  assert.deepEqual(JSON.parse(requests[0].init.body), {
    workflow_version: 2, workflow_type: 'custom', product_ids: ['p1'], location_ids: ['l1'], template_revision_id: 'rev-1', idempotency_key: 'custom-1',
  })
})

test('line and aggregate observation counts use separate V2 routes', async () => {
  const { api, requests } = fixture()
  await api.saveLineCount('take/1', 'line-1', '0.125', 'line-key')
  await api.saveObservationCount('take-1', 'obs-1', null, 'obs-key')
  assert.equal(requests[0].url, 'http://local.test/api/business/tenant-a/inventory/stocktakes/take%2F1/lines/line-1/count')
  assert.equal(requests[1].url, 'http://local.test/api/business/tenant-a/inventory/stocktakes/take-1/observations/obs-1/count')
  assert.deepEqual(JSON.parse(requests[0].init.body), { workflow_version: 2, counted_quantity: '0.125', idempotency_key: 'line-key' })
  assert.deepEqual(JSON.parse(requests[1].init.body), { workflow_version: 2, counted_quantity: null, idempotency_key: 'obs-key' })
})

test('V2 count RPC adapter accepts the pinned identifier-and-replay response without a status', async () => {
  const requests = []
  const api = createStocktakeAdapter({
    businessId, getAccessToken: async () => 'synthetic-token', writesEnabled: true,
    fetchImpl: async url => {
      requests.push(String(url))
      return response({ stocktake_id: 'take-1', line_id: 'line-1', observation_id: null, replayed: false })
    },
  })
  const result = await api.saveLineCount('take-1', 'line-1', '3.25', 'line-key')
  assert.equal(result.stocktake_id, 'take-1')
  assert.equal(result.status, undefined)
  assert.equal(requests[0].endsWith('/stocktakes/take-1/lines/line-1/count'), true)

  const replayApi = createStocktakeAdapter({
    businessId, getAccessToken: async () => 'synthetic-token', writesEnabled: true,
    fetchImpl: async () => response({ stocktake_id: 'take-1', replayed: true }),
  })
  const replay = await replayApi.saveObservationCount('take-1', 'observation-1', null, 'observation-key')
  assert.equal(replay.stocktake_id, 'take-1')
  assert.equal(replay.replayed, true)
  assert.equal(replay.status, undefined)
})

test('count endpoints reject malformed quantity shapes before making a request', () => {
  const { api, requests } = fixture()
  for (const value of ['-1', '1.0001', '1e3', 'Infinity', ' 1']) {
    assert.throws(() => api.saveLineCount('take-1', 'line-1', value, 'line-key'), /nonnegative decimal/)
    assert.throws(() => api.saveObservationCount('take-1', 'observation-1', value, 'observation-key'), /nonnegative decimal/)
  }
  assert.equal(requests.length, 0)
})

test('submit, review, post and correction use only documented V2 routes and shapes', async () => {
  const { api, requests } = fixture()
  await api.submit('take-1', 'submit-key')
  await api.review('take-1', 'return', 'Recount stale location', 'review-key')
  await api.post('take-1', 'post-key')
  await api.createCorrection('take-1', 'Linked correction reason', 'correction-key')
  assert.deepEqual(requests.map(row => row.url.split('/inventory')[1]), [
    '/stocktakes/take-1/submit', '/stocktakes/take-1/review', '/stocktakes/take-1/post', '/stocktakes/take-1/corrections',
  ])
  assert.deepEqual(JSON.parse(requests[1].init.body), { workflow_version: 2, decision: 'return', comment: 'Recount stale location', idempotency_key: 'review-key' })
  assert.deepEqual(JSON.parse(requests[2].init.body), { workflow_version: 2, idempotency_key: 'post-key' })
  assert.deepEqual(JSON.parse(requests[3].init.body), { reason: 'Linked correction reason', idempotency_key: 'correction-key' })
})

test('409 conflicts retain status for explicit stale-state recovery', async () => {
  const { api } = fixture({ fetchImpl: async () => response({ detail: 'Stock changed after the count.' }, 409) })
  await assert.rejects(api.submit('take-1', 'submit-key'), error => error instanceof StocktakeApiError && error.status === 409 && /Stock changed/.test(error.message))
})

test('invalid transport and missing session fail safely', async () => {
  const offline = fixture({ fetchImpl: async () => { throw new Error('offline') } })
  await assert.rejects(offline.api.listStocktakes(), error => error.status === 503)
  const noSession = fixture({ getAccessToken: async () => null })
  await assert.rejects(noSession.api.listProducts(), error => error.status === 401)
})

test('permission presentation follows current approved roles and posting gate', () => {
  assert.deepEqual(getStocktakeCapabilities('staff', true, true), { canCreate: false, canCount: true, canSubmit: true, canReview: false, canPost: false, canCreateCorrection: false })
  assert.deepEqual(getStocktakeCapabilities('owner', false, true), { canCreate: true, canCount: true, canSubmit: true, canReview: true, canPost: false, canCreateCorrection: true })
  assert.equal(getStocktakeCapabilities('read_only', true, true).canCount, false)
  assert.equal(getStocktakeCapabilities('admin', true, false).canPost, false)
})

test('count validation preserves blank versus zero and rejects malformed precision', () => {
  assert.deepEqual(validateStocktakeCount(''), { valid: true, value: null })
  assert.deepEqual(validateStocktakeCount('0'), { valid: true, value: '0' })
  assert.deepEqual(validateStocktakeCount('12.125'), { valid: true, value: '12.125' })
  for (const value of ['-1', '1.0001', '1e4', 'Infinity', ' 2 3']) assert.equal(validateStocktakeCount(value).valid, false, value)
})

test('aggregate observations stay item/location scoped and do not masquerade as product variants', () => {
  const targets = stocktakeTargets({ id: 'take-1', status: 'draft', created_at: '2026-11-26T00:00:00Z', lines: [], observations: [
    { id: 'obs-1', stocktake_id: 'take-1', product_id: 'product-1', location_id: 'loc-1', unit: 'g', counted_quantity: null, expected_quantity: '9.000', baseline_revision_snapshot: {}, baseline_location_revision: 2, current_quantity: '10.000', revision_evidence_changed: false,
      product: { id: 'product-1', sku: 'FIL-1', product_name: 'PLA filament', track_stock: true, inventory_item_id: 'item-base', is_active: true },
      current_variant_balances: [{ variant_id: 'variant-1', variant_code: 'Red', inventory_item_id: 'item-red', location_id: 'loc-1', quantity_on_hand: '4.000', location_revision: 3, global_revision: 6, baseline: null }],
      reconciliation_case: { id: 'case-1', observation_id: 'obs-1', case_status: 'open', observed_quantity: '11.000', evidence: { note: 'synthetic' }, created_by: 'user-1', created_at: '2026-11-26T00:00:00Z', resolved_by: null, resolved_at: null } },
  ] })
  assert.equal(targets.length, 1)
  assert.equal(targets[0].locationId, 'loc-1')
  assert.equal(targets[0].itemId, 'product-1')
  assert.equal(targets[0].label, 'FIL-1 · PLA filament (aggregate)')
  assert.equal(locationScopeIsValid(targets), true)
  assert.equal(targets[0].baselineQuantity, '9.000')
  assert.equal(targets[0].currentQuantity, '10.000')
  assert.equal(targets[0].aggregateBalances[0].variantCode, 'Red')
  assert.equal(targets[0].aggregateBalances[0].quantity, '4.000')
  assert.equal(targets[0].reconciliationStatus, 'open')
})

test('submitted C1 response retains per-location line review classifications and correction history', () => {
  const record = {
    id: 'take-1', status: 'submitted', created_at: '2026-11-26T00:00:00Z', workflow_type: 'custom', submission_revision: 2,
    review_comment: 'Overall synthetic review',
    correction: { correction_stocktake_id: 'take-1', original_stocktake_id: 'take-0', reason: 'Linked fix', requested_by: 'owner-1', created_at: '2026-11-26T00:00:00Z' },
    linked_corrections: [{ correction_stocktake_id: 'take-2', original_stocktake_id: 'take-1', reason: 'Follow-up', requested_by: 'owner-1', created_at: '2026-11-26T00:01:00Z' }],
    lines: [{ id: 'line-1', stocktake_id: 'take-1', product_id: 'p1', variant_id: 'variant-1', inventory_item_id: 'item-1', location_id: 'loc-1', counted_quantity: '2', baseline_quantity: '3', baseline_revision: 4, baseline_location_revision: 2, current_location_revision: 3, current_revision: 4, current_quantity: '2', variance: '-1', review: { is_selected: true, variance_classification: 'damage', review_comment: 'Synthetic note', reviewed_by: 'owner-1', reviewed_at: '2026-11-26T00:00:00Z' } }],
    observations: [],
  }
  const [target] = stocktakeTargets(record)
  assert.equal(target.locationId, 'loc-1')
  assert.equal(target.stale, true)
  assert.equal(target.reviewClassification, 'damage')
  assert.equal(target.reviewComment, 'Synthetic note')
  assert.equal(record.correction.original_stocktake_id, 'take-0')
  assert.equal(record.linked_corrections[0].correction_stocktake_id, 'take-2')
})

test('submission requires every target counted and review/post fail on stale or missing location identity', () => {
  const record = { id: 'take-1', status: 'submitted', created_at: '2026-11-26T00:00:00Z', lines: [
    { id: 'line-1', stocktake_id: 'take-1', product_id: 'p1', inventory_item_id: 'item-1', location_id: 'loc-1', counted_quantity: '2', baseline_quantity: '3', baseline_revision: 1, variance: '-1' },
  ] }
  const targets = stocktakeTargets(record)
  assert.equal(allTargetsCounted(targets, {}), true)
  assert.equal(canReviewRecord(record, targets, {}), true)
  assert.equal(canPostRecord({ ...record, status: 'reviewed' }, targets), true)
  assert.equal(canReviewRecord(record, [{ ...targets[0], stale: true }], {}), false)
  assert.equal(locationScopeIsValid([{ ...targets[0], locationId: '' }]), false)
  assert.equal(allTargetsCounted([{ ...targets[0], countedQuantity: null }], {}), false)
  assert.equal(allTargetsCounted([{ ...targets[0], countedQuantity: null }], { 'line:line-1': '0' }), true)
  assert.equal(canSubmitRecord({ ...record, status: 'draft' }, targets, {}), true)
  assert.equal(canSubmitRecord({ ...record, status: 'draft' }, targets, { 'line:line-1': '0' }), false, 'unsaved change cannot be submitted')
  assert.equal(canSubmitRecord({ ...record, status: 'draft' }, [{ ...targets[0], countedQuantity: null }], { 'line:line-1': '0' }), false, 'unsaved count cannot be submitted')
  assert.equal(canSubmitRecord({ ...record, status: 'draft' }, [{ ...targets[0], stale: true }], {}), false, 'stale target requires recount')
})

test('connected stocktake targets fail closed when their location is not in the selected tenant catalogue', () => {
  const targets = stocktakeTargets({ id: 'take-1', status: 'submitted', created_at: '2026-11-26T00:00:00Z', lines: [
    { id: 'line-1', stocktake_id: 'take-1', product_id: 'p1', inventory_item_id: 'item-1', location_id: 'foreign-location', counted_quantity: '2', baseline_quantity: '2', baseline_revision: 1 },
  ] })
  assert.equal(locationScopeIsValid(targets), true, 'the row is structurally valid')
  assert.equal(targetsUseKnownLocations(targets, new Set(['tenant-a-location'])), false, 'a location omitted from this tenant catalogue is rejected')
  assert.equal(targetsUseKnownLocations(targets, new Set(['foreign-location'])), true, 'the caller must pass only the explicitly selected tenant catalogue')
})

test('malformed stocktake inventory identities fail closed without throwing or enabling actions', () => {
  const base = { id: 'take-bad', status: 'draft', created_at: '2026-11-26T00:00:00Z' }
  const malformedRecords = [
    { ...base, lines: [null] },
    { ...base, lines: [{ id: 'missing-item', product_id: 'p1', location_id: 'loc-1', counted_quantity: '1' }] },
    { ...base, lines: [{ id: 'null-item', inventory_item_id: null, location_id: 'loc-1', counted_quantity: '1' }] },
    { ...base, lines: [{ id: 'wrong-item-type', inventory_item_id: 42, location_id: 'loc-1', counted_quantity: '1' }] },
    { ...base, lines: [{ id: 'wrong-location-type', inventory_item_id: 'item-1', location_id: {}, counted_quantity: '1' }] },
    { ...base, observations: [null] },
    { ...base, observations: [{ id: 'missing-observation-item', location_id: 'loc-1', counted_quantity: '1' }] },
  ]

  for (const malformed of malformedRecords) {
    const targets = stocktakeTargets(malformed)
    assert.doesNotThrow(() => locationScopeIsValid(targets))
    assert.equal(locationScopeIsValid(targets), false)
    assert.equal(canSubmitRecord({ ...malformed, status: 'draft' }, targets, {}), false)
    assert.equal(canReviewRecord({ ...malformed, status: 'submitted' }, targets, {}), false)
    assert.equal(canPostRecord({ ...malformed, status: 'reviewed' }, targets), false)
  }
  for (const targets of [null, [null], [{}], [{ locationId: 'loc-1', itemId: null }], [{ locationId: {}, itemId: 'item-1' }]]) {
    assert.equal(locationScopeIsValid(targets), false)
  }
})

test('malformed inventory identity keeps connected mutations closed and sends no request', async () => {
  let requests = 0
  const api = createStocktakeAdapter({
    businessId, getAccessToken: async () => 'synthetic-token', writesEnabled: false,
    fetchImpl: async () => { requests += 1; return response({}) },
  })
  const targets = stocktakeTargets({ id: 'take-bad', status: 'draft', created_at: '2026-11-26T00:00:00Z', lines: [null] })
  assert.equal(locationScopeIsValid(targets), false)
  assert.equal(api.writesEnabled, false)
  await assert.rejects(api.submit('take-bad', 'synthetic-key'), /gated pending C6/)
  await assert.rejects(api.review('take-bad', 'approve', '', 'synthetic-key'), /gated pending C6/)
  await assert.rejects(api.post('take-bad', 'synthetic-key'), /gated pending C6/)
  assert.equal(requests, 0)
})

test('location-scoped display uses current balance and exact movement count when supplied', () => {
  const [target] = stocktakeTargets({ id: 'take-1', status: 'draft', created_at: '2026-11-26T00:00:00Z', lines: [
    { id: 'line-1', stocktake_id: 'take-1', product_id: 'p1', inventory_item_id: 'item-1', location_id: 'loc-1', counted_quantity: '4', baseline_quantity: '3', current_quantity: '7', baseline_revision: 2, current_revision: 6, stock_changed_after_count: true, movement_count_since_count: 4, variance: '1', review: { review_comment: 'Over baseline', variance_classification: 'surplus' } },
  ] })
  assert.equal(target.currentQuantity, '7')
  assert.equal(target.movementCount, 4)
  assert.equal(target.reviewComment, 'Over baseline')
  assert.equal(target.reviewClassification, 'surplus')
})

test('idempotency key survives retry and is replaced only after confirmed success or changed payload', () => {
  const cache = new IdempotencyKeyCache()
  assert.equal(cache.get('post:take-1', () => 'same-key'), 'same-key')
  assert.equal(cache.get('post:take-1', () => 'new-key'), 'same-key')
  cache.clear('post:take-1')
  assert.equal(cache.get('post:take-1', () => 'new-key'), 'new-key')
  assert.notEqual(cache.get('count:take-1:line-1:0', () => 'zero-key'), cache.get('count:take-1:line-1:1', () => 'one-key'))
})

test('location and template picker values are filtered by explicit business ownership', () => {
  const options = [
    { id: 'location-a', businessId: 'tenant-a' },
    { id: 'location-b', businessId: 'tenant-b' },
  ]
  assert.deepEqual(optionsForTenant(options, 'tenant-a').map(option => option.id), ['location-a'])
  assert.deepEqual(optionsForTenant(options, 'tenant-b').map(option => option.id), ['location-b'])
  assert.deepEqual(optionsForTenant(options, 'unknown'), [])
})
