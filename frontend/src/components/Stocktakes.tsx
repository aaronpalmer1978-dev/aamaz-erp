import { useCallback, useEffect, useMemo, useState } from 'react'
import type { BusinessContext } from './AuthGate'
import { supabase } from '../lib/supabase'
import './Stocktakes.css'

type Product = { id: string; sku: string; product_name: string; inventory_item_id: string; is_active: boolean }
type StocktakeLine = {
  id: string
  product_id: string
  opening_quantity: string
  stock_unit: string | null
  counted_quantity: string | null
  baseline_quantity: string | null
  baseline_revision: number | null
  count_recorded_at: string | null
  is_selected: boolean
  current_quantity: string
  current_revision: number
  stock_changed_after_count: boolean
  movement_count_since_count: number
  variance: string | null
  product: Product | null
}
type StocktakeHeader = {
  id: string
  status: 'draft' | 'reviewed' | 'posted' | 'closed' | 'cancelled'
  created_at: string
  reviewed_at: string | null
  posted_at: string | null
  closed_at: string | null
  cancelled_at: string | null
}
type ActiveStocktake = StocktakeHeader & { lines: StocktakeLine[] }
type StocktakeResponse = {
  active: ActiveStocktake | null
  history: StocktakeHeader[]
  limit: number
}
type ProductResponse = { products: Product[]; limit: number }
type InventoryStatus = { posting_enabled: boolean }

