import { useEffect, useState } from 'react'
import type { BusinessContext } from './AuthGate'
import { supabase } from '../lib/supabase'
import './StockControl.css'
import Stocktakes from './Stocktakes'

type StockRow = {
  product_id: string
  inventory_item_id: string
  quantity_on_hand: string
  stock_unit: string | null
  updated_at: string
  stock_revision: number
  product: InventoryProduct | null
  products: InventoryProduct[]
}

type InventoryProduct = { id: string; sku: string; product_name: string; base_unit: string | null; track_stock: boolean; inventory_item_id?: string | null; is_active: boolean }
type PhysicalItem = {
  id: string; item_class: string; base_unit: string; is_active: boolean
  products: InventoryProduct[]
}

type Movement = {
  id: string
  product_id: string
  inventory_item_id: string
  movement_type: string
  quantity_delta: string
  quantity_before: string
  quantity_after: string
  stock_unit: string | null
  reason: string
  reverses_movement_id: string | null
  actor_user_id: string | null
  created_at: string
}

type InventoryStatus = { business_id: string; posting_enabled: boolean }
type StockResponse = { stock: StockRow[]; limit: number }
type MovementResponse = { movements: Movement[]; limit: number }
type ItemResponse = { items: PhysicalItem[]; limit: number }

const BASE = 'http://127.0.0.1:8000'

async function api<T>(path: string): Promise<T> {
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session) throw new Error('Your session has expired. Please sign in again.')
  const response = await fetch(BASE + path, {
    headers: { Authorization: 'Bearer ' + data.session.access_token },
  })
  const result = await response.json().catch(() => ({})) as { detail?: string }
  if (!response.ok) throw new Error(result.detail ?? 'Request failed (' + response.status + ')')
  return result as T
}

async function postApi<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session) throw new Error('Your session has expired. Please sign in again.')
  const response = await fetch(BASE + path, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + data.session.access_token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const result = await response.json().catch(() => ({})) as { detail?: string }
  if (!response.ok) throw new Error(result.detail ?? 'Request failed (' + response.status + ')')
  return result as T
}

