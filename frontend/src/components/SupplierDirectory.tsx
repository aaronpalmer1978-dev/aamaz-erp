import { useCallback, useEffect, useRef, useState } from 'react'
import { Archive, ClipboardList, Edit3, RotateCcw, Truck, X } from 'lucide-react'
import type { BusinessContext } from './AuthGate'
import { supabase } from '../lib/supabase'
import { MASTER_DATA_PAGE_SIZE, buildMasterDataPageParams, nextPageOffset, pageNumber, previousPageOffset } from '../lib/masterDataPaging'
import { scheduleDebouncedValue } from '../lib/debounce'
import { useAccessibleDialog } from '../hooks/useAccessibleDialog'
import { requiredTextError } from '../lib/masterDataValidation'
import './SupplierDirectory.css'

type Supplier = {
  id: string
  business_id: string
  source_supplier_id: string | null
  legacy_supplier_id: string | null
  supplier_name: string
  website: string | null
  contact_name: string | null
  email: string | null
  phone: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

type SupplierEvent = {
  id: number
  actor_user_id: string | null
  entity_id: string
  action: string
  details: { changed_fields?: string[] }
  created_at: string
}

type SupplierResponse = { suppliers: Supplier[]; limit: number; offset: number; has_more: boolean }
type AuditResponse = { events: SupplierEvent[]; limit: number }
type FormValues = {
  source_supplier_id: string
  legacy_supplier_id: string
  supplier_name: string
  website: string
  contact_name: string
  email: string
  phone: string
}

const BASE = 'http://127.0.0.1:8000'
const emptyForm = (): FormValues => ({
  source_supplier_id: '', legacy_supplier_id: '', supplier_name: '', website: '',
  contact_name: '', email: '', phone: '',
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

export default function SupplierDirectory({ business }: { business: BusinessContext }) {
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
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
  const [supplierNameError, setSupplierNameError] = useState('')
  const supplierNameInputRef = useRef<HTMLInputElement>(null)
  const [auditSupplier, setAuditSupplier] = useState<Supplier | null>(null)
  const [events, setEvents] = useState<SupplierEvent[]>([])
  const [auditError, setAuditError] = useState('')
  const [auditLoading, setAuditLoading] = useState(false)
  const { dialogRef: auditDialogRef, initialFocusRef: auditCloseRef } = useAccessibleDialog(
    auditSupplier !== null,
    () => setAuditSupplier(null),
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
      setSuppliers([])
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
      const result = await api<SupplierResponse>(root + '/suppliers' + suffix)
      setSuppliers(result.suppliers)
      setHasMore(result.has_more)
      setError('')
      setListError('')
    } catch (caught) {
      setSuppliers([])
      setHasMore(false)
      const message = caught instanceof Error ? caught.message : 'Unable to load suppliers'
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
    void api<SupplierResponse>(root + '/suppliers' + suffix)
      .then(result => {
        if (current) { setSuppliers(result.suppliers); setHasMore(result.has_more); setError(''); setListError('') }
      })
      .catch(caught => {
        if (current) {
          setSuppliers([])
          setHasMore(false)
          const message = caught instanceof Error ? caught.message : 'Unable to load suppliers'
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

  function beginEdit(supplier: Supplier) {
    setEditingId(supplier.id)
    setForm({
      source_supplier_id: supplier.source_supplier_id ?? '',
      legacy_supplier_id: supplier.legacy_supplier_id ?? '',
      supplier_name: supplier.supplier_name,
      website: supplier.website ?? '',
      contact_name: supplier.contact_name ?? '',
      email: supplier.email ?? '',
      phone: supplier.phone ?? '',
    })
    setNotice('')
    setError('')
    setSupplierNameError('')
  }

  function cancelEdit() {
    setEditingId('')
    setForm(emptyForm())
    setSupplierNameError('')
  }

  async function saveSupplier(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canManage || busy) return
    const nameError = requiredTextError(form.supplier_name, 'Supplier name')
    if (nameError) {
      setSupplierNameError(nameError)
      supplierNameInputRef.current?.focus()
      return
    }
    setSupplierNameError('')
    setBusy(true)
    setError('')
    setNotice('')
    const payload = {
      ...form,
      source_supplier_id: form.source_supplier_id.trim() || null,
      legacy_supplier_id: form.legacy_supplier_id.trim() || null,
      supplier_name: form.supplier_name.trim(),
      website: form.website.trim() || null,
      contact_name: form.contact_name.trim() || null,
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
    }
    try {
      if (editingId) {
        await api(root + '/suppliers/' + editingId, 'PATCH', payload)
        setNotice('Supplier updated.')
      } else {
        await api(root + '/suppliers', 'POST', payload)
        setNotice('Supplier created.')
      }
      cancelEdit()
      await refreshFromFirstPage()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to save supplier')
    } finally {
      setBusy(false)
    }
  }

  async function setActive(supplier: Supplier, isActive: boolean) {
    if (!canManage || busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await api(root + '/suppliers/' + supplier.id, 'PATCH', { is_active: isActive })
      setNotice(isActive ? 'Supplier reactivated.' : 'Supplier deactivated.')
      await refreshFromFirstPage()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to update supplier')
    } finally {
      setBusy(false)
    }
  }

  async function showAudit(supplier: Supplier) {
    setAuditSupplier(supplier)
    setEvents([])
    setAuditError('')
    setAuditLoading(true)
    try {
      const result = await api<AuditResponse>(root + '/suppliers/' + supplier.id + '/audit')
      setEvents(result.events)
    } catch (caught) {
      setAuditError(caught instanceof Error ? caught.message : 'Unable to load supplier history')
    } finally {
      setAuditLoading(false)
    }
  }

  if (!canManage) return (
    <section className="sd-root" aria-labelledby="sd-title">
      <h2 id="sd-title">Supplier directory</h2>
      <div className="sd-message sd-error" role="alert">Owner access is required to view supplier contact details.</div>
    </section>
  )

  return (
    <section className="sd-root" aria-labelledby="sd-title">
      <header className="sd-heading">
        <div>
          <p className="sd-eyebrow">PURCHASING</p>
          <h2 id="sd-title">Supplier directory</h2>
          <p className="sd-muted">Maintain supplier identity and contact details for this business. Purchase orders, payment details and tax settings are not included.</p>
        </div>
        <span className="sd-chip"><Truck size={16} /> Owner access only</span>
      </header>

      {error && <div className="sd-message sd-error" role="alert">{error}{listError && listError === error && <button className="sd-button sd-secondary" type="button" onClick={() => void reload()} disabled={loading || searchPending}>Retry supplier list</button>}</div>}
      {notice && <div className="sd-message sd-success" role="status">{notice}</div>}

      <section className="sd-panel" aria-labelledby="sd-form-title">
        <h3 id="sd-form-title">{editingId ? 'Edit supplier' : 'Add a supplier'}</h3>
        <form className="sd-form" onSubmit={saveSupplier}>
          <div className="sd-fields">
            <label>Supplier name<input ref={supplierNameInputRef} required maxLength={160} aria-invalid={Boolean(supplierNameError)} aria-describedby={supplierNameError ? 'sd-supplier-name-error' : undefined} value={form.supplier_name} onChange={event => { const value = event.target.value; setForm({ ...form, supplier_name: value }); if (value.trim()) setSupplierNameError('') }} />{supplierNameError && <span id="sd-supplier-name-error" className="sd-field-error">{supplierNameError}</span>}</label>
            <label>Source supplier ID<input maxLength={64} value={form.source_supplier_id} onChange={event => setForm({ ...form, source_supplier_id: event.target.value })} /></label>
            <label>Legacy supplier ID<input maxLength={64} value={form.legacy_supplier_id} onChange={event => setForm({ ...form, legacy_supplier_id: event.target.value })} /></label>
            <label>Website<input maxLength={500} value={form.website} onChange={event => setForm({ ...form, website: event.target.value })} /></label>
            <label>Contact name<input maxLength={160} value={form.contact_name} onChange={event => setForm({ ...form, contact_name: event.target.value })} /></label>
            <label>Email<input type="email" maxLength={254} value={form.email} onChange={event => setForm({ ...form, email: event.target.value })} /></label>
            <label>Phone<input type="tel" maxLength={40} value={form.phone} onChange={event => setForm({ ...form, phone: event.target.value })} /></label>
          </div>
          <div className="sd-actions">
            <button className="sd-button sd-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : editingId ? 'Save supplier' : 'Create supplier'}</button>
            {editingId && <button className="sd-button sd-secondary" type="button" onClick={cancelEdit} disabled={busy}>Cancel</button>}
          </div>
        </form>
      </section>

      <section className="sd-panel" aria-label="Supplier list">
        <div className="sd-toolbar">
          <label className="sd-search">Search name or supplier ID<input value={query} onChange={event => updateSearch(event.target.value)} maxLength={80} /></label>
          <label className="sd-toggle"><input type="checkbox" checked={includeInactive} onChange={event => { setLoading(true); setError(''); setPageOffset(0); setIncludeInactive(event.target.checked) }} /> Include inactive</label>
        </div>
        <div className="sd-table-wrap" aria-busy={loading}>
          <table className="sd-table">
            <thead><tr><th>Supplier</th><th>Contact</th><th>State</th><th>Updated</th><th>Actions</th></tr></thead>
            <tbody>
              {loading ? <tr><td colSpan={5}><span role="status">Loading suppliers…</span></td></tr> : suppliers.map(supplier => (
                <tr key={supplier.id} className={!supplier.is_active ? 'sd-inactive' : ''}>
                  <td><strong>{supplier.supplier_name}</strong>{supplier.source_supplier_id && <small>ID: {supplier.source_supplier_id}</small>}{supplier.legacy_supplier_id && <small>Legacy ID: {supplier.legacy_supplier_id}</small>}{supplier.website && <small>{supplier.website}</small>}</td>
                  <td>{supplier.contact_name && <strong>{supplier.contact_name}</strong>}{supplier.email && <small>{supplier.email}</small>}{supplier.phone && <small>{supplier.phone}</small>}{!supplier.contact_name && !supplier.email && !supplier.phone && '—'}</td>
                  <td>{supplier.is_active ? 'Active' : 'Inactive'}</td>
                  <td>{new Date(supplier.updated_at).toLocaleString()}</td>
                  <td className="sd-row-actions">
                    <button className="sd-icon-button" type="button" onClick={() => beginEdit(supplier)} disabled={busy} aria-label={'Edit ' + supplier.supplier_name}><Edit3 size={16} /></button>
                    <button className="sd-icon-button" type="button" onClick={() => void setActive(supplier, !supplier.is_active)} disabled={busy} aria-label={(supplier.is_active ? 'Deactivate ' : 'Reactivate ') + supplier.supplier_name}>
                      {supplier.is_active ? <Archive size={16} /> : <RotateCcw size={16} />}
                    </button>
                    <button className="sd-icon-button" type="button" onClick={() => void showAudit(supplier)} aria-label={'History for ' + supplier.supplier_name}><ClipboardList size={16} /></button>
                  </td>
                </tr>
              ))}
              {!loading && suppliers.length === 0 && <tr><td colSpan={5}><span role="status">No suppliers found.</span></td></tr>}
            </tbody>
          </table>
        </div>
        <div className="sd-actions" aria-label="Supplier list pages">
          <button className="sd-button sd-secondary" type="button" onClick={() => setPageOffset(offset => previousPageOffset(offset))} disabled={loading || pageOffset === 0}>Previous</button>
          <span className="sd-muted">Page {pageNumber(pageOffset)} · showing up to {MASTER_DATA_PAGE_SIZE}</span>
          <button className="sd-button sd-secondary" type="button" onClick={() => setPageOffset(offset => nextPageOffset(offset, hasMore))} disabled={loading || !hasMore}>Next</button>
        </div>
        <p className="sd-muted sd-footnote">Contact field values are omitted from audit history.</p>
      </section>

      {auditSupplier && (
        <div className="sd-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setAuditSupplier(null) }}>
          <section ref={auditDialogRef} className="sd-modal" role="dialog" aria-modal="true" aria-labelledby="sd-audit-title" tabIndex={-1}>
            <header><div><p className="sd-eyebrow">SUPPLIER HISTORY</p><h3 id="sd-audit-title">{auditSupplier.supplier_name}</h3></div><button ref={auditCloseRef} type="button" className="sd-icon-button" onClick={() => setAuditSupplier(null)} aria-label="Close history"><X size={18} /></button></header>
            {auditLoading ? <p className="sd-muted" role="status">Loading supplier history…</p> : auditError ? <div className="sd-message sd-error" role="alert">{auditError}<button className="sd-button sd-secondary" type="button" onClick={() => void showAudit(auditSupplier)}>Retry supplier history</button></div> : events.length ? <ol className="sd-events">
              {events.map(item => <li key={item.id}><strong>{item.action.replace('supplier_', '')}</strong><time>{new Date(item.created_at).toLocaleString()}</time><small>Changed: {item.details.changed_fields?.join(', ') || '—'}</small><small>Actor: {item.actor_user_id ?? 'Unavailable'}</small></li>)}
            </ol> : <p className="sd-muted">No history events found.</p>}
          </section>
        </div>
      )}
    </section>
  )
}
