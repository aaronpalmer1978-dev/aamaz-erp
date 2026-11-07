import { useCallback, useEffect, useState } from 'react'
import type { BusinessContext } from './AuthGate'
import { supabase } from '../lib/supabase'
import './SalesOrders.css'

type Customer = { id: string; customer_name: string; business_name: string | null }
type Product = { id: string; sku: string; product_name: string; is_active: boolean }
type OrderLine = {
  id: string
  product_id: string
  quantity: string
  reserved_quantity: string
  fulfilled_quantity: string
  released_quantity: string
  product: Product | null
}
type SalesOrder = {
  id: string
  customer_id: string
  channel: string
  status: 'captured' | 'reserved' | 'partially_fulfilled' | 'fulfilled' | 'cancelled'
  created_at: string
  customer: Customer | null
  lines: OrderLine[]
}
type OrderCursor = { created_at: string; id: string }
type OrderResponse = {
  orders: SalesOrder[]
  limit: number
  has_more: boolean
  next_cursor: OrderCursor | null
}
type InventoryStatus = { business_id: string; posting_enabled: boolean }

const BASE = 'http://127.0.0.1:8000'
const ORDER_PAGE_SIZE = 10

async function api<T>(path: string, body?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session) throw new Error('Your session has expired. Please sign in again.')
  const response = await fetch(BASE + path, {
    method: body ? 'POST' : 'GET',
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

async function orderPage(root: string, cursor: OrderCursor | null, limit = ORDER_PAGE_SIZE) {
  const params = new URLSearchParams({ limit: String(limit) })
  if (cursor) {
    params.set('before_created_at', cursor.created_at)
    params.set('before_id', cursor.id)
  }
  return api<OrderResponse>(`${root}/sales/orders?${params}`)
}

function milli(value: string): number {
  return Math.round(Number(value) * 1000)
}

function quantity(value: number): string {
  return (value / 1000).toFixed(3)
}

function outstanding(line: OrderLine): number {
  return milli(line.reserved_quantity) - milli(line.fulfilled_quantity) - milli(line.released_quantity)
}

export default function SalesOrders({ business }: { business: BusinessContext }) {
  const [orders, setOrders] = useState<SalesOrder[]>([])
  const [nextCursor, setNextCursor] = useState<OrderCursor | null>(null)
  const [hasMoreOrders, setHasMoreOrders] = useState(false)
  const [customers, setCustomers] = useState<Customer[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [postingEnabled, setPostingEnabled] = useState(false)
  const [customerId, setCustomerId] = useState('')
  const [productId, setProductId] = useState('')
  const [orderQuantity, setOrderQuantity] = useState('1.000')
  const [channel, setChannel] = useState('manual')
  const [cancelReasons, setCancelReasons] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const root = '/api/business/' + business.id

  const refresh = useCallback(async () => {
    const statusResult = await api<InventoryStatus>(root + '/inventory/status')
    let loaded: SalesOrder[] = []
    let cursor: OrderCursor | null = null
    let hasMore = false
    const targetCount = Math.max(ORDER_PAGE_SIZE, orders.length)
    do {
      const pageLimit = Math.min(ORDER_PAGE_SIZE, targetCount - loaded.length)
      const page = await orderPage(root, cursor, pageLimit)
      loaded = [...loaded, ...page.orders]
      cursor = page.next_cursor
      hasMore = page.has_more
      if (!hasMore || page.orders.length === 0) break
    } while (loaded.length < targetCount)
    setOrders(loaded)
    setNextCursor(cursor)
    setHasMoreOrders(hasMore)
    setPostingEnabled(statusResult.posting_enabled)
  }, [orders.length, root])

  async function loadMoreOrders() {
    if (!nextCursor || !hasMoreOrders || loadingMore || saving) return
    setLoadingMore(true)
    setError('')
    try {
      const page = await orderPage(root, nextCursor)
      setOrders(current => [...current, ...page.orders])
      setNextCursor(page.next_cursor)
      setHasMoreOrders(page.has_more)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to load older orders.')
    } finally {
      setLoadingMore(false)
    }
  }

  useEffect(() => {
    let current = true
    async function load() {
      setLoading(true)
      try {
        const [customerResult, productResult, orderResult, statusResult] = await Promise.all([
          supabase.from('business_customers').select('id,customer_name,business_name')
            .eq('business_id', business.id).eq('is_active', true).order('customer_name').limit(200),
          supabase.from('business_products').select('id,sku,product_name,is_active')
            .eq('business_id', business.id).eq('is_active', true).order('sku').limit(500),
          orderPage(root, null),
          api<InventoryStatus>(root + '/inventory/status'),
        ])
        if (!current) return
        if (customerResult.error) throw new Error('Customer list is not available for this role.')
        if (productResult.error) throw new Error('Product list is not available for this role.')
        setCustomers(customerResult.data ?? [])
        setProducts(productResult.data ?? [])
        setOrders(orderResult.orders)
        setNextCursor(orderResult.next_cursor)
        setHasMoreOrders(orderResult.has_more)
        setPostingEnabled(statusResult.posting_enabled)
        setCustomerId(customerResult.data?.[0]?.id ?? '')
        setProductId(productResult.data?.[0]?.id ?? '')
        setError('')
      } catch (caught) {
        if (current) setError(caught instanceof Error ? caught.message : 'Unable to load customer orders')
      } finally {
        if (current) setLoading(false)
      }
    }
    void load()
    return () => { current = false }
  }, [business.id, root])

  async function runAction(action: () => Promise<unknown>, success: string) {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await action()
      await refresh()
      setNotice(success)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The order action failed')
    } finally {
      setSaving(false)
    }
  }

  async function createOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!customerId || !productId) return
    await runAction(async () => {
      await api(root + '/sales/orders', {
        customer_id: customerId,
        channel,
        lines: [{ product_id: productId, quantity: orderQuantity }],
        idempotency_key: crypto.randomUUID(),
      })
    }, 'Order captured. Reserve stock after review.')
  }

  async function reserve(order: SalesOrder) {
    await runAction(() => api(root + '/sales/orders/' + order.id + '/reserve', {
      idempotency_key: crypto.randomUUID(),
    }), 'Stock reserved. On-hand quantity is unchanged.')
  }

  async function fulfil(order: SalesOrder) {
    const quantities = order.lines
      .map(line => ({ line_id: line.id, quantity: quantity(outstanding(line)) }))
      .filter(line => milli(line.quantity) > 0)
    if (!quantities.length) return
    await runAction(() => api(root + '/sales/orders/' + order.id + '/fulfil', {
      idempotency_key: crypto.randomUUID(),
      quantities,
    }), 'Fulfilment posted once to Stock Control.')
  }

  async function cancel(order: SalesOrder) {
    const reason = cancelReasons[order.id]?.trim()
    if (!reason) {
      setError('Enter a reason before cancelling this order.')
      return
    }
    await runAction(() => api(root + '/sales/orders/' + order.id + '/cancel', {
      idempotency_key: crypto.randomUUID(),
      reason,
    }), 'Order cancelled and any remaining reservation released.')
    setCancelReasons(current => ({ ...current, [order.id]: '' }))
  }

  return (
    <section className="sales-orders" aria-label="Customer Orders">
      <div className="sales-orders-summary">
        <div>
          <span className="sales-orders-eyebrow">Order to stock workflow</span>
          <h2>Customer Orders</h2>
          <p>Capture a quantity-only order, reserve available units, then fulfil or release the remaining reservation.</p>
        </div>
        <span className={`sales-posting-status ${postingEnabled ? 'enabled' : 'disabled'}`}>
          Stock posting {postingEnabled ? 'enabled' : 'disabled'}
        </span>
      </div>

      <div className="sales-orders-note" role="note">
        A reservation does not reduce on-hand stock. Fulfilment deducts each quantity once. This screen does not create prices, invoices, payments, GST or accounting entries.
      </div>
      {!postingEnabled && <div className="sales-orders-warning" role="status">
        Stock actions are disabled for this business. Order capture remains available; reservation and fulfilment will be rejected until inventory posting is formally enabled.
      </div>}
      {error && <div className="sales-orders-error" role="alert">{error}</div>}
      {notice && <div className="sales-orders-success" role="status">{notice}</div>}

      {business.role === 'owner' ? (
        <form className="sales-order-form" onSubmit={event => void createOrder(event)}>
          <div className="sales-order-form-heading"><div><h3>Capture order</h3><p>Money and GST fields are intentionally excluded.</p></div></div>
          <label>Customer
            <select value={customerId} onChange={event => setCustomerId(event.target.value)} required>
              {customers.map(customer => <option key={customer.id} value={customer.id}>{customer.customer_name}{customer.business_name ? ' · ' + customer.business_name : ''}</option>)}
            </select>
          </label>
          <label>Channel
            <select value={channel} onChange={event => setChannel(event.target.value)}>
              <option value="online">Online</option><option value="manual">Manual</option><option value="telephone">Telephone</option>
            </select>
          </label>
          <label>Product
            <select value={productId} onChange={event => setProductId(event.target.value)} required>
              {products.map(product => <option key={product.id} value={product.id}>{product.sku} · {product.product_name}</option>)}
            </select>
          </label>
          <label>Quantity
            <input type="number" min="0.001" step="0.001" value={orderQuantity} onChange={event => setOrderQuantity(event.target.value)} required />
          </label>
          <button type="submit" disabled={saving || loadingMore || !customers.length || !products.length}>Capture order</button>
          {!customers.length && <small>Add an active customer before creating an order.</small>}
          {!products.length && <small>Add an active product before creating an order.</small>}
        </form>
      ) : <div className="sales-orders-note">Only business owners can capture orders in this milestone. Admins need explicit sales approval for stock actions.</div>}

      <div className="sales-orders-list">
        <div className="sales-order-list-heading"><div><h3>Recent orders</h3><p>Showing {orders.length} order records for {business.name}, newest first.</p></div></div>
        {loading ? <p className="sales-orders-empty">Loading customer orders…</p> : orders.length === 0 ?
          <p className="sales-orders-empty">No customer orders have been captured.</p> :
          orders.map(order => {
            const canReserve = order.status === 'captured'
            const canFulfil = order.status === 'reserved' || order.status === 'partially_fulfilled'
            const canCancel = canReserve || canFulfil
            return <article className="sales-order-card" key={order.id}>
              <div className="sales-order-card-heading">
                <div><strong>{order.customer?.customer_name ?? 'Customer order'}</strong><small>{order.channel} · {new Date(order.created_at).toLocaleString()}</small></div>
                <span className={'sales-order-status ' + order.status}>{order.status.replaceAll('_', ' ')}</span>
              </div>
              <div className="sales-order-lines">
                {order.lines.map(line => <div className="sales-order-line" key={line.id}>
                  <div><strong>{line.product?.sku ?? 'Product'} · {line.product?.product_name ?? line.product_id}</strong><small>Ordered {line.quantity} · Reserved {line.reserved_quantity} · Fulfilled {line.fulfilled_quantity} · Released {line.released_quantity}</small></div>
                  <span>Available reservation {quantity(Math.max(0, outstanding(line)))}</span>
                </div>)}
              </div>
              {canCancel && <label className="sales-cancel-reason">Cancellation reason
                <input value={cancelReasons[order.id] ?? ''} onChange={event => setCancelReasons(current => ({ ...current, [order.id]: event.target.value }))} maxLength={500} />
              </label>}
              <div className="sales-order-actions">
                {canReserve && <button disabled={saving || loadingMore || !postingEnabled} onClick={() => void reserve(order)}>Reserve stock</button>}
                {canFulfil && <button disabled={saving || loadingMore || !postingEnabled || !order.lines.some(line => outstanding(line) > 0)} onClick={() => void fulfil(order)}>Fulfil reserved units</button>}
                {canCancel && <button className="secondary" disabled={saving || loadingMore} onClick={() => void cancel(order)}>Cancel order</button>}
              </div>
            </article>
          })}
        {hasMoreOrders && <button className="sales-load-more" type="button" onClick={() => void loadMoreOrders()} disabled={loadingMore || saving}>
          {loadingMore ? 'Loading older orders…' : 'Load older orders'}
        </button>}
      </div>
    </section>
  )
}
