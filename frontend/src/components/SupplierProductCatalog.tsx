import { useCallback, useEffect, useRef, useState } from 'react'
import { Archive, Edit3, Plus, RotateCcw, Save, X } from 'lucide-react'
import type { BusinessContext } from './AuthGate'
import { supabase } from '../lib/supabase'
import './SupplierProductCatalog.css'

type Supplier = { id: string; supplier_name: string; is_active: boolean }
type Product = { id: string; sku: string; product_name: string; base_unit: string | null; is_active: boolean }
type SupplierProduct = {
  id: string
  business_id: string
  supplier_id: string
  product_id: string
  supplier_item_code: string | null
  supplier_product_name: string | null
  purchase_unit: string
  inventory_unit: string
  units_per_purchase_unit: string
  notes: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}
type SuppliersResponse = { suppliers: Supplier[] }
type ProductsResponse = { products: Product[] }
type SupplierProductsResponse = {
  supplier_products: SupplierProduct[]
  limit: number
  offset: number
  has_more: boolean
}
type FormValues = {
  supplier_id: string
  product_id: string
  supplier_item_code: string
  supplier_product_name: string
  purchase_unit: string
  inventory_unit: string
  units_per_purchase_unit: string
  notes: string
}

const BASE = 'http://127.0.0.1:8000'
const SUPPLIER_PRODUCT_PAGE_SIZE = 50
const emptyForm = (): FormValues => ({
  supplier_id: '', product_id: '', supplier_item_code: '', supplier_product_name: '',
  purchase_unit: '', inventory_unit: '', units_per_purchase_unit: '', notes: '',
})