const API_BASE = 'http://127.0.0.1:8000'

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session) throw new Error('Your session has expired. Please sign in again.')
  const response = await fetch(API_BASE + path, {
    method,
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

export default function Stocktakes({ business }: { business: BusinessContext }) {
  const root = '/api/business/' + business.id + '/inventory'
  const [products, setProducts] = useState<Product[]>([])
  const [active, setActive] = useState<ActiveStocktake | null>(null)
  const [history, setHistory] = useState<StocktakeHeader[]>([])
  const [postingEnabled, setPostingEnabled] = useState(false)
  const [selectedProducts, setSelectedProducts] = useState<string[]>([])
  const [selectedLines, setSelectedLines] = useState<string[]>([])
  const [counts, setCounts] = useState<Record<string, string>>({})
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true)
    try {
      const [productData, takeData, statusData] = await Promise.all([
        request<ProductResponse>(root + '/products'),
        request<StocktakeResponse>(root + '/stocktakes'),
        request<InventoryStatus>(root + '/status'),
      ])
      setProducts(productData.products)
      setActive(takeData.active)
      setHistory(takeData.history)
      setPostingEnabled(statusData.posting_enabled)
      if (takeData.active) {
        setCounts(Object.fromEntries(takeData.active.lines.map(line => [
          line.id, line.counted_quantity ?? '',
        ])))
        setSelectedLines(takeData.active.lines.filter(line => line.is_selected).map(line => line.id))
      } else {
        setCounts({})
        setSelectedLines([])
      }
      setError('')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to load stocktakes')
      throw caught
    } finally {
      setLoading(false)
    }
  }, [root])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load(false).catch(() => undefined)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const filteredProducts = useMemo(() => {
    const seenItems = new Set<string>()
    const oneProductPerPhysicalItem = products.filter(product => {
      if (seenItems.has(product.inventory_item_id)) return false
      seenItems.add(product.inventory_item_id)
      return true
    })
    const term = search.trim().toLocaleLowerCase()
    if (!term) return oneProductPerPhysicalItem
    return oneProductPerPhysicalItem.filter(product =>
      product.sku.toLocaleLowerCase().includes(term)
      || product.product_name.toLocaleLowerCase().includes(term),
    )
  }, [products, search])

  const selectedVarianceLines = active?.lines.filter(line =>
    selectedLines.includes(line.id) && !line.stock_changed_after_count,
  ) ?? []
  const staleSelectedLines = active?.lines.filter(line =>
    selectedLines.includes(line.id) && line.stock_changed_after_count,
  ) ?? []
  const canCount = business.role === 'owner' || business.role === 'admin'
  const isAdmin = business.role === 'admin'

  async function act(action: () => Promise<unknown>) {
    setBusy(true)
    setError('')
    try {
      await action()
      await load()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Stocktake action failed')
    } finally {
      setBusy(false)
    }
  }

  function toggleProduct(productId: string) {
    setSelectedProducts(current => current.includes(productId)
      ? current.filter(id => id !== productId)
      : [...current, productId])
  }

  function toggleLine(line: StocktakeLine) {
    if (line.counted_quantity === null || line.variance === '0.000' || line.stock_changed_after_count) return
    setSelectedLines(current => current.includes(line.id)
      ? current.filter(id => id !== line.id)
      : [...current, line.id])
  }

  async function startStocktake() {
    if (!selectedProducts.length) return
    await act(() => request(root + '/stocktakes', 'POST', {
      product_ids: selectedProducts,
      idempotency_key: crypto.randomUUID(),
    }))
  }

  async function saveCount(line: StocktakeLine) {
    const entry = counts[line.id] ?? ''
    await act(() => request(root + '/stocktakes/' + active?.id + '/lines/' + line.id + '/count', 'POST', {
      counted_quantity: entry.trim() === '' ? null : entry.trim(),
      idempotency_key: crypto.randomUUID(),
    }))
  }

  async function reviewSelection() {
    if (!active || !selectedLines.length) return
    await act(() => request(root + '/stocktakes/' + active.id + '/review', 'POST', {
      selected_line_ids: selectedLines,
      idempotency_key: crypto.randomUUID(),
    }))
  }

  async function postSelection() {
    if (!active) return
    await act(() => request(root + '/stocktakes/' + active.id + '/post', 'POST', {
      idempotency_key: crypto.randomUUID(),
    }))
  }

  async function closeStocktake() {
    if (!active) return
    await act(() => request(root + '/stocktakes/' + active.id + '/close', 'POST', {
      idempotency_key: crypto.randomUUID(),
    }))
  }

  async function cancelStocktake() {
    if (!active) return
    const reason = window.prompt('Reason for cancelling this stocktake')
    if (!reason?.trim()) return
    await act(() => request(root + '/stocktakes/' + active.id + '/cancel', 'POST', {
      reason: reason.trim(),
      idempotency_key: crypto.randomUUID(),
    }))
  }

  return (
    <section className="stocktake-panel" aria-label="Stocktakes">
      <div className="stocktake-heading">
        <div>
          <span className="stock-control-eyebrow">Count and reconcile</span>
          <h3>Stocktake</h3>
          <p>Choose tracked items, save physical counts, then have an Admin review selected variances.</p>
        </div>
        {active && <span className={'stocktake-status ' + active.status}>{active.status.replaceAll('_', ' ')}</span>}
      </div>

      {error && <div className="stocktake-error" role="alert">{error}</div>}
      {!postingEnabled && <div className="stocktake-note" role="status">
        Count entry and review do not change stock. Posting is disabled until the inventory posting gate is enabled.
      </div>}

      {!active ? (
        <div className="stocktake-create">
          {canCount ? (
            <>
              <div className="stocktake-create-heading">
                <div>
                  <strong>Select the inventory items to count</strong>
                  <p>Only the products you select will be included. A blank count remains uncounted; enter 0 for a counted zero.</p>
                </div>
                <input
                  aria-label="Search products to count"
                  placeholder="Search SKU or product"
                  value={search}
                  onChange={event => setSearch(event.target.value)}
                />
              </div>
              <div className="stocktake-product-list">
                {loading ? <p>Loading products…</p> : filteredProducts.map(product => (
                  <label key={product.id}>
                    <input
                      type="checkbox"
                      checked={selectedProducts.includes(product.id)}
                      onChange={() => toggleProduct(product.id)}
                      disabled={busy}
                    />
                    <span><strong>{product.sku}</strong> — {product.product_name}</span>
                  </label>
                ))}
                {!loading && filteredProducts.length === 0 && <p>No active products match this search.</p>}
              </div>
              <div className="stocktake-actions">
                <span>{selectedProducts.length} product{selectedProducts.length === 1 ? '' : 's'} selected</span>
                <button type="button" onClick={() => void startStocktake()} disabled={busy || loading || !selectedProducts.length}>
                  Start stocktake
                </button>
              </div>
            </>
          ) : <p>Only an owner or Admin can start and record a stocktake.</p>}
        </div>
      ) : (
        <>
          <div className="stocktake-session-summary">
            <span>Started {new Date(active.created_at).toLocaleString()}</span>
            <span>{active.lines.length} selected product{active.lines.length === 1 ? '' : 's'}</span>
            {active.reviewed_at && <span>Reviewed {new Date(active.reviewed_at).toLocaleString()}</span>}
            {active.posted_at && <span>Posted {new Date(active.posted_at).toLocaleString()}</span>}
          </div>
          <p className="stocktake-instructions">
            Enter the physical count when counting each item. Saving captures the current system balance and its revision.
            Any later stock movement is shown and blocks review or posting until that item is recounted.
          </p>
          <div className="stocktake-table-wrap">
            <table className="stocktake-table">
              <thead><tr>
                <th>Product</th><th>Unit</th><th>On hand at start</th><th>System at count</th>
                <th>Physical count</th><th>Variance</th><th>Changes since count</th><th>Select variance</th><th>Action</th>
              </tr></thead>
              <tbody>
                {active.lines.map(line => {
                  const selected = selectedLines.includes(line.id)
                  const countSaved = line.counted_quantity !== null
                  return <tr key={line.id} className={line.stock_changed_after_count ? 'stocktake-stale' : ''}>
                    <td><strong>{line.product?.sku ?? line.product_id}</strong><small>{line.product?.product_name ?? 'Product unavailable'}</small></td>
                    <td>{line.stock_unit ?? 'Unit not recorded'}</td>
                    <td>{line.opening_quantity}</td>
                    <td>{line.baseline_quantity ?? 'Not recorded'}<small>Current: {line.current_quantity}</small></td>
                    <td>
                      <input
                        aria-label={'Physical count for ' + (line.product?.sku ?? line.product_id)}
                        type="number" min="0" step="0.001"
                        value={counts[line.id] ?? ''}
                        onChange={event => setCounts(current => ({ ...current, [line.id]: event.target.value }))}
                        disabled={!canCount || busy || active.status === 'posted'}
                      />
                    </td>
                    <td>{line.variance ?? 'Not counted'}</td>
                    <td>
                      {line.stock_changed_after_count
                        ? <strong>{line.movement_count_since_count} movement(s); current balance {line.current_quantity}. Recount.</strong>
                        : countSaved ? 'None' : 'Not counted'}
                    </td>
                    <td>
                      <input
                        type="checkbox" aria-label={'Select variance for ' + (line.product?.sku ?? line.product_id)}
                        checked={selected}
                        onChange={() => toggleLine(line)}
                        disabled={!isAdmin || busy || active.status === 'posted' || !countSaved
                          || line.variance === '0.000' || line.stock_changed_after_count}
                      />
                      {line.is_selected && <small>Admin reviewed</small>}
                    </td>
                    <td>
                      <button type="button" className="stocktake-secondary"
                        onClick={() => void saveCount(line)}
                        disabled={!canCount || busy || active.status === 'posted'}>
                        Save count
                      </button>
                    </td>
                  </tr>
                })}
                {!active.lines.length && <tr><td colSpan={9}>No products are included in this stocktake.</td></tr>}
              </tbody>
            </table>
          </div>

          <div className="stocktake-actions">
            <span>{active.lines.filter(line => line.counted_quantity !== null).length} counted · {selectedLines.length} selected</span>
            <div>
              {isAdmin && ['draft', 'reviewed'].includes(active.status) && (
                <>
                  <button type="button" className="stocktake-secondary" onClick={() => void cancelStocktake()} disabled={busy}>
                    Cancel stocktake
                  </button>
                  <button type="button" onClick={() => void reviewSelection()}
                    disabled={busy || selectedLines.length === 0 || staleSelectedLines.length > 0}>
                    Review selected lines
                  </button>
                </>
              )}
              {isAdmin && active.status === 'reviewed' && (
                <button type="button" onClick={() => void postSelection()}
                  disabled={busy || !postingEnabled || selectedVarianceLines.length === 0 || staleSelectedLines.length > 0}>
                  Post selected variances
                </button>
              )}
              {isAdmin && active.status === 'posted' && (
                <button type="button" onClick={() => void closeStocktake()} disabled={busy}>
                  Close stocktake
                </button>
              )}
            </div>
          </div>
          {staleSelectedLines.length > 0 && <p className="stocktake-stale-note">
            A selected item changed after its count. Recount it and ask the Admin to review the selection again.
          </p>}
        </>
      )}

      {history.length > 0 && (
        <details className="stocktake-history">
          <summary>Recent stocktake history</summary>
          <ul>{history.map(item => (
            <li key={item.id}>
              <span>{new Date(item.created_at).toLocaleString()}</span>
              <span className={'stocktake-status ' + item.status}>{item.status}</span>
            </li>
          ))}</ul>
        </details>
      )}
    </section>
  )
}
