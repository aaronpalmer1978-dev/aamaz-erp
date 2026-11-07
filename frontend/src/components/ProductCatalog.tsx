import { useCallback, useEffect, useState } from 'react'
import { Archive, ClipboardList, Edit3, PackagePlus, RotateCcw, X } from 'lucide-react'
import type { BusinessContext } from './AuthGate'
import { supabase } from '../lib/supabase'
import './ProductCatalog.css'

type Product = {
  id: string
  business_id: string
  sku: string
  legacy_sku: string | null
  product_name: string
  description: string | null
  category: string | null
  sub_category: string | null
  base_unit: string | null
  track_stock: boolean
  is_active: boolean
  created_at: string
  updated_at: string
}

type ProductEvent = {
  id: number
  actor_user_id: string | null
  entity_id: string
  action: string
  details: { before?: Record<string, unknown> | null; after?: Record<string, unknown> | null }
  created_at: string
}

type ProductsResponse = { products: Product[]; limit: number }
type AuditResponse = { events: ProductEvent[]; limit: number }
type FormValues = {
  sku: string
  legacy_sku: string
  product_name: string
  description: string
  category: string
  sub_category: string
  base_unit: string
  track_stock: boolean
}

const BASE = 'http://127.0.0.1:8000'
const emptyForm = (): FormValues => ({
  sku: '', legacy_sku: '', product_name: '', description: '', category: '', sub_category: '', base_unit: '', track_stock: false,
})