export default function StockControl({ business }: { business: BusinessContext }) {
  const [status, setStatus] = useState<InventoryStatus | null>(null)
  const [stock, setStock] = useState<StockRow[]>([])
  const [movements, setMovements] = useState<Movement[]>([])
  const [items, setItems] = useState<PhysicalItem[]>([])
  const [linkProductId, setLinkProductId] = useState('')
  const [targetItemId, setTargetItemId] = useState('')
  const [linkReason, setLinkReason] = useState('')
  const [linking, setLinking] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let current = true
    const root = '/api/business/' + business.id + '/inventory'
    void Promise.all([
      api<InventoryStatus>(root + '/status'),
      api<StockResponse>(root + '/stock'),
      api<MovementResponse>(root + '/movements'),
      api<ItemResponse>(root + '/items'),
    ]).then(([nextStatus, stockResult, movementResult, itemResult]) => {
      if (!current) return
      setStatus(nextStatus)
      setStock(stockResult.stock)
      setMovements(movementResult.movements)
      setItems(itemResult.items)
      setError('')
    }).catch(caught => {
      if (current) setError(caught instanceof Error ? caught.message : 'Unable to load stock control')
    }).finally(() => {
      if (current) setLoading(false)
    })
    return () => { current = false }
  }, [business.id])

  const products = items.flatMap(item => item.products)
  const selectedProduct = products.find(product => product.id === linkProductId)
  const linkTargets = items.filter(item => item.id !== selectedProduct?.inventory_item_id
    && item.base_unit === selectedProduct?.base_unit)

  async function linkProduct(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!linkProductId || !targetItemId || linkReason.trim().length < 3) return
    setLinking(true)
    setError('')
    try {
      await postApi('/api/business/' + business.id + '/inventory/products/' + linkProductId + '/physical-item', {
        inventory_item_id: targetItemId,
        reason: linkReason.trim(),
        idempotency_key: crypto.randomUUID(),
      })
      const root = '/api/business/' + business.id + '/inventory'
      const [stockResult, movementResult, itemResult] = await Promise.all([
        api<StockResponse>(root + '/stock'), api<MovementResponse>(root + '/movements'), api<ItemResponse>(root + '/items'),
      ])
      setStock(stockResult.stock)
      setMovements(movementResult.movements)
      setItems(itemResult.items)
      setLinkProductId('')
      setTargetItemId('')
      setLinkReason('')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to link this product to physical stock')
    } finally {
      setLinking(false)
    }
  }

  return (
    <section className="stock-control" aria-label="Stock Control">
      <div className="stock-control-summary">
        <div>
          <span className="stock-control-eyebrow">Inventory foundation</span>
          <h2>Stock Control</h2>
          <p>Current on-hand quantities are shown separately from their immutable movement history.</p>
        </div>
        <span className={`stock-posting-status ${status?.posting_enabled ? 'enabled' : 'disabled'}`}>
          Stock posting {status?.posting_enabled ? 'enabled' : 'disabled'}
        </span>
      </div>

      {!status?.posting_enabled && <div className="stock-disabled-note" role="status">
        Manual stock adjustments and stocktake posting are disabled. Count entry and Admin review remain non-posting.
      </div>}
      {error && <div className="stock-error" role="alert">{error}</div>}

      <Stocktakes business={business} />

      {['owner', 'admin'].includes(business.role) && <div className="stock-panel">
        <div className="stock-panel-heading"><div><h3>Physical inventory identity</h3><p>Choose a tracked commercial product and explicitly link it to an existing physical stock item. The database rejects links that would merge stock history.</p></div></div>
        <form className="stock-link-form" onSubmit={event => void linkProduct(event)}>
          <label>Commercial product
            <select value={linkProductId} onChange={event => { setLinkProductId(event.target.value); setTargetItemId('') }}>
              <option value="">Select a product…</option>
              {products.map(product => <option key={product.id} value={product.id}>{product.sku} · {product.product_name}</option>)}
            </select>
          </label>
          <label>Physical stock item
            <select value={targetItemId} onChange={event => setTargetItemId(event.target.value)} disabled={!selectedProduct || linkTargets.length === 0}>
              <option value="">Select an item with unit {selectedProduct?.base_unit ?? '…'}…</option>
              {linkTargets.map(item => <option key={item.id} value={item.id}>{item.item_class} · {item.products.map(product => product.sku).join(', ') || item.id}</option>)}
            </select>
          </label>
          <label>Reason
            <input value={linkReason} onChange={event => setLinkReason(event.target.value)} minLength={3} maxLength={500} placeholder="Why do these SKUs share physical stock?" />
          </label>
          <button type="submit" disabled={linking || !linkProductId || !targetItemId || linkReason.trim().length < 3}>{linking ? 'Linking…' : 'Link product to shared stock'}</button>
        </form>
      </div>}

      <div className="stock-panel">
        <div className="stock-panel-heading"><div><h3>Current stock</h3><p>Authoritative Stock Control balances for {business.name}.</p></div></div>
        <div className="stock-table-wrap">
          <table className="stock-table">
            <thead><tr><th>Physical item</th><th>Linked products</th><th>On hand</th><th>Unit</th><th>Last changed</th></tr></thead>
            <tbody>
              {loading ? <tr><td colSpan={5}>Loading current stock…</td></tr> :
                stock.map(row => <tr key={row.inventory_item_id}>
                  <td><strong>{row.products[0]?.sku ?? row.inventory_item_id}</strong><small>{row.inventory_item_id}</small></td>
                  <td>{row.products.map(product => <span className="stock-product-alias" key={product.id}>{product.sku} · {product.product_name}</span>)}</td>
                  <td className="stock-quantity">{row.quantity_on_hand}</td>
                  <td>{row.stock_unit ?? 'Unit not recorded'}</td>
                  <td>{new Date(row.updated_at).toLocaleString()}</td>
                </tr>)}
              {!loading && stock.length === 0 && <tr><td colSpan={5}>No stock balances have been recorded.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="stock-panel">
        <div className="stock-panel-heading"><div><h3>Stock movement history</h3><p>Most recent 100 movements. Corrections retain their link to the original movement.</p></div></div>
        <div className="stock-table-wrap">
          <table className="stock-table">
            <thead><tr><th>Date</th><th>SKU</th><th>Movement</th><th>Change</th><th>Unit</th><th>Reason</th><th>Recorded by</th></tr></thead>
            <tbody>
              {loading ? <tr><td colSpan={7}>Loading movement history…</td></tr> :
                movements.map(item => {
                  const balance = stock.find(row => row.inventory_item_id === item.inventory_item_id)
                  const product = balance?.products.find(alias => alias.id === item.product_id) ?? balance?.product
                  return <tr key={item.id}>
                    <td>{new Date(item.created_at).toLocaleString()}</td>
                    <td>{product?.sku ?? item.product_id}<small>{item.inventory_item_id}</small></td>
                    <td>{item.reverses_movement_id ? 'Reversal' : item.movement_type.replaceAll('_', ' ')}</td>
                    <td className="stock-quantity">{item.quantity_delta}</td>
                    <td>{item.stock_unit ?? 'Unit not recorded'}</td>
                    <td>{item.reason}</td>
                    <td>{item.actor_user_id ?? 'Unknown'}</td>
                  </tr>
                })}
              {!loading && movements.length === 0 && <tr><td colSpan={7}>No stock movements have been recorded.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
}
