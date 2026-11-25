import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { ClipboardList, LoaderCircle, Plus, RefreshCw, X } from 'lucide-react'
import type { BusinessContext } from './AuthGate'
import { supabase } from '../lib/supabase'
import { saveDraftThenRefresh } from '../lib/procurementPlanDrafts'
import './ProcurementPlanDrafts.css'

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
type SupplierItemsResponse = { supplier_items: SupplierItem[]; limit: number; offset: number; next_offset: number; has_more: boolean }
type DraftLineInput = { client_id: string; supplier_product_id: string; purchase_quantity: string }
type SavedLine = {
  id: string
  line_number: number
  supplier_name_snapshot: string
  product_sku_snapshot: string
  product_name_snapshot: string
  supplier_item_code_snapshot: string | null
  supplier_product_name_snapshot: string | null
  purchase_quantity: string
  purchase_unit_snapshot: string
  inventory_unit_snapshot: string
  units_per_purchase_unit_snapshot: string
  planned_inventory_quantity: string
}
type PlanDraft = { id: string; created_by: string; created_at: string; lines: SavedLine[] }
type PlanResponse = { plan_drafts: PlanDraft[]; limit: number; offset: number; has_more: boolean }

const BASE = 'http://127.0.0.1:8000'
const ITEM_PAGE_SIZE = 50
const PLAN_PAGE_SIZE = 10
const QUANTITY_INPUT = /^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/
const emptyLine = (): DraftLineInput => ({ client_id: crypto.randomUUID(), supplier_product_id: '', purchase_quantity: '1' })

function decimalProduct(left: string, right: string) {
  const [leftWhole, leftFraction = ''] = left.split('.')
  const [rightWhole, rightFraction = ''] = right.split('.')
  const value = BigInt(`${leftWhole}${leftFraction}`) * BigInt(`${rightWhole}${rightFraction}`)
  const scale = leftFraction.length + rightFraction.length
  if (scale === 0) return value.toString()
  const digits = value.toString().padStart(scale + 1, '0')
  const whole = digits.slice(0, -scale)
  const fraction = digits.slice(-scale).replace(/0+$/, '')
  return fraction ? `${whole}.${fraction}` : whole
}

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

