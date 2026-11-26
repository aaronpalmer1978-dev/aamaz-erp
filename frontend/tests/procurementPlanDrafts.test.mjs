import assert from 'node:assert/strict'
import test from 'node:test'
import { decimalProduct, isPositiveProcurementQuantity, saveDraftThenRefresh } from '../src/lib/procurementPlanDrafts.ts'

test('planned inventory quantities use exact decimal multiplication', () => {
  assert.equal(decimalProduct('0.1', '0.2'), '0.02')
  assert.equal(decimalProduct('2.75', '0.453592'), '1.247378')
  assert.equal(decimalProduct('12', '25'), '300')
  assert.equal(decimalProduct('0.000001', '1000000'), '1')
})

test('procurement quantity helper preserves the existing positive input limits', () => {
  for (const value of ['1', '0.000001', '999999999999.999999']) {
    assert.equal(isPositiveProcurementQuantity(value), true, `${value} should remain valid`)
  }
  for (const value of ['', '0', '0.000000', '-1', '01', '1.', '.5', '1.0000000', '1000000000000']) {
    assert.equal(isPositiveProcurementQuantity(value), false, `${value} should remain invalid`)
  }
})

test('a successful planning draft is reported after the saved list refreshes', async () => {
  const calls = []
  const outcome = await saveDraftThenRefresh(
    async () => { calls.push('save'); return { draftId: 'synthetic-draft', replayed: false } },
    async () => { calls.push('refresh') },
  )

  assert.deepEqual(calls, ['save', 'refresh'])
  assert.deepEqual(outcome, {
    result: { draftId: 'synthetic-draft', replayed: false },
    refreshed: true,
  })
})

test('a successful save remains distinguishable when refreshing the draft list fails', async () => {
  const outcome = await saveDraftThenRefresh(
    async () => ({ draftId: 'synthetic-draft', replayed: true }),
    async () => { throw new Error('synthetic list read failure') },
  )

  assert.deepEqual(outcome, {
    result: { draftId: 'synthetic-draft', replayed: true },
    refreshed: false,
  })
})

test('a failed draft save propagates and does not attempt a list refresh', async () => {
  let refreshed = false
  await assert.rejects(
    saveDraftThenRefresh(
      async () => { throw new Error('synthetic save failure') },
      async () => { refreshed = true },
    ),
    /synthetic save failure/,
  )
  assert.equal(refreshed, false)
})
