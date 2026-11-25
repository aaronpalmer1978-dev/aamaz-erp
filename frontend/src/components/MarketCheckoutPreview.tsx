import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { BusinessContext } from './AuthGate'
import './MarketCheckoutPreview.css'

type Product = { id: string; sku: string; product_name: string; base_unit: string | null; is_active: boolean }
type CurrentPrice = { price_inclusive: string; effective_on: string } | null
type ProductResponse = { products: Product[] }
type PriceResponse = { price: CurrentPrice; as_of: string }
type BasketLine = { product: Product; quantity: string; price: CurrentPrice }
type PriceState = { productId: string; status: 'loading' | 'ready' | 'error'; price: CurrentPrice; error?: string } | null
type DecimalValue = { units: bigint; scale: number }

const API_BASE = 'http://127.0.0.1:8000'

async function getJson<T>(businessId: string, path: string): Promise<T> {
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session) throw new Error('Your session has expired. Sign in again to view products.')
  const response = await fetch(`${API_BASE}/api/business/${encodeURIComponent(businessId)}${path}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${data.session.access_token}` },
  })
  const result = await response.json().catch(() => ({})) as { detail?: string }
  if (!response.ok) throw new Error(result.detail ?? `Request failed (${response.status}).`)
  return result as T
}

function today() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function parseDecimal(value: string): DecimalValue | null {
  const normalized = value.trim()
  if (normalized.length > 36) return null
  const match = normalized.match(/^(\d+)(?:\.(\d*))?$|^\.(\d+)$/)
  if (!match) return null
  const fraction = match[2] ?? match[3] ?? ''
  const whole = match[1] ?? '0'
  return { units: BigInt(`${whole}${fraction}`), scale: fraction.length }
}

function formatDecimal(value: DecimalValue): string {
  let scale = value.scale
  let units = value.units
  while (scale > 0 && units % 10n === 0n) {
    units /= 10n
    scale -= 1
  }
  const digits = units.toString().padStart(scale + 1, '0')
  if (scale === 0) return digits
  const split = digits.length - scale
  return `${digits.slice(0, split)}.${digits.slice(split)}`
}

function multiplyDecimals(left: DecimalValue, right: DecimalValue): DecimalValue {
  return { units: left.units * right.units, scale: left.scale + right.scale }
}

function incrementDecimal(value: string): string {
  const parsed = parseDecimal(value)
  if (!parsed) return value
  const incremented = addDecimals([parsed, { units: 1n, scale: 0 }])
  return incremented ? formatDecimal(incremented) : value
}

function addDecimals(values: DecimalValue[]): DecimalValue | null {
  if (values.length === 0) return null
  const scale = Math.max(...values.map(value => value.scale))
  const units = values.reduce((sum, value) => sum + value.units * (10n ** BigInt(scale - value.scale)), 0n)
  return { units, scale }
}

function lineSubtotal(line: BasketLine): DecimalValue | null {
  if (!line.price) return null
  const price = parseDecimal(line.price.price_inclusive)
  const quantity = parseDecimal(line.quantity)
  return price && quantity ? multiplyDecimals(price, quantity) : null
}

function isValidQuantity(value: string): boolean {
  const quantity = parseDecimal(value)
  return quantity !== null && quantity.units > 0n
}

export default function MarketCheckoutPreview({ business }: { business: BusinessContext }) {
  return <MarketCheckoutPreviewSession key={business.id} business={business} />
}

