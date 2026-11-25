import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { CheckCircle2, RefreshCw, Store } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { getDemoCloseout, readDemoMarketState, saveDemoCloseout, saveDemoMarketState, type DemoMarketCloseout } from '../lib/demoStore'
import type { BusinessContext } from './AuthGate'
import './MarketReconciliation.css'
import MarketEventCloseWorksheet from './MarketEventCloseWorksheet'

type Product = { id: string; sku: string; product_name: string } | null
type SaleLine = { id: string; product_id: string; quantity: string; stock_unit: string; product: Product }
type Sale = { id: string; status: string; lines: SaleLine[] }
type Allocation = { product_id: string; reserved_quantity: string; sold_quantity: string; released_quantity: string; stock_unit: string; product: Product }
type MarketEvent = {
  id: string; event_name: string; event_date: string; venue: string | null; status: string
  sales: Sale[]; allocations: Allocation[]
}
type Reconciliation = {
  id: string; event_id: string; event_name: string; event_date: string
  reported_sales: string; cash_takings: string; eftpos_takings: string; eftpos_fees: string
  variance: string; variance_reason: string; close_reason: string; closed_at: string
  variance_amount?: string; created_at?: string; created_by?: string; business_id?: string
}
type Status = { enabled: boolean; feature_enabled: boolean; inventory_posting_enabled: boolean; database_market_enabled: boolean }

const API_BASE = 'http://127.0.0.1:8000'
const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true'

async function api<T>(path: string, body?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session?.access_token) throw new Error('Your session has expired. Please sign in again.')
  const response = await fetch(API_BASE + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${data.session.access_token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  const result = await response.json().catch(() => ({})) as { detail?: string } & T
  if (!response.ok) throw new Error(result.detail || `Request failed (HTTP ${response.status}).`)
  return result
}

function sampleEvents(): MarketEvent[] {
  const product = { id: '30000000-0000-0000-0000-000000000001', sku: 'DRAGON-RED', product_name: 'Dragon figurine · red' }
  const line = { id: 'demo-line', product_id: product.id, quantity: '2.000', stock_unit: 'each', product }
  return [{
    id: 'demo-event', event_name: 'Synthetic Sunday Market', event_date: '2026-11-15', venue: 'Sample venue', status: 'open',
    sales: [{ id: 'demo-sale-approved', status: 'approved', lines: [line] }],
    allocations: [{ product_id: product.id, reserved_quantity: '12.000', sold_quantity: '2.000', released_quantity: '0.000', stock_unit: 'each', product }],
  }]
}

function parseCents(input: string): bigint | null {
  const value = input.trim()
  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(value)) return null
  const [whole, fraction = ''] = value.split('.')
  return BigInt(whole) * 100n + BigInt((fraction + '00').slice(0, 2))
}

function formatCents(value: bigint) {
  const absolute = value < 0n ? -value : value
  return `${value < 0n ? '−' : ''}$${absolute / 100n}.${String(absolute % 100n).padStart(2, '0')}`
}

function formatVariance(value: string) {
  const text = value.trim()
  const negative = text.startsWith('-') || text.startsWith('−')
  const parsed = parseCents(negative ? text.slice(1) : text)
  return parsed === null ? value : formatCents(negative ? -parsed : parsed)
}

function addQuantities(values: string[]) {
  const total = values.reduce((sum, value) => {
    const [whole, fraction = ''] = value.split('.')
    return sum + BigInt(whole || '0') * 1000n + BigInt((fraction + '000').slice(0, 3))
  }, 0n)
  return `${total / 1000n}.${String(total % 1000n).padStart(3, '0')}`
}

function fromDemoCloseout(row: DemoMarketCloseout): Reconciliation {
  return { ...row, business_id: undefined, created_by: undefined }
}

