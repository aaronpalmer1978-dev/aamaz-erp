import assert from 'node:assert/strict'
import test from 'node:test'
import { buildProductImportCandidates, parseCsv } from '../src/lib/csv.ts'
import { calculateDemoCosting, calculateDemoViabilityCosting } from '../src/lib/demoCosting.ts'
import { currentDemoPrice, getDemoManualGrossAmount, listDemoPrices, listDemoProducts, listDemoProductTemplates, listDemoRates, resetDemoStore, saveDemoManualGrossAmount, saveDemoPrice, saveDemoProduct, saveDemoProductTemplate, saveDemoRate, setDemoProductActive, updateDemoProductTemplate } from '../src/lib/demoStore.ts'

function seededRateDate(rateKey) {
  const rate = listDemoRates().find(row => row.rate_key === rateKey)
  assert.ok(rate, `Expected a seeded synthetic ${rateKey} rate`)
  return rate.effective_on
}

test('product CSV parser handles BOM, quoted commas, escaped quotes and CRLF', () => {
  const rows = parseCsv('\uFEFFSKU,Product Name,Category\r\nA-1,"Dragon, red","Figurines"\r\nA-2,"He said ""hello""",Other\r\n')
  assert.deepEqual(rows, [
    ['SKU', 'Product Name', 'Category'],
    ['A-1', 'Dragon, red', 'Figurines'],
    ['A-2', 'He said "hello"', 'Other'],
  ])
})

test('product CSV parser rejects malformed quote, oversize input and excessive rows', () => {
  assert.throws(() => parseCsv('SKU,Product Name\nA-1,"unfinished'), /unclosed quoted field/i)
  assert.throws(() => parseCsv('x'.repeat(2_000_001)), /2 MB or smaller/i)
  assert.throws(() => parseCsv('a\n1\n2', 2), /at most 1 data rows/i)
})

test('product CSV preview maps known fields and flags existing and repeated SKUs without merging', () => {
  const candidates = buildProductImportCandidates([
    [' new-1 ', 'New Product', 'OLD-1', 'Decor'],
    ['EXISTING', 'Existing Product', '', ''],
    ['NEW-1', 'Repeated SKU', '', ''],
    ['', 'Missing SKU', '', ''],
  ], { sku: 0, product_name: 1, legacy_sku: 2, category: 3 }, ['existing'])
  assert.deepEqual(candidates.map(row => row.state), ['ready', 'duplicate', 'duplicate', 'invalid'])
  assert.equal(candidates[0].payload.sku, 'NEW-1')
  assert.equal(candidates[0].payload.legacy_sku, 'OLD-1')
  assert.equal(candidates[0].payload.category, 'Decor')
  assert.equal(candidates[0].payload.track_stock, false)
  assert.match(candidates[1].reason, /already exists/i)
  assert.match(candidates[2].reason, /duplicate SKU in this file/i)
})

test('batch cost reconciles exact synthetic PLA, printer power, labour and per-unit packaging', () => {
  const estimate = calculateDemoCosting({
    product_id: '30000000-0000-0000-0000-000000000001',
    estimate_date: seededRateDate('material.pla'), units_per_batch: 10,
    material_lines: [{ rate_key: 'material.pla', grams_per_batch: '250' }],
    print_minutes_per_batch: '180', setup_labour_minutes_per_batch: '10', labour_minutes_per_unit: '2',
    other_cost_lines: [{ description: 'Packaging', amount: '0.55', basis: 'per_unit' }],
    tax_class: 'taxable', pricing_method: 'target_margin', pricing_percentage: '50',
  })
  assert.equal(estimate.material_cost_batch, '8.750000')
  assert.equal(estimate.electricity_cost_batch, '0.057000')
  assert.equal(estimate.labour_cost_batch, '15.000000')
  assert.equal(estimate.other_cost_batch, '5.500000')
  assert.equal(estimate.batch_cost, '29.307000')
  assert.equal(estimate.unit_cost, '2.930700')
  assert.equal(estimate.price_ex_gst, '5.86')
  assert.equal(estimate.gst_amount, '0.59')
  assert.equal(estimate.price_inclusive, '6.45')
})

test('manual GST-free price keeps GST at zero and does not apply a suggestion', () => {
  const estimate = calculateDemoCosting({
    product_id: '30000000-0000-0000-0000-000000000001', units_per_batch: 1,
    material_lines: [], print_minutes_per_batch: '0', setup_labour_minutes_per_batch: '0',
    labour_minutes_per_unit: '0', other_cost_lines: [], tax_class: 'gst_free',
    pricing_method: 'manual', manual_price_inclusive: '12.34',
  })
  assert.equal(estimate.price_ex_gst, '12.34')
  assert.equal(estimate.gst_amount, '0.00')
  assert.equal(estimate.price_inclusive, '12.34')
})

