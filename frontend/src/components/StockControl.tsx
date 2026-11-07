import { useEffect, useState } from 'react'
import type { BusinessContext } from './AuthGate'
import { supabase } from '../lib/supabase'
import './StockControl.css'
import Stocktakes from './Stocktakes'

type StockRow = {
  product_id: string
  quantity_on_hand: string
  stock_unit: string | null
  updated_at: string
  product: { id: string; sku: string; product_name: string; base_unit: string | null; track_stock: boolean; is_active: boolean } | null
}

type Movement = {
  id: string
  product_id: string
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

export default function StockControl({ business }: { business: BusinessContext }) {
  const [status, setStatus] = useState<InventoryStatus | null>(null)
  const [stock, setStock] = useState<StockRow[]>([])
  const [movements, setMovements] = useState<Movement[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let current = true
    const root = '/api/business/' + business.id + '/inventory'
    void Promise.all([
      api<InventoryStatus>(root + '/status'),
      api<StockResponse>(root + '/stock'),
      api<MovementResponse>(root + '/movements'),
    ]).then(([nextStatus, stockResult, movementResult]) => {
      if (!current) return
      setStatus(nextStatus)
      setStock(stockResult.stock)
      setMovements(movementResult.movements)
      setError('')
    }).catch(caught => {
      if (current) setError(caught instanceof Error ? caught.message : 'Unable to load stock control')
    }).finally(() => {
      if (current) setLoading(false)
    })
    return () => { current = false }
  }, [business.id])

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

      <div className="stock-panel">
        <div className="stock-panel-heading"><div><h3>Current stock</h3><p>Authoritative Stock Control balances for {business.name}.</p></div></div>
        <div className="stock-table-wrap">
          <table className="stock-table">
            <thead><tr><th>SKU</th><th>Product</th><th>On hand</th><th>Unit</th><th>Last changed</th></tr></thead>
            <tbody>
              {loading ? <tr><td colSpan={5}>Loading current stock…</td></tr> :
                stock.map(row => <tr key={row.product_id}>
                  <td><strong>{row.product?.sku ?? 'Unknown product'}</strong></td>
                  <td>{row.product?.product_name ?? row.product_id}{row.product && !row.product.is_active && <small>Archived product</small>}{row.product && !row.product.track_stock && <small>Not stock-tracked — Owner review required</small>}</td>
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
                  const product = stock.find(row => row.product_id === item.product_id)?.product
                  return <tr key={item.id}>
                    <td>{new Date(item.created_at).toLocaleString()}</td>
                    <td>{product?.sku ?? item.product_id}</td>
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
