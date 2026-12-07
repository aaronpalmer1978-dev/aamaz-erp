import { useCallback, useEffect, useMemo, useState } from 'react'
import { Archive, ClipboardList, DollarSign, Edit3, PackagePlus, RotateCcw, X } from 'lucide-react'
import type { BusinessContext } from './AuthGate'
import { supabase } from '../lib/supabase'
import { getDemoManualGrossAmount, listDemoProducts, saveDemoManualGrossAmount, saveDemoProduct, setDemoProductActive } from '../lib/demoStore'
import { buildProductImportCandidates, parseCsv, type ProductImportColumnMap, type ProductImportCandidate } from '../lib/csv'
import { MASTER_DATA_PAGE_SIZE, buildMasterDataPageParams, nextPageOffset, pageNumber, previousPageOffset } from '../lib/masterDataPaging'
import { formatElapsedMinutes, toElapsedMinutes, type ProductionLeadTimeUnit } from '../lib/productionLeadTime'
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
  default_production_lead_time_minutes: number | null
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

type ProductsResponse = { products: Product[]; limit: number; offset: number; has_more: boolean }
type AuditResponse = { events: ProductEvent[]; limit: number }
type ManualGrossAmount = { id?: string; gross_amount_aud: string; currency_code: 'AUD' }
type FormValues = {
  sku: string
  legacy_sku: string
  product_name: string
  description: string
  category: string
  sub_category: string
  base_unit: string
  track_stock: boolean
  production_lead_time_value: string
  production_lead_time_unit: ProductionLeadTimeUnit
}
type ProductImport = { headers: string[]; rows: string[][] }

const BASE = 'http://127.0.0.1:8000'
const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true'
const emptyForm = (): FormValues => ({
  sku: '', legacy_sku: '', product_name: '', description: '', category: '', sub_category: '', base_unit: '', track_stock: false,
  production_lead_time_value: '', production_lead_time_unit: 'minutes',
})

async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  if (DEMO_MODE) return demoApi<T>(path, method, body)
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

function demoApi<T>(path: string, method: string, body?: unknown): T {
  if (path.includes('/products/') && path.endsWith('/manual-gross-amount')) {
    const productId = path.split('/products/')[1]?.split('/')[0] ?? ''
    if (method === 'GET') return { amount: getDemoManualGrossAmount(productId) } as T
    if (method === 'PUT' && body && typeof body === 'object') {
      const input = body as { gross_amount_aud?: string }
      return { amount: saveDemoManualGrossAmount(productId, input.gross_amount_aud ?? '') } as T
    }
  }
  if (path.includes('/products?') || path.endsWith('/products')) {
    const [, queryString = ''] = path.split('?')
    if (method === 'GET') {
      const params = new URLSearchParams(queryString)
      const limit = Number(params.get('limit') ?? MASTER_DATA_PAGE_SIZE)
      const offset = Number(params.get('offset') ?? 0)
      const matching = listDemoProducts({ includeInactive: params.get('include_inactive') === 'true', query: params.get('q') ?? '' })
      return { products: matching.slice(offset, offset + limit), limit, offset, has_more: offset + limit < matching.length } as T
    }
    if (method === 'POST' && body && typeof body === 'object') return { product: saveDemoProduct(body as FormValues) } as T
  }
  if (path.includes('/products/')) {
    const suffix = path.split('/products/')[1] ?? ''
    const [productId, action] = suffix.split('/')
    if (action === 'audit' && method === 'GET') return { events: [], limit: 100 } as T
    if (method === 'PATCH' && body && typeof body === 'object') {
      const changes = body as Partial<FormValues> & { is_active?: boolean }
      if (typeof changes.is_active === 'boolean' && Object.keys(changes).length === 1) {
        return { product: setDemoProductActive(productId, changes.is_active) } as T
      }
      const existing = listDemoProducts({ includeInactive: true }).find(product => product.id === productId)
      if (!existing) throw new Error('Product was not found in the local synthetic demo.')
      return { product: saveDemoProduct({ ...existing, ...changes }, productId) } as T
    }
  }
  throw new Error('This action is not available in the local synthetic demo.')
}

