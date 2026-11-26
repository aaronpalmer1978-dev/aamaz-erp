import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { BusinessContext } from './AuthGate'
import { supabase } from '../lib/supabase'
import {
  createStocktakeAdapter,
  StocktakeApiError,
  type StocktakeAdapter,
  type StocktakeDecision,
  type StocktakeLocation,
  type StocktakeProduct,
  type StocktakeRecord,
  type StocktakeTemplate,
  type StocktakeWorkflowType,
} from '../lib/stocktakeApi'
import {
  canSubmitRecord,
  canPostRecord,
  canReviewRecord,
  getStocktakeCapabilities,
  IdempotencyKeyCache,
  stocktakeTargets,
  targetsUseKnownLocations,
  targetKey,
  validateStocktakeCount,
} from '../lib/stocktakeWorkflow'
import './Stocktakes.css'

type Props = {
  business: BusinessContext
  /** Tests may supply a synthetic adapter; the production adapter stays write-gated. */
  adapter?: StocktakeAdapter
}

function defaultAdapter(businessId: string): StocktakeAdapter {
  return createStocktakeAdapter({
    businessId,
    getAccessToken: async () => {
      const { data, error } = await supabase.auth.getSession()
      if (error || !data.session) return null
      return data.session.access_token
    },
    baseUrl: import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000',
    // No connected Stocktake mutations until C6 clears real-PostgreSQL and authorization gates.
    writesEnabled: false,
  })
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Stocktake request failed.'
}

function validResponse(record: StocktakeRecord | null, locations: StocktakeLocation[]): boolean {
  if (!record) return true
  const targets = stocktakeTargets(record)
  const locationIds = new Set(locations.map(location => location.id))
  return targets.length > 0 && targetsUseKnownLocations(targets, locationIds)
}

