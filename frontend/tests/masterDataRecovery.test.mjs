import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

for (const directory of [
  { file: '../src/components/CustomerDirectory.tsx', entity: 'customer' },
  { file: '../src/components/SupplierDirectory.tsx', entity: 'supplier' },
]) {
  const source = await readFile(new URL(directory.file, import.meta.url), 'utf8')

  test(`${directory.entity} list failures expose an accessible retry action`, () => {
    assert.ok(source.includes('const [listError, setListError] = useState(\'\')'))
    assert.ok(source.includes(`Retry ${directory.entity} list`))
    assert.ok(source.includes('listError === error'))
    assert.ok(source.includes('onClick={() => void reload()}'))
    assert.ok(source.includes('disabled={loading || searchPending}'))
  })

  test(`${directory.entity} history distinguishes loading, failure and empty results`, () => {
    assert.ok(source.includes('const [auditLoading, setAuditLoading] = useState(false)'))
    assert.ok(source.includes('role="status">Loading ' + directory.entity + ' history…</p>'))
    assert.ok(source.includes(`Retry ${directory.entity} history`))
    assert.ok(source.includes(`onClick={() => void showAudit(audit${directory.entity[0].toUpperCase() + directory.entity.slice(1)})}`))
  })
}

const costingSource = await readFile(new URL('../src/components/ProductCosting.tsx', import.meta.url), 'utf8')

test('TPL workflow uses the existing archive endpoint with a reason and draft-only controls', () => {
  assert.ok(costingSource.includes('/product-templates/${encodeURIComponent(template.id)}/archive'))
  assert.ok(costingSource.includes("{ reason: archiveReason.trim() }"))
  assert.ok(costingSource.includes("template.lifecycle_status === 'draft' && <button"))
  assert.ok(costingSource.includes("include_archived: String(includeArchivedTemplates)"))
  assert.ok(costingSource.includes('Its history is retained; no product or stock was created.'))
})

test('TPL search uses the existing query contract and cancels superseded reads', () => {
  assert.ok(costingSource.includes("query.set('q', normalizedTemplateQuery)"))
  assert.ok(costingSource.includes("query.get('q') ?? ''"))
  assert.ok(costingSource.includes('const controller = new AbortController()'))
  assert.ok(costingSource.includes('controller.signal'))
  assert.ok(costingSource.includes('controller.abort()'))
  assert.ok(costingSource.includes("role=\"status\">Loading TPL estimates…</p>"))
  assert.ok(costingSource.includes("role=\"status\">{templateQuery.trim() ? 'No matching TPL estimates found.' : 'No TPL estimates saved yet.'}</p>"))
  assert.ok(costingSource.includes('Retry TPL search'))
})