function formatTimestamp(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

export default function ProcurementPlanDrafts({ business }: { business: BusinessContext }) {
  const [items, setItems] = useState<SupplierItem[]>([])
  const [plans, setPlans] = useState<PlanDraft[]>([])
  const [lines, setLines] = useState<DraftLineInput[]>([emptyLine()])
  const [itemSearch, setItemSearch] = useState('')
  const [itemOffset, setItemOffset] = useState(0)
  const [itemHasMore, setItemHasMore] = useState(false)
  const [planOffset, setPlanOffset] = useState(0)
  const [planHasMore, setPlanHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingItems, setLoadingItems] = useState(false)
  const [loadingPlans, setLoadingPlans] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null)

  const root = `/api/business/${encodeURIComponent(business.id)}/purchasing`
  const canManage = business.role === 'owner'
  const itemById = useMemo(() => new Map(items.map(item => [item.id, item])), [items])
  const selectedIds = useMemo(() => new Set(lines.map(line => line.supplier_product_id).filter(Boolean)), [lines])
  const normalizedSearch = itemSearch.trim().toLocaleLowerCase()
  const filteredItems = useMemo(() => items.filter(item => {
    if (!normalizedSearch) return true
    return [item.supplier_name, item.supplier_item_code, item.supplier_product_name, item.sku, item.product_name]
      .some(value => value?.toLocaleLowerCase().includes(normalizedSearch))
  }), [items, normalizedSearch])

  async function loadSupplierItems(startAt: number, append: boolean) {
    const query = new URLSearchParams({ limit: String(ITEM_PAGE_SIZE), offset: String(startAt) })
    const result = await api<SupplierItemsResponse>(`${root}/supplier-items?${query}`)
    setItems(current => append ? [...current, ...result.supplier_items] : result.supplier_items)
    setItemOffset(result.next_offset)
    setItemHasMore(result.has_more)
  }

  async function loadPlans(startAt = 0, append = false) {
    const query = new URLSearchParams({ limit: String(PLAN_PAGE_SIZE), offset: String(startAt) })
    const result = await api<PlanResponse>(`${root}/plans?${query}`)
    setPlans(current => append ? [...current, ...result.plan_drafts] : result.plan_drafts)
    setPlanOffset(result.offset + result.plan_drafts.length)
    setPlanHasMore(result.has_more)
  }

  useEffect(() => {
    let active = true
    async function load() {
      if (!canManage) { setLoading(false); return }
      setLoading(true)
      setError('')
      try {
        const [itemQuery, planQuery] = await Promise.all([
          api<SupplierItemsResponse>(`${root}/supplier-items?limit=${ITEM_PAGE_SIZE}&offset=0`),
          api<PlanResponse>(`${root}/plans?limit=${PLAN_PAGE_SIZE}&offset=0`),
        ])
        if (!active) return
        setItems(itemQuery.supplier_items)
        setItemOffset(itemQuery.next_offset)
        setItemHasMore(itemQuery.has_more)
        setPlans(planQuery.plan_drafts)
        setPlanOffset(planQuery.plan_drafts.length)
        setPlanHasMore(planQuery.has_more)
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : 'Unable to load procurement planning.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [business.id, canManage, root])

  function changeLine(clientId: string, changes: Partial<DraftLineInput>) {
    setLines(current => current.map(line => line.client_id === clientId ? { ...line, ...changes } : line))
    setIdempotencyKey(null)
    setError('')
    setNotice('')
  }

  async function createDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canManage || saving || lines.length === 0 || lines.length > 100) return
    if (lines.some(line => !itemById.has(line.supplier_product_id) || !QUANTITY_INPUT.test(line.purchase_quantity) || /^0(?:\.0{1,6})?$/.test(line.purchase_quantity))) {
      setError('Choose an active supplier item and enter a positive quantity with up to six decimal places for every line.')
      return
    }
    if (selectedIds.size !== lines.length) {
      setError('Each supplier item can appear only once in a plan. Combine quantities on the same line.')
      return
    }
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const requestKey = idempotencyKey ?? crypto.randomUUID()
      setIdempotencyKey(requestKey)
      const outcome = await saveDraftThenRefresh(
        () => api<{ plan_draft: { plan_draft_id: string; replayed: boolean } }>(`${root}/plans`, {
          idempotency_key: requestKey,
          lines: lines.map(line => ({ supplier_product_id: line.supplier_product_id, purchase_quantity: line.purchase_quantity })),
        }),
        () => loadPlans(),
      )
      setLines([emptyLine()])
      setIdempotencyKey(null)
      setNotice(!outcome.refreshed
        ? 'Procurement planning draft saved, but the saved draft list could not refresh. Use Refresh to reload it.'
        : outcome.result.plan_draft.replayed
        ? 'This procurement plan was already saved. No duplicate was created.'
        : 'Procurement planning draft saved. No purchase order, stock, or money changed.')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to save procurement planning draft.')
    } finally {
      setSaving(false)
    }
  }

  async function loadMoreItems() {
    if (loadingItems || !itemHasMore) return
    setLoadingItems(true)
    setError('')
    try { await loadSupplierItems(itemOffset, true) }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Unable to load more supplier items.') }
    finally { setLoadingItems(false) }
  }

  async function loadMorePlans() {
    if (loadingPlans || !planHasMore) return
    setLoadingPlans(true)
    setError('')
    try { await loadPlans(planOffset, true) }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Unable to load more procurement plans.') }
    finally { setLoadingPlans(false) }
  }

  async function refresh() {
    setLoading(true)
    setError('')
    try {
      await Promise.all([loadSupplierItems(0, false), loadPlans(0, false)])
      setNotice('Procurement planning refreshed.')
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Unable to refresh procurement planning.') }
    finally { setLoading(false) }
  }

  if (!canManage) return (
    <section className="procurement-plans" aria-labelledby="procurement-plans-title">
      <h2 id="procurement-plans-title">Procurement planning drafts</h2>
      <p className="procurement-message error" role="alert">Owner access is required. Purchase approval and receipt permissions have not been defined.</p>
    </section>
  )

  return (
    <section className="procurement-plans" aria-labelledby="procurement-plans-title">
      <header className="procurement-heading">
        <div>
          <p className="procurement-eyebrow">PURCHASING / PLANNING ONLY</p>
          <h2 id="procurement-plans-title">Procurement planning drafts</h2>
          <p>Collect proposed quantities using the active supplier item catalogue and its recorded unit conversions.</p>
        </div>
        <span className="procurement-badge"><ClipboardList size={15} /> Draft only</span>
      </header>
      <div className="procurement-notice" role="note">
        A saved plan is not a purchase order and is not sent to a supplier. It records no price, tax, approval, receipt, payable, stock movement, or accounting entry. Each line snapshots the supplier item and conversion so later catalogue edits do not change this draft.
      </div>
      {error && <p className="procurement-message error" role="alert">{error}</p>}
      {notice && <p className="procurement-message success" role="status">{notice}</p>}

      {loading ? <p className="procurement-muted" role="status"><LoaderCircle size={16} /> Loading procurement plans…</p> : (
        <>
          <form className="procurement-form" onSubmit={event => void createDraft(event)}>
            <div className="procurement-section-title">
              <div><h3>New planning draft</h3><span>No supplier order is created or transmitted.</span></div>
              <button className="procurement-button secondary" type="button" onClick={() => void refresh()} disabled={saving}><RefreshCw size={15} /> Refresh</button>
            </div>
            <label className="procurement-search">Filter loaded supplier items
              <input value={itemSearch} onChange={event => setItemSearch(event.target.value)} placeholder="Supplier, item code, SKU, or product" disabled={saving} />
            </label>
            {items.length === 0 ? (
              <p className="procurement-muted">No active supplier item references are available. Add them in Supplier Product Catalog before planning.</p>
            ) : (
              <div className="procurement-lines">
                {lines.map((line, index) => {
                  const selected = itemById.get(line.supplier_product_id)
                  const quantityValid = QUANTITY_INPUT.test(line.purchase_quantity) && !/^0(?:\.0{1,6})?$/.test(line.purchase_quantity)
                  return <div className="procurement-line" key={line.client_id}>
                    <div className="procurement-line-header"><strong>Line {index + 1}</strong>{lines.length > 1 && <button className="procurement-remove" type="button" onClick={() => { setLines(current => current.filter(item => item.client_id !== line.client_id)); setIdempotencyKey(null) }} disabled={saving} aria-label={`Remove line ${index + 1}`}><X size={15} /> Remove</button>}</div>
                    <div className="procurement-fields">
                      <label>Supplier item
                        <select value={line.supplier_product_id} required disabled={saving || items.length === 0} onChange={event => changeLine(line.client_id, { supplier_product_id: event.target.value })}>
                          <option value="">Choose supplier item</option>
                          {filteredItems.filter(item => item.id === line.supplier_product_id || !selectedIds.has(item.id)).map(item => (
                            <option value={item.id} key={item.id}>{item.supplier_name} · {item.sku} · {item.supplier_product_name || item.supplier_item_code || item.product_name}</option>
                          ))}
                        </select>
                      </label>
                      <label>Quantity to plan ({selected?.purchase_unit ?? 'purchase unit'})
                        <input type="text" inputMode="decimal" autoComplete="off" maxLength={19} pattern="[0-9]+(\.[0-9]{1,6})?" value={line.purchase_quantity} aria-invalid={!quantityValid} disabled={saving} onChange={event => changeLine(line.client_id, { purchase_quantity: event.target.value })} required />
                      </label>
                    </div>
                    {selected && <p className="procurement-line-preview">{selected.supplier_name} · {selected.sku} — {selected.product_name}<br /><span>1 {selected.purchase_unit} = {selected.units_per_purchase_unit} {selected.inventory_unit}</span>{quantityValid && <strong>Planned quantity: {decimalProduct(line.purchase_quantity, selected.units_per_purchase_unit)} {selected.inventory_unit}</strong>}</p>}
                  </div>
                })}
              </div>
            )}
            {itemHasMore && <button className="procurement-button secondary" type="button" onClick={() => void loadMoreItems()} disabled={loadingItems || saving}><LoaderCircle className={loadingItems ? 'procurement-spin' : ''} size={15} />{loadingItems ? 'Loading…' : 'Load more supplier items'}</button>}
            <div className="procurement-actions">
              <button className="procurement-button secondary" type="button" onClick={() => { setLines(current => current.length >= 100 ? current : [...current, emptyLine()]); setIdempotencyKey(null) }} disabled={saving || lines.length >= 100 || items.length === 0}><Plus size={15} /> Add line</button>
              <button className="procurement-button primary" type="submit" disabled={saving || lines.length === 0 || items.length === 0}>{saving ? <LoaderCircle className="procurement-spin" size={15} /> : <ClipboardList size={15} />}{saving ? 'Saving…' : 'Save planning draft'}</button>
            </div>
          </form>

          <div className="procurement-list">
            <div className="procurement-section-title"><div><h3>Saved planning drafts</h3><span>{plans.length} shown · immutable after save</span></div></div>
            {plans.length === 0 ? <div className="procurement-empty">No procurement planning drafts yet.</div> : plans.map(plan => (
              <article className="procurement-card" key={plan.id}>
                <header><div><strong>Draft {plan.id.slice(0, 8)}</strong><small>Created {formatTimestamp(plan.created_at)}</small></div><span>{plan.lines.length} {plan.lines.length === 1 ? 'line' : 'lines'}</span></header>
                <div className="procurement-table-wrap"><table>
                  <thead><tr><th>Supplier</th><th>Product</th><th>Planned purchase</th><th>Converted planning quantity</th></tr></thead>
                  <tbody>{plan.lines.map(line => (
                    <tr key={line.id}>
                      <td><strong>{line.supplier_name_snapshot}</strong><small>{line.supplier_product_name_snapshot || line.supplier_item_code_snapshot || 'Supplier item'}</small></td>
                      <td><strong>{line.product_sku_snapshot}</strong><small>{line.product_name_snapshot}</small></td>
                      <td>{line.purchase_quantity} {line.purchase_unit_snapshot}</td>
                      <td>{line.planned_inventory_quantity} {line.inventory_unit_snapshot}<small>{line.units_per_purchase_unit_snapshot} per purchase unit</small></td>
                    </tr>
                  ))}</tbody>
                </table></div>
                <p className="procurement-card-footnote">Planning record only. No order sent; no stock or money changed.</p>
              </article>
            ))}
            {planHasMore && <button className="procurement-button secondary centered" type="button" onClick={() => void loadMorePlans()} disabled={loadingPlans}><LoaderCircle className={loadingPlans ? 'procurement-spin' : ''} size={15} />{loadingPlans ? 'Loading…' : 'Load older planning drafts'}</button>}
          </div>
        </>
      )}
    </section>
  )
}
