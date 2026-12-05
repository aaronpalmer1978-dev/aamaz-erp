import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildServicesPageParams,
  canonicalPriceAmount,
  isFixedPriceStatus,
  validateServicePriceInput,
} from '../src/lib/servicesCatalog.ts'

test('Services management paging parameters are bounded and deterministic at the API boundary', () => {
  const params = buildServicesPageParams('  repair  ', false, 50)
  assert.equal(params.get('q'), 'repair')
  assert.equal(params.get('limit'), '50')
  assert.equal(params.get('offset'), '50')
  assert.equal(params.has('include_inactive'), false)
  const inactive = buildServicesPageParams('', true, 0)
  assert.equal(inactive.get('include_inactive'), 'true')
  assert.equal(inactive.has('q'), false)
})

test('a fixed zero amount remains distinct from quote-required null', () => {
  assert.equal(isFixedPriceStatus({
    pricing_status: 'fixed_price',
    price: { id: 'synthetic-price-a', effective_on: '2026-12-04', amount: '0.00', currency_code: 'AUD', currency_scale: 2, price_basis: 'fixed' },
    as_of: '2026-12-04',
  }), true)
  assert.equal(isFixedPriceStatus({ pricing_status: 'quote_required', price: null, as_of: '2026-12-04' }), false)
})

test('fixed price input accepts explicit free service and canonicalizes AUD scale', () => {
  const free = { effective_on: '2026-12-04', amount: '0', reason: 'Free synthetic service', idempotency_key: 'synthetic-key' }
  assert.equal(validateServicePriceInput(free), null)
  assert.equal(canonicalPriceAmount('0'), '0.00')
  assert.equal(canonicalPriceAmount('8.5'), '8.50')
  assert.equal(canonicalPriceAmount('12.34'), '12.34')
})

test('price input rejects excess precision, exponent form, negative and blank reason', () => {
  const base = { effective_on: '2026-12-04', amount: '1.00', reason: 'Synthetic reason', idempotency_key: 'synthetic-key' }
  for (const amount of ['1.001', '1e2', '-1.00', 'NaN']) {
    assert.notEqual(validateServicePriceInput({ ...base, amount }), null)
  }
  assert.notEqual(validateServicePriceInput({ ...base, reason: '  ' }), null)
  assert.throws(() => canonicalPriceAmount('1.001'))
})
