import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { Printer, Search } from 'lucide-react'
import JsBarcode from 'jsbarcode'
import type { BusinessContext } from './AuthGate'
import { supabase } from '../lib/supabase'
import { isCode128Sku } from '../lib/stockBarcodes.js'
import './StockBarcodeLabels.css'

type Product = { id: string; sku: string; product_name: string; track_stock: boolean; is_active: boolean }
type ProductsResponse = { products: Product[]; limit: number; offset: number }

const API_BASE = 'http://127.0.0.1:8000'
const PAGE_SIZE = 500
const MAX_LABELS_PER_BATCH = 500
const MAX_LABELS_PER_SKU = 500

function Code128({ sku }: { sku: string }) {
  const svgRef = useRef<SVGSVGElement>(null)

  useEffect(() => {
    if (!svgRef.current) return
    JsBarcode(svgRef.current, sku, {
      format: 'CODE128',
      displayValue: false,
      lineColor: '#111827',
      background: '#ffffff',
      width: 1.5,
      height: 56,
      margin: 0,
    })
  }, [sku])

  return <svg ref={svgRef} role="img" aria-label={`Code 128 barcode for SKU ${sku}`} />
}

export default function StockBarcodeLabels({ business }: { business: BusinessContext }) {
  const [products, setProducts] = useState<Product[]>([])
  const [counts, setCounts] = useState<Record<string, string>>({})
  const [query, setQuery] = useState('')
  const [labelWidth, setLabelWidth] = useState(50)
  const [labelHeight, setLabelHeight] = useState(30)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let current = true

    async function loadTrackedProducts() {
      const { data, error: sessionError } = await supabase.auth.getSession()
      if (sessionError || !data.session) {
        throw new Error('Your session has expired. Please sign in again.')
      }

      const result: Product[] = []
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset), stock_tracked_only: 'true' })
        const response = await fetch(`${API_BASE}/api/business/${business.id}/products?${params}`, {
          headers: { Authorization: `Bearer ${data.session.access_token}` },
        })
        const payload = await response.json().catch(() => ({})) as ProductsResponse & { detail?: string }
        if (!response.ok) throw new Error(payload.detail ?? `Unable to load products (${response.status})`)
        if (!Array.isArray(payload.products)) throw new Error('The product service returned an invalid response.')
        result.push(...payload.products.filter(product => product.is_active && product.track_stock))
        if (payload.products.length < PAGE_SIZE) break
      }
      if (current) setProducts(result)
    }

    void loadTrackedProducts()
      .catch(caught => {
        if (current) {
          setProducts([])
          setError(caught instanceof Error ? caught.message : 'Unable to load active products')
        }
      })
      .finally(() => { if (current) setLoading(false) })

    return () => { current = false }
  }, [business.id])

  const visibleProducts = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase()
    if (!normalized) return products
    return products.filter(product =>
      product.sku.toLocaleLowerCase().includes(normalized)
      || product.product_name.toLocaleLowerCase().includes(normalized),
    )
  }, [products, query])

  const selectedProducts = products.filter(product => Object.hasOwn(counts, product.id))
  const invalidSkuProducts = selectedProducts.filter(product => !isCode128Sku(product.sku))
  const invalidQuantityProducts = selectedProducts.filter(product => {
    const value = Number(counts[product.id])
    return !Number.isInteger(value) || value < 1 || value > MAX_LABELS_PER_SKU
  })
  const totalLabels = selectedProducts.reduce((sum, product) => {
    const value = Number(counts[product.id])
    return Number.isInteger(value) && value > 0 ? sum + value : sum
  }, 0)
  const dimensionsValid = Number.isInteger(labelWidth) && labelWidth >= 20 && labelWidth <= 100
    && Number.isInteger(labelHeight) && labelHeight >= 15 && labelHeight <= 70
  const labels = invalidQuantityProducts.length === 0 && totalLabels <= MAX_LABELS_PER_BATCH
    ? selectedProducts.flatMap(product => Array.from({ length: Number(counts[product.id]) }, (_, index) => ({ product, copy: index + 1 })))
    : []
  const canPrint = selectedProducts.length > 0
    && invalidSkuProducts.length === 0
    && invalidQuantityProducts.length === 0
    && dimensionsValid
    && totalLabels <= MAX_LABELS_PER_BATCH

  function setProductSelected(productId: string, selected: boolean) {
    setCounts(current => {
      const next = { ...current }
      if (selected) next[productId] = '1'
      else delete next[productId]
      return next
    })
  }

  function setAllVisibleSelected(selected: boolean) {
    setCounts(current => {
      const next = { ...current }
      for (const product of visibleProducts) {
        if (selected) next[product.id] ??= '1'
        else delete next[product.id]
      }
      return next
    })
  }

  const labelStyle = {
    '--label-width': `${labelWidth}mm`,
    '--label-height': `${labelHeight}mm`,
    '--preview-width': `${labelWidth * 3.78}px`,
    '--preview-height': `${labelHeight * 3.78}px`,
  } as CSSProperties

  return (
    <section className="barcode-root" aria-labelledby="barcode-title">
      <header className="barcode-heading barcode-screen-only">
        <div>
          <p className="barcode-eyebrow">INVENTORY / PRINT ONLY</p>
          <h2 id="barcode-title">Print stock barcodes</h2>
          <p className="barcode-muted">Print Code 128 labels containing each selected product’s internal SKU.</p>
        </div>
        <button className="barcode-button barcode-primary" type="button" onClick={() => window.print()} disabled={!canPrint}>
          <Printer size={17} /> Print {totalLabels || ''} labels
        </button>
      </header>

      <div className="barcode-note barcode-screen-only" role="note">
        Printing is a local label task only. It does not change stock, reservations, sales, or accounting. Use print scale 100%; label dimensions are adjustable. Check one sample with your printer and scanner before printing a full batch.
      </div>

      {error && <div className="barcode-message barcode-error" role="alert">{error}</div>}

      <div className="barcode-layout barcode-screen-only">
        <section className="barcode-panel" aria-labelledby="barcode-products-title">
          <div className="barcode-panel-heading">
            <div><h3 id="barcode-products-title">Choose stock items</h3><span>{loading ? 'Loading…' : `${products.length} active stock items`}</span></div>
            <div className="barcode-bulk-actions">
              <button type="button" onClick={() => setAllVisibleSelected(true)} disabled={loading || visibleProducts.length === 0}>Select shown</button>
              <button type="button" onClick={() => setAllVisibleSelected(false)} disabled={selectedProducts.length === 0}>Clear shown</button>
            </div>
          </div>
          <label className="barcode-search"><Search size={16} /><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search SKU or product name" /></label>
          <div className="barcode-product-list">
            {loading ? <p className="barcode-muted" role="status">Loading active stock items…</p> : visibleProducts.length === 0 ? <p className="barcode-muted">No stock-tracked products match this search. An Owner can enable stock tracking in Products &amp; SKUs.</p> : visibleProducts.map(product => {
              const selected = Object.hasOwn(counts, product.id)
              return <div className={`barcode-product-row ${selected ? 'selected' : ''}`} key={product.id}>
                <label className="barcode-product-select">
                  <input type="checkbox" checked={selected} onChange={event => setProductSelected(product.id, event.target.checked)} />
                  <span><strong>{product.sku}</strong><small>{product.product_name}</small></span>
                </label>
                {selected && <label className="barcode-quantity">Labels<input type="number" min={1} max={MAX_LABELS_PER_SKU} step={1} inputMode="numeric" value={counts[product.id]} onChange={event => setCounts(current => ({ ...current, [product.id]: event.target.value }))} aria-label={`Label count for ${product.sku}`} /></label>}
              </div>
            })}
          </div>
          <div className="barcode-selected-count">{selectedProducts.length} products selected · {totalLabels} labels</div>
        </section>

        <section className="barcode-panel barcode-settings" aria-labelledby="barcode-settings-title">
          <h3 id="barcode-settings-title">Label size</h3>
          <p className="barcode-muted">Dimensions apply to each label in the preview and print layout.</p>
          <div className="barcode-size-fields">
            <label>Width (mm)<input type="number" min={20} max={100} step={1} value={labelWidth} aria-invalid={!dimensionsValid} onChange={event => setLabelWidth(Number(event.target.value))} /></label>
            <label>Height (mm)<input type="number" min={15} max={70} step={1} value={labelHeight} aria-invalid={!dimensionsValid} onChange={event => setLabelHeight(Number(event.target.value))} /></label>
          </div>
          {!dimensionsValid && <p className="barcode-validation" role="alert">Choose whole-number dimensions from 20–100 mm wide and 15–70 mm high.</p>}
          <p className="barcode-muted">Use a wider label for long SKUs. Browser print preview lets you select the printer and paper size.</p>
          {invalidQuantityProducts.length > 0 && <p className="barcode-validation" role="alert">Enter a whole number from 1 to {MAX_LABELS_PER_SKU} for each selected product.</p>}
          {totalLabels > MAX_LABELS_PER_BATCH && <p className="barcode-validation" role="alert">Print up to {MAX_LABELS_PER_BATCH} labels per batch for a responsive preview.</p>}
          {invalidSkuProducts.length > 0 && <p className="barcode-validation" role="alert">These SKUs contain characters the Code 128 renderer cannot encode: {invalidSkuProducts.map(product => product.sku).join(', ')}</p>}
        </section>
      </div>

      <section className="barcode-preview" aria-labelledby="barcode-preview-title" style={labelStyle}>
        <div className="barcode-preview-heading barcode-screen-only"><div><h3 id="barcode-preview-title">Print preview</h3><p className="barcode-muted">{labels.length ? `${labels.length} labels · ${labelWidth} × ${labelHeight} mm each` : 'Select at least one stock item to preview labels.'}</p></div></div>
        {labels.length > 0 && invalidSkuProducts.length === 0 ? (
          <div className="barcode-label-grid">
            {labels.map(({ product, copy }) => <article className="barcode-label" key={`${product.id}-${copy}`} aria-label={`Label ${copy} for ${product.sku}`}>
              <span className="barcode-product-name">{product.product_name}</span>
              <Code128 sku={product.sku} />
              <strong className="barcode-sku">{product.sku}</strong>
            </article>)}
          </div>
        ) : <p className="barcode-empty barcode-screen-only">Your labels will appear here.</p>}
      </section>
    </section>
  )
}
