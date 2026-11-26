import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const directories = [
  { file: '../src/components/CustomerDirectory.tsx', label: 'customers', columnCount: 6 },
  { file: '../src/components/SupplierDirectory.tsx', label: 'suppliers', columnCount: 5 },
]

for (const directory of directories) {
  const source = await readFile(new URL(directory.file, import.meta.url), 'utf8')

  test(`${directory.label} list marks the results region busy while loading`, () => {
    assert.match(source, /className="(?:cd|sd)-table-wrap" aria-busy=\{loading\}/)
  })

  test(`${directory.label} loading and empty results have accessible status messages`, () => {
    assert.match(source, new RegExp(`<td colSpan=\\{${directory.columnCount}\\}><span role="status">Loading ${directory.label}…<\\/span><\\/td>`))
    const singular = directory.label === 'customers' ? 'customers' : 'suppliers'
    assert.match(source, new RegExp(`<td colSpan=\\{${directory.columnCount}\\}><span role="status">No ${singular} found\\.<\\/span><\\/td>`))
  })
}
