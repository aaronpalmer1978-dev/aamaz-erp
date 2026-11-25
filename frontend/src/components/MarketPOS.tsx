import { useCallback, useEffect, useMemo, useState } from 'react'
import type { BusinessContext } from './AuthGate'
import { supabase } from '../lib/supabase'
import { listDemoProducts, readDemoMarketState, saveDemoMarketState } from '../lib/demoStore'
import './MarketPOS.css'
import MarketCheckoutPreview from './MarketCheckoutPreview'

type Product = { id: string; sku: string; product_name: string; base_unit: string | null; inventory_item_id?: string | null; is_active: boolean; track_stock?: boolean }
type MarketLine = { id: string; product_id: string; inventory_item_id?: string; stock_unit: string; quantity: string; product: Product | null }
type Allocation = {
  id: string; product_id: string; stock_unit: string; reserved_quantity: string
  sold_quantity: string; released_quantity: string; product: Product | null
}
type MarketSale = {
  id: string; status: 'pending' | 'approved' | 'rejected'; created_by: string
  reviewed_by: string | null; review_reason: string | null; created_at: string
  reviewed_at: string | null; lines: MarketLine[]
}
type MarketEvent = {
  id: string; event_name: string; event_date: string; venue: string | null; status: string
  created_by: string; created_at: string; allocations: Allocation[]; sales: MarketSale[]
}
type MarketStatus = {
  enabled: boolean; feature_enabled: boolean; inventory_posting_enabled: boolean; database_market_enabled: boolean
}
type StockRow = { product_id: string; inventory_item_id: string; quantity_on_hand: string; stock_unit: string | null }
type Member = { id: string; user_id: string; role: string; is_active: boolean }
type Grant = { id: string; membership_id: string; reason: string; revoked_at: string | null; created_at: string }

const BASE = 'http://127.0.0.1:8000'
const demoMode = import.meta.env.VITE_DEMO_MODE === 'true'

async function api<T>(path: string, body?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session) throw new Error('Your session has expired. Please sign in again.')
  const response = await fetch(BASE + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + data.session.access_token,
      ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  const result = await response.json().catch(() => ({})) as { detail?: string }
  if (!response.ok) throw new Error(result.detail ?? 'Request failed (' + response.status + ')')
  return result as T
}

function demoProduct(id: string, sku: string, product_name: string): Product {
  return { id, sku, product_name, base_unit: 'each', inventory_item_id: id, is_active: true, track_stock: true }
}

function demoEvents(): MarketEvent[] {
  const dragon = demoProduct('30000000-0000-0000-0000-000000000001', 'DRAGON-RED', 'Dragon figurine · red')
  const stand = demoProduct('30000000-0000-0000-0000-000000000004', 'STAND-BLK', 'Display stand · black')
  const sale: MarketSale = {
    id: 'demo-sale-approved', status: 'approved', created_by: 'Synthetic Staff', reviewed_by: 'Synthetic Owner',
    review_reason: 'Synthetic sample sale', created_at: new Date().toISOString(), reviewed_at: new Date().toISOString(),
    lines: [{ id: 'demo-line', product_id: dragon.id, stock_unit: 'each', quantity: '2.000', product: dragon }],
  }
  return [{
    id: 'demo-event', event_name: 'Synthetic Sunday Market', event_date: '2026-11-15',
    venue: 'Sample venue', status: 'open', created_by: 'Synthetic Owner', created_at: new Date().toISOString(),
    allocations: [
      { id: 'demo-allocation-1', product_id: dragon.id, stock_unit: 'each', reserved_quantity: '12.000', sold_quantity: '2.000', released_quantity: '0.000', product: dragon },
      { id: 'demo-allocation-2', product_id: stand.id, stock_unit: 'each', reserved_quantity: '6.000', sold_quantity: '0.000', released_quantity: '0.000', product: stand },
    ], sales: [sale],
  }]
}

