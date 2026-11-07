import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Check, LoaderCircle, Plus, RefreshCw, Truck, X } from 'lucide-react'
import type { BusinessContext } from './AuthGate'
import { supabase } from '../lib/supabase'
import './PurchaseOrders.css'

type SupplierItem = {
  id: string
  supplier_id: string
  product_id: string
  supplier_item_code: string | null
  supplier_product_name: string | null
  purchase_unit: string
  inventory_unit: string
  units_per_purchase_unit: string
  supplier_name: string
  sku: string
  product_name: string
}
type OrderLine = {
  id: string
  line_number: number
  product_sku_snapshot: string
  product_name_snapshot: string
  supplier_item_code_snapshot: string | null
  supplier_product_name_snapshot: string | null
  purchase_unit_snapshot: string
  inventory_unit_snapshot: string
  units_per_purchase_unit_snapshot: string
  ordered_purchase_quantity: string
  ordered_inventory_quantity: string
  received_purchase_quantity: string
}
type ReceiptLine = {
  id: string
  purchase_order_line_id: string
  purchase_quantity: string
  purchase_unit_snapshot: string
  inventory_quantity: string
  inventory_unit_snapshot: string
}
type PurchaseReceipt = { id: string; created_at: string; lines: ReceiptLine[] }
type PurchaseOrder = {
  id: string
  supplier_name_snapshot: string
  status: 'draft' | 'approved' | 'partially_received' | 'received'
  created_at: string
  approved_at: string | null
  lines: OrderLine[]
  receipts: PurchaseReceipt[]
}
type OrderResponse = { purchase_orders: PurchaseOrder[]; offset: number; has_more: boolean }
type ItemsResponse = { supplier_items: SupplierItem[] }
type DraftLine = { key: string; supplier_product_id: string; purchase_quantity: string }
type ReceiptLineInput = { purchase_order_line_id: string; purchase_quantity: string }

const BASE = 'http://127.0.0.1:8000'
const QUANTITY = /^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/
const emptyDraftLine = (): DraftLine => ({ key: crypto.randomUUID(), supplier_product_id: '', purchase_quantity: '1' })

