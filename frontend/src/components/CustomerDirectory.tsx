import { useCallback, useEffect, useRef, useState } from 'react'
import { Archive, ClipboardList, Edit3, RotateCcw, Users, X } from 'lucide-react'
import type { BusinessContext } from './AuthGate'
import { supabase } from '../lib/supabase'
import { MASTER_DATA_PAGE_SIZE, buildMasterDataPageParams, nextPageOffset, pageNumber, previousPageOffset } from '../lib/masterDataPaging'
import { scheduleDebouncedValue } from '../lib/debounce'
import { useAccessibleDialog } from '../hooks/useAccessibleDialog'
import { requiredTextError } from '../lib/masterDataValidation'
import './CustomerDirectory.css'

const CUSTOMER_TYPES = ['Individual', 'Business', 'Internal', 'Personal'] as const
type CustomerType = typeof CUSTOMER_TYPES[number]
type Customer = {
  id: string
  business_id: string
  source_customer_id: string | null
  legacy_customer_id: string | null
  customer_type: CustomerType
  customer_name: string
  business_name: string | null
  email: string | null
  phone: string | null
  address_line_1: string | null
  address_line_2: string | null
  suburb: string | null
  state: string | null
  postcode: string | null
  country: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}
type CustomerEvent = {
  id: number
  actor_user_id: string | null
  entity_id: string
  action: string
  details: { changed_fields?: string[] }
  created_at: string
}
type CustomerResponse = { customers: Customer[]; limit: number; offset: number; has_more: boolean }
type AuditResponse = { events: CustomerEvent[]; limit: number }
type FormValues = {
  source_customer_id: string
  legacy_customer_id: string
  customer_type: CustomerType | ''
  customer_name: string
  business_name: string
  email: string
  phone: string
  address_line_1: string
  address_line_2: string
  suburb: string
  state: string
  postcode: string
  country: string
}

const BASE = 'http://127.0.0.1:8000'
const emptyForm = (): FormValues => ({
  source_customer_id: '', legacy_customer_id: '', customer_type: '', customer_name: '',
  business_name: '', email: '', phone: '', address_line_1: '', address_line_2: '',
  suburb: '', state: '', postcode: '', country: '',
})

