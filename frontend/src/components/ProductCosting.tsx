import { useEffect, useState, type FormEvent } from 'react'
import { Calculator, CheckCircle2, Plus, Save, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { BusinessContext } from './AuthGate'
import './ProductCosting.css'

type Product = { id: string; sku: string; product_name: string }
type ProductsResponse = { products: Product[] }
type RateKey = 'material.pla' | 'material.petg' | 'material.tpu' | 'material.abs'
type MaterialLine = { rate_key: RateKey; grams_per_batch: string }
type OtherCostLine = { description: string; amount: string; basis: 'per_batch' | 'per_unit' }
type TaxClass = 'taxable' | 'gst_free' | 'input_taxed' | 'out_of_scope'
type PriceMethod = 'target_margin' | 'markup' | 'manual'
type Estimate = {
  estimate_date: string
  product: Product
  units_per_batch: number
  material_cost_batch: string
  electricity_cost_batch: string
  labour_cost_batch: string
  other_cost_batch: string
  batch_cost: string
  unit_cost: string
  pricing_method: PriceMethod
  pricing_percentage: string | null
  tax_class: TaxClass
  gst_registered: boolean
  gst_rate: string
  price_ex_gst: string
  gst_amount: string
  price_inclusive: string
  rate_snapshot: Record<string, { id: string; rate_value: string; rate_unit: string; effective_on: string }>
}
type SavedPrice = {
  id: string
  product_id: string
  effective_on: string
  price_inclusive: string
  tax_class: TaxClass
  gst_registered: boolean
  gst_rate: string
  pricing_method: PriceMethod
  pricing_percentage: string | null
  unit_cost_estimate: string | null
  reason: string
  supersedes_price_id: string | null
  created_at?: string
}
type FormState = {
  estimate_date: string
  product_id: string
  units_per_batch: string
  material_lines: MaterialLine[]
  print_minutes_per_batch: string
  setup_labour_minutes_per_batch: string
  labour_minutes_per_unit: string
  other_cost_lines: OtherCostLine[]
  tax_class: TaxClass
  pricing_method: PriceMethod
  pricing_percentage: string
  manual_price_inclusive: string
}

const API_BASE = 'http://127.0.0.1:8000'
const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true'
const DEMO_PRODUCT_ID = '30000000-0000-0000-0000-000000000001'
const DEMO_PRODUCTS: Product[] = [
  { id: DEMO_PRODUCT_ID, sku: 'DRAGON-RED', product_name: 'Dragon figurine · red' },
  { id: '30000000-0000-0000-0000-000000000002', sku: 'DRAGON-BLUE', product_name: 'Dragon figurine · blue' },
  { id: '30000000-0000-0000-0000-000000000003', sku: 'PLANTER-MINI', product_name: 'Mini succulent planter' },
]
let demoSavedPrice: SavedPrice | null = {
  id: '40000000-0000-0000-0000-000000000001', product_id: DEMO_PRODUCT_ID,
  effective_on: localToday(), price_inclusive: '6.60', tax_class: 'taxable',
  gst_registered: true, gst_rate: '0.100000', pricing_method: 'target_margin',
  pricing_percentage: '50.0000', unit_cost_estimate: '2.600000',
  reason: 'Synthetic example price', supersedes_price_id: null,
}
const MATERIALS: { key: RateKey; label: string }[] = [
  { key: 'material.pla', label: 'PLA' },
  { key: 'material.petg', label: 'PETG' },
  { key: 'material.tpu', label: 'TPU' },
  { key: 'material.abs', label: 'ABS' },
]

function localToday() {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

function initialForm(): FormState {
  return {
    estimate_date: localToday(), product_id: DEMO_MODE ? DEMO_PRODUCT_ID : '', units_per_batch: DEMO_MODE ? '10' : '1',
    material_lines: DEMO_MODE ? [{ rate_key: 'material.pla', grams_per_batch: '250' }] : [],
    print_minutes_per_batch: DEMO_MODE ? '180' : '0', setup_labour_minutes_per_batch: DEMO_MODE ? '10' : '0',
    labour_minutes_per_unit: DEMO_MODE ? '2' : '0',
    other_cost_lines: DEMO_MODE ? [{ description: 'Packaging', amount: '0.55', basis: 'per_unit' }] : [],
    tax_class: 'taxable', pricing_method: 'target_margin',
    pricing_percentage: DEMO_MODE ? '50' : '', manual_price_inclusive: '',
  }
}

async function request<T>(path: string, body?: unknown): Promise<T> {
  if (DEMO_MODE) return demoRequest<T>(path, body)
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session?.access_token) throw new Error('Your session has expired. Please sign in again.')
  const response = await fetch(API_BASE + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: `Bearer ${data.session.access_token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  const result = await response.json().catch(() => ({})) as { detail?: string } & T
  if (!response.ok) throw new Error(result.detail || `Request failed (HTTP ${response.status}).`)
  return result
}

function demoRequest<T>(path: string, body?: unknown): T {
  if (path.includes('/products?')) {
    const query = new URLSearchParams(path.split('?')[1] ?? '')
    const term = (query.get('q') ?? '').toLocaleLowerCase()
    return { products: DEMO_PRODUCTS.filter(product => `${product.sku} ${product.product_name}`.toLocaleLowerCase().includes(term)) } as T
  }
  if (path.includes('/pricing/history?')) {
    const productId = path.split('/products/')[1]?.split('/')[0]
    return { prices: demoSavedPrice?.product_id === productId ? [demoSavedPrice] : [] } as T
  }
  if (path.includes('/pricing/current?')) {
    const productId = path.split('/products/')[1]?.split('/')[0]
    const asOf = new URLSearchParams(path.split('?')[1] ?? '').get('as_of') ?? localToday()
    const price = demoSavedPrice?.product_id === productId && demoSavedPrice.effective_on <= asOf ? demoSavedPrice : null
    return { price } as T
  }
  if (path.endsWith('/pricing/preview') && body && typeof body === 'object') {
    const payload = body as Record<string, unknown>
    const productId = path.split('/products/')[1]?.split('/')[0]
    const product = DEMO_PRODUCTS.find(item => item.id === productId) ?? DEMO_PRODUCTS[0]
    const method = payload.pricing_method as PriceMethod
    const taxClass = payload.tax_class as TaxClass
    const units = Math.max(1, Number(payload.units_per_batch) || 1)
    const unitCost = 2.6
    const percentage = Number(payload.pricing_percentage) || 0
    const priceExGst = method === 'manual'
      ? Number(payload.manual_price_inclusive) / (taxClass === 'taxable' ? 1.1 : 1)
      : method === 'target_margin'
        ? unitCost / Math.max(0.000001, 1 - percentage / 100)
        : unitCost * (1 + percentage / 100)
    const roundedEx = (Math.round(priceExGst * 100) / 100).toFixed(2)
    const gstRate = taxClass === 'taxable' ? 0.1 : 0
    const gstAmount = (Math.round(Number(roundedEx) * gstRate * 100) / 100).toFixed(2)
    const inclusive = method === 'manual'
      ? String(payload.manual_price_inclusive)
      : (Number(roundedEx) + Number(gstAmount)).toFixed(2)
    return { estimate: {
      estimate_date: String(payload.estimate_date ?? localToday()), product, units_per_batch: units,
      material_cost_batch: (units * 0.8).toFixed(6), electricity_cost_batch: (units * 0.05).toFixed(6),
      labour_cost_batch: (units * 1.2).toFixed(6), other_cost_batch: (units * 0.55).toFixed(6),
      batch_cost: (units * unitCost).toFixed(6), unit_cost: unitCost.toFixed(6),
      pricing_method: method, pricing_percentage: method === 'manual' ? null : String(payload.pricing_percentage),
      tax_class: taxClass, gst_registered: true, gst_rate: gstRate.toFixed(6),
      price_ex_gst: roundedEx, gst_amount: gstAmount, price_inclusive: inclusive,
      rate_snapshot: {
        'material.pla': { id: 'demo-pla', rate_value: '35.000000', rate_unit: 'AUD/kg', effective_on: localToday() },
        'electricity.tariff': { id: 'demo-power', rate_value: '0.190000', rate_unit: 'AUD/kWh', effective_on: localToday() },
        'labour.hourly': { id: 'demo-labour', rate_value: '30.000000', rate_unit: 'AUD/hour', effective_on: localToday() },
        ...(taxClass === 'taxable' ? { 'gst.taxable': { id: 'demo-gst', rate_value: '0.100000', rate_unit: 'fraction', effective_on: localToday() } } : {}),
      },
    } } as T
  }
  if (path.endsWith('/pricing/save') && body && typeof body === 'object') {
    const payload = body as Record<string, unknown>
    const productId = path.split('/products/')[1]?.split('/')[0]
    const taxClass = payload.tax_class as TaxClass
    const method = payload.pricing_method as PriceMethod
    demoSavedPrice = {
      id: crypto.randomUUID(), product_id: productId, effective_on: String(payload.effective_on),
      price_inclusive: String(payload.price_inclusive), tax_class: taxClass, gst_registered: true,
      gst_rate: taxClass === 'taxable' ? '0.100000' : '0.000000', pricing_method: method,
      pricing_percentage: method === 'manual' ? null : String(payload.pricing_percentage),
      unit_cost_estimate: String(payload.unit_cost_estimate), reason: String(payload.reason),
      supersedes_price_id: null,
    }
    return { price: demoSavedPrice, replayed: false } as T
  }
  throw new Error('This page needs the local API and is not part of the synthetic preview yet.')
}

function amount(value: string) {
  return `$${value}`
}

export default function ProductCosting({ business }: { business: BusinessContext }) {
  const [form, setForm] = useState<FormState>(initialForm)
  const [products, setProducts] = useState<Product[]>(DEMO_MODE ? DEMO_PRODUCTS : [])
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(DEMO_MODE ? DEMO_PRODUCTS[0] : null)
  const [productQuery, setProductQuery] = useState('')
  const [loadingProducts, setLoadingProducts] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [estimate, setEstimate] = useState<Estimate | null>(null)
  const [priceInput, setPriceInput] = useState('')
  const [priceReason, setPriceReason] = useState('')
  const [currentPrice, setCurrentPrice] = useState<SavedPrice | null>(null)
  const [priceHistory, setPriceHistory] = useState<SavedPrice[]>([])
  const [savingPrice, setSavingPrice] = useState(false)
  const [priceMessage, setPriceMessage] = useState('')
  const [priceError, setPriceError] = useState('')
  const [priceIdempotencyKey, setPriceIdempotencyKey] = useState<string | null>(null)
  const root = `/api/business/${encodeURIComponent(business.id)}`

  useEffect(() => {
    let current = true
    const timer = window.setTimeout(() => {
      setLoadingProducts(true)
      const query = new URLSearchParams({ limit: '100' })
      if (productQuery.trim()) query.set('q', productQuery.trim())
      void request<ProductsResponse>(`${root}/products?${query.toString()}`)
        .then(result => {
          if (!current) return
          setProducts(result.products)
          setError('')
        })
        .catch(caught => {
          if (!current) return
          setProducts([])
          setError(caught instanceof Error ? caught.message : 'Unable to load products.')
        })
        .finally(() => { if (current) setLoadingProducts(false) })
    }, 180)
    return () => { current = false; window.clearTimeout(timer) }
  }, [productQuery, root])

  useEffect(() => {
    let current = true
    if (!form.product_id) {
      return () => { current = false }
    }
    const query = new URLSearchParams({ as_of: form.estimate_date })
    const productPath = `${root}/products/${encodeURIComponent(form.product_id)}/pricing`
    void Promise.all([
      request<{ price: SavedPrice | null }>(`${productPath}/current?${query}`),
      request<{ prices: SavedPrice[] }>(`${productPath}/history?limit=20`),
    ])
      .then(([currentResult, historyResult]) => {
        if (!current) return
        setCurrentPrice(currentResult.price)
        setPriceHistory(historyResult.prices)
      })
      .catch(() => { if (current) { setCurrentPrice(null); setPriceHistory([]) } })
    return () => { current = false }
  }, [form.product_id, form.estimate_date, root])

  function updateMaterial(index: number, changes: Partial<MaterialLine>) {
    setForm(current => ({ ...current, material_lines: current.material_lines.map((line, lineIndex) => lineIndex === index ? { ...line, ...changes } : line) }))
    setEstimate(null)
  }

  function updateOther(index: number, changes: Partial<OtherCostLine>) {
    setForm(current => ({ ...current, other_cost_lines: current.other_cost_lines.map((line, lineIndex) => lineIndex === index ? { ...line, ...changes } : line) }))
    setEstimate(null)
  }

  async function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setEstimate(null)
    try {
      if (!form.product_id) throw new Error('Select a product before calculating its estimate.')
      const materials = form.material_lines.filter(line => line.grams_per_batch.trim() !== '')
      const other = form.other_cost_lines.filter(line => line.amount.trim() !== '' && line.description.trim() !== '')
      const payload = {
        estimate_date: form.estimate_date,
        units_per_batch: Number(form.units_per_batch),
        material_lines: materials,
        print_minutes_per_batch: form.print_minutes_per_batch || '0',
        setup_labour_minutes_per_batch: form.setup_labour_minutes_per_batch || '0',
        labour_minutes_per_unit: form.labour_minutes_per_unit || '0',
        other_cost_lines: other,
        tax_class: form.tax_class,
        pricing_method: form.pricing_method,
        pricing_percentage: form.pricing_method === 'manual' ? null : form.pricing_percentage,
        manual_price_inclusive: form.pricing_method === 'manual' ? form.manual_price_inclusive : null,
      }
      const result = await request<{ estimate: Estimate }>(`${root}/products/${encodeURIComponent(form.product_id)}/pricing/preview`, payload)
      setEstimate(result.estimate)
      setPriceInput(result.estimate.price_inclusive)
      setPriceReason('')
      setPriceMessage('')
      setPriceError('')
      setPriceIdempotencyKey(null)
      setSelectedProduct(result.estimate.product)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to calculate product estimate.')
    } finally {
      setBusy(false)
    }
  }

  async function savePrice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!estimate || !form.product_id) return
    setSavingPrice(true)
    setPriceMessage('')
    setPriceError('')
    try {
      const isSuggested = priceInput.trim() === estimate.price_inclusive
      const idempotencyKey = priceIdempotencyKey ?? crypto.randomUUID()
      setPriceIdempotencyKey(idempotencyKey)
      const result = await request<{ price: SavedPrice; replayed: boolean }>(
        `${root}/products/${encodeURIComponent(form.product_id)}/pricing/save`,
        {
          effective_on: form.estimate_date,
          price_inclusive: priceInput.trim(),
          tax_class: estimate.tax_class,
          pricing_method: isSuggested ? estimate.pricing_method : 'manual',
          pricing_percentage: isSuggested ? estimate.pricing_percentage : null,
          unit_cost_estimate: estimate.unit_cost,
          rate_snapshot: estimate.rate_snapshot,
          reason: priceReason.trim(),
          idempotency_key: idempotencyKey,
        },
      )
      setCurrentPrice(result.price)
      setPriceHistory(current => [result.price, ...current.filter(price => price.id !== result.price.id)])
      setPriceMessage(result.replayed ? 'This price was already saved.' : 'Selling price saved. Earlier price versions are retained in history.')
      setPriceIdempotencyKey(null)
    } catch (caught) {
      setPriceError(caught instanceof Error ? caught.message : 'Unable to save the selling price.')
    } finally {
      setSavingPrice(false)
    }
  }

  const usedMaterials = form.material_lines.map(line => line.rate_key)

  return (
    <div className="costing-page">
      <section className="costing-heading">
        <div>
          <p className="costing-eyebrow">MOD 1 · PRODUCTION &amp; INVENTORY</p>
          <h2>Batch product cost and price estimate</h2>
          <p>Estimate the cost of a production batch from editable business rates, then compare a target margin, markup or price you enter.</p>
        </div>
        <span className="costing-chip"><Calculator size={17} /> Estimate only</span>
      </section>

      <div className="costing-notice" role="note">
        {DEMO_MODE
          ? 'Synthetic preview only. Sample products, rates and prices are held in this browser session; nothing is connected to or saved in your business.'
          : 'This calculator applies to the selected current SKU row. It does not assume parent/variant inheritance or change stock, create a sale or post accounting. You can save the chosen GST-inclusive price for this SKU; later corrections retain the previous version. It uses the cost and GST rates effective on the estimate date. Create the product first in Products & SKUs.'}
      </div>
      {error && <p className="costing-message costing-error" role="alert">{error}</p>}

      <form className="costing-form" onSubmit={calculate}>
        <section className="costing-panel">
          <h3>Product and batch</h3>
          <div className="costing-fields">
            <label>Find product<input value={productQuery} maxLength={80} onChange={event => setProductQuery(event.target.value)} placeholder="Search SKU or product name" /></label>
            <label>Product<select required value={form.product_id} onChange={event => { const selected = products.find(product => product.id === event.target.value) ?? null; setSelectedProduct(selected); setCurrentPrice(null); setPriceHistory([]); setForm(current => ({ ...current, product_id: event.target.value })); setEstimate(null); setPriceIdempotencyKey(null) }}>
              <option value="">{loadingProducts ? 'Loading products…' : 'Select a product'}</option>
              {selectedProduct && !products.some(product => product.id === selectedProduct.id) && <option value={selectedProduct.id}>{selectedProduct.sku} · {selectedProduct.product_name}</option>}
              {products.map(product => <option key={product.id} value={product.id}>{product.sku} · {product.product_name}</option>)}
            </select></label>
            <label>Estimate date<input type="date" required value={form.estimate_date} onChange={event => { setForm(current => ({ ...current, estimate_date: event.target.value })); setEstimate(null); setCurrentPrice(null); setPriceIdempotencyKey(null) }} /></label>
            <label>Finished units in this batch<input type="number" min="1" max="1000000" step="1" required value={form.units_per_batch} onChange={event => { setForm(current => ({ ...current, units_per_batch: event.target.value })); setEstimate(null) }} /><small>Batch costs are divided by this number to estimate unit cost.</small></label>
          </div>
          {selectedProduct && <p className="costing-muted">Selected: <strong>{selectedProduct.sku}</strong> · {selectedProduct.product_name}
            {currentPrice && <> · Current saved price from {currentPrice.effective_on}: <strong>{amount(currentPrice.price_inclusive)}</strong> ({currentPrice.tax_class.replaceAll('_', ' ')})</>}
          </p>}
          {priceHistory.length > 0 && <div className="costing-price-history">
            <h3>Saved price history</h3>
            {priceHistory.map(price => <div className="costing-price-history-row" key={price.id}>
              <strong>{amount(price.price_inclusive)}</strong>
              <span>{price.effective_on} · {price.tax_class.replaceAll('_', ' ')} · GST {price.gst_rate}</span>
              <small>{price.reason}{price.supersedes_price_id ? ' · correction' : ''}</small>
            </div>)}
          </div>}
        </section>

        <section className="costing-panel">
          <div className="costing-section-heading"><div><h3>Batch inputs</h3><p>Enter amounts for the whole print batch unless a line says per finished unit.</p></div>
            <button className="costing-button costing-secondary" type="button" disabled={form.material_lines.length >= MATERIALS.length} onClick={() => {
              const next = MATERIALS.find(material => !usedMaterials.includes(material.key))
              if (next) setForm(current => ({ ...current, material_lines: [...current.material_lines, { rate_key: next.key, grams_per_batch: '' }] }))
            }}><Plus size={15} /> Add filament</button>
          </div>
          {form.material_lines.length > 0 && <div className="costing-lines">
            {form.material_lines.map((line, index) => <div className="costing-line" key={`${line.rate_key}-${index}`}>
              <label>Filament<select value={line.rate_key} onChange={event => updateMaterial(index, { rate_key: event.target.value as RateKey })}>
                {MATERIALS.map(material => <option key={material.key} value={material.key} disabled={usedMaterials.includes(material.key) && material.key !== line.rate_key}>{material.label}</option>)}
              </select></label>
              <label>Filament used in batch (grams)<input type="number" min="0.000001" step="0.000001" required value={line.grams_per_batch} onChange={event => updateMaterial(index, { grams_per_batch: event.target.value })} /></label>
              <button className="costing-icon-button" type="button" aria-label="Remove filament line" onClick={() => { setForm(current => ({ ...current, material_lines: current.material_lines.filter((_, lineIndex) => lineIndex !== index) })); setEstimate(null) }}><Trash2 size={16} /></button>
            </div>)}
          </div>}
          <div className="costing-fields">
            <label>Printer time for this batch (minutes)<input type="number" min="0" step="0.000001" required value={form.print_minutes_per_batch} onChange={event => { setForm(current => ({ ...current, print_minutes_per_batch: event.target.value })); setEstimate(null) }} /></label>
            <label>Setup labour for this batch (minutes)<input type="number" min="0" step="0.000001" required value={form.setup_labour_minutes_per_batch} onChange={event => { setForm(current => ({ ...current, setup_labour_minutes_per_batch: event.target.value })); setEstimate(null) }} /></label>
            <label>Labour per finished unit (minutes)<input type="number" min="0" step="0.000001" required value={form.labour_minutes_per_unit} onChange={event => { setForm(current => ({ ...current, labour_minutes_per_unit: event.target.value })); setEstimate(null) }} /><small>Leave at zero when labour is not part of the estimate.</small></label>
          </div>
          <div className="costing-section-heading costing-other-heading"><div><h3>Packaging, hardware or other costs</h3><p>These are entered directly for this estimate; they do not change business rates.</p></div>
            <button className="costing-button costing-secondary" type="button" disabled={form.other_cost_lines.length >= 25} onClick={() => setForm(current => ({ ...current, other_cost_lines: [...current.other_cost_lines, { description: '', amount: '', basis: 'per_batch' }] }))}><Plus size={15} /> Add cost</button>
          </div>
          {form.other_cost_lines.length > 0 && <div className="costing-lines">
            {form.other_cost_lines.map((line, index) => <div className="costing-line costing-other-line" key={index}>
              <label>Description<input maxLength={100} required value={line.description} onChange={event => updateOther(index, { description: event.target.value })} placeholder="e.g. packaging" /></label>
              <label>Cost in AUD<input type="number" min="0.01" step="0.01" required value={line.amount} onChange={event => updateOther(index, { amount: event.target.value })} /></label>
              <label>Cost basis<select value={line.basis} onChange={event => updateOther(index, { basis: event.target.value as OtherCostLine['basis'] })}><option value="per_batch">Whole batch</option><option value="per_unit">Each finished unit</option></select></label>
              <button className="costing-icon-button" type="button" aria-label="Remove other cost line" onClick={() => { setForm(current => ({ ...current, other_cost_lines: current.other_cost_lines.filter((_, lineIndex) => lineIndex !== index) })); setEstimate(null) }}><Trash2 size={16} /></button>
            </div>)}
          </div>}
        </section>

        <section className="costing-panel">
          <h3>Tax and selling price</h3>
          <div className="costing-fields">
            <label>Tax classification<select value={form.tax_class} onChange={event => { setForm(current => ({ ...current, tax_class: event.target.value as TaxClass })); setEstimate(null) }}>
              <option value="taxable">Taxable</option><option value="gst_free">GST-free</option><option value="input_taxed">Input-taxed</option><option value="out_of_scope">Out of scope</option>
            </select></label>
            <label>Price method<select value={form.pricing_method} onChange={event => { setForm(current => ({ ...current, pricing_method: event.target.value as PriceMethod })); setEstimate(null) }}>
              <option value="target_margin">Suggest from target gross margin</option><option value="markup">Suggest from markup</option><option value="manual">I will enter the price</option>
            </select></label>
            {form.pricing_method === 'manual' ? (
              <label>Manual selling price (GST-inclusive)<input type="number" min="0.01" step="0.01" required value={form.manual_price_inclusive} onChange={event => { setForm(current => ({ ...current, manual_price_inclusive: event.target.value })); setEstimate(null) }} /></label>
            ) : (
              <label>{form.pricing_method === 'target_margin' ? 'Target gross margin (%)' : 'Markup (%)'}<input type="number" min="0" max={form.pricing_method === 'target_margin' ? '99.999999' : '100000'} step="0.000001" required value={form.pricing_percentage} onChange={event => { setForm(current => ({ ...current, pricing_percentage: event.target.value })); setEstimate(null) }} placeholder="Enter your percentage" /></label>
            )}
          </div>
          <p className="costing-muted">No default margin or markup is applied. GST is calculated only for a GST-registered business and a taxable classification.</p>
          <button className="costing-button costing-primary" type="submit" disabled={busy || loadingProducts || !form.product_id}>{busy ? 'Calculating…' : 'Calculate estimate'}</button>
        </section>
      </form>

      {estimate && <section className="costing-panel costing-results" aria-live="polite">
        <div className="costing-section-heading"><div><p className="costing-eyebrow">NON-POSTING ESTIMATE</p><h3>{estimate.product.sku} · {estimate.product.product_name}</h3></div><span className="costing-chip">{estimate.units_per_batch} finished units</span></div>
        <div className="costing-result-grid">
          <div><span>Filament · batch</span><strong>{amount(estimate.material_cost_batch)}</strong></div>
          <div><span>Printer electricity · batch</span><strong>{amount(estimate.electricity_cost_batch)}</strong></div>
          <div><span>Labour · batch</span><strong>{amount(estimate.labour_cost_batch)}</strong></div>
          <div><span>Other costs · batch</span><strong>{amount(estimate.other_cost_batch)}</strong></div>
          <div><span>Total estimated batch cost</span><strong>{amount(estimate.batch_cost)}</strong></div>
          <div><span>Estimated cost per unit</span><strong>{amount(estimate.unit_cost)}</strong></div>
        </div>
        <div className="costing-price-result">
          <div><span>Estimated selling price before GST</span><strong>{amount(estimate.price_ex_gst)}</strong></div>
          <div><span>GST ({estimate.tax_class.replaceAll('_', ' ')})</span><strong>{amount(estimate.gst_amount)}</strong></div>
          <div className="costing-inclusive"><span>{estimate.pricing_method === 'manual' ? 'Your entered GST-inclusive price' : 'Suggested GST-inclusive selling price'}</span><strong>{amount(estimate.price_inclusive)}</strong></div>
        </div>
        <p className="costing-muted">Rates used: {Object.entries(estimate.rate_snapshot).map(([key, rate]) => `${key} ${rate.rate_value} ${rate.rate_unit} (from ${rate.effective_on})`).join(' · ') || 'No configured rates were required for these inputs'}.</p>
        <form className="costing-save-price" onSubmit={savePrice}>
          <h3>Save this product price</h3>
          <div className="costing-fields">
            <label>GST-inclusive selling price<input aria-label="GST-inclusive selling price" required type="number" min="0.01" step="0.01" value={priceInput} onChange={event => { setPriceInput(event.target.value); setPriceMessage(''); setPriceError(''); setPriceIdempotencyKey(null) }} /></label>
            <label>Effective from<input aria-label="Price effective date" type="date" value={estimate.estimate_date} readOnly /></label>
            <label className="costing-reason">Reason for this price<input required minLength={3} maxLength={500} value={priceReason} onChange={event => { setPriceReason(event.target.value); setPriceMessage(''); setPriceError(''); setPriceIdempotencyKey(null) }} placeholder="For example: new material cost" /></label>
          </div>
          <p className="costing-muted">Saving a revised price keeps the earlier value in history. Tax class and effective GST rate are snapshotted. This does not create an invoice or accounting entry.</p>
          {priceError && <p className="costing-message costing-error" role="alert">{priceError}</p>}
          {priceMessage && <p className="costing-message costing-success" role="status"><CheckCircle2 size={16} />{priceMessage}</p>}
          <button className="costing-button costing-primary" type="submit" disabled={savingPrice || !priceInput || priceReason.trim().length < 3}>
            <Save size={16} />{savingPrice ? 'Saving price…' : 'Save selling price'}
          </button>
        </form>
      </section>}
    </div>
  )
}