function StocktakesView({ business, adapter: suppliedAdapter }: Props) {
  const api = useMemo(() => suppliedAdapter ?? defaultAdapter(business.id), [suppliedAdapter, business.id])
  const [products, setProducts] = useState<StocktakeProduct[]>([])
  const [locations, setLocations] = useState<StocktakeLocation[]>([])
  const [templates, setTemplates] = useState<StocktakeTemplate[]>([])
  const [active, setActive] = useState<StocktakeRecord | null>(null)
  const [history, setHistory] = useState<StocktakeRecord[]>([])
  const [postingEnabled, setPostingEnabled] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [refreshRequired, setRefreshRequired] = useState(false)
  const [search, setSearch] = useState('')
  const [workflowType, setWorkflowType] = useState<StocktakeWorkflowType>('full')
  const [selectedProducts, setSelectedProducts] = useState<string[]>([])
  const [selectedLocations, setSelectedLocations] = useState<string[]>([])
  const [templateRevisionId, setTemplateRevisionId] = useState('')
  const [countInputs, setCountInputs] = useState<Record<string, string>>({})
  const [reviewComment, setReviewComment] = useState('')
  const [correctionReason, setCorrectionReason] = useState('')
  const [correctionLinks, setCorrectionLinks] = useState<Record<string, string>>({})
  const [countErrors, setCountErrors] = useState<Record<string, string>>({})
  const pendingKeys = useRef(new IdempotencyKeyCache())

  const load = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true)
    try {
      const [productResponse, locationResponse, templateResponse, stocktakeResponse, statusResponse] = await Promise.all([
        api.listProducts(), api.listLocations(), api.listTemplates(), api.listStocktakes(), api.getStatus(),
      ])
      setProducts(productResponse.products.filter(product => product.is_active && product.track_stock && Boolean(product.inventory_item_id)))
      setLocations(locationResponse.locations.filter(location => location.business_id === business.id))
      setTemplates(templateResponse.templates.filter(template => template.business_id === business.id))
      setActive(stocktakeResponse.active)
      setHistory(stocktakeResponse.history)
      setPostingEnabled(statusResponse.posting_enabled)
      setCountInputs({})
      setCountErrors({})
      setRefreshRequired(false)
      setError('')
      if (stocktakeResponse.active && !validResponse(stocktakeResponse.active, locationResponse.locations)) {
        setError('The Stocktake response contains an incomplete item identity or a location outside this tenant. Count and review actions are blocked.')
      }
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setLoading(false)
    }
  }, [api, business.id])

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(false) }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const capabilities = getStocktakeCapabilities(business.role, postingEnabled, api.writesEnabled)
  const targets = useMemo(() => active ? stocktakeTargets(active) : [], [active])
  const tenantLocations = useMemo(() => locations.filter(location => location.business_id === business.id), [locations, business.id])
  const tenantLocationIds = useMemo(() => new Set(tenantLocations.map(location => location.id)), [tenantLocations])
  const scopeValid = targetsUseKnownLocations(targets, tenantLocationIds)
  const submittable = active ? scopeValid && canSubmitRecord(active, targets, countInputs) : false
  const reviewable = active ? scopeValid && canReviewRecord(active, targets, countInputs) : false
  const postable = active ? scopeValid && canPostRecord(active, targets) : false
  const selectableLocations = useMemo(() => tenantLocations.filter(location => location.is_active), [tenantLocations])
  const tenantTemplates = useMemo(() => templates.filter(template => template.business_id === business.id && !template.is_archived), [templates, business.id])
  const templateRevisions = useMemo(() => tenantTemplates.flatMap(template => template.revisions
    .filter(revision => revision.business_id === business.id && revision.template_id === template.id)
    .map(revision => ({ ...revision, templateName: template.name }))), [tenantTemplates, business.id])
  const locationById = useMemo(() => new Map(tenantLocations.map(location => [location.id, location.name])), [tenantLocations])
  const filteredProducts = useMemo(() => {
    const term = search.trim().toLocaleLowerCase()
    return products.filter(product => !term || product.sku.toLocaleLowerCase().includes(term)
      || product.product_name.toLocaleLowerCase().includes(term))
  }, [products, search])

  function keyFor(operation: string): string {
    return pendingKeys.current.get(operation)
  }

  function clearKey(operation: string) { pendingKeys.current.clear(operation) }

  async function mutate(operation: string, action: (idempotencyKey: string) => Promise<unknown>, successMessage: string) {
    if (!api.writesEnabled) {
      setError('Connected Stocktake changes are gated pending C6 real-PostgreSQL and authorization acceptance. No request was sent.')
      return
    }
    setBusy(true); setError(''); setNotice('')
    try {
      await action(keyFor(operation))
      clearKey(operation)
      setNotice(successMessage)
      await load(false)
    } catch (caught) {
      if (caught instanceof StocktakeApiError && caught.status === 409) setRefreshRequired(true)
      setError(errorMessage(caught))
    } finally { setBusy(false) }
  }

  function selectAllProducts() {
    setSelectedProducts(filteredProducts.map(product => product.id))
  }

  function updateCount(targetId: string, kind: 'line' | 'observation', value: string) {
    const key = `${kind}:${targetId}`
    setCountInputs(current => ({ ...current, [key]: value }))
    const validation = validateStocktakeCount(value)
    setCountErrors(current => ({ ...current, [key]: validation.valid ? '' : validation.message }))
  }

  async function saveCount(target: (typeof targets)[number]) {
    if (!active || !capabilities.canCount || !scopeValid) return
    const key = targetKey(target)
    const validation = validateStocktakeCount(countInputs[key] ?? target.countedQuantity ?? '')
    if (!validation.valid) { setCountErrors(current => ({ ...current, [key]: validation.message })); return }
    const nextValue = validation.value
    const operation = `count:${business.id}:${active.id}:${target.kind}:${target.id}:${nextValue ?? '<blank>'}`
    await mutate(operation, idempotencyKey => target.kind === 'line'
      ? api.saveLineCount(active.id, target.id, nextValue, idempotencyKey)
      : api.saveObservationCount(active.id, target.id, nextValue, idempotencyKey), 'Count saved. The server will refresh the baseline and revision.')
  }

  async function createSession(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!capabilities.canCreate || selectedLocations.length === 0 || (workflowType !== 'full' && selectedProducts.length === 0)) return
    const selected = workflowType === 'full' ? products.map(product => product.id) : selectedProducts
    const operation = `create:${business.id}:${workflowType}:${[...selected].sort().join(',')}:${[...selectedLocations].sort().join(',')}:${templateRevisionId}`
    await mutate(operation, idempotencyKey => api.create({
      workflowType,
      productIds: selected,
      locationIds: selectedLocations,
      idempotencyKey,
      ...(workflowType === 'custom' ? { templateRevisionId } : {}),
    }), `${workflowType === 'full' ? 'Full' : workflowType === 'quick' ? 'Quick' : 'Custom'} stocktake session created.`)
  }

  async function submitCounts() {
    if (!active || !capabilities.canSubmit || !submittable) return
    await mutate(`submit:${business.id}:${active.id}`, idempotencyKey => api.submit(active.id, idempotencyKey), 'Counts submitted for Owner/Admin review.')
  }

  async function review(decision: StocktakeDecision) {
    if (!active || !capabilities.canReview || !scopeValid) return
    if (decision === 'approve' && !reviewable) return
    await mutate(`review:${business.id}:${active.id}:${decision}:${reviewComment.trim()}`, idempotencyKey => api.review(active.id, decision, reviewComment.trim(), idempotencyKey),
      decision === 'approve' ? 'Stocktake reviewed and approved. Posting remains a separate action.' : decision === 'return' ? 'Stocktake returned for recount.' : 'Stocktake rejected.')
  }

  async function post() {
    if (!active || !capabilities.canPost || !postable) return
    await mutate(`post:${business.id}:${active.id}`, idempotencyKey => api.post(active.id, idempotencyKey), 'Stocktake posted. Refreshing linked movement evidence.')
  }

  async function createCorrection(sourceId: string) {
    if (!capabilities.canCreateCorrection || correctionReason.trim().length < 3) return
    const operation = `correction:${business.id}:${sourceId}:${correctionReason.trim()}`
    await mutate(operation, async idempotencyKey => {
      const result = await api.createCorrection(sourceId, correctionReason.trim(), idempotencyKey)
      setCorrectionLinks(current => ({ ...current, [sourceId]: result.stocktake_id }))
      return result
    }, 'Linked correction draft created. The original stocktake remains immutable.')
  }

  const recountAllowed = capabilities.canCount && ['draft', 'counting', 'returned'].includes(active?.status ?? '')
  const countEditingAllowed = recountAllowed && api.writesEnabled
  const approvedForPosting = active?.status === 'reviewed'

  return (
    <section className="stocktake-panel" aria-label="Stocktakes">
      <div className="stocktake-heading">
        <div>
          <span className="stock-control-eyebrow">Count and reconcile</span>
          <h3>Stocktake</h3>
          <p>Owner/Admin prepare and approve sessions. Authorized Staff count and submit location-scoped results.</p>
        </div>
        <div className="stocktake-header-actions">
          {active && <span className={'stocktake-status ' + active.status}>{active.status.replaceAll('_', ' ')}</span>}
          <button type="button" className="stocktake-secondary" onClick={() => void load()} disabled={busy || loading}>Refresh</button>
        </div>
      </div>

      {!api.writesEnabled && <div className="stocktake-note" role="status">Connected Stocktake writes are disabled pending C6 real-PostgreSQL, tenant/location and connected authorization acceptance. All mutation controls are non-operative until that gate is cleared.</div>}
      {!postingEnabled && <div className="stocktake-note" role="status">The tenant inventory posting setting is off. Counts and review do not change stock, and posting remains unavailable.</div>}
      {error && <div className="stocktake-error" role="alert">{error}</div>}
      {notice && <div className="stocktake-success" role="status">{notice}</div>}
      {refreshRequired && <div className="stocktake-stale-note" role="alert">A conflict was returned. Refresh the session before attempting review or posting; stale counts must be physically recounted.</div>}

      {!active ? (
        <div className="stocktake-create">
          {capabilities.canCreate ? <form onSubmit={event => void createSession(event)}>
            <div className="stocktake-create-heading">
              <div><strong>Create a location-scoped stocktake</strong><p>Only tracked products and locations supplied by an approved tenant-scoped catalogue are accepted. The server repeats membership and permission checks.</p></div>
              <input aria-label="Search products to count" placeholder="Search SKU or product" value={search} onChange={event => setSearch(event.target.value)} />
            </div>
            <div className="stocktake-create-fields">
              <label>Preparation type<select value={workflowType} onChange={event => setWorkflowType(event.target.value as StocktakeWorkflowType)}>
                <option value="full">Full</option><option value="quick">Quick</option>
                <option value="custom" disabled={tenantTemplates.length === 0}>Custom{tenantTemplates.length === 0 ? ' (no active templates)' : ''}</option>
              </select></label>
              {workflowType === 'custom' && <label>Template revision<select required value={templateRevisionId} onChange={event => setTemplateRevisionId(event.target.value)}><option value="">Choose an approved template revision…</option>{templateRevisions.map(revision => <option key={revision.id} value={revision.id}>{revision.templateName} · r{revision.revision_no}</option>)}</select></label>}
            </div>
            <fieldset className="stocktake-picker"><legend>Locations</legend>
              {selectableLocations.length ? selectableLocations.map(location => <label key={location.id}><input type="checkbox" checked={selectedLocations.includes(location.id)} disabled={busy} onChange={() => setSelectedLocations(current => current.includes(location.id) ? current.filter(id => id !== location.id) : [...current, location.id])} />{location.name}{location.is_default ? ' (default)' : ''}</label>) : <p role="status">No active tenant locations are available.</p>}
            </fieldset>
            <fieldset className="stocktake-picker"><legend>{workflowType === 'full' ? 'All active tracked products will be included' : 'Products'}</legend>
              {workflowType !== 'full' && <button type="button" className="stocktake-secondary" onClick={selectAllProducts} disabled={busy || filteredProducts.length === 0}>Select all matching products</button>}
              <div className="stocktake-product-list">{loading ? <p>Loading products…</p> : filteredProducts.map(product => <label key={product.id}>
                <input type="checkbox" checked={workflowType === 'full' || selectedProducts.includes(product.id)} disabled={busy || workflowType === 'full'} onChange={() => setSelectedProducts(current => current.includes(product.id) ? current.filter(id => id !== product.id) : [...current, product.id])} />
                <span><strong>{product.sku}</strong> — {product.product_name}</span>
              </label>)}{!loading && filteredProducts.length === 0 && <p>No active tracked products match.</p>}</div>
            </fieldset>
            <div className="stocktake-actions"><span>{workflowType === 'full' ? products.length : selectedProducts.length} products · {selectedLocations.length} locations</span>
              <button type="submit" disabled={!api.writesEnabled || busy || loading || !selectedLocations.length || (workflowType !== 'full' && !selectedProducts.length) || (workflowType === 'custom' && !templateRevisionId)}>{busy ? 'Creating…' : 'Create stocktake session'}</button>
            </div>
          </form> : <p>Only the Owner/Admin can create stocktake sessions. Staff can count and submit an assigned session.</p>}
        </div>
      ) : (
        <>
          <div className="stocktake-session-summary"><span>Started {new Date(active.created_at).toLocaleString()}</span><span>{targets.length} count targets</span>{active.reviewed_at && <span>Reviewed {new Date(active.reviewed_at).toLocaleString()}</span>}{active.posted_at && <span>Posted {new Date(active.posted_at).toLocaleString()}</span>}</div>
          <p className="stocktake-instructions">Leave an item blank until physically counted; enter 0 when the physical count is zero. A stale location revision blocks approval and posting until the item is recounted.</p>
          {!scopeValid && <p className="stocktake-stale-note" role="alert">The session response is missing a canonical physical-item identity or refers to a location outside this tenant. Count and review actions are blocked.</p>}
          <div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>Location</th><th>Physical item or product aggregate</th><th>Unit</th><th>Baseline</th><th>Current</th><th>Count</th><th>Variance</th><th>Review / reconciliation</th><th>Revision state</th></tr></thead><tbody>
            {targets.map(target => {
              const key = targetKey(target)
              const countValue = countInputs[key] ?? target.countedQuantity ?? ''
              const errorId = `count-error-${target.kind}-${target.id}`
              return <tr key={key} className={target.stale ? 'stocktake-stale' : ''}>
                <td>{locationById.get(target.locationId) ?? target.locationId}</td><td>{target.label}</td><td>{target.unit}</td><td>{target.baselineQuantity ?? 'Not recorded'}</td><td>{target.stale ? 'Changed since count' : target.currentQuantity ?? 'Not recorded'}</td>
                <td>{countEditingAllowed ? <><label className="sr-only" htmlFor={`count-${target.kind}-${target.id}`}>Physical count for {target.label} at {locationById.get(target.locationId) ?? target.locationId}</label><input id={`count-${target.kind}-${target.id}`} inputMode="decimal" value={countValue} aria-invalid={Boolean(countErrors[key])} aria-describedby={`${errorId} stocktake-count-help`} onChange={event => updateCount(target.id, target.kind, event.target.value)} disabled={busy || !scopeValid || refreshRequired} /><button type="button" className="stocktake-secondary" onClick={() => void saveCount(target)} disabled={busy || !scopeValid || refreshRequired || !capabilities.canCount}>Save count</button>{countErrors[key] && <small id={errorId} className="stocktake-inline-error">{countErrors[key]}</small>}</> : target.countedQuantity ?? 'Uncounted'}</td>
                <td>{target.variance ?? 'Not calculated'}{target.kind === 'observation' && <small>Aggregate count remains unassigned across variants.</small>}</td>
                <td>{target.reviewClassification && <small>Classification: {target.reviewClassification.replaceAll('_', ' ')}</small>}{target.reviewComment && <small>Review comment: {target.reviewComment}</small>}{target.reconciliationStatus && <small>Reconciliation: {target.reconciliationStatus.replaceAll('_', ' ')}</small>}{target.aggregateBalances.map(balance => <small key={`${balance.variantId}:${balance.locationId}`}>{balance.variantCode || balance.variantId}: {balance.quantity} at {locationById.get(balance.locationId) ?? balance.locationId}</small>)}</td>
                <td>{target.stale ? `${target.movementCount || 'Revision'} changed; recount required` : target.countedQuantity === null ? 'Not counted' : 'Current'}</td>
              </tr>
            })}
            {!targets.length && <tr><td colSpan={9}>This stocktake has no readable location-scoped count targets.</td></tr>}
          </tbody></table></div>
          <p id="stocktake-count-help" className="stocktake-instructions">Counts allow zero to three decimal places. Saving null leaves a target uncounted. The API checks the tenant, active membership, action permission, location and idempotency key on every request.</p>
          {['draft', 'counting', 'returned'].includes(active.status) && capabilities.canSubmit && <div className="stocktake-actions"><span>{targets.filter(target => target.countedQuantity !== null).length} of {targets.length} saved counts</span><button type="button" onClick={() => void submitCounts()} disabled={!api.writesEnabled || busy || !submittable || refreshRequired}>Submit counts for review</button></div>}
          {['submitted', 'under_review'].includes(active.status) && capabilities.canReview && <div className="stocktake-review-box"><h4>Owner/Admin review</h4><p>Review each count and stale revision. Approval is separate from posting.</p>{active.review_comment && <p>Persisted review comment: {active.review_comment}</p>}<label>Review comment<textarea maxLength={500} value={reviewComment} onChange={event => setReviewComment(event.target.value)} /></label>
            <div className="stocktake-actions"><span>{targets.filter(target => target.stale).length} stale · {targets.filter(target => target.countedQuantity !== null).length}/{targets.length} counted</span><div><button type="button" className="stocktake-secondary" onClick={() => void review('return')} disabled={!api.writesEnabled || busy || !scopeValid || refreshRequired}>Return for recount</button><button type="button" className="stocktake-secondary" onClick={() => void review('reject')} disabled={!api.writesEnabled || busy || !scopeValid || refreshRequired}>Reject</button><button type="button" onClick={() => void review('approve')} disabled={!api.writesEnabled || busy || !reviewable || refreshRequired}>Approve review</button></div></div>
          </div>}
          {approvedForPosting && <div className="stocktake-review-box"><h4>Approved for posting</h4><p>Approval does not post by itself. Posting remains disabled until the tenant setting and independent acceptance gate allow it.</p><button type="button" onClick={() => void post()} disabled={busy || !capabilities.canPost || !postable || refreshRequired}>Post approved stocktake</button></div>}
          {active.status === 'posted' && capabilities.canCreateCorrection && <form className="stocktake-review-box" onSubmit={event => { event.preventDefault(); void createCorrection(active.id) }}><h4>Linked correction draft</h4><p>Create a tenant-linked correction from this posted stocktake. The source remains unchanged.</p><label>Reason<input value={correctionReason} onChange={event => setCorrectionReason(event.target.value)} minLength={3} maxLength={500} required /></label><button type="submit" disabled={!api.writesEnabled || busy || correctionReason.trim().length < 3}>Create correction draft</button>{correctionLinks[active.id] && <p role="status">Correction draft {correctionLinks[active.id]} is linked to {active.id}.</p>}</form>}
        </>
      )}

      {history.length > 0 && <details className="stocktake-history"><summary>Recent stocktake and correction history</summary><ul>{history.map(item => {
        const sourceId = item.correction_of_stocktake_id ?? item.original_stocktake_id
        return <li key={item.id}><span>{new Date(item.created_at).toLocaleString()}</span><span>{item.id}</span><span className={'stocktake-status ' + item.status}>{item.status.replaceAll('_', ' ')}</span>{sourceId && <span>Correction of {sourceId}</span>}{item.correction?.reason && <span>Reason: {item.correction.reason}</span>}{item.linked_corrections?.map(link => <span key={link.correction_stocktake_id}>Linked correction {link.correction_stocktake_id} · {link.reason}</span>)}{!sourceId && correctionLinks[item.id] && <span>Correction draft {correctionLinks[item.id]}</span>}
          {capabilities.canCreateCorrection && item.status === 'posted' && <button type="button" className="stocktake-secondary" onClick={() => { setActive(item); setCorrectionReason(''); setError('') }}>View posted source</button>}</li>
      })}</ul></details>}
      <p className="stocktake-audit-note">This screen uses the pinned V2 HTTP adapter only. Tenant identity is explicit in the URL and server membership context; API/RPC/RLS permission checks remain authoritative. No direct database calls, legacy V1 payloads, Opening Stock paths or role-override logic are used.</p>
    </section>
  )
}

export default function Stocktakes(props: Props) {
  return <StocktakesView key={props.business.id} {...props} />
}
