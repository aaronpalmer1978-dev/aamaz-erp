import { useMemo, useState } from 'react'
import { Check, ClipboardCheck, Plus, RotateCcw, Trash2 } from 'lucide-react'
import type { BusinessContext } from './AuthGate'
import {
  cancelDraft, createDraft, createOpeningStockState, loadTenantState, openingStockFixtures, removeLine,
  returnToEditing, reviewDraft, saveLine, saveTenantState, switchTenant, type OpeningStockLine, type OpeningStockState,
} from '../lib/openingStockDraft.js'
import './OpeningStockDrafts.css'

const DEMO_ITEMS = openingStockFixtures.items
const DEMO_LOCATIONS = openingStockFixtures.locations

export default function OpeningStockDrafts({ business, onTenantChange, onRoleChange }: { business: BusinessContext; onTenantChange?: (tenantId: string) => void; onRoleChange?: (role: string) => void }) {
  const [tenantId, setTenantId] = useState(business.id)
  const [role, setRole] = useState(business.role)
  const tenant = openingStockFixtures.tenants.find(row => row.id === tenantId) ?? openingStockFixtures.tenants[0]
  const activeBusiness = { ...business, id: tenant.id, name: tenant.name, role }
  const [state, setState] = useState(() => typeof localStorage === 'undefined' ? createOpeningStockState(tenant.id) : loadTenantState(localStorage, tenant.id))
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [itemId, setItemId] = useState('')
  const [locationId, setLocationId] = useState('')
  const [quantity, setQuantity] = useState('')
  const [editingLineId, setEditingLineId] = useState<string | null>(null)
  const canPrepare = ['owner', 'admin', 'staff'].includes(role)
  const canManageDraft = ['owner', 'admin'].includes(role)
  const items = useMemo(() => DEMO_ITEMS.filter(item => item.tenantId === tenant.id), [tenant.id])
  const locations = useMemo(() => DEMO_LOCATIONS.filter(location => location.tenantId === tenant.id), [tenant.id])
  const draft = state.drafts.find(row => row.id === state.selectedDraftId && row.tenantId === tenant.id)

  function persist(next: OpeningStockState) {
    setState(next)
    if (typeof localStorage === 'undefined' || !saveTenantState(localStorage, next, tenant.id)) setNotice('Draft is available for this page session but browser storage could not be updated.')
  }

  function clearForm() { setItemId(''); setLocationId(''); setQuantity(''); setEditingLineId(null) }

  function startDraft() {
    const result = createDraft(state, tenant.id, role, new Date().toISOString())
    if (result.error) { setError(result.error); setNotice(''); return }
    persist(result.state); clearForm(); setError(''); setNotice('Synthetic draft created. No stock has been posted.')
  }

  function saveDraftLine(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft) return
    const item = items.find(row => row.id === itemId)
    if (!item) { setError('Choose an item in this tenant.'); return }
    const line: OpeningStockLine = { id: editingLineId ?? crypto.randomUUID(), itemId, locationId, quantity, unit: item.unit }
    const result = saveLine(state, draft.id, line, new Date().toISOString())
    if (result.error) { setError(result.error); setNotice(''); return }
    persist(result.state); clearForm(); setError(''); setNotice('Draft line saved locally.')
  }

  function editLine(line: OpeningStockLine) { setEditingLineId(line.id); setItemId(line.itemId); setLocationId(line.locationId); setQuantity(line.quantity); setError('') }
  function chooseDraft(id: string) { persist({ ...state, selectedDraftId: id }); clearForm(); setError(''); setNotice('') }
  function switchBusiness(nextTenantId: string) {
    const next = switchTenant(state, nextTenantId)
    const isolated = typeof localStorage === 'undefined' ? next : loadTenantState(localStorage, nextTenantId)
    setTenantId(nextTenantId); setState(isolated); clearForm(); setError(''); setNotice('Tenant context changed. Drafts from the other synthetic tenant are not available here.')
    onTenantChange?.(nextTenantId)
  }

  function doReview() {
    if (!draft) return
    const result = reviewDraft(state, draft.id, new Date().toISOString())
    if (result.error) { setError(result.error); setNotice(''); return }
    persist(result.state); clearForm(); setError(''); setNotice('Draft reviewed and locked. This is not a stock posting.')
  }

  function reopen() {
    if (!draft) return
    const result = returnToEditing(state, draft.id, role, new Date().toISOString())
    if (result.error) { setError(result.error); setNotice(''); return }
    persist(result.state); setError(''); setNotice('Draft returned to editing; review is required again.')
  }

  function cancel() {
    if (!draft) return
    if (!window.confirm('Cancel this synthetic draft? Its local draft history will remain marked cancelled.')) return
    const result = cancelDraft(state, draft.id, role, new Date().toISOString())
    if (result.error) { setError(result.error); setNotice(''); return }
    persist(result.state); clearForm(); setError(''); setNotice('Draft cancelled. No stock or financial records were changed.')
  }

  return <section className="opening-stock" aria-labelledby="opening-stock-title">
    <div className="opening-stock-banner" role="note"><strong>Local synthetic draft</strong><span>Drafts are stored in this browser under the selected synthetic tenant. Review does not change inventory, reservations or financial records.</span></div>
    <div className="opening-context"><label>Synthetic tenant<select value={tenant.id} onChange={event => switchBusiness(event.target.value)}>{openingStockFixtures.tenants.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label><label>Synthetic role<select value={role} onChange={event => { setRole(event.target.value); onRoleChange?.(event.target.value); setError(''); setNotice('') }}><option value="owner">Owner</option><option value="admin">Admin</option><option value="staff">Staff</option></select></label></div>
    <div className="opening-stock-heading"><div><p className="eyebrow">Inventory setup</p><h2 id="opening-stock-title">Opening Stock Drafts</h2><p>Record and review existing quantities before a future, separately approved posting workflow.</p></div>
      <button className="opening-primary" onClick={startDraft} disabled={!canPrepare || !items.length || !locations.length}><Plus size={17}/>New draft</button></div>
    {!canPrepare && <p className="opening-stock-error" role="alert">Your current role cannot prepare Opening Stock drafts.</p>}
    {(!items.length || !locations.length) && <p className="opening-stock-error" role="status">No synthetic items or locations are configured for this tenant.</p>}
    <div className="opening-stock-layout"><aside className="opening-stock-list" aria-label="Draft list"><h3>Drafts</h3>
      {state.drafts.filter(row => row.tenantId === tenant.id).length === 0 && <p className="opening-muted">No drafts yet.</p>}
      {state.drafts.filter(row => row.tenantId === tenant.id).map(row => <button key={row.id} className={`opening-draft-choice ${row.id === draft?.id ? 'active' : ''}`} onClick={() => chooseDraft(row.id)} aria-current={row.id === draft?.id ? 'page' : undefined}><span>{row.id}</span><small>{row.status} · {row.lines.length} lines</small></button>)}
    </aside><div className="opening-stock-workspace">
      {!draft ? <div className="opening-empty"><ClipboardCheck size={28}/><h3>Select or create a draft</h3><p>Each draft belongs to {activeBusiness.name}.</p></div> : <>
        <div className="opening-draft-title"><div><span className={`opening-status ${draft.status}`}>{draft.status}</span><h3>{draft.id}</h3><p>{draft.tenantName} · {new Date(draft.updatedAt).toLocaleString()}</p></div>{draft.status !== 'cancelled' && canManageDraft && <button className="opening-secondary danger" onClick={cancel}><Trash2 size={16}/>Cancel draft</button>}</div>
        {draft.status === 'editing' && <form className="opening-line-form" onSubmit={saveDraftLine}>
          <label>Physical item<select required value={itemId} onChange={event => { setItemId(event.target.value); setError('') }}><option value="">Select item</option>{items.map(item => <option value={item.id} key={item.id}>{item.name} ({item.unit})</option>)}</select></label>
          <label>Stock location<select required value={locationId} onChange={event => { setLocationId(event.target.value); setError('') }}><option value="">Select location</option>{locations.map(location => <option value={location.id} key={location.id}>{location.name}</option>)}</select></label>
          <label>Opening quantity<input required inputMode="decimal" autoComplete="off" value={quantity} onChange={event => { setQuantity(event.target.value); setError('') }} placeholder="e.g. 12 or 2.5" aria-describedby="opening-quantity-help"/><small id="opening-quantity-help">Positive quantity only; up to three decimals. No unit conversion is applied.</small></label>
          <div className="opening-form-actions"><button className="opening-primary" type="submit"><Check size={16}/>{editingLineId ? 'Save line' : 'Add line'}</button>{editingLineId && <button type="button" className="opening-secondary" onClick={clearForm}>Stop editing</button>}</div>
        </form>}
        <div className="opening-lines-wrap"><table className="opening-lines"><caption>Draft lines · {draft.lines.length}</caption><thead><tr><th scope="col">Item</th><th scope="col">Location</th><th scope="col">Quantity</th><th scope="col">Actions</th></tr></thead><tbody>{draft.lines.map(line => { const item = items.find(row => row.id === line.itemId); const location = locations.find(row => row.id === line.locationId); return <tr key={line.id}><td>{item?.name ?? 'Unavailable item'}</td><td>{location?.name ?? 'Unavailable location'}</td><td>{line.quantity} {line.unit}</td><td>{draft.status === 'editing' ? <span className="opening-row-actions"><button className="opening-text-button" onClick={() => editLine(line)}>Edit</button><button className="opening-text-button danger-text" onClick={() => persist(removeLine(state, draft.id, line.id, new Date().toISOString()))}>Remove</button></span> : <span>Locked for review</span>}</td></tr> })}</tbody></table></div>
        {draft.status === 'editing' && <button className="opening-primary" onClick={doReview} disabled={!draft.lines.length}><ClipboardCheck size={17}/>Review draft</button>}
        {draft.status === 'reviewed' && <div className="opening-reviewed" role="status"><Check size={18}/><span>Reviewed and locked. Posting is not available in this workflow.</span>{canManageDraft && <button className="opening-secondary" onClick={reopen}><RotateCcw size={16}/>Return to editing</button>}</div>}
      </>}
      {error && <p className="opening-stock-error" role="alert">{error}</p>}{notice && <p className="opening-stock-notice" role="status">{notice}</p>}
      <p className="opening-audit-note">Local draft history records creation, line changes, review, return to editing and cancellation. It is a synthetic audit trail, not the canonical business audit log.</p>
    </div></div>
  </section>
}
