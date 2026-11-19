import { useMemo, useState } from 'react'
import { ClipboardCheck, Plus, RotateCcw, Save, Trash2 } from 'lucide-react'
import type { BusinessContext } from './AuthGate'
import { openingStockFixtures } from '../lib/openingStockDraft.js'
import { previewStocktakeDiscrepancies } from '../lib/stocktakeDiscrepancyPreview.js'
import {
  addCountLine, cancelCountDraft, createCountDraft, createTemplate, editCount, emptyStocktakeState,
  loadStocktakeState, removeCountLine, removeTemplate, resetCountDraft, returnCountDraftToEditing,
  reviewCountDraft, saveStocktakeState, updateTemplate, type StocktakeState,
} from '../lib/stocktakeDrafts.js'
import './SyntheticStocktakes.css'

const now = () => new Date().toISOString()

export default function SyntheticStocktakes({ business }: { business: BusinessContext }) {
  const [tenantId, setTenantId] = useState(business.id)
  const [role, setRole] = useState(business.role)
  const tenant = openingStockFixtures.tenants.find(row => row.id === tenantId) ?? openingStockFixtures.tenants[0]
  const [state, setState] = useState<StocktakeState>(() => typeof localStorage === 'undefined' ? emptyStocktakeState(tenant.id) : loadStocktakeState(localStorage, tenant.id))
  const [templateName, setTemplateName] = useState('')
  const [templateLines, setTemplateLines] = useState<Array<{ itemId: string; locationId: string }>>([])
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null)
  const [countItem, setCountItem] = useState('')
  const [countLocation, setCountLocation] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const items = useMemo(() => openingStockFixtures.items.filter(row => row.tenantId === tenant.id), [tenant.id])
  const locations = useMemo(() => openingStockFixtures.locations.filter(row => row.tenantId === tenant.id), [tenant.id])
  const draft = state.drafts.find(row => row.id === state.selectedDraftId && row.tenantId === tenant.id)
  const allowed = ['owner', 'admin', 'staff'].includes(role)
  const canApprovePreparation = ['owner', 'admin'].includes(role)
  const discrepancyPreview = draft ? previewStocktakeDiscrepancies(draft, tenant.id, role) : null

  function persist(next: StocktakeState, statusText = 'Draft data saved locally.') {
    setState(next)
    if (typeof localStorage === 'undefined' || !saveStocktakeState(localStorage, next, tenant.id)) setNotice('Changes remain in this page session; browser storage is unavailable.')
    else setNotice(statusText)
  }
  function apply(result: { state: StocktakeState; error?: string }, message?: string) {
    if (result.error) { setError(result.error); setNotice(''); return }
    persist(result.state, message); setError('')
  }
  function switchTenant(nextId: string) {
    setTenantId(nextId)
    setState(typeof localStorage === 'undefined' ? emptyStocktakeState(nextId) : loadStocktakeState(localStorage, nextId))
    setTemplateName(''); setTemplateLines([]); setEditingTemplateId(null); setError(''); setNotice('Tenant changed. Only that tenant’s synthetic templates and drafts are shown.')
  }
  function toggleTemplateLine(itemId: string, locationId: string) { setTemplateLines(current => current.some(line => line.itemId === itemId && line.locationId === locationId) ? current.filter(line => line.itemId !== itemId || line.locationId !== locationId) : [...current, { itemId, locationId }]) }
  function saveTemplate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input = { name: templateName, lines: templateLines.map(line => ({ ...line, unit: items.find(item => item.id === line.itemId)?.unit ?? '' })) }
    if (editingTemplateId) apply(updateTemplate(state, role, editingTemplateId, input, now()), 'Reusable stocktake template updated locally.')
    else apply(createTemplate(state, role, input, now()), 'Reusable stocktake template created locally.')
    setTemplateName(''); setTemplateLines([]); setEditingTemplateId(null)
  }
  function editTemplate(templateId: string) {
    const template = state.templates.find(row => row.id === templateId)
    if (!template) return
    setTemplateName(template.name); setTemplateLines(template.lines.map(line => ({ itemId: line.itemId, locationId: line.locationId }))); setEditingTemplateId(templateId)
  }
  function resetTemplateForm() {
    setTemplateName(''); setTemplateLines([]); setEditingTemplateId(null)
  }
  function createFromTemplate(templateId: string) { apply(createCountDraft(state, role, templateId, now()), 'Stocktake draft created from the selected template.') }

  return <section className="synthetic-stocktakes" aria-labelledby="synthetic-stocktake-title">
    <div className="synthetic-stocktake-banner" role="note"><strong>Local synthetic preparation only.</strong> No live stocktake, submission, approval, posting, movement, balance or financial effect is available.</div>
    <div className="synthetic-stocktake-context"><label>Synthetic tenant<select value={tenant.id} onChange={event => switchTenant(event.target.value)}>{openingStockFixtures.tenants.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label><label>Synthetic role<select value={role} onChange={event => setRole(event.target.value)}><option value="owner">Owner</option><option value="admin">Admin</option><option value="staff">Staff</option></select></label></div>
    <div className="synthetic-stocktake-header"><div><p className="eyebrow">Inventory · synthetic demo</p><h2 id="synthetic-stocktake-title">Stocktake Templates &amp; Drafts</h2><p>Prepare reusable count scopes and practice counts without changing inventory.</p></div></div>
    {!allowed && <p className="synthetic-error" role="alert">Your current role cannot prepare stocktake drafts.</p>}
    <div className="synthetic-stocktake-grid"><section className="synthetic-panel" aria-labelledby="template-title"><h3 id="template-title">Reusable templates</h3>
      <form onSubmit={saveTemplate} className="synthetic-form"><label>Template name<input value={templateName} onChange={event => setTemplateName(event.target.value)} required maxLength={80}/></label><fieldset><legend>Item and location scope</legend>{items.map(item => locations.map(location => <label className="synthetic-check" key={`${item.id}:${location.id}`}><input type="checkbox" checked={templateLines.some(line => line.itemId === item.id && line.locationId === location.id)} onChange={() => toggleTemplateLine(item.id, location.id)}/><span>{item.name} · {location.name}</span></label>))}</fieldset><div className="synthetic-actions"><button className="synthetic-primary" disabled={!allowed} type="submit"><Save size={16}/>{editingTemplateId ? 'Update template' : 'Save template'}</button><button type="button" className="synthetic-secondary" onClick={resetTemplateForm}>Reset form</button></div></form>
      {state.templates.filter(row => row.tenantId === tenant.id).map(template => <article className="synthetic-list-row" key={template.id}><div><strong>{template.name}</strong><small>{template.lines.length} item/location counts</small></div><div className="synthetic-actions"><button className="synthetic-link" onClick={() => editTemplate(template.id)}>Edit</button><button className="synthetic-link danger" onClick={() => apply(removeTemplate(state, role, template.id, now()))}>Remove</button><button className="synthetic-secondary" disabled={!allowed} onClick={() => createFromTemplate(template.id)}><Plus size={15}/>Use template</button></div></article>)}
    </section><section className="synthetic-panel" aria-labelledby="draft-title"><h3 id="draft-title">Count draft</h3>
      {!draft ? <p className="synthetic-muted">Choose “Use template” to create a count draft for {tenant.name}.</p> : <>
        <div className="synthetic-draft-meta"><span className={`synthetic-status ${draft.status}`}>{draft.status}</span><strong>{draft.templateName}</strong></div>
        {draft.status === 'editing' && <div className="synthetic-add-line"><label>Add item<select value={countItem} onChange={event => setCountItem(event.target.value)}><option value="">Select item</option>{items.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label><label>Location<select value={countLocation} onChange={event => setCountLocation(event.target.value)}><option value="">Select location</option>{locations.map(location => <option value={location.id} key={location.id}>{location.name}</option>)}</select></label><button className="synthetic-secondary" onClick={() => { apply(addCountLine(state, role, draft.id, countItem, countLocation, now())); setCountItem(''); setCountLocation('') }}><Plus size={15}/>Add line</button></div>}
        <div className="synthetic-table-wrap"><table><caption>Physical counts · blank means not counted</caption><thead><tr><th scope="col">Item</th><th scope="col">Location</th><th scope="col">Count</th><th scope="col">Expected<br/>(synthetic fixture)</th><th scope="col">Difference</th><th scope="col">Actions</th></tr></thead><tbody>{draft.lines.map(line => {
          const comparison = discrepancyPreview?.lines.find(row => row.lineId === line.id)
          return <tr key={line.id}><td>{items.find(row => row.id === line.itemId)?.name}</td><td>{locations.find(row => row.id === line.locationId)?.name}</td><td>{draft.status === 'editing' ? <label className="sr-only" htmlFor={`count-${line.id}`}>Count for {items.find(row => row.id === line.itemId)?.name}</label> : null}{draft.status === 'editing' ? <input id={`count-${line.id}`} inputMode="decimal" value={line.countedQuantity} aria-label={`Count for ${items.find(row => row.id === line.itemId)?.name}`} onChange={event => apply(editCount(state, role, draft.id, line.id, event.target.value, now()))}/> : line.countedQuantity || 'Uncounted'}</td><td>{comparison?.expectedQuantity ?? (discrepancyPreview?.status === 'stale' ? 'Stale fixture' : 'Unavailable')}</td><td>{comparison ? <span className={`synthetic-difference ${comparison.status}`} aria-label={`${comparison.status}: ${comparison.difference}`}>{Number(comparison.difference) > 0 ? '+' : ''}{comparison.difference} · {comparison.status}</span> : 'Not calculated'}</td><td>{draft.status === 'editing' ? <button className="synthetic-link danger" onClick={() => apply(removeCountLine(state, role, draft.id, line.id, now()))}>Remove line</button> : 'Locked for review'}</td></tr>
        })}</tbody></table></div>
        {discrepancyPreview && <div className={`synthetic-discrepancy-feedback ${discrepancyPreview.status}`} role="status" aria-live="polite"><strong>Non-posting discrepancy preview</strong><p>{discrepancyPreview.feedback}</p><small>Expected quantities come only from versioned synthetic fixtures. This comparison does not accept, approve, or post any variance.</small></div>}
        {draft.status === 'editing' && <div className="synthetic-actions"><button className="synthetic-primary" disabled={!canApprovePreparation || !draft.lines.length || draft.lines.some(line => line.countedQuantity === '')} onClick={() => apply(reviewCountDraft(state, role, draft.id, now()), 'Draft reviewed and locked locally. No stocktake submission or posting occurred.')}><ClipboardCheck size={16}/>Review draft</button><button className="synthetic-secondary" disabled={!canApprovePreparation} onClick={() => apply(resetCountDraft(state, role, draft.id, now()), 'Draft counts reset locally.')}>Reset counts</button><button className="synthetic-secondary danger" disabled={!canApprovePreparation} onClick={() => { if (window.confirm('Cancel this local synthetic stocktake draft?')) apply(cancelCountDraft(state, role, draft.id, now()), 'Draft cancelled locally.') }}><Trash2 size={15}/>Cancel draft</button></div>}
        {draft.status === 'reviewed' && <div className="synthetic-reviewed" role="status">Reviewed. Not submitted. <button className="synthetic-secondary" disabled={!canApprovePreparation} onClick={() => apply(returnCountDraftToEditing(state, role, draft.id, now()), 'Draft returned to editing.') }><RotateCcw size={15}/>Return to editing</button></div>}
      </>}
      {error && <p role="alert" className="synthetic-error">{error}</p>}{notice && <p role="status" className="synthetic-notice">{notice}</p>}
      <p className="synthetic-audit-note">Template and draft changes are recorded in tenant-scoped synthetic local history only. Owner/Admin approval and posting remain in the existing protected workflow and are not implemented here.</p>
    </section></div>
  </section>
}