function MarketCheckoutPreviewSession({ business }: { business: BusinessContext }) {
  const [products, setProducts] = useState<Product[]>([])
  const [priceState, setPriceState] = useState<PriceState>(null)
  const [basket, setBasket] = useState<BasketLine[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [phase, setPhase] = useState<'edit' | 'review'>('edit')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadProducts, setReloadProducts] = useState(0)
  const [reloadPrice, setReloadPrice] = useState(0)
  const [announcement, setAnnouncement] = useState('')
  const [productSearch, setProductSearch] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const { products: rows } = await getJson<ProductResponse>(business.id, '/products?limit=500')
        const available = rows.filter(product => product.is_active)
        if (!active) return
        setProducts(available)
      } catch (caught) {
        if (!active) return
        setProducts([])
        setError(caught instanceof Error ? caught.message : 'Products are unavailable right now.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [business.id, reloadProducts])

  const selected = products.find(product => product.id === selectedId)
  const selectedPriceState = selected && priceState?.productId === selected.id ? priceState : null
  const selectedPrice = selectedPriceState?.status === 'ready' ? selectedPriceState.price : null
  const priceLoading = Boolean(selected && selectedPriceState?.status !== 'ready' && selectedPriceState?.status !== 'error')
  const priceError = selectedPriceState?.status === 'error' ? selectedPriceState.error : ''

  const invalidQuantities = basket.filter(line => !isValidQuantity(line.quantity))
  const visibleProducts = products.filter(product => `${product.sku} ${product.product_name}`.toLowerCase().includes(productSearch.trim().toLowerCase()))
  const lineSubtotals = basket.map(lineSubtotal)
  const previewTotal = addDecimals(lineSubtotals.filter((value): value is DecimalValue => value !== null))
  const hasUnavailableSubtotal = lineSubtotals.some(value => value === null)

  useEffect(() => {
    if (!selectedId) return
    let active = true
    async function loadPrice() {
      try {
        const result = await getJson<PriceResponse>(business.id,
          `/products/${encodeURIComponent(selectedId)}/pricing/current?as_of=${today()}`)
        if (active) setPriceState({ productId: selectedId, status: 'ready', price: result.price })
      } catch (caught) {
        if (active) setPriceState({
          productId: selectedId,
          status: 'error',
          price: null,
          error: caught instanceof Error ? caught.message : 'Current price is unavailable.',
        })
      }
    }
    void loadPrice()
    return () => { active = false }
  }, [business.id, selectedId, reloadPrice])

  function addProduct() {
    if (!selected || !selectedPrice || invalidQuantities.length > 0) return
    setBasket(current => {
      const existing = current.find(line => line.product.id === selected.id)
      return existing
        ? current.map(line => line.product.id === selected.id ? { ...line, quantity: incrementDecimal(line.quantity) } : line)
        : [...current, { product: selected, quantity: '1', price: selectedPrice }]
    })
  }

  function updateQuantity(productId: string, quantity: string) {
    setBasket(current => current.map(line => line.product.id === productId ? { ...line, quantity } : line))
  }

  function removeProduct(productId: string) {
    setBasket(current => current.filter(line => line.product.id !== productId))
  }

  function cancelPreview() {
    setBasket([])
    setSelectedId('')
    setPriceState(null)
    setProductSearch('')
    setPhase('edit')
    setAnnouncement('Preview cancelled. The basket has been cleared.')
  }

  return <section className="market-checkout" aria-labelledby="market-checkout-title" aria-busy={loading}>
    <div className="market-checkout-heading">
      <div><span className="market-checkout-eyebrow">Product preview</span><h3 id="market-checkout-title">Checkout preview</h3>
        <p>Preview current product prices and quantities. This checkout is not saved.</p></div>
      <span className="market-checkout-unsaved" role="status">Not saved</span>
    </div>
    {error && <div className="market-checkout-error" role="alert">{error}</div>}
    {announcement && <p role="status" aria-live="polite">{announcement}</p>}
    {loading ? <p role="status" aria-live="polite">Loading products and current prices…</p> : error ? <button type="button" onClick={() => {
      setError('')
      setLoading(true)
      setReloadProducts(value => value + 1)
    }}>Retry product loading</button> : products.length === 0 ?
      <p className="market-checkout-empty">No active products are available for preview.</p> : <>
        <div className="market-checkout-controls">
          <div className="market-checkout-field"><label htmlFor="market-checkout-search">Find a product</label>
            <input id="market-checkout-search" type="search" value={productSearch} onChange={event => setProductSearch(event.target.value)} placeholder="Search name or SKU" disabled={phase === 'review'} />
          </div>
          <div className="market-checkout-field"><label htmlFor="market-checkout-product">Product</label>
            <select id="market-checkout-product" value={selectedId} onChange={event => {
            const nextSelectedId = event.target.value
            if (nextSelectedId === selectedId) return
            setPriceState(nextSelectedId ? { productId: nextSelectedId, status: 'loading', price: null } : null)
            setSelectedId(nextSelectedId)
          }} disabled={phase === 'review'}>
              <option value="">Choose a product</option>
              {selected && !visibleProducts.some(product => product.id === selected.id) && <option value={selected.id}>{selected.sku} · {selected.product_name} (selected)</option>}
              {visibleProducts.map(product => <option key={product.id} value={product.id}>{product.sku} · {product.product_name}</option>)}
            </select>
          </div>
          {selected && <span className="market-checkout-price" aria-live="polite" role={priceError ? 'alert' : undefined}>
            {priceError ? priceError : priceLoading ? 'Loading current price…' : selectedPrice ? `Current price: ${selectedPrice.price_inclusive}` : 'No current price is available for this product.'}
          </span>}
          {productSearch && visibleProducts.length === 0 && <span className="market-checkout-empty" role="status">No products match that search.</span>}
          {selected && priceError && <button type="button" onClick={() => {
            setPriceState({ productId: selected.id, status: 'loading', price: null })
            setReloadPrice(value => value + 1)
          }}>Retry current price</button>}
          <button type="button" onClick={addProduct} disabled={!selected || !selectedPrice || invalidQuantities.length > 0 || phase === 'review'}>Add product</button>
        </div>
        {basket.length === 0 ? <p className="market-checkout-empty">Your preview basket is empty.</p> : <div className="market-checkout-basket">
          <h4>{phase === 'review' ? 'Review preview' : 'Preview basket'}</h4>
          <p className="market-checkout-disclaimer">Amounts use the API-returned price values. No currency conversion, tax or rounding is applied.</p>
          <ul>{basket.map((line, index) => <li key={line.product.id}>
            <div className="market-checkout-item"><strong>{line.product.sku} · {line.product.product_name}</strong>
              <span>Current price: {line.price?.price_inclusive ?? 'Unavailable'}</span>
              <span>Line subtotal preview: {lineSubtotals[index] ? formatDecimal(lineSubtotals[index]!) : 'Unavailable for these values'}</span></div>
            {phase === 'edit' ? <>
              <label htmlFor={`quantity-${line.product.id}`}>Quantity</label>
              <input id={`quantity-${line.product.id}`} type="number" min="0" step="any" value={line.quantity}
                aria-invalid={!isValidQuantity(line.quantity)}
                aria-describedby={!isValidQuantity(line.quantity) ? `quantity-help-${line.product.id}` : undefined}
                onChange={event => updateQuantity(line.product.id, event.target.value)} />
              {!isValidQuantity(line.quantity) && <span id={`quantity-help-${line.product.id}`} className="market-checkout-error" role="alert">Enter a valid positive decimal quantity.</span>}
              <button type="button" className="market-checkout-remove" onClick={() => removeProduct(line.product.id)} aria-label={`Remove ${line.product.product_name}`}>Remove</button>
            </> : <span>Quantity: {line.quantity}</span>}
          </li>)}</ul>
          {phase === 'review' && <p className="market-checkout-total" role="status">
            Non-binding preview total: {hasUnavailableSubtotal ? 'Unavailable for these values' : previewTotal ? formatDecimal(previewTotal) : 'Unavailable'}
          </p>}
        </div>}
        <div className="market-checkout-actions">
          {phase === 'edit' ? <button type="button" disabled={basket.length === 0 || invalidQuantities.length > 0} onClick={() => setPhase('review')}>Review preview</button>
            : <button type="button" className="market-checkout-secondary" onClick={() => setPhase('edit')}>Back to editing</button>}
          <button type="button" className="market-checkout-secondary" disabled={basket.length === 0} onClick={cancelPreview}>Cancel preview</button>
        </div>
      </>}
    <p className="market-checkout-footnote">This preview creates no sale, order, reservation, payment, receipt or accounting record.</p>
  </section>
}
