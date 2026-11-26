import { useMemo, useState, type FormEvent } from 'react'
import { ClipboardCheck, Plus, RotateCcw, Save, Trash2 } from 'lucide-react'
import type { BusinessContext } from './AuthGate'
import { openingStockFixtures } from '../lib/openingStockDraft.js'
import { previewStocktakeDiscrepancies } from '../lib/stocktakeDiscrepancyPreview.js'
import {
  addCountLine, approveCountDraft, cancelCountDraft, createCountDraft, createCountDraftFromScope, createLinkedCorrectionDraft, createTemplate,
  editCount, editCountExplanation, emptyStocktakeState, loadStocktakeState, removeCountLine,
  removeTemplate, resetCountDraft, returnCountDraftToEditing, reviewCountDraft, saveStocktakeState, submitCountDraft,
  syntheticClosedStocktakeFixtures,
  updateTemplate, type StocktakeState,
} from '../lib/stocktakeDrafts.js'
import './SyntheticStocktakes.css'

const now = () => new Date().toISOString()
type PreparationMode = 'full' | 'quick' | 'custom'

export default function SyntheticStocktakes({ business, onTenantChange, onRoleChange }: { business: BusinessContext; onTenantChange?: (tenantId: string) => void; onRoleChange?: (role: string) => void }) {
  const [tenantId, setTenantId] = useState(business.id)
  const [role, setRole] = useState(business.role)
  const tenant = openingStockFixtures.tenants.find(row => row.id === tenantId) ?? openingStockFixtures.tenants[0]
  const [state, setState] = useState<StocktakeState>(() => typeof localStorage === 'undefined' ? emptyStocktakeState(tenant.id) : loadStocktakeState(localStorage, tenant.id))
  const [templateName, setTemplateName] = useState('')
  const [templateLines, setTemplateLines] = useState<Array<{ itemId: string; locationId: string }>>([])
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null)
  const [preparationMode, setPreparationMode] = useState<PreparationMode>('full')
  const [scopeLocation, setScopeLocation] = useState(openingStockFixtures.locations.find(row => row.tenantId === business.id)?.id ?? '')
  const [quickItems, setQuickItems] = useState<string[]>([])
  const [customLines, setCustomLines] = useState<Array<{ itemId: string; locationId: string }>>([])
  const [preparationName, setPreparationName] = useState('')
  const [countItem, setCountItem] = useState('')
  const [countLocation, setCountLocation] = useState('')
  const [countInputs, setCountInputs] = useState<Record<string, string>>({})
  const [invalidCountKeys, setInvalidCountKeys] = useState<string[]>([])
  const [returnReason, setReturnReason] = useState('')
  const [correctionReason, setCorrectionReason] = useState('')
  const [correctionSourceId, setCorrectionSourceId] = useState(syntheticClosedStocktakeFixtures.find(row => row.tenantId === tenant.id)?.id ?? '')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const items = useMemo(() => openingStockFixtures.items.filter(row => row.tenantId === tenant.id), [tenant.id])
  const locations = useMemo(() => openingStockFixtures.locations.filter(row => row.tenantId === tenant.id), [tenant.id])
  const correctionSources = useMemo(() => syntheticClosedStocktakeFixtures.filter(row => row.tenantId === tenant.id && row.status === 'closed'), [tenant.id])
  const draft = state.drafts.find(row => row.id === state.selectedDraftId && row.tenantId === tenant.id)
  const tenantDrafts = state.drafts.filter(row => row.tenantId === tenant.id && row.status !== 'cancelled')
  const allowed = ['owner', 'admin', 'staff'].includes(role)
  const canApprovePreparation = ['owner', 'admin'].includes(role)
  const discrepancyPreview = draft ? previewStocktakeDiscrepancies(draft, tenant.id, role) : null
  const discrepancyLinesByLocation = (() => {
    if (discrepancyPreview?.status !== 'ready') return []
    const counts = new Map<string, number>()
    for (const line of discrepancyPreview.lines) {
      if (line.status !== 'match') {
        const source = draft?.lines.find(row => row.id === line.lineId)
        if (source) counts.set(source.locationId, (counts.get(source.locationId) ?? 0) + 1)
      }
    }
    return [...counts.entries()].map(([locationId, count]) => ({
      id: locationId, name: locations.find(row => row.id === locationId)?.name ?? 'Location unavailable', count,
    }))
  })()

  function persist(next: StocktakeState, statusText = 'Draft data saved locally.') {
    setState(next)
    if (typeof localStorage === 'undefined' || !saveStocktakeState(localStorage, next, tenant.id)) setNotice('Changes remain in this page session; browser storage is unavailable.')
    else setNotice(statusText)
  }
  function apply(result: { state: StocktakeState; error?: string }, message?: string) {
    if (result.error) { setError(result.error); setNotice(''); return false }
    persist(result.state, message); setError(''); return true
  }
  function switchTenant(nextId: string) {
    setTenantId(nextId)
    setState(typeof localStorage === 'undefined' ? emptyStocktakeState(nextId) : loadStocktakeState(localStorage, nextId))
    setTemplateName(''); setTemplateLines([]); setEditingTemplateId(null); setQuickItems([]); setCustomLines([])
    setCountInputs({}); setCorrectionReason(''); setCorrectionSourceId(syntheticClosedStocktakeFixtures.find(row => row.tenantId === nextId)?.id ?? '')
    setInvalidCountKeys([])
    setScopeLocation(openingStockFixtures.locations.find(row => row.tenantId === nextId)?.id ?? '')
    setError(''); setNotice('Tenant changed. Only that tenant’s synthetic templates and drafts are shown.')
    onTenantChange?.(nextId)
  }
  function toggleTemplateLine(itemId: string, locationId: string) { setTemplateLines(current => current.some(line => line.itemId === itemId && line.locationId === locationId) ? current.filter(line => line.itemId !== itemId || line.locationId !== locationId) : [...current, { itemId, locationId }]) }
  function toggleCustomLine(itemId: string, locationId: string) { setCustomLines(current => current.some(line => line.itemId === itemId && line.locationId === locationId) ? current.filter(line => line.itemId !== itemId || line.locationId !== locationId) : [...current, { itemId, locationId }]) }
  function toggleQuickItem(itemId: string) { setQuickItems(current => current.includes(itemId) ? current.filter(id => id !== itemId) : [...current, itemId]) }
  function saveTemplate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input = { name: templateName, lines: templateLines.map(line => ({ ...line, unit: items.find(item => item.id === line.itemId)?.unit ?? '' })) }
    const saved = editingTemplateId ? updateTemplate(state, role, editingTemplateId, input, now()) : createTemplate(state, role, input, now())
    if (apply(saved, editingTemplateId ? 'Reusable stocktake template updated locally.' : 'Reusable stocktake template created locally.')) {
      setTemplateName(''); setTemplateLines([]); setEditingTemplateId(null)
    }
  }
  function editTemplate(templateId: string) {
    const template = state.templates.find(row => row.id === templateId && row.tenantId === tenant.id)
    if (!template) return
    setTemplateName(template.name); setTemplateLines(template.lines.map(line => ({ itemId: line.itemId, locationId: line.locationId }))); setEditingTemplateId(templateId)
  }
  function resetTemplateForm() { setTemplateName(''); setTemplateLines([]); setEditingTemplateId(null) }
  function createFromTemplate(templateId: string) { apply(createCountDraft(state, role, templateId, now()), 'Stocktake draft created from the selected template.') }
  function prepareCount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const lines = preparationMode === 'full'
      ? items.map(item => ({ itemId: item.id, locationId: scopeLocation }))
      : preparationMode === 'quick'
        ? quickItems.map(itemId => ({ itemId, locationId: scopeLocation }))
        : customLines
    const result = createCountDraftFromScope(state, role, { mode: preparationMode, locationId: scopeLocation, name: preparationName, lines }, now())
    if (apply(result, `${preparationMode === 'full' ? 'Full' : preparationMode === 'quick' ? 'Quick' : 'Custom'} synthetic stocktake draft prepared locally.`)) {
      setPreparationName(''); setQuickItems([]); setCustomLines([])
    }
  }
  function selectDraft(draftId: string) {
    if (!tenantDrafts.some(row => row.id === draftId)) return
    persist({ ...state, selectedDraftId: draftId }, 'Selected tenant draft opened.')
  }
  function countInputKey(draftId: string, lineId: string) { return `${tenant.id}:${draftId}:${lineId}` }
  function countInputValue(draftId: string, lineId: string, savedValue: string) { return countInputs[countInputKey(draftId, lineId)] ?? savedValue }
  function hasPendingCount(draftId: string, lines: Array<{ id: string; countedQuantity: string }>) {
    return lines.some(line => countInputs[countInputKey(draftId, line.id)] !== undefined && countInputs[countInputKey(draftId, line.id)] !== line.countedQuantity)
  }
  function updateCount(draftId: string, lineId: string, value: string) {
    const key = countInputKey(draftId, lineId)
    setCountInputs(current => ({ ...current, [key]: value }))
    setInvalidCountKeys(current => current.filter(row => row !== key))
    setError('')
  }
  function commitCount(draftId: string, lineId: string) {
    const key = countInputKey(draftId, lineId)
    const value = countInputs[key]
    if (value === undefined) return
    const result = editCount(state, role, draftId, lineId, value, now())
    if (result.error) { setError(result.error); setNotice(''); setInvalidCountKeys(current => [...new Set([...current, key])]); return }
    persist(result.state)
    setError('')
    setCountInputs(current => { const next = { ...current }; delete next[key]; return next })
    setInvalidCountKeys(current => current.filter(row => row !== key))
  }
  function updateExplanation(draftId: string, lineId: string, value: string) { apply(editCountExplanation(state, role, draftId, lineId, value, now())) }
  function returnReviewedDraft() {
    if (!draft) return
    if (apply(returnCountDraftToEditing(state, role, draft.id, now(), returnReason), 'Draft returned for a new count. Prior counts are retained in local synthetic recount history.')) setReturnReason('')
  }
  function createCorrectionDraft() {
    if (apply(createLinkedCorrectionDraft(state, role, correctionSourceId, correctionReason, now()), 'Linked correction draft created from a closed synthetic source fixture. No stock effect occurred.')) setCorrectionReason('')
  }
  function cancelSelectedDraft() {
    if (!draft || !window.confirm('Cancel this local synthetic stocktake draft?')) return
    if (apply(cancelCountDraft(state, role, draft.id, now()), 'Draft cancelled locally.')) setCountInputs({})
  }

  return <section className="synthetic-stocktakes" aria-labelledby="synthetic-stocktake-title">
    <div className="synthetic-stocktake-banner" role="note"><strong>Local synthetic preparation only.</strong> No live stocktake, submission, approval, posting, movement, balance or financial effect is available.</div>
    <div className="synthetic-stocktake-context">
      <label>Synthetic tenant<select value={tenant.id} onChange={event => switchTenant(event.target.value)}>{openingStockFixtures.tenants.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
      <label>Synthetic role<select value={role} onChange={event => { setRole(event.target.value); onRoleChange?.(event.target.value) }}><option value="owner">Owner</option><option value="admin">Admin</option><option value="staff">Staff</option></select></label>
    </div>
    <div className="synthetic-stocktake-header"><div><p className="eyebrow">Inventory · synthetic demo</p><h2 id="synthetic-stocktake-title">Stocktake preparation &amp; review</h2><p>Prepare a location-scoped count, capture physical quantities, and explain differences without changing stock.</p></div></div>
    {!allowed && <p className="synthetic-error" role="alert">Your current role cannot prepare stocktake drafts.</p>}

    <section className="synthetic-panel synthetic-preparation-panel" aria-labelledby="prepare-count-title">
      <h3 id="prepare-count-title">Prepare a count</h3>
      <p className="synthetic-muted">Blank means not counted. Enter <strong>0</strong> to record a counted zero. Preparation uses synthetic items and locations only.</p>
      <form onSubmit={prepareCount} className="synthetic-form">
        <fieldset className="synthetic-mode-picker"><legend>Preparation scope</legend>
          <label className="synthetic-radio"><input type="radio" name="preparation-mode" value="full" checked={preparationMode === 'full'} onChange={() => setPreparationMode('full')}/><span><strong>Full</strong><small>Every synthetic tenant item at one location.</small></span></label>
          <label className="synthetic-radio"><input type="radio" name="preparation-mode" value="quick" checked={preparationMode === 'quick'} onChange={() => setPreparationMode('quick')}/><span><strong>Quick</strong><small>A selected subset at one location.</small></span></label>
          <label className="synthetic-radio"><input type="radio" name="preparation-mode" value="custom" checked={preparationMode === 'custom'} onChange={() => setPreparationMode('custom')}/><span><strong>Custom</strong><small>Choose item and location pairs.</small></span></label>
        </fieldset>
        {preparationMode !== 'custom' && <label>Count location<select required value={scopeLocation} onChange={event => setScopeLocation(event.target.value)}><option value="">Select location</option>{locations.map(location => <option key={location.id} value={location.id}>{location.name}</option>)}</select></label>}
        {preparationMode === 'quick' && <fieldset><legend>Items for this quick count</legend>{items.map(item => <label className="synthetic-check" key={item.id}><input type="checkbox" checked={quickItems.includes(item.id)} onChange={() => toggleQuickItem(item.id)}/><span>{item.name} · {item.unit}</span></label>)}</fieldset>}
        {preparationMode === 'custom' && <fieldset><legend>Custom item and location pairs</legend>{items.flatMap(item => locations.map(location => <label className="synthetic-check" key={`${item.id}:${location.id}`}><input type="checkbox" checked={customLines.some(line => line.itemId === item.id && line.locationId === location.id)} onChange={() => toggleCustomLine(item.id, location.id)}/><span>{item.name} · {location.name} · {item.unit}</span></label>))}</fieldset>}
        <label>Draft name <span className="synthetic-muted">(optional)</span><input value={preparationName} onChange={event => setPreparationName(event.target.value)} maxLength={80} placeholder="For example, Main store weekly count"/></label>
        <div className="synthetic-actions"><button className="synthetic-primary" disabled={!allowed} type="submit"><Plus size={16}/>Prepare {preparationMode} draft</button></div>
      </form>
    </section>

    <div className="synthetic-stocktake-grid">
      <section className="synthetic-panel" aria-labelledby="template-title"><h3 id="template-title">Reusable templates</h3>
        <form onSubmit={saveTemplate} className="synthetic-form"><label>Template name<input value={templateName} onChange={event => setTemplateName(event.target.value)} required maxLength={80}/></label><fieldset><legend>Item and location scope</legend>{items.map(item => locations.map(location => <label className="synthetic-check" key={`${item.id}:${location.id}`}><input type="checkbox" checked={templateLines.some(line => line.itemId === item.id && line.locationId === location.id)} onChange={() => toggleTemplateLine(item.id, location.id)}/><span>{item.name} · {location.name}</span></label>))}</fieldset><div className="synthetic-actions"><button className="synthetic-primary" disabled={!allowed} type="submit"><Save size={16}/>{editingTemplateId ? 'Update template' : 'Save template'}</button><button type="button" className="synthetic-secondary" onClick={resetTemplateForm}>Reset form</button></div></form>
        {state.templates.filter(row => row.tenantId === tenant.id).map(template => <article className="synthetic-list-row" key={template.id}><div><strong>{template.name}</strong><small>{template.lines.length} item/location counts</small></div><div className="synthetic-actions"><button className="synthetic-link" type="button" onClick={() => editTemplate(template.id)}>Edit</button><button className="synthetic-link danger" type="button" onClick={() => apply(removeTemplate(state, role, template.id, now()))}>Remove</button><button className="synthetic-secondary" type="button" disabled={!allowed} onClick={() => createFromTemplate(template.id)}><Plus size={15}/>Use template</button></div></article>)}
      </section>

      <section className="synthetic-panel" aria-labelledby="draft-title"><h3 id="draft-title">Count drafts</h3>
        {tenantDrafts.length > 0 && <nav className="synthetic-draft-list" aria-label="Drafts for selected tenant">{tenantDrafts.map(row => <button key={row.id} type="button" className={row.id === draft?.id ? 'selected' : ''} aria-current={row.id === draft?.id ? 'true' : undefined} onClick={() => selectDraft(row.id)}><span>{row.templateName}</span><small>{row.status} · {row.lines.length} lines</small></button>)}</nav>}
        {canApprovePreparation && correctionSources.length > 0 && <form className="synthetic-correction-source" onSubmit={event => { event.preventDefault(); createCorrectionDraft() }}><strong>Prepare a linked correction</strong><p>Choose a closed and posted synthetic source fixture. This creates only a local draft; it does not write movements or balances.</p><label>Closed stocktake source<select required value={correctionSourceId} onChange={event => setCorrectionSourceId(event.target.value)}>{correctionSources.map(source => <option key={source.id} value={source.id}>{source.id} · {source.lines.length} lines</option>)}</select></label><label>Correction reason<input required value={correctionReason} onChange={event => setCorrectionReason(event.target.value)} maxLength={500}/></label><button className="synthetic-secondary" type="submit"><RotateCcw size={15}/>Create linked correction draft</button></form>}
        {!draft ? <p className="synthetic-muted">Prepare a count or choose “Use template” to create a draft for {tenant.name}.</p> : <>
          <div className="synthetic-draft-meta"><span className={`synthetic-status ${draft.status}`}>{draft.status}</span><strong>{draft.templateName}</strong><small>{draft.preparationMode ? `${draft.preparationMode} scope` : 'template scope'}</small>{(draft.recountNumber ?? 0) > 0 && <small>Recount {draft.recountNumber}</small>}{draft.correctionOfStocktakeId && <small>Linked correction of closed source {draft.correctionOfStocktakeId}</small>}</div>
          {draft.reviewReturnReason && <p className="synthetic-correction-note"><strong>Returned for correction:</strong> {draft.reviewReturnReason}</p>}
          {draft.correctionReason && <p className="synthetic-correction-note"><strong>Linked correction reason:</strong> {draft.correctionReason}</p>}
          {draft.status === 'editing' && <div className="synthetic-add-line"><label>Add item<select value={countItem} onChange={event => setCountItem(event.target.value)}><option value="">Select item</option>{items.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label><label>Location<select value={countLocation} onChange={event => setCountLocation(event.target.value)}><option value="">Select location</option>{locations.map(location => <option value={location.id} key={location.id}>{location.name}</option>)}</select></label><button className="synthetic-secondary" type="button" disabled={!allowed} onClick={() => { if (apply(addCountLine(state, role, draft.id, countItem, countLocation, now()))) { setCountItem(''); setCountLocation('') } }}><Plus size={15}/>Add line</button></div>}
          <div className="synthetic-table-wrap"><table><caption>Physical counts · blank means not counted; zero is a counted quantity</caption><thead><tr><th scope="col">Item</th><th scope="col">Location</th><th scope="col">Count</th><th scope="col">Expected<br/>(synthetic fixture)</th><th scope="col">Difference</th><th scope="col">Explanation</th><th scope="col">Actions</th></tr></thead><tbody>{draft.lines.map(line => {
            const itemName = items.find(row => row.id === line.itemId)?.name ?? 'Item unavailable'
            const comparison = discrepancyPreview?.lines.find(row => row.lineId === line.id)
            const inputKey = countInputKey(draft.id, line.id)
            return <tr key={line.id}><td>{itemName}</td><td>{locations.find(row => row.id === line.locationId)?.name ?? 'Location unavailable'}</td><td>{draft.status === 'editing' ? <label className="sr-only" htmlFor={`count-${line.id}`}>Count for {itemName}</label> : null}{draft.status === 'editing' ? <input id={`count-${line.id}`} inputMode="decimal" value={countInputValue(draft.id, line.id, line.countedQuantity)} aria-label={`Count for ${itemName}`} aria-describedby="stocktake-count-help" aria-invalid={invalidCountKeys.includes(inputKey)} onChange={event => updateCount(draft.id, line.id, event.target.value)} onBlur={() => commitCount(draft.id, line.id)}/> : line.countedQuantity === '' ? 'Uncounted' : line.countedQuantity}</td><td>{comparison?.expectedQuantity ?? (discrepancyPreview?.status === 'stale' ? 'Stale fixture' : 'Unavailable')}</td><td>{comparison ? <span className={`synthetic-difference ${comparison.status}`} aria-label={`${comparison.status}: ${comparison.difference}`}>{Number(comparison.difference) > 0 ? '+' : ''}{comparison.difference} · {comparison.status}</span> : 'Not calculated'}</td><td>{draft.status === 'editing' ? <label className="sr-only" htmlFor={`explanation-${line.id}`}>Optional variance explanation for {itemName}</label> : null}{draft.status === 'editing' ? <textarea id={`explanation-${line.id}`} value={line.varianceExplanation ?? ''} maxLength={500} aria-label={`Optional variance explanation for ${itemName}`} placeholder="Optional note" onChange={event => updateExplanation(draft.id, line.id, event.target.value)}/> : line.varianceExplanation || '—'}</td><td>{draft.status === 'editing' ? <button className="synthetic-link danger" type="button" onClick={() => apply(removeCountLine(state, role, draft.id, line.id, now()))}>Remove line</button> : draft.status === 'approved' ? 'Approved · not posted' : 'Locked for review'}</td></tr>
          })}</tbody></table></div>
          <p id="stocktake-count-help" className="synthetic-muted">Leave a count blank when the item has not been counted. Enter 0 when it was physically counted and none were present.</p>
          {discrepancyPreview && <div className={`synthetic-discrepancy-feedback ${discrepancyPreview.status}`} role="status" aria-live="polite"><strong>Non-posting discrepancy preview</strong><p>{discrepancyPreview.feedback}</p><small>Expected quantities come only from versioned synthetic fixtures. This comparison does not accept, approve, or post any variance.</small>
            {discrepancyPreview.status === 'ready' && discrepancyLinesByLocation.length > 0 && <div className="synthetic-aggregate-discrepancies"><strong>Unresolved discrepancy summary</strong><p>{discrepancyPreview.varianceCount} discrepant item/location line{discrepancyPreview.varianceCount === 1 ? '' : 's'} across {discrepancyLinesByLocation.length} location{discrepancyLinesByLocation.length === 1 ? '' : 's'}. Counts remain attached to their selected physical items; no values are allocated across variants.</p><ul>{discrepancyLinesByLocation.map(row => <li key={row.id}>{row.name}: {row.count} discrepant line{row.count === 1 ? '' : 's'}</li>)}</ul></div>}
          </div>}
          {draft.status === 'editing' && <div className="synthetic-actions"><button className="synthetic-primary" disabled={!allowed || !draft.lines.length || hasPendingCount(draft.id, draft.lines) || draft.lines.some(line => line.countedQuantity === '')} onClick={() => apply(submitCountDraft(state, role, draft.id, now()), 'Counts submitted to the local synthetic review queue. No inventory write occurred.')}><ClipboardCheck size={16}/>Submit counts for review</button><button className="synthetic-secondary" disabled={!canApprovePreparation} onClick={() => { if (apply(resetCountDraft(state, role, draft.id, now()), 'Draft counts and explanations reset locally.')) setCountInputs({}) }}>Reset counts</button><button className="synthetic-secondary danger" type="button" disabled={!canApprovePreparation} onClick={cancelSelectedDraft}><Trash2 size={15}/>Cancel draft</button></div>}
          {draft.status === 'submitted' && <div className="synthetic-reviewed"><p role="status">Submitted for Owner/Admin review. Counts are locked. This is a local synthetic state; no request was sent. {discrepancyPreview?.status === 'stale' ? 'The expected fixture is stale. Return this draft for a fresh recount before review.' : ''}</p><div className="synthetic-actions"><button className="synthetic-primary" disabled={!canApprovePreparation || discrepancyPreview?.status === 'stale'} onClick={() => apply(reviewCountDraft(state, role, draft.id, now()), 'Submitted counts reviewed locally. Approval is still required; nothing was posted.')}><ClipboardCheck size={16}/>Review submitted counts</button>{discrepancyPreview?.status === 'stale' && <button className="synthetic-secondary" disabled={!canApprovePreparation} onClick={returnReviewedDraft}><RotateCcw size={15}/>Return stale draft for recount</button>}<button className="synthetic-secondary danger" disabled={!canApprovePreparation} onClick={cancelSelectedDraft}>Cancel submitted draft</button></div></div>}
          {draft.status === 'reviewed' && <div className="synthetic-reviewed"><p role="status">{discrepancyPreview?.status === 'stale' ? 'Reviewed counts are stale. Return this draft for recount before approval.' : 'Reviewed. Owner/Admin approval is pending.'} No stock change or posting occurred.</p><label>Correction note <span className="synthetic-muted">(optional)</span><input value={returnReason} onChange={event => setReturnReason(event.target.value)} maxLength={500}/></label><div className="synthetic-actions"><button className="synthetic-primary" disabled={!canApprovePreparation || discrepancyPreview?.status === 'stale'} onClick={() => apply(approveCountDraft(state, role, draft.id, now()), 'Review approved in the local synthetic workflow. No stock effect or posting occurred.')}><ClipboardCheck size={16}/>Approve review</button><button className="synthetic-secondary" disabled={!canApprovePreparation} onClick={returnReviewedDraft}><RotateCcw size={15}/>{discrepancyPreview?.status === 'stale' ? 'Return stale draft for recount' : 'Return for recount'}</button><button className="synthetic-secondary danger" disabled={!canApprovePreparation} onClick={cancelSelectedDraft}>Cancel reviewed draft</button></div></div>}
          {draft.status === 'approved' && <div className="synthetic-reviewed"><p role="status">Approved in the local synthetic workflow. This source is not posted. Correction drafts must reference a closed, posted stocktake fixture.</p></div>}
          {draft.recountHistory && draft.recountHistory.length > 0 && <details className="synthetic-local-history"><summary>Recount history ({draft.recountHistory.length})</summary><ol>{draft.recountHistory.map((entry, index) => <li key={`${draft.id}-recount-${index}`}><strong>Returned from {entry.fromStatus}</strong> · <time dateTime={entry.at}>{entry.at}</time>{entry.reason && <p>{entry.reason}</p>}<ul>{entry.lines.map(line => <li key={line.id}>{items.find(item => item.id === line.itemId)?.name ?? 'Item unavailable'} · {locations.find(location => location.id === line.locationId)?.name ?? 'Location unavailable'}: count {line.countedQuantity} {line.unit}{line.varianceExplanation ? ` · ${line.varianceExplanation}` : ''}</li>)}</ul></li>)}</ol></details>}
        </>}
        {draft && <details className="synthetic-local-history"><summary>Local workflow audit ({state.audit.filter(entry => entry.entityId === draft.id || entry.relatedDraftId === draft.id || (draft.correctionOfStocktakeId && entry.relatedStocktakeFixtureId === draft.correctionOfStocktakeId)).length})</summary><ol>{state.audit.filter(entry => entry.entityId === draft.id || entry.relatedDraftId === draft.id || (draft.correctionOfStocktakeId && entry.relatedStocktakeFixtureId === draft.correctionOfStocktakeId)).map((entry, index) => <li key={`${draft.id}-audit-${index}`}><strong>{entry.action.replaceAll('-', ' ')}</strong> · <time dateTime={entry.at}>{entry.at}</time>{entry.actorRole && ` · ${entry.actorRole}`}{entry.reason && <p>{entry.reason}</p>}{entry.relatedDraftId && <p>Related stocktake draft: {entry.relatedDraftId}</p>}{entry.relatedStocktakeFixtureId && <p>Related closed stocktake fixture: {entry.relatedStocktakeFixtureId}</p>}</li>)}</ol></details>}
        {error && <p id="stocktake-error" role="alert" className="synthetic-error">{error}</p>}{notice && <p role="status" className="synthetic-notice">{notice}</p>}
        <p className="synthetic-audit-note">Template, count, submission, review, approval, recount and correction-link changes are recorded in tenant-scoped browser-local synthetic history only. Staff may prepare, count and submit. Owner/Admin review and approval permissions are protected. These states are not connected to the HTTP adapter, do not post inventory, and do not create movements or financial effects.</p>
      </section>
    </div>
  </section>
}