async function api<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session) throw new Error('Your session has expired. Please sign in again.')
  const response = await fetch(BASE + path, {
    method,
    headers: {
      Authorization: 'Bearer ' + data.session.access_token,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(signal ? { signal } : {}),
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  const result = await response.json().catch(() => ({})) as { detail?: string }
  if (!response.ok) throw new Error(result.detail ?? 'Request failed (' + response.status + ')')
  return result as T
}

export default function SupplierProductCatalog({ business }: { business: BusinessContext }) {
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [rows, setRows] = useState<SupplierProduct[]>([])
  const [includeInactive, setIncludeInactive] = useState(false)
  const [offset, setOffset] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState('')
  const [editingId, setEditingId] = useState('')
  const [form, setForm] = useState<FormValues>(emptyForm)

  const root = '/api/business/' + business.id
  const canManage = business.role === 'owner'
  const loadController = useRef<AbortController | null>(null)

  const reload = useCallback(async () => {
    if (!canManage) return
    loadController.current?.abort()
    const controller = new AbortController()
    loadController.current = controller
    setLoading(true)
    setLoadError('')
    const params = new URLSearchParams({
      limit: String(SUPPLIER_PRODUCT_PAGE_SIZE),
      offset: String(offset),
    })
    if (includeInactive) params.set('include_inactive', 'true')
    try {
      const [supplierResult, productResult, mappingResult] = await Promise.all([
        api<SuppliersResponse>(root + '/suppliers?limit=500', 'GET', undefined, controller.signal),
        api<ProductsResponse>(root + '/products', 'GET', undefined, controller.signal),
        api<SupplierProductsResponse>(root + '/supplier-products?' + params.toString(), 'GET', undefined, controller.signal),
      ])
      if (controller.signal.aborted) return
      setSuppliers(supplierResult.suppliers)
      setProducts(productResult.products)
      setRows(mappingResult.supplier_products)
      setHasMore(mappingResult.has_more)
    } catch (caught) {
      if (controller.signal.aborted) return
      setRows([])
      setHasMore(false)
      setLoadError(caught instanceof Error ? caught.message : 'Unable to load supplier product catalogue')
    } finally {
      if (loadController.current === controller) {
        loadController.current = null
        setLoading(false)
      }
    }
  }, [canManage, includeInactive, offset, root])

  useEffect(() => {
    const request = window.setTimeout(() => { void reload() }, 0)
    return () => {
      window.clearTimeout(request)
      const controller = loadController.current
      controller?.abort()
      if (loadController.current === controller) loadController.current = null
    }
  }, [reload])

  function beginEdit(item: SupplierProduct) {
    setEditingId(item.id)
    setForm({
      supplier_id: item.supplier_id,
      product_id: item.product_id,
      supplier_item_code: item.supplier_item_code ?? '',
      supplier_product_name: item.supplier_product_name ?? '',
      purchase_unit: item.purchase_unit,
      inventory_unit: item.inventory_unit,
      units_per_purchase_unit: item.units_per_purchase_unit,
      notes: item.notes ?? '',
    })
    setError('')
    setNotice('')
  }

  function cancelEdit() {
    setEditingId('')
    setForm(emptyForm())
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canManage || busy) return
    setBusy(true)
    setError('')
    setNotice('')
    const body = {
      supplier_item_code: form.supplier_item_code.trim() || null,
      supplier_product_name: form.supplier_product_name.trim() || null,
      purchase_unit: form.purchase_unit.trim().toLowerCase(),
      inventory_unit: form.inventory_unit.trim().toLowerCase(),
      units_per_purchase_unit: form.units_per_purchase_unit.trim(),
      notes: form.notes.trim() || null,
    }
    try {
      if (editingId) {
        await api(root + '/supplier-products/' + editingId, 'PATCH', body)
        setNotice('Supplier item reference updated.')
      } else {
        await api(root + '/supplier-products', 'POST', {
          ...body,
          supplier_id: form.supplier_id,
          product_id: form.product_id,
        })
        setNotice('Supplier item reference added.')
      }
      cancelEdit()
      setLoading(true)
      await reload()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to save supplier item reference')
    } finally {
      setBusy(false)
    }
  }

  async function setActive(item: SupplierProduct, active: boolean) {
    if (!canManage || busy) return
    setBusy(true)
    setLoading(true)
    setError('')
    setNotice('')
    try {
      await api(root + '/supplier-products/' + item.id, 'PATCH', { is_active: active })
      setNotice(active ? 'Supplier item reference reactivated.' : 'Supplier item reference deactivated.')
      await reload()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to change supplier item status')
    } finally {
      setBusy(false)
    }
  }

  if (!canManage) return (
    <section className="spc-root" aria-labelledby="spc-title">
      <h2 id="spc-title">Supplier product catalogue</h2>
      <div className="spc-message spc-error" role="alert">Owner access is required to view supplier catalogue data.</div>
    </section>
  )

  const suppliersById = new Map(suppliers.map(supplier => [supplier.id, supplier]))
  const productsById = new Map(products.map(product => [product.id, product]))
  const activeSuppliers = suppliers.filter(supplier => supplier.is_active)
  const activeProducts = products.filter(product => product.is_active)

  return (
    <section className="spc-root" aria-labelledby="spc-title">
      <header className="spc-heading">
        <div>
          <p className="spc-eyebrow">PURCHASING / MASTER DATA</p>
          <h2 id="spc-title">Supplier product catalogue</h2>
          <p className="spc-muted">Link supplier item codes to AAMAZ products and record the pack conversion explicitly.</p>
        </div>
        <label className="spc-toggle"><input type="checkbox" checked={includeInactive} onChange={event => { setLoading(true); setOffset(0); setIncludeInactive(event.target.checked) }} /> Show inactive</label>
      </header>

      <div className="spc-notice" role="note">
        This catalogue is reference data only. It stores no prices or tax codes and does not create purchase orders, receipts, stock movements, or accounting entries. Future receipts must preserve the conversion used at the time.
      </div>
      {error && <div className="spc-message spc-error" role="alert">{error}</div>}
      {notice && <div className="spc-message spc-success" role="status">{notice}</div>}

      <form className="spc-form" onSubmit={event => void save(event)}>
        <div className="spc-form-heading">
          <div><h3>{editingId ? 'Edit supplier item reference' : 'Add supplier item reference'}</h3><p>Unit labels are explicit identifiers. The conversion is AAMAZ inventory units represented by one supplier purchase unit.</p></div>
          {editingId && <button className="spc-button spc-secondary" type="button" onClick={cancelEdit}><X size={15} /> Cancel</button>}
        </div>
        <div className="spc-fields">
          <label>Supplier
            <select required value={form.supplier_id} disabled={Boolean(editingId) || busy} onChange={event => setForm(value => ({ ...value, supplier_id: event.target.value }))}>
              <option value="">Choose supplier</option>
              {activeSuppliers.map(supplier => <option key={supplier.id} value={supplier.id}>{supplier.supplier_name}</option>)}
            </select>
          </label>
          <label>AAMAZ product
            <select required value={form.product_id} disabled={Boolean(editingId) || busy} onChange={event => {
              const selected = activeProducts.find(product => product.id === event.target.value)
              setForm(value => ({
                ...value,
                product_id: event.target.value,
                inventory_unit: selected?.base_unit ?? '',
                units_per_purchase_unit: '',
              }))
            }}>
              <option value="">Choose product</option>
              {activeProducts.map(product => <option key={product.id} value={product.id}>{product.sku} — {product.product_name}{product.base_unit ? ` · ${product.base_unit}` : ' · unit not set'}</option>)}
            </select>
          </label>
          <label>Supplier item code<input maxLength={80} value={form.supplier_item_code} disabled={busy} onChange={event => setForm(value => ({ ...value, supplier_item_code: event.target.value }))} /></label>
          <label>Supplier item name<input maxLength={160} value={form.supplier_product_name} disabled={busy} onChange={event => setForm(value => ({ ...value, supplier_product_name: event.target.value }))} /></label>
          <label>Purchase unit<input required maxLength={24} pattern="[a-zA-Z0-9][a-zA-Z0-9._/-]{0,23}" placeholder="e.g. spool" value={form.purchase_unit} disabled={busy} onChange={event => setForm(value => ({ ...value, purchase_unit: event.target.value }))} /></label>
          <label>AAMAZ inventory unit<input required maxLength={24} pattern="[a-zA-Z0-9][a-zA-Z0-9._/-]{0,23}" placeholder="e.g. g" value={form.inventory_unit} disabled={busy || Boolean(productsById.get(form.product_id)?.base_unit)} onChange={event => setForm(value => ({ ...value, inventory_unit: event.target.value }))} /><small>{productsById.get(form.product_id)?.base_unit ? 'Matches the selected product’s inventory base unit.' : 'Set the product base unit first when this product has a confirmed inventory unit.'}</small></label>
          <label>Inventory units per purchase unit<input required maxLength={28} inputMode="decimal" pattern="[0-9]+(\.[0-9]{1,9})?" placeholder="e.g. 1000" value={form.units_per_purchase_unit} disabled={busy} onChange={event => setForm(value => ({ ...value, units_per_purchase_unit: event.target.value }))} /></label>
          <label className="spc-notes-field">Notes<input maxLength={1000} value={form.notes} disabled={busy} onChange={event => setForm(value => ({ ...value, notes: event.target.value }))} /></label>
        </div>
        <div className="spc-form-actions">
          <button className="spc-button" type="submit" disabled={busy || (!editingId && (!form.supplier_id || !form.product_id))}>
            {editingId ? <Save size={15} /> : <Plus size={15} />}{busy ? 'Saving…' : editingId ? 'Save reference' : 'Add reference'}
          </button>
        </div>
      </form>

      <div className="spc-panel">
        <div className="spc-panel-heading"><h3>Supplier item references</h3><span>{rows.length} shown</span></div>
        {loading ? <p className="spc-muted" role="status">Loading supplier catalogue…</p> : loadError ? (
          <div className="spc-load-error" role="alert">
            <span>{loadError}</span>
            <button className="spc-button spc-secondary" type="button" onClick={() => void reload()}>Retry loading supplier catalogue</button>
          </div>
        ) : rows.length === 0 ? (
          <div className="spc-empty">No supplier item references have been recorded.</div>
        ) : (
          <div className="spc-table-wrap"><table className="spc-table">
            <thead><tr><th>Supplier item</th><th>AAMAZ product</th><th>Pack conversion</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>{rows.map(item => {
              const supplier = suppliersById.get(item.supplier_id)
              const product = productsById.get(item.product_id)
              return <tr key={item.id}>
                <td><strong>{item.supplier_product_name || item.supplier_item_code || 'Unnamed item'}</strong><small>{supplier?.supplier_name ?? 'Inactive or unavailable supplier'}{item.supplier_item_code ? ' · ' + item.supplier_item_code : ''}</small></td>
                <td><strong>{product?.sku ?? 'Unavailable product'}</strong><small>{product?.product_name ?? ''}</small></td>
                <td>{item.units_per_purchase_unit} {item.inventory_unit}<small>per 1 {item.purchase_unit}</small></td>
                <td><span className={`spc-status ${item.is_active ? 'active' : 'inactive'}`}>{item.is_active ? 'Active' : 'Inactive'}</span></td>
                <td><div className="spc-row-actions">
                  <button className="spc-icon-button" type="button" onClick={() => beginEdit(item)} disabled={busy} aria-label={'Edit ' + (item.supplier_product_name || item.supplier_item_code || 'supplier item')}><Edit3 size={15} /> Edit</button>
                  {item.is_active ? <button className="spc-icon-button" type="button" onClick={() => void setActive(item, false)} disabled={busy} aria-label="Deactivate supplier item"><Archive size={15} /> Deactivate</button> : <button className="spc-icon-button" type="button" onClick={() => void setActive(item, true)} disabled={busy} aria-label="Reactivate supplier item"><RotateCcw size={15} /> Reactivate</button>}
                </div></td>
              </tr>
            })}</tbody>
          </table></div>
        )}
        {!loading && !loadError && (offset > 0 || hasMore) && <nav className="spc-pagination" aria-label="Supplier catalogue pages">
          <button className="spc-icon-button" type="button" disabled={busy || offset === 0} onClick={() => { setLoading(true); setOffset(Math.max(0, offset - SUPPLIER_PRODUCT_PAGE_SIZE)) }}>Previous</button>
          <span role="status">{rows.length ? `Showing ${offset + 1}–${offset + rows.length}${hasMore ? '+' : ''}` : 'No rows on this page'}</span>
          <button className="spc-icon-button" type="button" disabled={busy || !hasMore} onClick={() => { setLoading(true); setOffset(offset + SUPPLIER_PRODUCT_PAGE_SIZE) }}>Next</button>
        </nav>}
      </div>
      <p className="spc-footnote">This catalogue remains owner-managed, matching the existing supplier directory policy. Database audit history records each create, change, and status correction.</p>
    </section>
  )
}
