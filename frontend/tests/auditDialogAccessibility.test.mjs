import assert from 'node:assert/strict'
import test from 'node:test'
import { getDialogTabWrapTarget } from '../src/hooks/useAccessibleDialog.ts'

test('dialog Tab wraps from the last focusable control to the first', () => {
  const controls = ['close', 'history-link', 'done']
  assert.equal(getDialogTabWrapTarget(controls, 'done', false), 'close')
})

test('dialog Shift+Tab wraps from the first focusable control to the last', () => {
  const controls = ['close', 'history-link', 'done']
  assert.equal(getDialogTabWrapTarget(controls, 'close', true), 'done')
})

test('dialog preserves normal Tab movement between interior controls', () => {
  const controls = ['close', 'history-link', 'done']
  assert.equal(getDialogTabWrapTarget(controls, 'history-link', false), null)
  assert.equal(getDialogTabWrapTarget(controls, 'history-link', true), null)
})

test('dialog redirects focus into the modal if it is currently outside', () => {
  const controls = ['close', 'history-link', 'done']
  assert.equal(getDialogTabWrapTarget(controls, 'outside', false), 'close')
  assert.equal(getDialogTabWrapTarget(controls, 'outside', true), 'done')
})

test('dialog keeps a single focusable control inside for either Tab direction', () => {
  const controls = ['close']
  assert.equal(getDialogTabWrapTarget(controls, 'close', false), 'close')
  assert.equal(getDialogTabWrapTarget(controls, 'close', true), 'close')
})

test('dialog helper leaves an empty dialog without a wrap target', () => {
  assert.equal(getDialogTabWrapTarget([], null, false), null)
})