export default function ProductCatalog({ business }: { business: BusinessContext }) {
  const [products, setProducts] = useState<Product[]>([])
  const [query, setQuery] = useState('')
  const [includeInactive, setIncludeInactive] = useState(false)
  const [pageOffset, setPageOffset] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editingId, setEditingId] = useState('')
  const [form, setForm] = useState<FormValues>(emptyForm)
  const [auditProduct, setAuditProduct] = useState<Product | null>(null)
  const [events, setEvents] = useState<ProductEvent[]>([])
  const [auditError, setAuditError] = useState('')
  const [grossAmountProduct, setGrossAmountProduct] = useState<Product | null>(null)
  const [grossAmount, setGrossAmount] = useState('')
  const [grossAmountLoading, setGrossAmountLoading] = useState(false)
  const [grossAmountBusy, setGrossAmountBusy] = useState(false)
  const [grossAmountError, setGrossAmountError] = useState('')
  const [grossAmountNotice, setGrossAmountNotice] = useState('')
  const [productImport, setProductImport] = useState<ProductImport | null>(null)
  const [importColumns, setImportColumns] = useState<ProductImportColumnMap>({ sku: -1, product_name: -1, legacy_sku: -1, category: -1 })
  const [knownSkus, setKnownSkus] = useState<string[]>([])
  const [importError, setImportError] = useState('')
  const [importNotice, setImportNotice] = useState('')
  const [importBusy, setImportBusy] = useState(false)

  const root = '/api/business/' + business.id
  const canManage = business.role === 'owner'
  const canViewAudit = business.role === 'owner' || business.role === 'admin'

  const importCandidates = useMemo<ProductImportCandidate[]>(() => {
    if (!productImport) return []
    return buildProductImportCandidates(productImport.rows, importColumns, knownSkus.length ? knownSkus : products.map(product => product.sku))
  }, [importColumns, knownSkus, productImport, products])

  const reload = useCallback(async () => {
    try {
      const params = new URLSearchParams()
      const pageParams = buildMasterDataPageParams(query, includeInactive, pageOffset)
      pageParams.forEach((value, key) => params.set(key, value))
      const suffix = params.size ? '?' + params.toString() : ''
      const result = await api<ProductsResponse>(root + '/products' + suffix)
      setProducts(result.products)
      setHasMore(result.has_more)
    } catch (caught) {
      setProducts([])
      setHasMore(false)
      setError(caught instanceof Error ? caught.message : 'Unable to load products')
    } finally {
      setLoading(false)
    }
  }, [includeInactive, pageOffset, query, root])

  useEffect(() => {
    let current = true
    const params = buildMasterDataPageParams(query, includeInactive, pageOffset)
    const suffix = params.size ? '?' + params.toString() : ''
    void api<ProductsResponse>(root + '/products' + suffix)
      .then(result => {
        if (current) {
          setProducts(result.products)
          setHasMore(result.has_more)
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
  }, [includeInactive, pageOffset, query, root])

  async function refreshFromFirstPage() {
    setLoading(true)
    if (pageOffset !== 0) {
      setPageOffset(0)
      return
    }
    await reload()
  }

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
      production_lead_time_value: product.default_production_lead_time_minutes?.toString() ?? '',
      production_lead_time_unit: 'minutes',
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
    try {
      const payload = {
        sku: form.sku.trim().toUpperCase(),
        legacy_sku: form.legacy_sku.trim() || null,
        product_name: form.product_name.trim(),
        description: form.description.trim() || null,
        category: form.category.trim() || null,
        sub_category: form.sub_category.trim() || null,
        base_unit: form.base_unit.trim().toLowerCase() || null,
        track_stock: form.track_stock,
        default_production_lead_time_minutes: toElapsedMinutes(
          form.production_lead_time_value, form.production_lead_time_unit,
        ),
      }
      if (editingId) {
        await api(root + '/products/' + editingId, 'PATCH', payload)
        setNotice('Product updated.')
      } else {
        await api(root + '/products', 'POST', payload)
        setNotice('Product created.')
      }
      cancelEdit()
      await refreshFromFirstPage()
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
      await refreshFromFirstPage()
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

  async function openGrossAmount(product: Product) {
    setGrossAmountProduct(product)
    setGrossAmount('')
    setGrossAmountLoading(true)
    setGrossAmountError('')
    setGrossAmountNotice('')
    try {
      const result = await api<{ amount: ManualGrossAmount | null }>(root + '/products/' + product.id + '/manual-gross-amount')
      setGrossAmount(result.amount?.gross_amount_aud ?? '')
    } catch (caught) {
      setGrossAmountError(caught instanceof Error ? caught.message : 'Unable to load the saved amount')
    } finally {
      setGrossAmountLoading(false)
    }
  }

  async function saveGrossAmount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canManage || !grossAmountProduct || grossAmountBusy) return
    setGrossAmountBusy(true)
    setGrossAmountError('')
    setGrossAmountNotice('')
    try {
      await api(root + '/products/' + grossAmountProduct.id + '/manual-gross-amount', 'PUT', {
        gross_amount_aud: grossAmount.trim(),
      })
      const reloaded = await api<{ amount: ManualGrossAmount | null }>(root + '/products/' + grossAmountProduct.id + '/manual-gross-amount')
      setGrossAmount(reloaded.amount?.gross_amount_aud ?? '')
      setGrossAmountNotice(`Saved and reloaded: ${reloaded.amount?.gross_amount_aud ?? 'No amount'} AUD.`)
    } catch (caught) {
      setGrossAmountError(caught instanceof Error ? caught.message : 'Unable to save the manual amount')
    } finally {
      setGrossAmountBusy(false)
    }
  }

  async function readProductCsv(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    setImportError('')
    setImportNotice('')
    setProductImport(null)
    if (!file) return
    try {
      if (!file.name.toLocaleLowerCase().endsWith('.csv')) throw new Error('Export the product tab as a CSV file, then select it here.')
      const rows = parseCsv(await file.text())
      if (rows.length < 2) throw new Error('The CSV needs a header row and at least one product row.')
      const headers = rows[0].map((header, index) => header.trim() || `Column ${index + 1}`)
      if (headers.length > 100) throw new Error('The CSV has too many columns to review safely.')
      const findColumn = (aliases: string[]) => headers.findIndex(header => aliases.includes(header.trim().toLocaleLowerCase().replace(/[_-]+/g, ' ')))
      const mapped: ProductImportColumnMap = {
        sku: findColumn(['sku', 'product sku']),
        product_name: findColumn(['product name', 'product', 'name']),
        legacy_sku: findColumn(['legacy sku', 'old sku']),
        category: findColumn(['category', 'product category']),
      }
      if (mapped.sku < 0 || mapped.product_name < 0) throw new Error('Map a SKU column and a Product Name column in the file header before importing.')
      const known: string[] = []
      for (let offset = 0; ; offset += 500) {
        const page = await api<ProductsResponse>(`${root}/products?include_inactive=true&limit=500&offset=${offset}`)
        known.push(...page.products.map(product => product.sku))
        if (!page.has_more) break
      }
      setKnownSkus(known)
      setImportColumns(mapped)
      setProductImport({ headers, rows: rows.slice(1).filter(row => row.some(value => value.trim() !== '')) })
    } catch (caught) {
      setImportError(caught instanceof Error ? caught.message : 'Unable to read the product CSV.')
    }
  }

  async function importProducts() {
    if (!canManage || importBusy) return
    const ready = importCandidates.filter(candidate => candidate.state === 'ready')
    if (!ready.length) { setImportError('There are no new, valid product rows to import.'); return }
    setImportBusy(true)
    setImportError('')
    setImportNotice('')
    let created = 0
    const createdSkus: string[] = []
    const failures: string[] = []
    try {
      for (const candidate of ready) {
        try {
          await api(root + '/products', 'POST', candidate.payload)
          created += 1
          createdSkus.push(candidate.payload.sku)
        } catch (caught) {
          failures.push(`Row ${candidate.rowNumber}: ${caught instanceof Error ? caught.message : 'Create failed'}`)
        }
      }
      if (created) {
        setKnownSkus(current => [...new Set([...current, ...createdSkus])])
        await refreshFromFirstPage()
      }
      setImportNotice(`${created} product${created === 1 ? '' : 's'} created. Stock tracking remains off until you configure each product.`)
      if (failures.length) setImportError(failures.slice(0, 8).join(' · '))
    } finally {
      setImportBusy(false)
    }
  }

  return (
    <section className="pc-root" aria-labelledby="pc-title">
      <header className="pc-heading">
        <div>
          <p className="pc-eyebrow">INVENTORY &amp; PRODUCTS</p>
          <h2 id="pc-title">Product master</h2>
          <p className="pc-muted">Create and maintain current-SKU product details. Record the trial gross catalog amount from Sheets separately; it is unavailable to POS and checkout.</p>
        </div>
        <span className="pc-chip"><PackagePlus size={16} /> Product master</span>
      </header>

      {DEMO_MODE && <div className="pc-message" role="note">Synthetic demo only. Product changes are saved in this browser and do not connect to or change business data.</div>}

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
              <label>Default production lead time
                <span className="pc-lead-time-input">
                  <input type="text" inputMode="decimal" autoComplete="off" value={form.production_lead_time_value} onChange={event => setForm({ ...form, production_lead_time_value: event.target.value })} aria-describedby="pc-lead-time-help" />
                  <select aria-label="Production lead time unit" value={form.production_lead_time_unit} onChange={event => setForm({ ...form, production_lead_time_unit: event.target.value as ProductionLeadTimeUnit })}>
                    <option value="minutes">Minutes</option><option value="hours">Hours</option><option value="days">Days</option>
                  </select>
                </span>
                <small id="pc-lead-time-help">Whole elapsed time. Blank means unset; zero means no delay. Hours and days convert to whole minutes (1 day = 24 hours). This value does not schedule work.</small>
              </label>
              <label className="pc-wide">Description<textarea rows={3} maxLength={2000} value={form.description} onChange={event => setForm({ ...form, description: event.target.value })} /></label>
            </div>
            <div className="pc-actions">
              <button className="pc-button pc-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : editingId ? 'Save product' : 'Create product'}</button>
              {editingId && <button className="pc-button pc-secondary" type="button" onClick={cancelEdit} disabled={busy}>Cancel</button>}
            </div>
          </form>
        </section>
      )}

      {canManage && <section className="pc-panel pc-import-panel" aria-labelledby="pc-import-title">
        <div><h3 id="pc-import-title">Import existing products from CSV</h3>
          <p className="pc-muted">Export the product list from your ERP sheet as CSV. Review the mapped rows before creating them. Duplicate SKUs are flagged for manual review and never merged.</p>
          <p className="pc-import-note">This imports SKU, product name, legacy SKU and category only. Imported products start with stock tracking off; no stock, price, GST, sales or financial history is imported.</p>
        </div>
        <label className="pc-csv-picker">Choose product CSV<input type="file" accept=".csv,text/csv" onChange={event => void readProductCsv(event)} disabled={importBusy} /></label>
        {importError && <div className="pc-message pc-error" role="alert">{importError}</div>}
        {importNotice && <div className="pc-message pc-success" role="status">{importNotice}</div>}
        {productImport && <>
          <div className="pc-import-maps">
            {(['sku', 'product_name', 'legacy_sku', 'category'] as const).map(key => <label key={key}>{key === 'product_name' ? 'Product Name' : key.replace('_', ' ').replace(/^./, value => value.toUpperCase())}
              <select value={importColumns[key]} onChange={event => setImportColumns(current => ({ ...current, [key]: Number(event.target.value) }))} disabled={importBusy}>
                <option value={-1}>Do not import</option>{productImport.headers.map((header, index) => <option key={`${index}-${header}`} value={index}>{header}</option>)}
              </select>
            </label>)}
          </div>
          <div className="pc-table-wrap"><table className="pc-table"><thead><tr><th>CSV row</th><th>SKU</th><th>Product</th><th>Category</th><th>Review</th></tr></thead>
            <tbody>{importCandidates.slice(0, 12).map(candidate => <tr key={candidate.rowNumber}><td>{candidate.rowNumber}</td><td>{candidate.payload.sku || '—'}</td><td>{candidate.payload.product_name || '—'}</td><td>{candidate.payload.category || '—'}</td><td>{candidate.reason}</td></tr>)}</tbody>
          </table></div>
          <p className="pc-muted">{importCandidates.filter(row => row.state === 'ready').length} ready · {importCandidates.filter(row => row.state === 'duplicate').length} duplicate · {importCandidates.filter(row => row.state === 'invalid').length} invalid · showing up to 12 rows</p>
          <div className="pc-actions"><button className="pc-button pc-primary" type="button" onClick={() => void importProducts()} disabled={importBusy || !importCandidates.some(row => row.state === 'ready')}>{importBusy ? 'Creating…' : 'Create valid products'}</button><button className="pc-button pc-secondary" type="button" onClick={() => { setProductImport(null); setImportError(''); setImportNotice('') }} disabled={importBusy}>Clear preview</button></div>
        </>}
      </section>}

      <section className="pc-panel" aria-label="Product list">
        <div className="pc-toolbar">
          <label className="pc-search">Search SKU or product name<input value={query} onChange={event => { setLoading(true); setError(''); setPageOffset(0); setQuery(event.target.value) }} maxLength={80} /></label>
          <label className="pc-toggle"><input type="checkbox" checked={includeInactive} onChange={event => { setLoading(true); setError(''); setPageOffset(0); setIncludeInactive(event.target.checked) }} /> Include archived</label>
        </div>
        <div className="pc-table-wrap">
          <table className="pc-table">
            <thead><tr><th>SKU</th><th>Product</th><th>Category</th><th>Inventory unit</th><th>Stock tracking</th><th>Default lead time</th><th>State</th><th>Updated</th>{canManage && <th>Actions</th>}</tr></thead>
            <tbody>
              {loading ? <tr><td colSpan={canManage ? 9 : 8}>Loading products…</td></tr> :
                products.map(product => (
                  <tr key={product.id} className={!product.is_active ? 'pc-inactive' : ''}>
                    <td><strong>{product.sku}</strong></td>
                    <td>{product.product_name}{product.legacy_sku && <small>Legacy SKU: {product.legacy_sku}</small>}{product.description && <small>{product.description}</small>}</td>
                    <td>{[product.category, product.sub_category].filter(Boolean).join(' / ') || '—'}</td>
                    <td>{product.base_unit ?? 'Not set'}</td>
                    <td>{product.track_stock ? 'Tracked' : 'Non-stock'}</td>
                    <td>{formatElapsedMinutes(product.default_production_lead_time_minutes)}</td>
                    <td>{product.is_active ? 'Active' : 'Archived'}</td>
                    <td>{new Date(product.updated_at).toLocaleString()}</td>
                    {canManage && <td className="pc-row-actions">
                      <button className="pc-icon-button" type="button" onClick={() => beginEdit(product)} disabled={busy} aria-label={'Edit ' + product.sku}><Edit3 size={16} /></button>
                      <button className="pc-icon-button" type="button" onClick={() => void setActive(product, !product.is_active)} disabled={busy} aria-label={(product.is_active ? 'Archive ' : 'Reactivate ') + product.sku}>
                        {product.is_active ? <Archive size={16} /> : <RotateCcw size={16} />}
                      </button>
                      <button className="pc-icon-button" type="button" onClick={() => void openGrossAmount(product)} disabled={busy} aria-label={'Set manual gross amount for ' + product.sku}><DollarSign size={16} /></button>
                      {canViewAudit && <button className="pc-icon-button" type="button" onClick={() => void showAudit(product)} aria-label={'History for ' + product.sku}><ClipboardList size={16} /></button>}
                    </td>}
                  </tr>
                ))}
              {!loading && products.length === 0 && <tr><td colSpan={canManage ? 9 : 8}>No products found.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="pc-actions" aria-label="Product list pages">
          <button className="pc-button pc-secondary" type="button" onClick={() => setPageOffset(offset => previousPageOffset(offset))} disabled={loading || pageOffset === 0}>Previous</button>
          <span className="pc-muted">Page {pageNumber(pageOffset)} · showing up to {MASTER_DATA_PAGE_SIZE}</span>
          <button className="pc-button pc-secondary" type="button" onClick={() => setPageOffset(offset => nextPageOffset(offset, hasMore))} disabled={loading || !hasMore}>Next</button>
        </div>
        <p className="pc-muted pc-footnote">Product changes are recorded in the business audit history.</p>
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

      {grossAmountProduct && (
        <div className="pc-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !grossAmountBusy && !grossAmountLoading) setGrossAmountProduct(null) }}>
          <section className="pc-modal" role="dialog" aria-modal="true" aria-labelledby="pc-gross-title">
            <header><div><p className="pc-eyebrow">PRODUCT CATALOG AMOUNT</p><h3 id="pc-gross-title">{grossAmountProduct.sku} · {grossAmountProduct.product_name}</h3></div><button type="button" className="pc-icon-button" onClick={() => setGrossAmountProduct(null)} disabled={grossAmountBusy || grossAmountLoading} aria-label="Close gross amount editor"><X size={18} /></button></header>
            <p className="pc-muted">Enter the final gross selling amount copied from Sheets. This tax-neutral trial amount is stored separately and is unavailable to POS and checkout.</p>
            {grossAmountError && <div className="pc-message pc-error" role="alert">{grossAmountError}</div>}
            {grossAmountNotice && <div className="pc-message pc-success" role="status">{grossAmountNotice}</div>}
            {grossAmountLoading ? <p className="pc-muted" role="status">Loading saved amount…</p> : <form className="pc-gross-form" onSubmit={saveGrossAmount}>
              <label>Final gross selling amount (AUD)<input required type="text" inputMode="decimal" autoComplete="off" value={grossAmount} onChange={event => setGrossAmount(event.target.value)} pattern="(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,2})?" aria-describedby="pc-gross-help" /></label>
              <small id="pc-gross-help">Positive decimal amount; up to two decimal places. The saved amount is reloaded after each change.</small>
              <div className="pc-actions"><button className="pc-button pc-primary" type="submit" disabled={grossAmountBusy}>{grossAmountBusy ? 'Saving…' : 'Save amount'}</button><button className="pc-button pc-secondary" type="button" onClick={() => void openGrossAmount(grossAmountProduct)} disabled={grossAmountBusy || grossAmountLoading}>Reload saved amount</button></div>
            </form>}
          </section>
        </div>
      )}
    </section>
  )
}