export default function MarketPOS({ business }: { business: BusinessContext }) {
  const [events, setEvents] = useState<MarketEvent[]>(() => {
    if (!demoMode) return []
    const saved = readDemoMarketState<MarketEvent, StockRow>()
    return saved.events.length ? saved.events : demoEvents()
  })
  const [products, setProducts] = useState<Product[]>(() => demoMode ? listDemoProducts().map(row => ({
    id: row.id, sku: row.sku, product_name: row.product_name,
    base_unit: row.base_unit, inventory_item_id: row.inventory_item_id ?? row.id,
    is_active: row.is_active, track_stock: row.track_stock,
  })) : [])
  const [stock, setStock] = useState<Record<string, StockRow>>((): Record<string, StockRow> => {
    if (!demoMode) return {}
    const saved = readDemoMarketState<MarketEvent, StockRow>().stock
    return Object.keys(saved).length ? saved : {
      '30000000-0000-0000-0000-000000000001': { product_id: '30000000-0000-0000-0000-000000000001', inventory_item_id: '30000000-0000-0000-0000-000000000001', quantity_on_hand: '18.000', stock_unit: 'each' },
      '30000000-0000-0000-0000-000000000004': { product_id: '30000000-0000-0000-0000-000000000004', inventory_item_id: '30000000-0000-0000-0000-000000000004', quantity_on_hand: '9.000', stock_unit: 'each' },
    }
  })
  const [status, setStatus] = useState<MarketStatus>(() => demoMode
    ? { enabled: true, feature_enabled: true, inventory_posting_enabled: true, database_market_enabled: true }
    : { enabled: false, feature_enabled: false, inventory_posting_enabled: false, database_market_enabled: false })
  const [canManageEvents, setCanManageEvents] = useState(demoMode || ['owner', 'admin'].includes(business.role))
  const [members, setMembers] = useState<Member[]>([])
  const [grants, setGrants] = useState<Grant[]>([])
  const [eventName, setEventName] = useState('')
  const [eventDate, setEventDate] = useState(new Date().toISOString().slice(0, 10))
  const [venue, setVenue] = useState('')
  const [eventId, setEventId] = useState('')
  const [productId, setProductId] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [saleEventId, setSaleEventId] = useState('')
  const [saleProductId, setSaleProductId] = useState('')
  const [saleQuantity, setSaleQuantity] = useState('1')
  const [grantMemberId, setGrantMemberId] = useState('')
  const [grantReason, setGrantReason] = useState('')
  const [reviewReasons, setReviewReasons] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(!demoMode)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const root = '/api/business/' + business.id
  const isOwner = business.role === 'owner'
  const canRecordSales = ['owner', 'admin', 'manager', 'staff'].includes(business.role)
  const canReviewSales = ['owner', 'admin'].includes(business.role)
  const activeProducts = useMemo(() => products.filter(product => product.is_active && (!demoMode || product.track_stock)), [products])

  useEffect(() => {
    if (demoMode) saveDemoMarketState(events, stock)
  }, [events, stock])

  const refresh = useCallback(async () => {
    if (demoMode) return
    const [statusResult, eventResult, accessResult, productResult, stockResult] = await Promise.all([
      api<MarketStatus>(root + '/market/status'),
      api<{ events: MarketEvent[] }>(root + '/market/events'),
      ['owner', 'admin'].includes(business.role)
        ? api<{ can_manage_events: boolean }>(root + '/market/event-access/me')
        : api<{ can_manage_events: boolean }>(root + '/market/event-access/me'),
      supabase.from('business_products').select('id,sku,product_name,base_unit,inventory_item_id,is_active')
        .eq('business_id', business.id).eq('is_active', true).eq('track_stock', true).order('sku').limit(1000),
      supabase.from('business_stock_control').select('product_id,inventory_item_id,quantity_on_hand,stock_unit')
        .eq('business_id', business.id).limit(1000),
    ])
    if (productResult.error) throw new Error('Stock-tracked products are not available for this role.')
    if (stockResult.error) throw new Error('Stock balances are not available for this role.')
    const nextProducts = (productResult.data ?? []) as Product[]
    const stockMap = Object.fromEntries(((stockResult.data ?? []) as StockRow[]).map(row => [row.inventory_item_id, row]))
    setStatus(statusResult)
    setEvents(eventResult.events)
    setCanManageEvents(accessResult.can_manage_events)
    setProducts(nextProducts)
    setStock(stockMap)
    if (isOwner) {
      const [userResult, grantResult] = await Promise.all([
        api<{ users: Member[] }>(root + '/users'),
        api<{ grants: Grant[] }>(root + '/market/event-access'),
      ])
      setMembers(userResult.users.filter(member => member.is_active && member.role !== 'owner'))
      setGrants(grantResult.grants)
    }
  }, [business.id, business.role, isOwner, root])

  useEffect(() => {
    if (demoMode) { setLoading(false); return }
    let current = true
    async function load() {
      setLoading(true)
      try {
        await refresh()
        if (current) setError('')
      } catch (caught) {
        if (current) setError(caught instanceof Error ? caught.message : 'Unable to load market events.')
      } finally {
        if (current) setLoading(false)
      }
    }
    void load()
    return () => { current = false }
  }, [refresh])

  useEffect(() => {
    if (!eventId && events[0]) setEventId(events[0].id)
    if (!saleEventId && events[0]) setSaleEventId(events[0].id)
    if (!productId && activeProducts[0]) setProductId(activeProducts[0].id)
    if (!saleProductId && activeProducts[0]) setSaleProductId(activeProducts[0].id)
  }, [activeProducts, eventId, events, productId, saleEventId, saleProductId])

  async function run(action: () => Promise<void>, message: string) {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await action()
      if (demoMode) setNotice(message + ' Synthetic changes are saved in this browser only.')
      else { await refresh(); setNotice(message) }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The market action failed.')
    } finally {
      setSaving(false)
    }
  }

  function createEvent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!eventName.trim()) return
    void run(async () => {
      if (demoMode) {
        setEvents(current => [{
          id: crypto.randomUUID(), event_name: eventName.trim(), event_date: eventDate, venue: venue.trim() || null,
          status: 'open', created_by: 'Synthetic Owner', created_at: new Date().toISOString(), allocations: [], sales: [],
        }, ...current])
      } else {
        await api(root + '/market/events', {
          event_name: eventName.trim(), event_date: eventDate, venue: venue.trim() || null,
          idempotency_key: crypto.randomUUID(),
        })
      }
      setEventName('')
      setVenue('')
    }, 'Market event created.')
  }

  function reserveStock(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!eventId || !productId) return
    void run(async () => {
      if (demoMode) {
        const item = activeProducts.find(product => product.id === productId)
        setEvents(current => current.map(marketEvent => marketEvent.id !== eventId ? marketEvent : {
          ...marketEvent,
          allocations: marketEvent.allocations.some(row => row.product_id === productId)
            ? marketEvent.allocations.map(row => row.product_id === productId
              ? { ...row, reserved_quantity: String(Number(row.reserved_quantity) + Number(quantity)) } : row)
            : [...marketEvent.allocations, {
              id: crypto.randomUUID(), product_id: productId, stock_unit: item?.base_unit ?? 'each',
              reserved_quantity: quantity, sold_quantity: '0', released_quantity: '0', product: item ?? null,
            }],
        }))
      } else {
        await api(`${root}/market/events/${eventId}/allocations`, {
          items: [{ product_id: productId, quantity }], idempotency_key: crypto.randomUUID(),
        })
      }
    }, 'Event stock reserved. On-hand is unchanged.')
  }

  function recordSale(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!saleEventId || !saleProductId) return
    void run(async () => {
      if (demoMode) {
        const item = activeProducts.find(product => product.id === saleProductId)
        setEvents(current => current.map(marketEvent => marketEvent.id !== saleEventId ? marketEvent : {
          ...marketEvent,
          sales: [{ id: crypto.randomUUID(), status: 'pending', created_by: 'Synthetic Staff',
            reviewed_by: null, review_reason: null, created_at: new Date().toISOString(), reviewed_at: null,
            lines: [{ id: crypto.randomUUID(), product_id: saleProductId, stock_unit: item?.base_unit ?? 'each', quantity, product: item ?? null }],
          }, ...marketEvent.sales],
        }))
      } else {
        await api(`${root}/market/events/${saleEventId}/sales`, {
          items: [{ product_id: saleProductId, quantity }], idempotency_key: crypto.randomUUID(),
        })
      }
    }, 'Sale recorded as pending approval. Stock is unchanged.')
  }

  function reviewSale(marketEvent: MarketEvent, sale: MarketSale, decision: 'approve' | 'reject') {
    const reason = reviewReasons[sale.id]?.trim()
    if (decision === 'reject' && (!reason || reason.length < 3)) {
      setError('Enter a reason of at least three characters before rejecting a sale.')
      return
    }
    void run(async () => {
      if (demoMode) {
        setEvents(current => current.map(currentEvent => currentEvent.id !== marketEvent.id ? currentEvent : {
          ...currentEvent,
          sales: currentEvent.sales.map(currentSale => currentSale.id !== sale.id ? currentSale : {
            ...currentSale, status: decision === 'approve' ? 'approved' : 'rejected',
            reviewed_by: business.role, reviewed_at: new Date().toISOString(), review_reason: reason || null,
          }),
          allocations: decision === 'approve' ? currentEvent.allocations.map(allocation => {
            const sold = sale.lines.filter(line => line.product_id === allocation.product_id)
              .reduce((sum, line) => sum + Number(line.quantity), 0)
            return { ...allocation, sold_quantity: String(Number(allocation.sold_quantity) + sold) }
          }) : currentEvent.allocations,
        }))
        if (decision === 'approve') {
          setStock(current => {
            const next = { ...current }
            for (const line of sale.lines) {
              const itemId = line.inventory_item_id ?? products.find(product => product.id === line.product_id)?.inventory_item_id ?? line.product_id
              const row = next[itemId]
              if (row) next[itemId] = { ...row, quantity_on_hand: String(Number(row.quantity_on_hand) - Number(line.quantity)) }
            }
            return next
          })
        }
      } else {
        await api(`${root}/market/sales/${sale.id}/review`, {
          decision, reason: reason || null, idempotency_key: crypto.randomUUID(),
        })
      }
    }, decision === 'approve' ? 'Sale approved; stock reduced once.' : 'Sale rejected; stock is unchanged.')
  }

  async function changeEventGrant(membershipId: string, revoke: boolean, grantId?: string) {
    const reason = revoke ? window.prompt('Reason for revoking event setup access?')?.trim() : grantReason.trim()
    if (!reason || reason.length < 3) return
    await run(async () => {
      if (!demoMode) {
        await api(revoke ? `${root}/market/event-access/${membershipId}/revoke` : `${root}/market/event-access`, {
          membership_id: membershipId, reason,
        })
      } else {
        setGrants(current => revoke
          ? current.map(grant => grant.id === grantId ? { ...grant, revoked_at: new Date().toISOString() } : grant)
          : [...current, { id: crypto.randomUUID(), membership_id: membershipId, reason, revoked_at: null, created_at: new Date().toISOString() }])
      }
      setGrantReason('')
    }, revoke ? 'Event setup access revoked.' : 'Event setup access granted.')
  }

  const selectedStock = productId ? stock[products.find(product => product.id === productId)?.inventory_item_id ?? productId] : undefined
  const selectedSaleStock = saleProductId ? stock[products.find(product => product.id === saleProductId)?.inventory_item_id ?? saleProductId] : undefined

  return (
    <section className="market-pos" aria-label="Market POS">
      {!demoMode && <MarketCheckoutPreview business={business} />}
      <div className="market-pos-summary">
        <div>
          <span className="market-pos-eyebrow">Mod 2 · POS & Business Transactions</span>
          <h2>Market events and stock sales</h2>
          <p>Reserve event quantities, record sales for review, then deduct stock only after approval.</p>
        </div>
        <span className={`market-pos-state ${status.enabled ? 'enabled' : 'disabled'}`}>
          Market stock posting {status.enabled ? 'enabled' : 'disabled'}
        </span>
      </div>

      <div className="market-pos-note" role="note">
        <strong>Stock workflow only.</strong> Event reservations do not reduce on-hand. A sale must be reviewed by someone else, except the Owner may approve their own sale. Stock changes only on approval. This slice does not record prices, GST calculations, cash/EFTPOS, refunds, or accounting entries.
      </div>
      {demoMode && <div className="market-pos-demo" role="status">Synthetic demo: event and stock workflow changes are saved in this browser only. They do not change business data.</div>}
      {!status.enabled && !demoMode && <div className="market-pos-warning" role="status">
        Market actions are locked until the API feature flag and both database posting gates are enabled for a tested environment.
      </div>}
      {error && <div className="market-pos-error" role="alert">{error}</div>}
      {notice && <div className="market-pos-notice" role="status">{notice}</div>}

      {isOwner && <section className="market-pos-panel" aria-label="Delegated event setup access">
        <div className="market-pos-panel-heading"><div><h3>Delegated event setup</h3><p>Owner grants add event setup and stock reservation only; a grant never changes the member’s role.</p></div></div>
        <div className="market-pos-access-grid">
          <label>Member
            <select value={grantMemberId} onChange={event => setGrantMemberId(event.target.value)} disabled={loading || saving}>
              <option value="">Select a member</option>
              {members.filter(member => !grants.some(grant => grant.membership_id === member.id && !grant.revoked_at))
                .map(member => <option key={member.id} value={member.id}>{member.role} · {member.user_id.slice(0, 8)}…</option>)}
            </select>
          </label>
          <label>Reason
            <input value={grantReason} onChange={event => setGrantReason(event.target.value)} maxLength={500} placeholder="Event setup cover" disabled={saving} />
          </label>
          <button type="button" disabled={!grantMemberId || grantReason.trim().length < 3 || saving}
            onClick={() => void changeEventGrant(grantMemberId, false)}>Grant setup</button>
        </div>
        {grants.filter(grant => !grant.revoked_at).length > 0 && <div className="market-pos-grants">
          {grants.filter(grant => !grant.revoked_at).map(grant => <div key={grant.id}>
            <span>Member {grant.membership_id.slice(0, 8)}… · {grant.reason}</span>
            <button type="button" className="market-pos-secondary" disabled={saving} onClick={() => void changeEventGrant(grant.membership_id, true, grant.id)}>Revoke</button>
          </div>)}
        </div>}
      </section>}

      <div className="market-pos-forms">
        {canManageEvents && <form className="market-pos-panel" onSubmit={createEvent}>
          <div className="market-pos-panel-heading"><div><h3>Create a market event</h3><p>Owner/Admin or an Owner-selected member.</p></div></div>
          <label>Event name<input required maxLength={160} value={eventName} onChange={event => setEventName(event.target.value)} placeholder="Sunday market" /></label>
          <div className="market-pos-inline-fields">
            <label>Date<input required type="date" value={eventDate} onChange={event => setEventDate(event.target.value)} /></label>
            <label>Venue<input maxLength={200} value={venue} onChange={event => setVenue(event.target.value)} placeholder="Optional" /></label>
          </div>
          <button type="submit" disabled={!status.enabled && !demoMode || saving}>Create event</button>
        </form>}

        {canManageEvents && <form className="market-pos-panel" onSubmit={reserveStock}>
          <div className="market-pos-panel-heading"><div><h3>Reserve event stock</h3><p>Availability is checked again by the database when saved.</p></div></div>
          <label>Event<select required value={eventId} onChange={event => setEventId(event.target.value)} disabled={events.length === 0}>
            <option value="">Select an event</option>{events.filter(item => item.status === 'open').map(item => <option key={item.id} value={item.id}>{item.event_name} · {item.event_date}</option>)}
          </select></label>
          <div className="market-pos-inline-fields">
            <label>Stock item<select required value={productId} onChange={event => setProductId(event.target.value)}>
              <option value="">Select stock</option>{activeProducts.map(item => <option key={item.id} value={item.id}>{item.sku} · {item.product_name}</option>)}
            </select></label>
            <label>Quantity<input required min="0.001" step="0.001" type="number" value={quantity} onChange={event => setQuantity(event.target.value)} /></label>
          </div>
          {selectedStock && <small className="market-pos-hint">Current on-hand: {selectedStock.quantity_on_hand} {selectedStock.stock_unit ?? ''}. A reservation does not change this balance.</small>}
          <button type="submit" disabled={!eventId || !productId || !status.enabled && !demoMode || saving}>Reserve stock</button>
        </form>}

        {canRecordSales && <form className="market-pos-panel" onSubmit={recordSale}>
          <div className="market-pos-panel-heading"><div><h3>Record a market sale</h3><p>The sale enters a pending review queue; stock stays unchanged.</p></div></div>
          <label>Event<select required value={saleEventId} onChange={event => setSaleEventId(event.target.value)} disabled={events.length === 0}>
            <option value="">Select an event</option>{events.filter(item => item.status === 'open').map(item => <option key={item.id} value={item.id}>{item.event_name} · {item.event_date}</option>)}
          </select></label>
          <div className="market-pos-inline-fields">
            <label>Stock item<select required value={saleProductId} onChange={event => setSaleProductId(event.target.value)}>
              <option value="">Select stock</option>{activeProducts.map(item => <option key={item.id} value={item.id}>{item.sku} · {item.product_name}</option>)}
            </select></label>
            <label>Quantity<input required min="0.001" step="0.001" type="number" value={saleQuantity} onChange={event => setSaleQuantity(event.target.value)} /></label>
          </div>
          {selectedSaleStock && <small className="market-pos-hint">Current on-hand: {selectedSaleStock.quantity_on_hand} {selectedSaleStock.stock_unit ?? ''}. Only approval deducts stock.</small>}
          <button type="submit" disabled={!saleEventId || !saleProductId || !status.enabled && !demoMode || saving}>Submit for approval</button>
        </form>}
      </div>

      <section className="market-pos-panel market-pos-events" aria-label="Market events and sales">
        <div className="market-pos-panel-heading"><div><h3>Events and approval queue</h3><p>{loading ? 'Loading event records…' : `${events.length} events`}</p></div>
          {!demoMode && <button type="button" className="market-pos-secondary" disabled={loading || saving} onClick={() => { setLoading(true); void refresh().catch(caught => setError(caught instanceof Error ? caught.message : 'Unable to refresh.')).finally(() => setLoading(false)) }}>Refresh</button>}
        </div>
        {events.length === 0 && !loading && <div className="market-pos-empty">No market events yet. Create one to reserve stock for an event.</div>}
        {events.map(marketEvent => <article className="market-pos-event" key={marketEvent.id}>
          <div className="market-pos-event-heading"><div><span className="market-pos-tag">{marketEvent.status}</span><h4>{marketEvent.event_name}</h4><p>{marketEvent.event_date}{marketEvent.venue ? ` · ${marketEvent.venue}` : ''}</p></div></div>
          <div className="market-pos-columns">
            <div><h5>Reserved stock</h5>
              {marketEvent.allocations.length === 0 ? <p className="market-pos-muted">No stock reserved.</p> : marketEvent.allocations.map(allocation => {
                const pending = marketEvent.sales.filter(sale => sale.status === 'pending')
                  .flatMap(sale => sale.lines).filter(line => line.product_id === allocation.product_id)
                  .reduce((sum, line) => sum + Number(line.quantity), 0)
                const remaining = Number(allocation.reserved_quantity) - Number(allocation.sold_quantity) - Number(allocation.released_quantity) - pending
                return <div className="market-pos-line" key={allocation.id}><span><strong>{allocation.product?.sku ?? 'Stock item'}</strong><small>{allocation.product?.product_name ?? 'Archived or unavailable product'}</small></span><span>{allocation.sold_quantity}/{allocation.reserved_quantity} {allocation.stock_unit}<small>{pending ? `${pending} pending · ` : ''}{remaining} available to event sales</small></span></div>
              })}
            </div>
            <div><h5>Sales</h5>
              {marketEvent.sales.length === 0 ? <p className="market-pos-muted">No sales recorded.</p> : marketEvent.sales.map(sale => <div className="market-pos-sale" key={sale.id}>
                <div className="market-pos-sale-top"><span className={`market-pos-tag ${sale.status}`}>{sale.status}</span><small>{new Date(sale.created_at).toLocaleString()}</small></div>
                {sale.lines.map(line => <p key={line.id}>{line.product?.sku ?? 'Stock item'} · {line.quantity} {line.stock_unit}</p>)}
                {sale.status === 'pending' && canReviewSales && <div className="market-pos-review">
                  <input value={reviewReasons[sale.id] ?? ''} onChange={event => setReviewReasons(current => ({ ...current, [sale.id]: event.target.value }))} placeholder="Optional approval note" maxLength={500} aria-label="Approval or rejection note" />
                  <button type="button" disabled={saving || !status.enabled && !demoMode} onClick={() => reviewSale(marketEvent, sale, 'approve')}>Approve · deduct stock</button>
                  <button type="button" className="market-pos-danger" disabled={saving || !status.enabled && !demoMode || (reviewReasons[sale.id] ?? '').trim().length < 3} onClick={() => reviewSale(marketEvent, sale, 'reject')}>Reject</button>
                </div>}
                {sale.status !== 'pending' && sale.review_reason && <small className="market-pos-hint">Review note: {sale.review_reason}</small>}
              </div>)}
            </div>
          </div>
        </article>)}
      </section>

    </section>
  )
}