export default function MarketReconciliation({ business }: { business: BusinessContext }) {
  const root = `/api/business/${encodeURIComponent(business.id)}/market`
  const [events, setEvents] = useState<MarketEvent[]>(() => {
    if (!DEMO_MODE) return []
    const saved = readDemoMarketState<MarketEvent, Record<string, unknown>>().events
    return saved.length ? saved : sampleEvents()
  })
  const [reconciliations, setReconciliations] = useState<Reconciliation[]>(() => {
    if (!DEMO_MODE) return []
    return [getDemoCloseout('demo-event')].filter((row): row is DemoMarketCloseout => row !== null).map(fromDemoCloseout)
  })
  const [status, setStatus] = useState<Status>(() => DEMO_MODE
    ? { enabled: true, feature_enabled: true, inventory_posting_enabled: true, database_market_enabled: true }
    : { enabled: false, feature_enabled: false, inventory_posting_enabled: false, database_market_enabled: false })
  const [eventId, setEventId] = useState('')
  const [reportedSales, setReportedSales] = useState('')
  const [cashTakings, setCashTakings] = useState('')
  const [eftposTakings, setEftposTakings] = useState('')
  const [eftposFees, setEftposFees] = useState('0.00')
  const [varianceReason, setVarianceReason] = useState('')
  const [closeReason, setCloseReason] = useState('')
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null)
  const [loading, setLoading] = useState(!DEMO_MODE)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const selectedEvent = events.find(event => event.id === eventId) ?? null
  const pendingSales = selectedEvent?.sales.filter(sale => sale.status === 'pending').length ?? 0
  const currentCloseout = selectedEvent ? reconciliations.find(row => row.event_id === selectedEvent.id) : null
  const soldProducts = useMemo(() => {
    if (!selectedEvent) return []
    const totals = new Map<string, { product: Product; quantities: string[]; unit: string }>()
    for (const sale of selectedEvent.sales.filter(row => row.status === 'approved')) {
      for (const line of sale.lines) {
        const current = totals.get(line.product_id) ?? { product: line.product, quantities: [], unit: line.stock_unit }
        current.quantities.push(line.quantity)
        totals.set(line.product_id, current)
      }
    }
    return [...totals.entries()].map(([productId, row]) => ({
      productId, product: row.product, quantity: addQuantities(row.quantities), unit: row.unit,
    })).sort((a, b) => (a.product?.sku ?? '').localeCompare(b.product?.sku ?? ''))
  }, [selectedEvent])

  const salesCents = parseCents(reportedSales)
  const cashCents = parseCents(cashTakings)
  const eftposCents = parseCents(eftposTakings)
  const feesCents = parseCents(eftposFees)
  const varianceCents = salesCents !== null && cashCents !== null && eftposCents !== null
    ? salesCents - cashCents - eftposCents : null
  const inputsValid = salesCents !== null && cashCents !== null && eftposCents !== null && feesCents !== null
    && feesCents <= eftposCents && (varianceCents === 0n || varianceReason.trim().length >= 3)
    && closeReason.trim().length >= 3
  const canClose = business.role === 'owner' && status.enabled && selectedEvent?.status === 'open'
    && !currentCloseout && pendingSales === 0 && inputsValid && !saving

  useEffect(() => {
    if (DEMO_MODE) {
      const saved = readDemoMarketState<MarketEvent, Record<string, unknown>>().events
      const available = saved.length ? saved : sampleEvents()
      setEvents(available)
      setEventId(current => available.some(event => event.id === current) ? current : available.find(event => event.status === 'open')?.id ?? available[0]?.id ?? '')
      setLoading(false)
      return
    }
    let active = true
    async function load() {
      setLoading(true)
      setError('')
      try {
        const [statusResult, eventResult, reconciliationResult] = await Promise.all([
          api<Status>(root + '/status'),
          api<{ events: MarketEvent[] }>(root + '/events'),
          api<{ reconciliations: Reconciliation[] }>(root + '/reconciliations'),
        ])
        if (!active) return
        setStatus(statusResult)
        setEvents(eventResult.events)
        setReconciliations(reconciliationResult.reconciliations)
        setEventId(current => eventResult.events.some(event => event.id === current) ? current : eventResult.events.find(event => event.status === 'open')?.id ?? eventResult.events[0]?.id ?? '')
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : 'Unable to load market reconciliation data.')
      } finally { if (active) setLoading(false) }
    }
    void load()
    return () => { active = false }
  }, [root])

  async function closeEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedEvent || !canClose) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const key = idempotencyKey ?? crypto.randomUUID()
      setIdempotencyKey(key)
      if (DEMO_MODE) {
        const saved = saveDemoCloseout({
          event_id: selectedEvent.id, event_name: selectedEvent.event_name, event_date: selectedEvent.event_date,
          reported_sales: reportedSales, cash_takings: cashTakings, eftpos_takings: eftposTakings,
          eftpos_fees: eftposFees, variance: (varianceCents ?? 0n) < 0n ? `-${formatCents(-(varianceCents ?? 0n)).slice(1)}` : formatCents(varianceCents ?? 0n).slice(1), variance_reason: varianceReason.trim(), close_reason: closeReason.trim(),
        })
        const updated = events.map(event => event.id !== selectedEvent.id ? event : {
          ...event, status: 'closed', allocations: event.allocations.map(allocation => {
            const reserved = Number(allocation.reserved_quantity)
            const sold = Number(allocation.sold_quantity)
            return { ...allocation, released_quantity: Math.max(0, reserved - sold).toFixed(3) }
          }),
        })
        const stock = readDemoMarketState<MarketEvent, Record<string, unknown>>().stock
        saveDemoMarketState(updated, stock)
        setEvents(updated)
        setReconciliations(current => [fromDemoCloseout(saved), ...current])
      } else {
        const result = await api<{ reconciliation: Reconciliation; replayed: boolean }>(root + `/events/${encodeURIComponent(selectedEvent.id)}/closeout`, {
          reported_sales: reportedSales, cash_takings: cashTakings, eftpos_takings: eftposTakings,
          eftpos_fees: eftposFees, variance_reason: varianceReason.trim() || null,
          close_reason: closeReason.trim(), idempotency_key: key,
        })
        const saved = {
          ...result.reconciliation, event_name: selectedEvent.event_name, event_date: selectedEvent.event_date,
          variance: result.reconciliation.variance_amount ?? '0.00', closed_at: result.reconciliation.created_at ?? new Date().toISOString(),
        }
        setReconciliations(current => [saved, ...current.filter(row => row.id !== saved.id)])
        setEvents(current => current.map(event => event.id === selectedEvent.id ? { ...event, status: 'closed' } : event))
      }
      setNotice('Market reconciled and closed. No payment or accounting entry was created.')
      setIdempotencyKey(null)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to close this market event.')
    } finally { setSaving(false) }
  }

  function changeAmount(setter: (value: string) => void, value: string) {
    setter(value)
    setIdempotencyKey(null)
  }

  return (
    <div className="market-recon-page">
      <header className="market-recon-heading">
        <div><p className="market-recon-eyebrow">MOD 2 · POS &amp; BUSINESS TRANSACTIONS</p>
          <h2>Market reconciliation</h2>
          <p>Review approved products sold, compare POS gross sales to cash and EFTPOS, record fees and explain any variance.</p>
        </div>
        <span className="market-recon-chip"><Store size={16} /> {DEMO_MODE ? 'Synthetic demo' : 'Market closeout'}</span>
      </header>
      <div className="market-recon-note" role="note"><strong>Manual closeout.</strong> Product quantities come from separately approved market sales. Enter the totals from your POS summary. EFTPOS fees are kept separate. This does not create a payment, bank transaction or accounting entry.</div>
      <MarketEventCloseWorksheet />
      {DEMO_MODE && <div className="market-recon-demo">Synthetic event and totals only. Changes stay in this browser and do not affect business records.</div>}
      {!status.enabled && !DEMO_MODE && <div className="market-recon-warning">Market closeout is locked until the API feature flag and both database posting gates are enabled for a tested environment.</div>}
      {error && <div className="market-recon-error" role="alert">{error}</div>}
      {notice && <div className="market-recon-success" role="status"><CheckCircle2 size={18} />{notice}</div>}

      <section className="market-recon-panel">
        <div className="market-recon-panel-heading"><div><h3>Choose event</h3><p>{loading ? 'Loading market events…' : `${events.length} event${events.length === 1 ? '' : 's'}`}</p></div>
          {!DEMO_MODE && <button type="button" onClick={() => window.location.reload()} aria-label="Refresh market data"><RefreshCw size={16} />Refresh</button>}
        </div>
        <label className="market-recon-event-label">Market event<select value={eventId} onChange={event => { setEventId(event.target.value); setIdempotencyKey(null) }} disabled={loading}>
          <option value="">Select an event</option>{events.map(item => <option key={item.id} value={item.id}>{item.event_name} · {item.event_date} · {item.status}</option>)}
        </select></label>
        {events.length === 0 && !loading && <p className="market-recon-empty">Create a market event first in Market POS.</p>}
      </section>

      {selectedEvent && <>
        <section className="market-recon-panel">
          <div className="market-recon-panel-heading"><div><h3>Products sold</h3><p>{selectedEvent.event_name} · {selectedEvent.event_date}{selectedEvent.venue ? ` · ${selectedEvent.venue}` : ''}</p></div><span className={`market-recon-state ${currentCloseout ? 'closed' : ''}`}>{currentCloseout ? 'Reconciled' : selectedEvent.status}</span></div>
          {pendingSales > 0 && <div className="market-recon-warning">{pendingSales} sale{pendingSales === 1 ? '' : 's'} still need review in Market POS. The Owner may approve their own entry; other sales need a different Owner/Admin reviewer.</div>}
          <div className="market-recon-table-wrap"><table><thead><tr><th>SKU</th><th>Product</th><th>Quantity sold</th><th>Unit</th></tr></thead><tbody>
            {soldProducts.length ? soldProducts.map(row => <tr key={row.productId}><td>{row.product?.sku ?? 'Archived product'}</td><td>{row.product?.product_name ?? 'Product name unavailable'}</td><td>{row.quantity}</td><td>{row.unit}</td></tr>) : <tr><td colSpan={4}>No approved product sales recorded for this event.</td></tr>}
          </tbody></table></div>
          <p className="market-recon-footnote">Pending and rejected sales are excluded. Quantity history remains linked to the product SKU.</p>
        </section>

        {currentCloseout ? <section className="market-recon-panel">
          <div className="market-recon-panel-heading"><div><h3>Saved reconciliation</h3><p>Closed {new Date(currentCloseout.closed_at).toLocaleString()}</p></div></div>
          <div className="market-recon-total-grid">
            <div><span>POS gross sales</span><strong>${currentCloseout.reported_sales}</strong></div>
            <div><span>Cash</span><strong>${currentCloseout.cash_takings}</strong></div>
            <div><span>EFTPOS gross</span><strong>${currentCloseout.eftpos_takings}</strong></div>
            <div><span>EFTPOS fees</span><strong>${currentCloseout.eftpos_fees}</strong></div>
            <div><span>Variance</span><strong>{formatVariance(currentCloseout.variance)}</strong></div>
          </div>
          {currentCloseout.variance_reason && <p className="market-recon-footnote">Variance note: {currentCloseout.variance_reason}</p>}
          <p className="market-recon-footnote">Closeout note: {currentCloseout.close_reason}</p>
        </section> : <form className="market-recon-panel" onSubmit={event => void closeEvent(event)}>
          <div className="market-recon-panel-heading"><div><h3>Cash and EFTPOS closeout</h3><p>Enter gross sales and tender totals from the market POS report.</p></div></div>
          <div className="market-recon-fields">
            <label>POS gross sales (AUD)<input inputMode="decimal" required value={reportedSales} onChange={event => changeAmount(setReportedSales, event.target.value)} placeholder="0.00" /></label>
            <label>Cash takings (AUD)<input inputMode="decimal" required value={cashTakings} onChange={event => changeAmount(setCashTakings, event.target.value)} placeholder="0.00" /></label>
            <label>EFTPOS gross takings (AUD)<input inputMode="decimal" required value={eftposTakings} onChange={event => changeAmount(setEftposTakings, event.target.value)} placeholder="0.00" /></label>
            <label>EFTPOS fees (AUD)<input inputMode="decimal" required value={eftposFees} onChange={event => changeAmount(setEftposFees, event.target.value)} placeholder="0.00" /></label>
          </div>
          <div className="market-recon-calculation">
            <span>Total tenders: {cashCents !== null && eftposCents !== null ? formatCents(cashCents + eftposCents) : '—'}</span>
            <span>Net EFTPOS after fees: {eftposCents !== null && feesCents !== null && feesCents <= eftposCents ? formatCents(eftposCents - feesCents) : '—'}</span>
            <strong>Variance (POS sales − cash − EFTPOS): {varianceCents === null ? '—' : formatCents(varianceCents)}</strong>
          </div>
          {varianceCents !== null && varianceCents !== 0n && <label className="market-recon-wide">Explain the variance<input required minLength={3} maxLength={500} value={varianceReason} onChange={event => { setVarianceReason(event.target.value); setIdempotencyKey(null) }} placeholder="Short till, overage, or other reason" /></label>}
          <label className="market-recon-wide">Closeout note<input required minLength={3} maxLength={500} value={closeReason} onChange={event => { setCloseReason(event.target.value); setIdempotencyKey(null) }} placeholder="For example, checked against the POS end-of-day summary" /></label>
          {selectedEvent.status === 'closed' && <div className="market-recon-warning">This event is already closed, but no matching closeout is available in this view.</div>}
          {business.role !== 'owner' && !DEMO_MODE && <div className="market-recon-warning">The Owner closes market events.</div>}
          <button className="market-recon-submit" type="submit" disabled={!canClose}>{saving ? 'Saving closeout…' : 'Reconcile and close event'}</button>
        </form>}
      </>}

      <section className="market-recon-panel"><div className="market-recon-panel-heading"><div><h3>Recent market reconciliations</h3><p>Cash and EFTPOS totals are retained as a non-posting event record.</p></div></div>
        {reconciliations.length ? <div className="market-recon-table-wrap"><table><thead><tr><th>Event</th><th>POS sales</th><th>Cash</th><th>EFTPOS</th><th>Fees</th><th>Variance</th></tr></thead><tbody>
          {reconciliations.map(row => <tr key={row.id}><td>{row.event_name}<small>{row.event_date}</small></td><td>${row.reported_sales}</td><td>${row.cash_takings}</td><td>${row.eftpos_takings}</td><td>${row.eftpos_fees}</td><td>{formatVariance(row.variance)}</td></tr>)}
        </tbody></table></div> : <p className="market-recon-empty">No market closeouts yet.</p>}
      </section>
    </div>
  )
}
