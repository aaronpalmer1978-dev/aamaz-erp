import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { requiredTextError } from '../src/lib/masterDataValidation.ts'

test('required text validation mirrors the backend trim-and-nonblank constraint', () => {
  assert.equal(requiredTextError('', 'Customer name'), 'Customer name is required.')
  assert.equal(requiredTextError('   ', 'Supplier name'), 'Supplier name is required.')
  assert.equal(requiredTextError('\t\n', 'Customer name'), 'Customer name is required.')
  assert.equal(requiredTextError('  Synthetic customer  ', 'Customer name'), null)
})

for (const directory of [
  { file: '../src/components/CustomerDirectory.tsx', entity: 'customer', label: 'Customer name', prefix: 'cd' },
  { file: '../src/components/SupplierDirectory.tsx', entity: 'supplier', label: 'Supplier name', prefix: 'sd' },
]) {
  const source = await readFile(new URL(directory.file, import.meta.url), 'utf8')
  const capitalized = directory.entity[0].toUpperCase() + directory.entity.slice(1)
  const fieldError = `${directory.entity}NameError`
  const inputRef = `${directory.entity}NameInputRef`
  const fieldName = `${directory.entity}_name`
  const errorId = `${directory.prefix}-${fieldName.replace('_', '-')}-error`

  test(`${directory.label} validation focuses the input and describes the inline error`, () => {
    assert.ok(source.includes(`requiredTextError(form.${fieldName}, '${directory.label}')`))
    assert.ok(source.includes(`${inputRef}.current?.focus()`))
    assert.ok(source.includes(`aria-invalid={Boolean(${fieldError})}`))
    assert.ok(source.includes(`aria-describedby={${fieldError} ? '${errorId}' : undefined}`))
    assert.ok(source.includes(`set${capitalized}NameError('')`))
  })
}