async function api<T>(path: string, body?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session) throw new Error('Your session has expired. Please sign in again.')
  const response = await fetch(BASE + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: `Bearer ${data.session.access_token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  const result = await response.json().catch(() => ({})) as { detail?: string }
  if (!response.ok) throw new Error(result.detail ?? `Request failed (${response.status}).`)
  return result as T
}

async function fetchPurchasingData(businessId: string) {
  const [itemResult, orderResult] = await Promise.all([
    api<ItemsResponse>(`/api/business/${businessId}/purchasing/order-supplier-items`),
    api<OrderResponse>(`/api/business/${businessId}/purchasing/orders?limit=50&offset=0`),
  ])
  return { items: itemResult.supplier_items, orders: orderResult.purchase_orders,
    nextOffset: orderResult.offset + orderResult.purchase_orders.length, hasMore: orderResult.has_more }
}

function subtractDecimal(left: string, right: string) {
  const leftParts = left.split('.')
  const rightParts = right.split('.')
  const scale = Math.max(leftParts[1]?.length ?? 0, rightParts[1]?.length ?? 0)
  const factor = 10n ** BigInt(scale)
  const integer = (value: string) => {
    const [whole, fraction = ''] = value.split('.')
    return BigInt(whole) * factor + BigInt((fraction + '0'.repeat(scale)).slice(0, scale) || '0')
  }
  const difference = integer(left) - integer(right)
  const whole = difference / factor
  const fraction = (difference % factor).toString().padStart(scale, '0').replace(/0+$/, '')
  return fraction ? `${whole}.${fraction}` : whole.toString()
}

function formatDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

function outstanding(line: OrderLine) {
  return subtractDecimal(line.ordered_purchase_quantity, line.received_purchase_quantity)
}

export default function PurchaseOrders({ business }: { business: BusinessContext }) {
  const [items, setItems] = useState<SupplierItem[]>([])
  const [orders, setOrders] = useState<PurchaseOrder[]>([])
  const [draftLines, setDraftLines] = useState<DraftLine[]>([emptyDraftLine()])
  const [createIdempotencyKey, setCreateIdempotencyKey] = useState<string | null>(null)
  const [receivingOrder, setReceivingOrder] = useState<string | null>(null)
  const [receiptIdempotencyKey, setReceiptIdempotencyKey] = useState<string | null>(null)
  const [receiptQuantities, setReceiptQuantities] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMoreOrders, setHasMoreOrders] = useState(false)
  const [orderOffset, setOrderOffset] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const itemById = useMemo(() => new Map(items.map(item => [item.id, item])), [items])
  const selectedSupplier = useMemo(() => {
    const selected = draftLines.map(line => itemById.get(line.supplier_product_id)).filter(Boolean) as SupplierItem[]
    return selected[0]?.supplier_id ?? ''
  }, [draftLines, itemById])

  const load = useCallback(async () => {
    try {
      const data = await fetchPurchasingData(business.id)
      setItems(data.items)
      setOrders(data.orders)
      setOrderOffset(data.nextOffset)
      setHasMoreOrders(data.hasMore)
      setError('')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not load purchasing data.')
    } finally {
      setLoading(false)
    }
  }, [business.id])

  useEffect(() => {
    let active = true
    async function loadInitialData() {
      try {
        const data = await fetchPurchasingData(business.id)
        if (active) {
          setItems(data.items)
          setOrders(data.orders)
          setOrderOffset(data.nextOffset)
          setHasMoreOrders(data.hasMore)
        }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : 'Could not load purchasing data.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadInitialData()
    return () => { active = false }
  }, [business.id])

  async function loadMoreOrders() {
    setLoadingMore(true)
    setError('')
    try {
      const result = await api<OrderResponse>(
        `/api/business/${business.id}/purchasing/orders?limit=50&offset=${orderOffset}`,
      )
      setOrders(current => [...current, ...result.purchase_orders])
      setOrderOffset(result.offset + result.purchase_orders.length)
      setHasMoreOrders(result.has_more)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not load older purchase orders.')
    } finally {
      setLoadingMore(false)
    }
  }

  function updateDraftLine(key: string, change: Partial<DraftLine>) {
    setCreateIdempotencyKey(null)
    setDraftLines(current => {
      const updated = current.map(line => line.key === key ? { ...line, ...change } : line)
      if (!change.supplier_product_id) return updated
      const supplierId = itemById.get(change.supplier_product_id)?.supplier_id
      return updated.map(line => {
        if (line.key === key || !line.supplier_product_id) return line
        return itemById.get(line.supplier_product_id)?.supplier_id === supplierId
          ? line
          : { ...line, supplier_product_id: '' }
      })
    })
  }

  async function createOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const idempotencyKey = createIdempotencyKey ?? crypto.randomUUID()
      setCreateIdempotencyKey(idempotencyKey)
      await api(`/api/business/${business.id}/purchasing/orders`, {
        idempotency_key: idempotencyKey,
        lines: draftLines.map(line => ({
          supplier_product_id: line.supplier_product_id,
          purchase_quantity: line.purchase_quantity,
        })),
      })
      setDraftLines([emptyDraftLine()])
      setCreateIdempotencyKey(null)
      setMessage('Purchase order draft saved. It has not been approved or sent to the supplier.')
      await load()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not create the purchase order.')
    } finally {
      setSaving(false)
    }
  }

  async function approveOrder(orderId: string) {
    setSaving(true)
    setError('')
    setMessage('')
    try {
      await api(`/api/business/${business.id}/purchasing/orders/${orderId}/approve`, {
        idempotency_key: crypto.randomUUID(),
      })
      setMessage('Purchase order approved. It is not a supplier invoice or payment.')
      await load()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not approve the purchase order.')
    } finally {
      setSaving(false)
    }
  }

  async function receiveOrder(order: PurchaseOrder) {
    const lines: ReceiptLineInput[] = order.lines
      .filter(line => receiptQuantities[line.id]?.trim())
      .map(line => ({ purchase_order_line_id: line.id, purchase_quantity: receiptQuantities[line.id].trim() }))
    if (!lines.length || lines.some(line => !QUANTITY.test(line.purchase_quantity) || /^0(?:\.0{1,6})?$/.test(line.purchase_quantity))) {
      setError('Enter a positive received quantity with up to six decimal places for at least one line.')
      return
    }
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const idempotencyKey = receiptIdempotencyKey ?? crypto.randomUUID()
      setReceiptIdempotencyKey(idempotencyKey)
      await api(`/api/business/${business.id}/purchasing/orders/${order.id}/receipts`, {
        idempotency_key: idempotencyKey,
        lines,
      })
      setReceivingOrder(null)
      setReceiptIdempotencyKey(null)
      setReceiptQuantities({})
      setMessage('Goods receipt saved. Stock changed only if the inventory posting gate is enabled.')
      await load()
    } catch (reason) {
      const problem = reason instanceof Error ? reason.message : 'Could not receive the purchase order.'
      await load()
      setReceiptIdempotencyKey(null)
      setReceiptQuantities({})
      setError(`${problem} The order was refreshed; review delivery history before recording another receipt.`)
    } finally {
      setSaving(false)
    }
  }

  return <section className="purchase-page" aria-busy={loading || saving}>
    <div className="purchase-intro">
      <div><span className="purchase-eyebrow">PURCHASING</span><h2>Purchase orders &amp; receipts</h2>
        <p>Create orders from configured supplier items, approve them, then record full or partial deliveries.</p></div>
      <button className="purchase-button secondary" type="button" onClick={() => { setLoading(true); setError(''); void load() }} disabled={loading || saving}>
        <RefreshCw size={16} className={loading ? 'purchase-spin' : ''} /> Refresh
      </button>
    </div>

    <div className="purchase-boundary" role="note">
      This workflow records quantities only. Purchase price, supplier GST, bills, payments, cost valuation and accounting are not included.
      Receipts update stock only when the inventory posting gate is enabled; it is disabled by default.
    </div>
    {error && <p className="purchase-message error" role="alert">{error}</p>}
    {message && <p className="purchase-message success" role="status">{message}</p>}

    <form className="purchase-card" onSubmit={event => void createOrder(event)}>
      <div className="purchase-card-title"><div><h3>Create purchase order draft</h3><p>Owner or a member with an Owner-granted purchasing permission.</p></div></div>
      {items.length === 0 ? <p className="purchase-empty">No active tracked supplier items are available. Configure a supplier item and product base unit first.</p> : (
        <div className="purchase-lines">
          {draftLines.map((line, index) => {
            const selected = itemById.get(line.supplier_product_id)
            const validQuantity = QUANTITY.test(line.purchase_quantity) && !/^0(?:\.0{1,6})?$/.test(line.purchase_quantity)
            const choices = selectedSupplier ? items.filter(item => item.supplier_id === selectedSupplier) : items
            return <div className="purchase-line" key={line.key}>
              <div className="purchase-line-heading"><strong>Line {index + 1}</strong>
                {draftLines.length > 1 && <button className="purchase-link-button" type="button" onClick={() => { setCreateIdempotencyKey(null); setDraftLines(current => current.filter(currentLine => currentLine.key !== line.key)) }} disabled={saving} aria-label={`Remove line ${index + 1}`}><X size={14} /> Remove</button>}
              </div>
              <div className="purchase-fields">
                <label>Supplier item
                  <select value={line.supplier_product_id} required disabled={saving} onChange={event => updateDraftLine(line.key, { supplier_product_id: event.target.value })}>
                    <option value="">Choose a supplier item</option>
                    {choices.filter(item => item.id === line.supplier_product_id || !draftLines.some(other => other.supplier_product_id === item.id)).map(item => (
                      <option key={item.id} value={item.id}>{item.supplier_name} · {item.sku} · {item.supplier_product_name || item.supplier_item_code || item.product_name}</option>
                    ))}
                  </select>
                </label>
                <label>Order quantity ({selected?.purchase_unit ?? 'purchase unit'})
                  <input type="text" inputMode="decimal" maxLength={19} pattern="[0-9]+(\.[0-9]{1,6})?" value={line.purchase_quantity} aria-invalid={!validQuantity} disabled={saving} onChange={event => updateDraftLine(line.key, { purchase_quantity: event.target.value })} required />
                </label>
              </div>
              {selected && <p className="purchase-line-preview">{selected.sku} — {selected.product_name}<br />
                <span>1 {selected.purchase_unit} = {selected.units_per_purchase_unit} {selected.inventory_unit}</span></p>}
            </div>
          })}
          <div className="purchase-actions">
            <button className="purchase-button secondary" type="button" onClick={() => { setCreateIdempotencyKey(null); setDraftLines(lines => [...lines, emptyDraftLine()]) }} disabled={saving || !selectedSupplier}>
              <Plus size={16} /> Add line
            </button>
            <button className="purchase-button primary" type="submit" disabled={saving || loading || draftLines.some(line => !line.supplier_product_id || !QUANTITY.test(line.purchase_quantity) || /^0(?:\.0{1,6})?$/.test(line.purchase_quantity))}>
              {saving ? <LoaderCircle className="purchase-spin" size={16} /> : <Plus size={16} />} Save draft
            </button>
          </div>
        </div>
      )}
    </form>

    <div className="purchase-card">
      <div className="purchase-card-title"><div><h3>Purchase orders</h3><p>Order details and delivery quantities are retained as history.</p></div><span className="purchase-count">{orders.length}</span></div>
      {loading ? <p className="purchase-empty"><LoaderCircle className="purchase-spin" size={16} /> Loading purchasing records…</p>
        : orders.length === 0 ? <p className="purchase-empty">No purchase orders yet.</p>
          : <div className="purchase-order-list">{orders.map(order => <article className="purchase-order" key={order.id}>
            <div className="purchase-order-heading">
              <div><span className="purchase-order-ref">PO {order.id.slice(0, 8).toUpperCase()}</span><h4>{order.supplier_name_snapshot}</h4><small>Created {formatDate(order.created_at)}</small></div>
              <span className={`purchase-status ${order.status}`}>{order.status.replaceAll('_', ' ')}</span>
            </div>
            <div className="purchase-order-lines">{order.lines.map(line => <div className="purchase-order-line" key={line.id}>
              <div><strong>{line.product_sku_snapshot} · {line.product_name_snapshot}</strong>
                <small>{line.supplier_product_name_snapshot || line.supplier_item_code_snapshot || 'Supplier item'} · 1 {line.purchase_unit_snapshot} = {line.units_per_purchase_unit_snapshot} {line.inventory_unit_snapshot}</small>
              </div>
              <span>{line.received_purchase_quantity} / {line.ordered_purchase_quantity} {line.purchase_unit_snapshot} received</span>
            </div>)}</div>
            {order.receipts.length > 0 && <div className="purchase-receipts">
              <strong>Delivery history</strong>
              {order.receipts.map(receipt => <div className="purchase-receipt" key={receipt.id}>
                <span>{formatDate(receipt.created_at)}</span>
                <div>{receipt.lines.map(line => <small key={line.id}>
                  {line.purchase_quantity} {line.purchase_unit_snapshot} received → {line.inventory_quantity} {line.inventory_unit_snapshot}
                </small>)}</div>
              </div>)}
            </div>}
            {order.status === 'draft' && (business.role === 'owner' || business.role === 'admin') && <div className="purchase-order-actions"><button className="purchase-button primary" type="button" onClick={() => void approveOrder(order.id)} disabled={saving}><Check size={16} /> Approve order</button></div>}
            {(order.status === 'approved' || order.status === 'partially_received') && <div className="purchase-order-actions">
              {receivingOrder === order.id ? <>
                <div className="purchase-receipt-inputs">{order.lines.filter(line => outstanding(line) !== '0').map(line => <label key={line.id}>{line.product_sku_snapshot} · receive (max {outstanding(line)} {line.purchase_unit_snapshot})
                  <input type="text" inputMode="decimal" placeholder="0" maxLength={19} value={receiptQuantities[line.id] ?? ''} onChange={event => setReceiptQuantities(current => ({ ...current, [line.id]: event.target.value }))} />
                </label>)}</div>
                <button className="purchase-button primary" type="button" onClick={() => void receiveOrder(order)} disabled={saving}><Truck size={16} /> Record receipt</button>
                <button className="purchase-button secondary" type="button" onClick={() => { setReceivingOrder(null); setReceiptIdempotencyKey(null); setReceiptQuantities({}) }} disabled={saving}>Cancel</button>
              </> : <button className="purchase-button secondary" type="button" onClick={() => { setReceivingOrder(order.id); setReceiptIdempotencyKey(crypto.randomUUID()); setReceiptQuantities({}) }} disabled={saving}><Truck size={16} /> Receive goods</button>}
            </div>}
          </article>)}</div>}
      {hasMoreOrders && <button className="purchase-button secondary" type="button" onClick={() => void loadMoreOrders()} disabled={loadingMore || saving}>
        {loadingMore ? <LoaderCircle className="purchase-spin" size={16} /> : <RefreshCw size={16} />} Load older purchase orders
      </button>}
    </div>
  </section>
}