async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session) throw new Error('Your session has expired. Please sign in again.')
  const response = await fetch(BASE + path, {
    method,
    headers: {
      Authorization: 'Bearer ' + data.session.access_token,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  const result = await response.json().catch(() => ({})) as { detail?: string }
  if (!response.ok) throw new Error(result.detail ?? 'Request failed (' + response.status + ')')
  return result as T
}

export default function ProductCatalog({ business }: { business: BusinessContext }) {
  const [products, setProducts] = useState<Product[]>([])
  const [query, setQuery] = useState('')
  const [includeInactive, setIncludeInactive] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editingId, setEditingId] = useState('')
  const [form, setForm] = useState<FormValues>(emptyForm)
  const [auditProduct, setAuditProduct] = useState<Product | null>(null)
  const [events, setEvents] = useState<ProductEvent[]>([])
  const [auditError, setAuditError] = useState('')

  const root = '/api/business/' + business.id
  const canManage = business.role === 'owner'
  const canViewAudit = business.role === 'owner' || business.role === 'admin'

  const reload = useCallback(async () => {
    try {
      const params = new URLSearchParams()
      if (query.trim()) params.set('q', query.trim())
      if (includeInactive) params.set('include_inactive', 'true')
      const suffix = params.size ? '?' + params.toString() : ''
      const result = await api<ProductsResponse>(root + '/products' + suffix)
      setProducts(result.products)
    } catch (caught) {
      setProducts([])
      setError(caught instanceof Error ? caught.message : 'Unable to load products')
    } finally {
      setLoading(false)
    }
  }, [includeInactive, query, root])

  useEffect(() => {
    let current = true
    const params = new URLSearchParams()
    if (query.trim()) params.set('q', query.trim())
    if (includeInactive) params.set('include_inactive', 'true')
    const suffix = params.size ? '?' + params.toString() : ''
    void api<ProductsResponse>(root + '/products' + suffix)
      .then(result => {
        if (current) {
          setProducts(result.products)
          setError('')
        }
      })
      .catch(caught => {
        if (current) {
          setProducts([])
          setError(caught instanceof Error ? caught.message : 'Unable to load products')
        }
      })
      .finally(() => {
        if (current) setLoading(false)
      })
    return () => { current = false }
  }, [includeInactive, query, root])

  function beginEdit(product: Product) {
    setEditingId(product.id)
    setForm({
      sku: product.sku,
      legacy_sku: product.legacy_sku ?? '',
      product_name: product.product_name,
      description: product.description ?? '',
      category: product.category ?? '',
      sub_category: product.sub_category ?? '',
      base_unit: product.base_unit ?? '',
      track_stock: product.track_stock,
    })
    setNotice('')
    setError('')
  }

  function cancelEdit() {
    setEditingId('')
    setForm(emptyForm())
  }

  async function saveProduct(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canManage || busy) return
    setBusy(true)
    setError('')
    setNotice('')
    const payload = {
      ...form,
      sku: form.sku.trim().toUpperCase(),
      legacy_sku: form.legacy_sku.trim() || null,
      product_name: form.product_name.trim(),
      description: form.description.trim() || null,
      category: form.category.trim() || null,
      sub_category: form.sub_category.trim() || null,
      base_unit: form.base_unit.trim().toLowerCase() || null,
    }
    try {
      if (editingId) {
        await api(root + '/products/' + editingId, 'PATCH', payload)
        setNotice('Product updated.')
      } else {
        await api(root + '/products', 'POST', payload)
        setNotice('Product created.')
      }
      cancelEdit()
      setLoading(true)
      await reload()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to save product')
    } finally {
      setBusy(false)
    }
  }

  async function setActive(product: Product, isActive: boolean) {
    if (!canManage || busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await api(root + '/products/' + product.id, 'PATCH', { is_active: isActive })
      setNotice(isActive ? 'Product reactivated.' : 'Product archived.')
      setLoading(true)
      await reload()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to update product')
    } finally {
      setBusy(false)
    }
  }

  async function showAudit(product: Product) {
    setAuditProduct(product)
    setEvents([])
    setAuditError('')
    try {
      const result = await api<AuditResponse>(root + '/products/' + product.id + '/audit')
      setEvents(result.events)
    } catch (caught) {
      setAuditError(caught instanceof Error ? caught.message : 'Unable to load product history')
    }
  }

  return (
    <section className="pc-root" aria-labelledby="pc-title">
      <header className="pc-heading">
        <div>
          <p className="pc-eyebrow">INVENTORY &amp; PRODUCTS</p>
          <h2 id="pc-title">Product master</h2>
          <p className="pc-muted">Business-scoped product details and explicit stock classification. Prices, GST and live imports are not part of this screen.</p>
        </div>
        <span className="pc-chip"><PackagePlus size={16} /> No tax or price fields</span>
      </header>

      {error && <div className="pc-message pc-error" role="alert">{error}</div>}
      {notice && <div className="pc-message pc-success" role="status">{notice}</div>}

      {canManage && (
        <section className="pc-panel" aria-labelledby="pc-form-title">
          <h3 id="pc-form-title">{editingId ? 'Edit product' : 'Add a product'}</h3>
          <form className="pc-form" onSubmit={saveProduct}>
            <div className="pc-fields">
              <label>SKU<input required maxLength={64} value={form.sku} onChange={event => setForm({ ...form, sku: event.target.value })} /></label>
              <label>Legacy SKU<input maxLength={64} value={form.legacy_sku} onChange={event => setForm({ ...form, legacy_sku: event.target.value })} /></label>
              <label>Product name<input required maxLength={160} value={form.product_name} onChange={event => setForm({ ...form, product_name: event.target.value })} /></label>
              <label>Category<input maxLength={100} value={form.category} onChange={event => setForm({ ...form, category: event.target.value })} /></label>
              <label>Subcategory<input maxLength={100} value={form.sub_category} onChange={event => setForm({ ...form, sub_category: event.target.value })} /></label>
              <label>Inventory base unit<input required={form.track_stock} maxLength={24} placeholder="e.g. each, g, kg" value={form.base_unit} onChange={event => setForm({ ...form, base_unit: event.target.value })} /><small>Enter the confirmed unit before enabling stock tracking. Changing a unit after it is used requires a controlled migration.</small></label>
              <label className="pc-stock-toggle"><input type="checkbox" checked={form.track_stock} onChange={event => setForm({ ...form, track_stock: event.target.checked })} /> Track this product as stock <small>Only stock-tracked products appear in stock counts and barcode printing.</small></label>
              <label className="pc-wide">Description<textarea rows={3} maxLength={2000} value={form.description} onChange={event => setForm({ ...form, description: event.target.value })} /></label>
            </div>
            <div className="pc-actions">
              <button className="pc-button pc-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : editingId ? 'Save product' : 'Create product'}</button>
              {editingId && <button className="pc-button pc-secondary" type="button" onClick={cancelEdit} disabled={busy}>Cancel</button>}
            </div>
          </form>
        </section>
      )}

      <section className="pc-panel" aria-label="Product list">
        <div className="pc-toolbar">
          <label className="pc-search">Search SKU or product name<input value={query} onChange={event => { setLoading(true); setError(''); setQuery(event.target.value) }} maxLength={80} /></label>
          <label className="pc-toggle"><input type="checkbox" checked={includeInactive} onChange={event => { setLoading(true); setError(''); setIncludeInactive(event.target.checked) }} /> Include archived</label>
        </div>
        <div className="pc-table-wrap">
          <table className="pc-table">
            <thead><tr><th>SKU</th><th>Product</th><th>Category</th><th>Inventory unit</th><th>Stock tracking</th><th>State</th><th>Updated</th>{canManage && <th>Actions</th>}</tr></thead>
            <tbody>
              {loading ? <tr><td colSpan={canManage ? 8 : 7}>Loading products…</td></tr> :
                products.map(product => (
                  <tr key={product.id} className={!product.is_active ? 'pc-inactive' : ''}>
                    <td><strong>{product.sku}</strong></td>
                    <td>{product.product_name}{product.legacy_sku && <small>Legacy SKU: {product.legacy_sku}</small>}{product.description && <small>{product.description}</small>}</td>
                    <td>{[product.category, product.sub_category].filter(Boolean).join(' / ') || '—'}</td>
                    <td>{product.base_unit ?? 'Not set'}</td>
                    <td>{product.track_stock ? 'Tracked' : 'Non-stock'}</td>
                    <td>{product.is_active ? 'Active' : 'Archived'}</td>
                    <td>{new Date(product.updated_at).toLocaleString()}</td>
                    {canManage && <td className="pc-row-actions">
                      <button className="pc-icon-button" type="button" onClick={() => beginEdit(product)} disabled={busy} aria-label={'Edit ' + product.sku}><Edit3 size={16} /></button>
                      <button className="pc-icon-button" type="button" onClick={() => void setActive(product, !product.is_active)} disabled={busy} aria-label={(product.is_active ? 'Archive ' : 'Reactivate ') + product.sku}>
                        {product.is_active ? <Archive size={16} /> : <RotateCcw size={16} />}
                      </button>
                      {canViewAudit && <button className="pc-icon-button" type="button" onClick={() => void showAudit(product)} aria-label={'History for ' + product.sku}><ClipboardList size={16} /></button>}
                    </td>}
                  </tr>
                ))}
              {!loading && products.length === 0 && <tr><td colSpan={canManage ? 8 : 7}>No products found.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="pc-muted pc-footnote">Showing up to 100 matching products. Product changes are recorded in the business audit history.</p>
      </section>

      {auditProduct && (
        <div className="pc-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setAuditProduct(null) }}>
          <section className="pc-modal" role="dialog" aria-modal="true" aria-labelledby="pc-audit-title">
            <header><div><p className="pc-eyebrow">PRODUCT HISTORY</p><h3 id="pc-audit-title">{auditProduct.sku}</h3></div><button type="button" className="pc-icon-button" onClick={() => setAuditProduct(null)} aria-label="Close history"><X size={18} /></button></header>
            {auditError ? <div className="pc-message pc-error" role="alert">{auditError}</div> : events.length ? <ol className="pc-events">
              {events.map(item => <li key={item.id}><strong>{item.action.replace('product_', '')}</strong><time>{new Date(item.created_at).toLocaleString()}</time><small>Actor: {item.actor_user_id ?? 'Unavailable'}</small></li>)}
            </ol> : <p className="pc-muted">No history events found.</p>}
          </section>
        </div>
      )}
    </section>
  )
}