async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session) throw new Error('Your session has expired. Please sign in again.')
  const response = await fetch(BASE + path, {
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

export default function CustomerDirectory({ business }: { business: BusinessContext }) {
  const [customers, setCustomers] = useState<Customer[]>([])
  const [query, setQuery] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [searchRevision, setSearchRevision] = useState(0)
  const [searchPending, setSearchPending] = useState(false)
  const cancelSearchTimer = useRef<(() => void) | null>(null)
  const [includeInactive, setIncludeInactive] = useState(false)
  const [pageOffset, setPageOffset] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editingId, setEditingId] = useState('')
  const [form, setForm] = useState<FormValues>(emptyForm)
  const [customerNameError, setCustomerNameError] = useState('')
  const customerNameInputRef = useRef<HTMLInputElement>(null)
  const [auditCustomer, setAuditCustomer] = useState<Customer | null>(null)
  const [events, setEvents] = useState<CustomerEvent[]>([])
  const [auditError, setAuditError] = useState('')
  const [auditLoading, setAuditLoading] = useState(false)
  const { dialogRef: auditDialogRef, initialFocusRef: auditCloseRef } = useAccessibleDialog(
    auditCustomer !== null,
    () => setAuditCustomer(null),
  )

  const root = '/api/business/' + business.id
  const canManage = business.role === 'owner'

  function updateSearch(value: string) {
    setQuery(value)
    setLoading(true)
    setError('')
    setSearchPending(true)
    cancelSearchTimer.current?.()
    cancelSearchTimer.current = scheduleDebouncedValue(value, 250, settledQuery => {
      cancelSearchTimer.current = null
      setSearchQuery(settledQuery)
      setPageOffset(0)
      setSearchRevision(revision => revision + 1)
      setSearchPending(false)
    })
  }

  useEffect(() => () => cancelSearchTimer.current?.(), [])

  const reload = useCallback(async () => {
    setLoading(true)
    if (!canManage) {
      setCustomers([])
      setLoading(false)
      return
    }
    if (searchPending) {
      setLoading(false)
      return
    }
    try {
      const params = buildMasterDataPageParams(searchQuery, includeInactive, pageOffset)
      const suffix = params.size ? '?' + params.toString() : ''
      const result = await api<CustomerResponse>(root + '/customers' + suffix)
      setCustomers(result.customers)
      setHasMore(result.has_more)
      setError('')
      setListError('')
    } catch (caught) {
      setCustomers([])
      setHasMore(false)
      const message = caught instanceof Error ? caught.message : 'Unable to load customers'
      setError(message)
      setListError(message)
    } finally {
      setLoading(false)
    }
  }, [canManage, includeInactive, pageOffset, root, searchPending, searchQuery])

  useEffect(() => {
    let current = true
    if (!canManage) return () => { current = false }
    if (searchPending) return () => { current = false }
    const params = buildMasterDataPageParams(searchQuery, includeInactive, pageOffset)
    const suffix = params.size ? '?' + params.toString() : ''
    void api<CustomerResponse>(root + '/customers' + suffix)
      .then(result => { if (current) { setCustomers(result.customers); setHasMore(result.has_more); setError(''); setListError('') } })
      .catch(caught => {
        if (current) {
          setCustomers([])
          setHasMore(false)
          const message = caught instanceof Error ? caught.message : 'Unable to load customers'
          setError(message)
          setListError(message)
        }
      })
      .finally(() => { if (current) setLoading(false) })
    return () => { current = false }
  }, [canManage, includeInactive, pageOffset, root, searchPending, searchQuery, searchRevision])

  async function refreshFromFirstPage() {
    setLoading(true)
    setListError('')
    if (pageOffset !== 0) {
      setPageOffset(0)
      return
    }
    await reload()
  }

  function beginEdit(customer: Customer) {
    setEditingId(customer.id)
    setForm({
      source_customer_id: customer.source_customer_id ?? '',
      legacy_customer_id: customer.legacy_customer_id ?? '',
      customer_type: customer.customer_type,
      customer_name: customer.customer_name,
      business_name: customer.business_name ?? '',
      email: customer.email ?? '',
      phone: customer.phone ?? '',
      address_line_1: customer.address_line_1 ?? '',
      address_line_2: customer.address_line_2 ?? '',
      suburb: customer.suburb ?? '',
      state: customer.state ?? '',
      postcode: customer.postcode ?? '',
      country: customer.country ?? '',
    })
    setNotice('')
    setError('')
    setCustomerNameError('')
  }

  function cancelEdit() {
    setEditingId('')
    setForm(emptyForm())
    setCustomerNameError('')
  }

  async function saveCustomer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canManage || busy) return
    const nameError = requiredTextError(form.customer_name, 'Customer name')
    if (nameError) {
      setCustomerNameError(nameError)
      customerNameInputRef.current?.focus()
      return
    }
    setCustomerNameError('')
    setBusy(true)
    setError('')
    setNotice('')
    const payload = {
      ...form,
      source_customer_id: form.source_customer_id.trim() || null,
      legacy_customer_id: form.legacy_customer_id.trim() || null,
      customer_type: form.customer_type,
      customer_name: form.customer_name.trim(),
      business_name: form.business_name.trim() || null,
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      address_line_1: form.address_line_1.trim() || null,
      address_line_2: form.address_line_2.trim() || null,
      suburb: form.suburb.trim() || null,
      state: form.state.trim() || null,
      postcode: form.postcode.trim() || null,
      country: form.country.trim() || null,
    }
    try {
      if (editingId) {
        await api(root + '/customers/' + editingId, 'PATCH', payload)
        setNotice('Customer updated.')
      } else {
        await api(root + '/customers', 'POST', payload)
        setNotice('Customer created.')
      }
      cancelEdit()
      await refreshFromFirstPage()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to save customer')
    } finally {
      setBusy(false)
    }
  }

  async function setActive(customer: Customer, isActive: boolean) {
    if (!canManage || busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await api(root + '/customers/' + customer.id, 'PATCH', { is_active: isActive })
      setNotice(isActive ? 'Customer reactivated.' : 'Customer deactivated.')
      await refreshFromFirstPage()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to update customer')
    } finally {
      setBusy(false)
    }
  }

  async function showAudit(customer: Customer) {
    setAuditCustomer(customer)
    setEvents([])
    setAuditError('')
    setAuditLoading(true)
    try {
      const result = await api<AuditResponse>(root + '/customers/' + customer.id + '/audit')
      setEvents(result.events)
    } catch (caught) {
      setAuditError(caught instanceof Error ? caught.message : 'Unable to load customer history')
    } finally {
      setAuditLoading(false)
    }
  }

  if (!canManage) return (
    <section className="cd-root" aria-labelledby="cd-title">
      <h2 id="cd-title">Customer directory</h2>
      <div className="cd-message cd-error" role="alert">Owner access is required to view customer contact details.</div>
    </section>
  )

  return (
    <section className="cd-root" aria-labelledby="cd-title">
      <header className="cd-heading">
        <div>
          <p className="cd-eyebrow">SALES &amp; MARKETS</p>
          <h2 id="cd-title">Customer directory</h2>
          <p className="cd-muted">Maintain customer identity, contact and address details for this business. Trusted-customer flags, notes, orders, tax and financial records are not included.</p>
        </div>
        <span className="cd-chip"><Users size={16} /> Owner access only</span>
      </header>

      {error && <div className="cd-message cd-error" role="alert">{error}{listError && listError === error && <button className="cd-button cd-secondary" type="button" onClick={() => void reload()} disabled={loading || searchPending}>Retry customer list</button>}</div>}
      {notice && <div className="cd-message cd-success" role="status">{notice}</div>}

      <section className="cd-panel" aria-labelledby="cd-form-title">
        <h3 id="cd-form-title">{editingId ? 'Edit customer' : 'Add a customer'}</h3>
        <form className="cd-form" onSubmit={saveCustomer}>
          <div className="cd-fields">
            <label>Customer type<select required value={form.customer_type} onChange={event => setForm({ ...form, customer_type: event.target.value as FormValues['customer_type'] })}><option value="">Select type</option>{CUSTOMER_TYPES.map(type => <option key={type} value={type}>{type}</option>)}</select></label>
            <label>Customer name<input ref={customerNameInputRef} required maxLength={160} aria-invalid={Boolean(customerNameError)} aria-describedby={customerNameError ? 'cd-customer-name-error' : undefined} value={form.customer_name} onChange={event => { const value = event.target.value; setForm({ ...form, customer_name: value }); if (value.trim()) setCustomerNameError('') }} />{customerNameError && <span id="cd-customer-name-error" className="cd-field-error">{customerNameError}</span>}</label>
            <label>Business name<input maxLength={160} value={form.business_name} onChange={event => setForm({ ...form, business_name: event.target.value })} /></label>
            <label>Source customer ID<input maxLength={64} value={form.source_customer_id} onChange={event => setForm({ ...form, source_customer_id: event.target.value })} /></label>
            <label>Legacy customer ID<input maxLength={64} value={form.legacy_customer_id} onChange={event => setForm({ ...form, legacy_customer_id: event.target.value })} /></label>
            <label>Email<input type="email" maxLength={254} value={form.email} onChange={event => setForm({ ...form, email: event.target.value })} /></label>
            <label>Phone<input type="tel" maxLength={40} value={form.phone} onChange={event => setForm({ ...form, phone: event.target.value })} /></label>
            <label>Address line 1<input maxLength={200} value={form.address_line_1} onChange={event => setForm({ ...form, address_line_1: event.target.value })} /></label>
            <label>Address line 2<input maxLength={200} value={form.address_line_2} onChange={event => setForm({ ...form, address_line_2: event.target.value })} /></label>
            <label>Suburb<input maxLength={100} value={form.suburb} onChange={event => setForm({ ...form, suburb: event.target.value })} /></label>
            <label>State<input maxLength={100} value={form.state} onChange={event => setForm({ ...form, state: event.target.value })} /></label>
            <label>Postcode<input maxLength={24} value={form.postcode} onChange={event => setForm({ ...form, postcode: event.target.value })} /></label>
            <label>Country<input maxLength={100} value={form.country} onChange={event => setForm({ ...form, country: event.target.value })} /></label>
          </div>
          <div className="cd-actions">
            <button className="cd-button cd-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : editingId ? 'Save customer' : 'Create customer'}</button>
            {editingId && <button className="cd-button cd-secondary" type="button" onClick={cancelEdit} disabled={busy}>Cancel</button>}
          </div>
        </form>
      </section>

      <section className="cd-panel" aria-label="Customer list">
        <div className="cd-toolbar">
          <label className="cd-search">Search name or customer ID<input value={query} onChange={event => updateSearch(event.target.value)} maxLength={80} /></label>
          <label className="cd-toggle"><input type="checkbox" checked={includeInactive} onChange={event => { setLoading(true); setError(''); setPageOffset(0); setIncludeInactive(event.target.checked) }} /> Include inactive</label>
        </div>
        <div className="cd-table-wrap" aria-busy={loading}>
          <table className="cd-table">
            <thead><tr><th>Customer</th><th>Contact</th><th>Address</th><th>State</th><th>Updated</th><th>Actions</th></tr></thead>
            <tbody>
              {loading ? <tr><td colSpan={6}><span role="status">Loading customers…</span></td></tr> : customers.map(customer => (
                <tr key={customer.id} className={!customer.is_active ? 'cd-inactive' : ''}>
                  <td><strong>{customer.customer_name}</strong>{customer.business_name && <small>{customer.business_name}</small>}<small>{customer.customer_type}</small>{customer.source_customer_id && <small>ID: {customer.source_customer_id}</small>}{customer.legacy_customer_id && <small>Legacy ID: {customer.legacy_customer_id}</small>}</td>
                  <td>{customer.email && <strong>{customer.email}</strong>}{customer.phone && <small>{customer.phone}</small>}{!customer.email && !customer.phone && '—'}</td>
                  <td>{[customer.address_line_1, customer.address_line_2, [customer.suburb, customer.state, customer.postcode].filter(Boolean).join(' '), customer.country].filter(Boolean).map((line, index) => <small key={index}>{line}</small>)}{!customer.address_line_1 && !customer.address_line_2 && !customer.suburb && !customer.state && !customer.postcode && !customer.country && '—'}</td>
                  <td>{customer.is_active ? 'Active' : 'Inactive'}</td>
                  <td>{new Date(customer.updated_at).toLocaleString()}</td>
                  <td className="cd-row-actions">
                    <button className="cd-icon-button" type="button" onClick={() => beginEdit(customer)} disabled={busy} aria-label={'Edit ' + customer.customer_name}><Edit3 size={16} /></button>
                    <button className="cd-icon-button" type="button" onClick={() => void setActive(customer, !customer.is_active)} disabled={busy} aria-label={(customer.is_active ? 'Deactivate ' : 'Reactivate ') + customer.customer_name}>{customer.is_active ? <Archive size={16} /> : <RotateCcw size={16} />}</button>
                    <button className="cd-icon-button" type="button" onClick={() => void showAudit(customer)} aria-label={'History for ' + customer.customer_name}><ClipboardList size={16} /></button>
                  </td>
                </tr>
              ))}
              {!loading && customers.length === 0 && <tr><td colSpan={6}><span role="status">No customers found.</span></td></tr>}
            </tbody>
          </table>
        </div>
        <div className="cd-actions" aria-label="Customer list pages">
          <button className="cd-button cd-secondary" type="button" onClick={() => setPageOffset(offset => previousPageOffset(offset))} disabled={loading || pageOffset === 0}>Previous</button>
          <span className="cd-muted">Page {pageNumber(pageOffset)} · showing up to {MASTER_DATA_PAGE_SIZE}</span>
          <button className="cd-button cd-secondary" type="button" onClick={() => setPageOffset(offset => nextPageOffset(offset, hasMore))} disabled={loading || !hasMore}>Next</button>
        </div>
        <p className="cd-muted cd-footnote">Customer names, contact and address values are omitted from audit history.</p>
      </section>

      {auditCustomer && (
        <div className="cd-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setAuditCustomer(null) }}>
          <section ref={auditDialogRef} className="cd-modal" role="dialog" aria-modal="true" aria-labelledby="cd-audit-title" tabIndex={-1}>
            <header><div><p className="cd-eyebrow">CUSTOMER HISTORY</p><h3 id="cd-audit-title">{auditCustomer.customer_name}</h3></div><button ref={auditCloseRef} type="button" className="cd-icon-button" onClick={() => setAuditCustomer(null)} aria-label="Close history"><X size={18} /></button></header>
            {auditLoading ? <p className="cd-muted" role="status">Loading customer history…</p> : auditError ? <div className="cd-message cd-error" role="alert">{auditError}<button className="cd-button cd-secondary" type="button" onClick={() => void showAudit(auditCustomer)}>Retry customer history</button></div> : events.length ? <ol className="cd-events">
              {events.map(item => <li key={item.id}><strong>{item.action.replace('customer_', '')}</strong><time>{new Date(item.created_at).toLocaleString()}</time><small>Changed: {item.details.changed_fields?.join(', ') || '—'}</small><small>Actor: {item.actor_user_id ?? 'Unavailable'}</small></li>)}
            </ol> : <p className="cd-muted">No history events found.</p>}
          </section>
        </div>
      )}
    </section>
  )
}
