import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import {
  buildServicesPageParams,
  canonicalPriceAmount,
  isFixedPriceStatus,
  validateServicePriceInput,
  type CurrentServicePrice,
  type ServiceInput,
  type ServicePriceHistoryItem,
  type ServiceRecord,
  type ServicesPage,
} from '../lib/servicesCatalog'
import type { BusinessContext } from './AuthGate'
import './ServicesCatalog.css'

const API_BASE = 'http://127.0.0.1:8000'
const emptyForm = (): ServiceInput => ({
  service_code: '', service_name: '', description: null, category: null,
  sub_category: null, visibility: 'internal',
})

async function api<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session) throw new Error('Your session has expired. Please sign in again.')
  const response = await fetch(API_BASE + path, {
    method,
    signal,
    headers: {
      Authorization: `Bearer ${data.session.access_token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  const result = await response.json().catch(() => ({})) as { detail?: string }
  if (!response.ok) throw new Error(result.detail ?? `Request failed (${response.status})`)
  return result as T
}

function localDate(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export default function ServicesCatalog({ business }: { business: BusinessContext }) {
  const root = `/api/business/${encodeURIComponent(business.id)}`
  const [services, setServices] = useState<ServiceRecord[]>([])
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [includeInactive, setIncludeInactive] = useState(false)
  const [offset, setOffset] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState<ServiceInput>(emptyForm)
  const [editingId, setEditingId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [priceService, setPriceService] = useState<ServiceRecord | null>(null)
  const [priceHistory, setPriceHistory] = useState<ServicePriceHistoryItem[]>([])
  const [currentPrice, setCurrentPrice] = useState<CurrentServicePrice | null>(null)
  const [priceError, setPriceError] = useState('')
  const [priceBusy, setPriceBusy] = useState(false)
  const [priceEffectiveOn, setPriceEffectiveOn] = useState(localDate)
  const [priceAmount, setPriceAmount] = useState('')
  const [priceReason, setPriceReason] = useState('')
  const [idempotencyKey, setIdempotencyKey] = useState('')
  const [idempotencyPayload, setIdempotencyPayload] = useState('')

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query)
      setOffset(0)
    }, 250)
    return () => window.clearTimeout(timer)
  }, [query])

  const reload = useCallback(async (signal?: AbortSignal) => {
    const params = buildServicesPageParams(debouncedQuery, includeInactive, offset)
    try {
      const result = await api<ServicesPage>(`${root}/services?${params.toString()}`, 'GET', undefined, signal)
      setServices(result.services)
      setHasMore(result.has_more)
      setError('')
    } catch (caught) {
      if (signal?.aborted) return
      setServices([])
      setHasMore(false)
      setError(caught instanceof Error ? caught.message : 'Unable to load Services')
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }, [debouncedQuery, includeInactive, offset, root])

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => { void reload(controller.signal) }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [reload])

  function startEdit(service: ServiceRecord) {
    setEditingId(service.id)
    setForm({
      service_code: service.service_code,
      service_name: service.service_name,
      description: service.description,
      category: service.category,
      sub_category: service.sub_category,
      visibility: service.visibility,
    })
    setError('')
    setNotice('')
  }

  function cancelEdit() {
    setEditingId('')
    setForm(emptyForm())
  }

  async function saveService(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    const payload = {
      ...form,
      service_code: form.service_code.trim(),
      service_name: form.service_name.trim(),
      description: form.description?.trim() || null,
      category: form.category?.trim() || null,
      sub_category: form.sub_category?.trim() || null,
    }
    try {
      await api(editingId ? `${root}/services/${editingId}` : `${root}/services`, editingId ? 'PATCH' : 'POST', payload)
      cancelEdit()
      setNotice(editingId ? 'Service changes saved.' : 'Service created.')
      setLoading(true)
      await reload()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to save this Service')
    } finally {
      setBusy(false)
    }
  }

  async function archiveService(service: ServiceRecord) {
    if (!window.confirm(`Archive ${service.service_name}? Its history will be retained.`)) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await api(`${root}/services/${service.id}/archive`, 'POST')
      setNotice('Service archived. Its history has been retained.')
      setLoading(true)
      await reload()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to archive this Service')
    } finally {
      setBusy(false)
    }
  }

  async function openPrices(service: ServiceRecord) {
    setPriceService(service)
    setPriceHistory([])
    setCurrentPrice(null)
    setPriceError('')
    const current = localDate()
    try {
      const [history, price] = await Promise.all([
        api<{ prices: ServicePriceHistoryItem[] }>(`${root}/services/${service.id}/pricing/history`),
        api<CurrentServicePrice>(`${root}/services/${service.id}/pricing/current?as_of=${current}`),
      ])
      setPriceHistory(history.prices)
      setCurrentPrice(price)
    } catch (caught) {
      setPriceError(caught instanceof Error ? caught.message : 'Unable to load price history')
    }
  }

  async function savePrice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!priceService) return
    const submitted = {
      effective_on: priceEffectiveOn,
      amount: priceAmount,
      reason: priceReason.trim(),
    }
    const validationError = validateServicePriceInput({ ...submitted, idempotency_key: 'pending' })
    if (validationError) {
      setPriceError(validationError)
      return
    }
    const payload = { ...submitted, amount: canonicalPriceAmount(submitted.amount) }
    const fingerprint = `${priceService.id}:${JSON.stringify(payload)}`
    const key = idempotencyKey && idempotencyPayload === fingerprint ? idempotencyKey : crypto.randomUUID()
    setIdempotencyKey(key)
    setIdempotencyPayload(fingerprint)
    setPriceBusy(true)
    setPriceError('')
    try {
      await api(`${root}/services/${priceService.id}/pricing`, 'POST', {
        ...payload,
        idempotency_key: key,
      })
      setIdempotencyKey('')
      setIdempotencyPayload('')
      setPriceAmount('')
      setPriceReason('')
      await openPrices(priceService)
    } catch (caught) {
      setPriceError(caught instanceof Error ? caught.message : 'Unable to save the fixed price. Retry the same request.')
    } finally {
      setPriceBusy(false)
    }
  }

  return (
    <section className="svc-root" aria-label="Services catalog">
      <div className="svc-heading">
        <div>
          <p className="svc-eyebrow">TENANT SERVICES</p>
          <h2>Services Catalog</h2>
          <p className="svc-muted">Maintain service definitions and immutable fixed-price history for {business.name}.</p>
        </div>
      </div>

      <div className="svc-status" role="status" aria-live="polite" aria-atomic="true">
        {loading ? 'Loading Services…' : notice}
      </div>
      {error && <p className="svc-message svc-error" role="alert">{error}</p>}

      <div className="svc-panel">
        <form className="svc-form" onSubmit={saveService}>
          <h3>{editingId ? 'Edit Service' : 'Add Service'}</h3>
          <div className="svc-fields">
            <label>Service code<input required maxLength={64} value={form.service_code} onChange={event => setForm({ ...form, service_code: event.target.value })} /></label>
            <label>Service name<input required maxLength={160} value={form.service_name} onChange={event => setForm({ ...form, service_name: event.target.value })} /></label>
            <label>Description<textarea maxLength={2000} rows={2} value={form.description ?? ''} onChange={event => setForm({ ...form, description: event.target.value || null })} /></label>
            <label>Category<input maxLength={100} value={form.category ?? ''} onChange={event => setForm({ ...form, category: event.target.value || null })} /></label>
            <label>Subcategory<input maxLength={100} value={form.sub_category ?? ''} onChange={event => setForm({ ...form, sub_category: event.target.value || null })} /></label>
            <label>Visibility<select value={form.visibility} onChange={event => setForm({ ...form, visibility: event.target.value as ServiceInput['visibility'] })}>
              <option value="internal">Internal only</option><option value="point_of_sale">Market POS</option>
            </select></label>
          </div>
          <div className="svc-actions">
            <button className="svc-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : editingId ? 'Save changes' : 'Create Service'}</button>
            {editingId && <button className="svc-secondary" type="button" onClick={cancelEdit} disabled={busy}>Cancel</button>}
          </div>
        </form>
      </div>

      <div className="svc-panel">
        <div className="svc-toolbar">
          <label className="svc-search">Search Services<input type="search" value={query} onChange={event => { setLoading(true); setQuery(event.target.value) }} placeholder="Code, name or description" /></label>
          <label className="svc-check"><input type="checkbox" checked={includeInactive} onChange={event => { setLoading(true); setIncludeInactive(event.target.checked); setOffset(0) }} /> Include archived</label>
        </div>
        <div className="svc-status svc-table-status" role="status" aria-live="polite" aria-atomic="true">{loading ? 'Refreshing Services list…' : `${services.length} Services on this page`}</div>
        <div className="svc-table-scroll">
          <table className="svc-table">
            <thead><tr><th scope="col">Code</th><th scope="col">Service</th><th scope="col">Category</th><th scope="col">Visibility</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
            <tbody aria-busy={loading}>
              {services.map(service => <tr key={service.id} className={!service.is_active ? 'svc-inactive' : ''}>
                <td>{service.service_code}</td><td><strong>{service.service_name}</strong>{service.description && <small>{service.description}</small>}</td>
                <td>{service.category ?? '—'}</td><td>{service.visibility === 'point_of_sale' ? 'Market POS' : 'Internal'}</td>
                <td>{service.is_active ? 'Active' : 'Archived'}</td>
                <td className="svc-row-actions">
                  <button type="button" className="svc-link" onClick={() => startEdit(service)}>Edit</button>
                  <button type="button" className="svc-link" onClick={() => void openPrices(service)}>Pricing history</button>
                  {service.is_active && <button type="button" className="svc-link svc-danger" onClick={() => void archiveService(service)} disabled={busy}>Archive</button>}
                </td>
              </tr>)}
              {!loading && services.length === 0 && <tr><td colSpan={6}>No Services match this search.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="svc-paging"><button className="svc-secondary" type="button" onClick={() => { setLoading(true); setOffset(Math.max(0, offset - 50)) }} disabled={offset === 0 || loading}>Previous</button><span>Page {Math.floor(offset / 50) + 1}</span><button className="svc-secondary" type="button" onClick={() => { setLoading(true); setOffset(offset + 50) }} disabled={!hasMore || loading}>Next</button></div>
      </div>

      {priceService && <div className="svc-panel svc-pricing" aria-labelledby="svc-pricing-title">
        <div className="svc-pricing-heading"><h3 id="svc-pricing-title">Fixed pricing — {priceService.service_name}</h3><button className="svc-secondary" type="button" onClick={() => setPriceService(null)}>Close pricing</button></div>
        {priceError && <p className="svc-message svc-error" role="alert">{priceError}</p>}
        {currentPrice && <p className="svc-price-status">Current status: {isFixedPriceStatus(currentPrice) ? `Fixed price ${currentPrice.price?.amount} ${currentPrice.price?.currency_code}` : 'Quote required'}</p>}
        <form className="svc-price-form" onSubmit={savePrice}>
          <label>Effective date<input required type="date" value={priceEffectiveOn} onChange={event => setPriceEffectiveOn(event.target.value)} /></label>
          <label>Fixed price in AUD<input required inputMode="decimal" value={priceAmount} onChange={event => setPriceAmount(event.target.value)} placeholder="0.00" aria-describedby="svc-price-help" /></label>
          <label>Change reason<input required minLength={3} maxLength={500} value={priceReason} onChange={event => setPriceReason(event.target.value)} /></label>
          <p id="svc-price-help" className="svc-muted svc-wide">Enter an exact amount to two decimal places. Use 0.00 for an explicitly free service; leave a service without an eligible price as “Quote required.”</p>
          <div className="svc-actions svc-wide"><button className="svc-primary" type="submit" disabled={priceBusy}>{priceBusy ? 'Saving…' : 'Save fixed price'}</button></div>
        </form>
        <h4>Immutable price history</h4>
        <div className="svc-table-scroll"><table className="svc-table"><thead><tr><th scope="col">Effective</th><th scope="col">Amount</th><th scope="col">Reason</th><th scope="col">Recorded</th></tr></thead>
          <tbody>{priceHistory.map(price => <tr key={price.id}><td>{price.effective_on}</td><td>{price.amount} {price.currency_code}</td><td>{price.reason}</td><td>{price.created_at}</td></tr>)}
            {priceHistory.length === 0 && <tr><td colSpan={4}>No fixed-price revisions have been recorded.</td></tr>}</tbody></table></div>
      </div>}
    </section>
  )
}
