import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const component = await readFile(new URL('../src/components/SupplierProductCatalog.tsx', import.meta.url), 'utf8')

test('supplier catalogue reads use bounded pagination and abort superseded requests', () => {
  assert.match(component, /SUPPLIER_PRODUCT_PAGE_SIZE = 50/)
  assert.match(component, /new AbortController\(\)/)
  assert.match(component, /loadController\.current\?\.abort\(\)/)
  assert.match(component, /new URLSearchParams\(\{\s*limit: String\(SUPPLIER_PRODUCT_PAGE_SIZE\),\s*offset: String\(offset\)/)
  assert.match(component, /setHasMore\(mappingResult\.has_more\)/)
})

test('supplier catalogue has accessible recovery and guarded page controls', () => {
  assert.match(component, /role="alert"/)
  assert.match(component, /Retry loading supplier catalogue/)
  assert.match(component, /aria-label="Supplier catalogue pages"/)
  assert.match(component, /disabled=\{busy \|\| !hasMore\}/)
  assert.match(component, /disabled=\{busy \|\| offset === 0\}/)
})

test('supplier catalogue remains owner-managed and only exposes maintenance actions', () => {
  assert.match(component, /business\.role === 'owner'/)
  assert.match(component, /Owner access is required to view supplier catalogue data/)
  assert.match(component, /Add reference|Save reference/)
  assert.match(component, /Deactivate|Reactivate/)
  assert.doesNotMatch(component, /purchase-orders|supplier-bills|stock_movements|accounting\/post/)
})
