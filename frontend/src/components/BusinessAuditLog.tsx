import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, History, RefreshCw } from 'lucide-react'
import type { BusinessContext } from './AuthGate'
import { supabase } from '../lib/supabase'
import './BusinessAuditLog.css'

type EntityType = 'product' | 'supplier' | 'customer' | 'stock_movement' | 'sales_order' | 'stocktake' | 'product_recipe' | 'production_plan' | 'procurement_plan' | 'accounting_account' | 'journal_draft' | 'supplier_product'
type AuditEvent = {
  id: number
  actor_user_id: string | null
  entity_type: EntityType
  entity_id: string
  action: string
  changed_fields: string[]
  created_at: string
}
type AuditResponse = { events: AuditEvent[]; limit: number; offset: number; has_more: boolean }
type Filter = '' | EntityType

const BASE = 'http://127.0.0.1:8000'
const PAGE_SIZE = 50
const labels: Record<EntityType, string> = {
  product: 'Product',
  supplier: 'Supplier',
  customer: 'Customer',
  stock_movement: 'Stock movement',
  sales_order: 'Sales order',
  stocktake: 'Stocktake',
  product_recipe: 'Product recipe',
  production_plan: 'Production plan',
  procurement_plan: 'Procurement plan',
  accounting_account: 'Accounting account',
  journal_draft: 'Journal draft',
  supplier_product: 'Supplier item',
}

async function api<T>(path: string): Promise<T> {
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session) throw new Error('Your session has expired. Please sign in again.')
  const response = await fetch(`${BASE}${path}`, {
    headers: { Authorization: `Bearer ${data.session.access_token}` },
  })
  if (!response.ok) {
    let message = `Request failed (HTTP ${response.status})`
    try {
      const result: { detail?: string } = await response.json()
      if (result.detail) message = result.detail
    } catch { /* use status message */ }
    throw new Error(message)
  }
  return await response.json() as T
}

function formatTimestamp(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

export default function BusinessAuditLog({ business }: { business: BusinessContext }) {
  const [events, setEvents] = useState<AuditEvent[]>([])
  const [filter, setFilter] = useState<Filter>('')
  const [page, setPage] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [loadedPath, setLoadedPath] = useState('')
  const [loadError, setLoadError] = useState<{ path: string; message: string } | null>(null)
  const [refreshVersion, setRefreshVersion] = useState(0)
  const offset = page * PAGE_SIZE
  const query = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) })
  if (filter) query.set('entity_type', filter)
  const path = `/api/business/${business.id}/audit-log?${query.toString()}`
  const requestKey = `${path}|${refreshVersion}`
  const loading = loadedPath !== requestKey
  const error = loadError?.path === requestKey ? loadError.message : ''

  useEffect(() => {
    let active = true
    api<AuditResponse>(path)
      .then(result => {
        if (!active) return
        setEvents(result.events)
        setHasMore(result.has_more)
      })
      .catch(reason => {
        if (!active) return
        setEvents([])
        setHasMore(false)
        setLoadError({ path: requestKey, message: reason instanceof Error ? reason.message : 'Could not load business audit history.' })
      })
      .finally(() => { if (active) setLoadedPath(requestKey) })
    return () => { active = false }
  }, [path, requestKey])

  function changeFilter(value: Filter) {
    setPage(0)
    setFilter(value)
  }

  return (
    <section className="bal-root" aria-labelledby="bal-title">
      <header className="bal-heading">
        <div>
          <p className="bal-eyebrow">ADMINISTRATION / BUSINESS HISTORY</p>
          <h2 id="bal-title">Business audit log</h2>
          <p className="bal-muted">Recent product, supplier, customer, stock, order, recipe, procurement, production, and accounting history for {business.name}.</p>
        </div>
        <div className="bal-badge"><History size={16} /> Owner access</div>
      </header>

      <div className="bal-panel">
        <div className="bal-toolbar">
          <label htmlFor="bal-entity-filter">Entity type</label>
          <select id="bal-entity-filter" value={filter} onChange={event => changeFilter(event.target.value as Filter)}>
            <option value="">All entities</option>
            <option value="product">Products</option>
            <option value="supplier">Suppliers</option>
            <option value="customer">Customers</option>
            <option value="stock_movement">Stock movements</option>
            <option value="sales_order">Sales orders</option>
            <option value="stocktake">Stocktakes</option>
            <option value="product_recipe">Product recipes</option>
            <option value="production_plan">Production plans</option>
            <option value="procurement_plan">Procurement plans</option>
            <option value="accounting_account">Accounting accounts</option>
            <option value="journal_draft">Journal drafts</option>
            <option value="supplier_product">Supplier items</option>
          </select>
          <button className="bal-button" type="button" onClick={() => setRefreshVersion(current => current + 1)} disabled={loading}>
            <RefreshCw size={15} /> Refresh
          </button>
          <span className="bal-page-label">Page {page + 1}</span>
        </div>

        {error && <div className="bal-message bal-error" role="alert">{error}</div>}
        {loading ? <p className="bal-muted" role="status">Loading audit history…</p> : !error && events.length === 0 ? (
          <div className="bal-empty"><History size={22} /><p>No matching audit events.</p></div>
        ) : !error && (
          <div className="bal-table-wrap">
            <table className="bal-table">
              <thead><tr><th>When</th><th>Action</th><th>Entity</th><th>Changed fields</th><th>Actor ID</th></tr></thead>
              <tbody>{events.map(event => (
                <tr key={event.id}>
                  <td><time dateTime={event.created_at}>{formatTimestamp(event.created_at)}</time></td>
                  <td><span className="bal-action">{event.action.replaceAll('_', ' ')}</span></td>
                  <td><span>{labels[event.entity_type] ?? event.entity_type}</span><small>{event.entity_id}</small></td>
                  <td>{event.changed_fields.length ? event.changed_fields.map(field => field.replaceAll('_', ' ')).join(', ') : '—'}</td>
                  <td className="bal-actor">{event.actor_user_id ?? 'System'}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}

        <div className="bal-pagination">
          <button className="bal-button" type="button" onClick={() => setPage(current => Math.max(0, current - 1))} disabled={loading || page === 0}>
            <ChevronLeft size={15} /> Previous
          </button>
          <button className="bal-button" type="button" onClick={() => setPage(current => current + 1)} disabled={loading || !hasMore}>
            Next <ChevronRight size={15} />
          </button>
        </div>
      </div>
      <p className="bal-footnote">Audit snapshots and field values are hidden. This view displays only changed-field names.</p>
    </section>
  )
}
