import assert from 'node:assert/strict'
import test from 'node:test'
import { createAbortableRequest } from '../src/lib/abortableRequest.ts'
import { scheduleDebouncedValue } from '../src/lib/debounce.ts'

function createTimerHarness() {
  let nextHandle = 0
  const tasks = new Map()
  return {
    timer: {
      setTimeout(callback, delayMs) {
        const handle = ++nextHandle
        tasks.set(handle, { callback, delayMs, cancelled: false })
        return handle
      },
      clearTimeout(handle) {
        const task = tasks.get(handle)
        if (task) task.cancelled = true
      },
    },
    tasks,
    run(handle) {
      const task = tasks.get(handle)
      if (task && !task.cancelled) task.callback()
    },
  }
}

test('rapid directory search changes publish only the latest value after the delay', () => {
  const harness = createTimerHarness()
  const values = []
  let cancel = scheduleDebouncedValue('s', 250, value => values.push(value), harness.timer)
  cancel()
  cancel = scheduleDebouncedValue('sy', 250, value => values.push(value), harness.timer)
  cancel()
  const latest = scheduleDebouncedValue('synthetic', 250, value => values.push(value), harness.timer)

  assert.deepEqual([...harness.tasks.values()].map(task => task.delayMs), [250, 250, 250])
  harness.run(1)
  harness.run(2)
  assert.deepEqual(values, [])
  harness.run(3)
  assert.deepEqual(values, ['synthetic'])
  latest()
})

test('clearing a pending search cancels its publication', () => {
  const harness = createTimerHarness()
  const values = []
  const cancel = scheduleDebouncedValue('', 250, value => values.push(value), harness.timer)

  cancel()
  harness.run(1)
  assert.deepEqual(values, [])
})

test('superseding a directory request aborts its fetch signal and preserves the new request', async () => {
  const signals = []
  const fetcher = (_input, init = {}) => new Promise((_resolve, reject) => {
    const signal = init.signal
    signals.push(signal)
    signal.addEventListener('abort', () => reject(new DOMException('Request aborted', 'AbortError')), { once: true })
  })
  const first = createAbortableRequest(fetcher)
  const oldResponse = first.fetch('/api/business/example/customers?q=old')
  const latest = createAbortableRequest(fetcher)
  const latestResponse = latest.fetch('/api/business/example/customers?q=latest')

  first.cancel()

  assert.equal(signals.length, 2)
  assert.equal(signals[0], first.signal)
  assert.equal(first.signal.aborted, true)
  assert.equal(first.isActive(), false)
  assert.equal(latest.signal.aborted, false)
  assert.equal(latest.isActive(), true)
  await assert.rejects(oldResponse, { name: 'AbortError' })

  latest.cancel()
  assert.equal(latest.signal.aborted, true)
  await assert.rejects(latestResponse, { name: 'AbortError' })
})
