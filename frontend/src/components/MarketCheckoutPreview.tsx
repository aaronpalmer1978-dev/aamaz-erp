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

  const invalidQuantities = basket.filter(line => {
    const quantity = Number(line.quantity)
    return !Number.isFinite(quantity) || quantity <= 0
  })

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
    if (!selected || !selectedPrice) return
    setBasket(current => {
      const existing = current.find(line => line.product.id === selected.id)
      return existing
        ? current.map(line => line.product.id === selected.id ? { ...line, quantity: String(Number(line.quantity) + 1) } : line)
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
          <label htmlFor="market-checkout-product">Product</label>
          <select id="market-checkout-product" value={selectedId} onChange={event => {
            const nextSelectedId = event.target.value
            if (nextSelectedId === selectedId) return
            setPriceState(nextSelectedId ? { productId: nextSelectedId, status: 'loading', price: null } : null)
            setSelectedId(nextSelectedId)
          }} disabled={phase === 'review'}>
            <option value="">Choose a product</option>{products.map(product => <option key={product.id} value={product.id}>{product.sku} · {product.product_name}</option>)}
          </select>
          {selected && <span className="market-checkout-price" aria-live="polite" role={priceError ? 'alert' : undefined}>
            {priceError ? priceError : priceLoading ? 'Loading current price…' : selectedPrice ? `Current price: ${selectedPrice.price_inclusive}` : 'No current price is available for this product.'}
          </span>}
          {selected && priceError && <button type="button" onClick={() => {
            setPriceState({ productId: selected.id, status: 'loading', price: null })
            setReloadPrice(value => value + 1)
          }}>Retry current price</button>}
          <button type="button" onClick={addProduct} disabled={!selected || !selectedPrice || phase === 'review'}>Add product</button>
        </div>
        {basket.length === 0 ? <p className="market-checkout-empty">Your preview basket is empty.</p> : <div className="market-checkout-basket">
          <h4>{phase === 'review' ? 'Review preview' : 'Preview basket'}</h4>
          <p className="market-checkout-disclaimer">Prices are displayed as returned by the current-price API. No tax or total is calculated.</p>
          <ul>{basket.map(line => <li key={line.product.id}>
            <div className="market-checkout-item"><strong>{line.product.sku} · {line.product.product_name}</strong>
              <span>Current price: {line.price?.price_inclusive ?? 'Unavailable'}</span></div>
            {phase === 'edit' ? <>
              <label htmlFor={`quantity-${line.product.id}`}>Quantity</label>
              <input id={`quantity-${line.product.id}`} type="number" min="0" step="any" value={line.quantity}
                aria-invalid={!Number.isFinite(Number(line.quantity)) || Number(line.quantity) <= 0}
                aria-describedby={!Number.isFinite(Number(line.quantity)) || Number(line.quantity) <= 0 ? `quantity-help-${line.product.id}` : undefined}
                onChange={event => updateQuantity(line.product.id, event.target.value)} />
              {(!Number.isFinite(Number(line.quantity)) || Number(line.quantity) <= 0) && <span id={`quantity-help-${line.product.id}`} className="market-checkout-error" role="alert">Enter a quantity greater than zero.</span>}
              <button type="button" className="market-checkout-remove" onClick={() => removeProduct(line.product.id)} aria-label={`Remove ${line.product.product_name}`}>Remove</button>
            </> : <span>Quantity: {line.quantity}</span>}
          </li>)}</ul>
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
