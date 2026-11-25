import assert from 'node:assert/strict'
import test from 'node:test'
import { saveDraftThenRefresh } from '../src/lib/procurementPlanDrafts.ts'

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
