import assert from 'node:assert/strict'
import test from 'node:test'
import { formatElapsedMinutes, toElapsedMinutes } from '../src/lib/productionLeadTime.ts'
import { listDemoProducts, resetDemoStore, saveDemoProduct, setDemoProductActive } from '../src/lib/demoStore.ts'

test('lead-time input converts elapsed minutes, hours and days exactly', () => {
  assert.equal(toElapsedMinutes('', 'minutes'), null)
  assert.equal(toElapsedMinutes('   ', 'days'), null)
  assert.equal(toElapsedMinutes('0', 'minutes'), 0)
  assert.equal(toElapsedMinutes('1.5', 'hours'), 90)
  assert.equal(toElapsedMinutes('0.5', 'days'), 720)
  assert.equal(toElapsedMinutes('1', 'days'), 1440)
  assert.equal(toElapsedMinutes('2147483647', 'minutes'), 2147483647)
})

test('lead-time conversion rejects negative, malformed, fractional-minute and out-of-range values', () => {
  assert.throws(() => toElapsedMinutes('-1', 'hours'), /non-negative/i)
  assert.throws(() => toElapsedMinutes('1.5', 'minutes'), /whole minutes/i)
  assert.throws(() => toElapsedMinutes('1 day', 'days'), /non-negative/i)
  assert.throws(() => toElapsedMinutes('1491309', 'days'), /supported whole-minute range/i)
  assert.throws(() => toElapsedMinutes('1', 'fortnights'), /supported duration unit/i)
})

test('lead-time display distinguishes unset, zero and saved durations', () => {
  assert.equal(formatElapsedMinutes(null), 'Not set')
  assert.equal(formatElapsedMinutes(0), '0 min (no delay)')
  assert.equal(formatElapsedMinutes(90), '90 min')
  assert.equal(formatElapsedMinutes(120), '2 hours (120 min)')
  assert.equal(formatElapsedMinutes(1440), '1 day (1,440 min)')
  assert.throws(() => formatElapsedMinutes(-1), /invalid/i)
})

test('synthetic product create, update, omission, clear and reopen preserve lead time', () => {
  resetDemoStore()
  const created = saveDemoProduct({ sku: 'LEAD-TEST', product_name: 'Synthetic lead-time product' })
  assert.equal(created.default_production_lead_time_minutes, null)

  const zero = saveDemoProduct({ ...created, default_production_lead_time_minutes: 0 }, created.id)
  assert.equal(zero.default_production_lead_time_minutes, 0)

  const omitted = saveDemoProduct({ sku: created.sku, product_name: 'Renamed synthetic product' }, created.id)
  assert.equal(omitted.default_production_lead_time_minutes, 0)

  saveDemoProduct({ ...omitted, default_production_lead_time_minutes: 1440 }, created.id)
  setDemoProductActive(created.id, false)
  setDemoProductActive(created.id, true)
  const reopened = listDemoProducts().find(product => product.id === created.id)
  assert.equal(reopened.default_production_lead_time_minutes, 1440)

  const cleared = saveDemoProduct({ ...reopened, default_production_lead_time_minutes: null }, created.id)
  assert.equal(cleared.default_production_lead_time_minutes, null)
  resetDemoStore()
})
