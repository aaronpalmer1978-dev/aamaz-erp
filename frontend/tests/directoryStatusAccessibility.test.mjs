import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const directories = [
  { file: '../src/components/CustomerDirectory.tsx', label: 'customers' },
  { file: '../src/components/SupplierDirectory.tsx', label: 'suppliers' },
]

for (const directory of directories) {
  const source = await readFile(new URL(directory.file, import.meta.url), 'utf8')

  test(`${directory.label} list marks the results region busy while loading`, () => {
    assert.match(source, /className="(?:cd|sd)-table-wrap" aria-busy=\{loading\}/)
  })

  test(`${directory.label} loading status is outside the aria-busy table subtree`, () => {
    const loadingStatus = `<p className="${directory.label === 'customers' ? 'cd' : 'sd'}-muted" role="status" aria-atomic="true">Loading ${directory.label}…</p>`
    const statusIndex = source.indexOf(loadingStatus)
    const busyIndex = source.indexOf('aria-busy={loading}')
    const tableEnd = source.indexOf('</table>', busyIndex)
    assert.ok(statusIndex >= 0, 'loading status must be a live region')
    assert.ok(busyIndex > statusIndex, 'live region must precede the busy table subtree')
    assert.ok(tableEnd > busyIndex)
    assert.equal(source.slice(busyIndex, tableEnd).includes(`Loading ${directory.label}…`), false)
  })

  test(`${directory.label} empty results retain an accessible status message`, () => {
    assert.match(source, new RegExp(`<span role="status">No ${directory.label} found\\.<\\/span>`))
  })
}