test('TPL viability estimate calculates before a product exists and persists in the synthetic store', () => {
  const estimate = calculateDemoViabilityCosting({
    estimate_date: seededRateDate('material.pla'), units_per_batch: 4,
    material_lines: [{ rate_key: 'material.pla', grams_per_batch: '100' }],
    print_minutes_per_batch: '120', setup_labour_minutes_per_batch: '0', labour_minutes_per_unit: '0',
    other_cost_lines: [{ description: 'Hardware', amount: '1.25', basis: 'per_batch' }],
    tax_class: 'taxable', pricing_method: 'target_margin', pricing_percentage: '50',
  })
  assert.equal(Object.hasOwn(estimate, 'product'), false)
  assert.equal(estimate.material_cost_batch, '3.500000')
  assert.equal(estimate.electricity_cost_batch, '0.038000')
  assert.equal(estimate.other_cost_batch, '1.250000')
  assert.equal(estimate.unit_cost, '1.197000')

  const snapshot = { ...estimate, selected_expected_rrp: estimate.price_inclusive }
  const input = {
    template_name: 'Synthetic spider', description: null, category: null,
    viability_notes: 'Check whether the batch cost is viable.', expected_rrp: estimate.price_inclusive,
    costing_snapshot: snapshot, idempotency_key: 'synthetic-tpl-save-1',
  }
  const created = saveDemoProductTemplate(input)
  assert.equal(created.template.template_code, 'TPL-1')
  assert.equal(created.template.lifecycle_status, 'draft')
  assert.equal(created.replayed, false)
  const replay = saveDemoProductTemplate(input)
  assert.equal(replay.replayed, true)
  assert.equal(replay.template.id, created.template.id)
  assert.throws(() => saveDemoProductTemplate({ ...input, expected_rrp: '2.00' }), /different TPL estimate/i)
  assert.equal(listDemoProductTemplates()[0].expected_rrp, estimate.price_inclusive)
  const revised = updateDemoProductTemplate(created.template.id, {
    ...input, expected_rrp: '8.00', reason: 'Changed batch yield',
    costing_snapshot: { ...snapshot, units_per_batch: 5 },
  })
  assert.equal(revised.template_code, 'TPL-1')
  assert.equal(revised.expected_rrp, '8.00')
  assert.equal(revised.revision_history.length, 1)
  assert.equal(revised.revision_history[0].before.expected_rrp, estimate.price_inclusive)
  assert.equal(revised.revision_history[0].reason, 'Changed batch yield')
  assert.equal(listDemoProducts().some(product => product.product_name === 'Synthetic spider'), false)
})

test('manual gross catalog amount persists as a separate synthetic AUD value at two decimals', () => {
  const entries = new Map()
  globalThis.window = { localStorage: {
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
    removeItem: key => entries.delete(key),
  } }
  resetDemoStore()
  const productId = '30000000-0000-0000-0000-000000000001'
  const saved = saveDemoManualGrossAmount(productId, '18.7')
  assert.equal(saved.gross_amount_aud, '18.70')
  assert.equal(saved.currency_code, 'AUD')
  assert.equal(getDemoManualGrossAmount(productId).gross_amount_aud, '18.70')
  assert.deepEqual(Object.keys(saved).sort(), ['currency_code', 'gross_amount_aud', 'product_id', 'updated_at'])
  assert.equal(JSON.parse(entries.get('aamaz-erp-synthetic-demo-v1')).prices.length, 0)
  assert.throws(() => saveDemoManualGrossAmount(productId, '0.00'), /greater than zero/i)
  assert.throws(() => saveDemoManualGrossAmount(productId, '2.001'), /two decimal places/i)
  resetDemoStore()
  delete globalThis.window
})

test('local synthetic product create, duplicate detection, archive and price history persist', () => {
  const entries = new Map()
  globalThis.window = { localStorage: {
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
    removeItem: key => entries.delete(key),
  } }
  resetDemoStore()
  const product = saveDemoProduct({ sku: ' local-1 ', product_name: 'Local sample', track_stock: false })
  assert.equal(product.sku, 'LOCAL-1')
  assert.throws(() => saveDemoProduct({ sku: 'local-1', product_name: 'Duplicate' }), /already exists/i)
  const today = new Date().toISOString().slice(0, 10)
  const base = {
    product_id: product.id, effective_on: today, price_inclusive: '10.00', tax_class: 'taxable',
    gst_registered: true, gst_rate: '0.100000', pricing_method: 'manual', pricing_percentage: null,
    unit_cost_estimate: '4.000000', reason: 'Synthetic test', rate_snapshot: {},
  }
  const first = saveDemoPrice(base)
  const correction = saveDemoPrice({ ...base, price_inclusive: '11.00' })
  assert.equal(correction.supersedes_price_id, first.id)
  assert.equal(currentDemoPrice(product.id, today).id, correction.id)
  assert.equal(listDemoPrices(product.id).length, 2)
  const pla = listDemoRates().find(row => row.rate_key === 'material.pla')
  const gst = listDemoRates().find(row => row.rate_key === 'gst.taxable')
  saveDemoRate({ rate_key: 'material.pla', rate_value: '50', rate_unit: 'AUD/kg', effective_on: pla.effective_on, reason: 'Synthetic rate edit', supersedes_rate_id: pla.id })
  saveDemoRate({ rate_key: 'gst.taxable', rate_value: '0.050000', rate_unit: 'fraction', effective_on: gst.effective_on, reason: 'Synthetic GST edit', supersedes_rate_id: gst.id })
  const repriced = calculateDemoCosting({
    product_id: '30000000-0000-0000-0000-000000000001', estimate_date: pla.effective_on, units_per_batch: 1,
    material_lines: [{ rate_key: 'material.pla', grams_per_batch: '100' }],
    print_minutes_per_batch: '0', setup_labour_minutes_per_batch: '0', labour_minutes_per_unit: '0',
    other_cost_lines: [], tax_class: 'taxable', pricing_method: 'target_margin', pricing_percentage: '0',
  })
  assert.equal(repriced.material_cost_batch, '5.000000')
  assert.equal(repriced.gst_amount, '0.25')
  assert.equal(repriced.price_inclusive, '5.25')
  setDemoProductActive(product.id, false)
  assert.equal(listDemoProducts({ includeInactive: true }).find(row => row.id === product.id).is_active, false)
  assert.equal(JSON.parse(entries.get('aamaz-erp-synthetic-demo-v1')).prices.length, 2)
  resetDemoStore()
  delete globalThis.window
})
