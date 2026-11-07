import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { CalendarClock, Factory, LoaderCircle, Plus, RefreshCw } from 'lucide-react'
import type { BusinessContext } from './AuthGate'
import { supabase } from '../lib/supabase'
import './ProductionPlanDrafts.css'

type Product = { id: string; sku: string; product_name: string; base_unit: string | null; is_active: boolean }
type RecipeLine = {
  line_number: number
  line_type: 'PRINT' | 'HARDWARE' | 'BUILD' | 'PACKAGING'
  child_product_id: string
  quantity: string
  quantity_unit: string
  base_unit: string | null
  conversion_to_base: string | null
  is_required: boolean
  notes: string | null
}
type RecipeVersion = { id: string; revision: number; line_count: number; created_at: string; lines: RecipeLine[] }
type Requirement = RecipeLine & { per_unit_quantity: string; planning_only: true }
type PlanDraft = {
  id: string
  product_id: string
  recipe_version_id: string
  planned_quantity: string
  due_on: string
  recipe_revision: number
  created_by: string | null
  created_at: string
  product_base_unit: string | null
  requirements: Requirement[]
}
type PermissionResponse = { permissions: Record<string, Record<string, boolean>> }
type ProductResponse = { products: Product[]; limit: number; offset: number }
type RecipeResponse = { recipes: RecipeVersion[] }
type PlanResponse = { plan_drafts: PlanDraft[]; limit: number; offset: number; has_more: boolean }

const API_BASE = 'http://127.0.0.1:8000'
const PLAN_PAGE_SIZE = 10
const QUANTITY_INPUT = /^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/

function localToday() {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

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
  const response = await fetch(API_BASE + path, {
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

async function readProducts(businessId: string) {
  const products: Product[] = []
  const pageSize = 500
  for (let offset = 0; ; offset += pageSize) {
    const query = new URLSearchParams({ limit: String(pageSize), offset: String(offset) })
    const result = await api<ProductResponse>(`/api/business/${businessId}/products?${query}`)
    if (!Array.isArray(result.products)) throw new Error('The product service returned an invalid response.')
    products.push(...result.products.filter(product => product.is_active))
    if (result.products.length < pageSize) return products
  }
}

function lineTypeLabel(line: RecipeLine) {
  if (line.line_type === 'BUILD') return 'Subassembly'
  if (line.line_type === 'HARDWARE') return 'Hardware'
  if (line.line_type === 'PACKAGING') return 'Packing estimate'
  return 'Printed component'
}

export default function ProductionPlanDrafts({ business }: { business: BusinessContext }) {
  const [products, setProducts] = useState<Product[]>([])
  const [recipes, setRecipes] = useState<RecipeVersion[]>([])
  const [drafts, setDrafts] = useState<PlanDraft[]>([])
  const [permissions, setPermissions] = useState<PermissionResponse['permissions']>({})
  const [productId, setProductId] = useState('')
  const [recipeVersionId, setRecipeVersionId] = useState('')
  const [plannedQuantity, setPlannedQuantity] = useState('1')
  const [dueOn, setDueOn] = useState(localToday())
  const [offset, setOffset] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingRecipes, setLoadingRecipes] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null)

  const root = `/api/business/${encodeURIComponent(business.id)}`
  const selectedProduct = useMemo(() => products.find(product => product.id === productId), [productId, products])
  const selectedRecipe = useMemo(() => recipes.find(recipe => recipe.id === recipeVersionId), [recipeVersionId, recipes])
  const canView = permissions.production?.can_view === true && permissions.inventory_products?.can_view === true
  const canCreate = permissions.production?.can_create === true
  const quantityIsValid = QUANTITY_INPUT.test(plannedQuantity) && !/^0(?:\.0{1,6})?$/.test(plannedQuantity)
  const productById = useMemo(() => new Map(products.map(product => [product.id, product])), [products])
  const recipeUnitsReady = Boolean(selectedRecipe?.lines.every(line => {
    const product = productById.get(line.child_product_id)
    return Boolean(product?.base_unit)
      && (line.base_unit ?? line.quantity_unit) === product?.base_unit
  }))

  async function loadPlans(startAt = 0, append = false) {
    const result = await api<PlanResponse>(`${root}/production/plans?limit=${PLAN_PAGE_SIZE}&offset=${startAt}`)
    setDrafts(current => append ? [...current, ...result.plan_drafts] : result.plan_drafts)
    setHasMore(result.has_more)
    setOffset(startAt + result.plan_drafts.length)
  }

  useEffect(() => {
    let current = true
    async function load() {
      setLoading(true)
      setError('')
      try {
        const [permissionResult, productResult, planResult] = await Promise.all([
          api<PermissionResponse>(`${root}/permissions/me`),
          readProducts(business.id),
          api<PlanResponse>(`${root}/production/plans?limit=${PLAN_PAGE_SIZE}&offset=0`),
        ])
        if (!current) return
        setPermissions(permissionResult.permissions)
        setProducts(productResult)
        setDrafts(planResult.plan_drafts)
        setHasMore(planResult.has_more)
        setOffset(planResult.plan_drafts.length)
        setProductId(productResult[0]?.id ?? '')
      } catch (caught) {
        if (current) setError(caught instanceof Error ? caught.message : 'Unable to load production plans.')
      } finally {
        if (current) setLoading(false)
      }
    }
    void load()
    return () => { current = false }
  }, [business.id, root])

  useEffect(() => {
    let current = true
    async function loadRecipes() {
      setRecipes([])
      setRecipeVersionId('')
      if (!productId) return
      setLoadingRecipes(true)
      try {
        const result = await api<RecipeResponse>(`${root}/products/${productId}/recipes`)
        if (!current) return
        setRecipes(result.recipes)
        setRecipeVersionId(result.recipes[0]?.id ?? '')
      } catch (caught) {
        if (current) setError(caught instanceof Error ? caught.message : 'Unable to load recipe versions.')
      } finally {
        if (current) setLoadingRecipes(false)
      }
    }
    void loadRecipes()
    return () => { current = false }
  }, [productId, root])

  async function createPlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedProduct?.base_unit || !selectedRecipe || !recipeUnitsReady || !canCreate || !quantityIsValid || saving) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const requestKey = idempotencyKey ?? crypto.randomUUID()
      setIdempotencyKey(requestKey)
      const result = await api<{ plan_draft: { plan_draft_id: string; replayed: boolean } }>(`${root}/production/plans`, {
        product_id: selectedProduct.id,
        recipe_version_id: selectedRecipe.id,
        planned_quantity: plannedQuantity,
        due_on: dueOn,
        idempotency_key: requestKey,
      })
      await loadPlans()
      setIdempotencyKey(null)
      setNotice(result.plan_draft.replayed
        ? 'This plan was already saved. No duplicate was created.'
        : 'Production plan draft saved. No stock or money changed.')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to save production plan draft.')
    } finally {
      setSaving(false)
    }
  }

  const planPreview = quantityIsValid ? selectedRecipe?.lines.map(line => ({
    line,
    quantity: line.conversion_to_base
      ? decimalProduct(decimalProduct(line.quantity, plannedQuantity), line.conversion_to_base)
      : decimalProduct(line.quantity, plannedQuantity),
    unit: line.base_unit ?? productById.get(line.child_product_id)?.base_unit ?? line.quantity_unit,
    product: productById.get(line.child_product_id),
  })) ?? [] : []

  return (
    <section className="production-plans" aria-labelledby="production-plans-title">
      <header className="production-plans-heading">
        <div>
          <p className="production-plans-eyebrow">PRODUCTION / PLANNING ONLY</p>
          <h2 id="production-plans-title">Production schedule drafts</h2>
          <p>Save a dated plan against an exact recipe revision and review its direct component quantities.</p>
        </div>
        <span className="production-plans-badge"><Factory size={15} /> No stock posting</span>
      </header>

      <div className="production-plans-notice" role="note">
        Planning multiplies direct recipe quantities by the planned product quantity and applies only the explicit conversion saved on each recipe line. A product base unit and matching units for every recipe item are required. It does not expand nested subassemblies, check or reserve stock, issue materials, record output, or calculate costs. Packaging lines are shown as packing estimates only.
      </div>
      {error && <p className="production-plans-message error" role="alert">{error}</p>}
      {notice && <p className="production-plans-message success" role="status">{notice}</p>}

      {loading ? <p className="production-plans-muted" role="status"><LoaderCircle size={16} /> Loading production planning…</p> : (
        <>
          {!canView && <p className="production-plans-message error" role="alert">Your current permissions do not allow production and product planning data.</p>}
          <form className="production-plan-form" onSubmit={event => void createPlan(event)}>
            <div className="production-plans-section-title"><div><h3>New plan draft</h3><span>Saved plans preserve the selected recipe revision.</span></div></div>
            <div className="production-plan-form-grid">
              <label>
                <span>Product</span>
                <select value={productId} onChange={event => { setProductId(event.target.value); setIdempotencyKey(null) }} disabled={!canCreate || saving || products.length === 0} required>
                  {products.map(product => <option value={product.id} key={product.id}>{product.sku} · {product.product_name}</option>)}
                </select>
              </label>
              <label>
                <span>Recipe revision</span>
                <select value={recipeVersionId} onChange={event => { setRecipeVersionId(event.target.value); setIdempotencyKey(null) }} disabled={!canCreate || saving || loadingRecipes || recipes.length === 0} required>
                  {recipes.map(recipe => <option value={recipe.id} key={recipe.id}>Revision {recipe.revision} · {recipe.line_count} direct lines</option>)}
                </select>
              </label>
              <label>
                <span>Planned product quantity {selectedProduct?.base_unit ? `(${selectedProduct.base_unit})` : '(unit not configured)'}</span>
                <input value={plannedQuantity} onChange={event => { setPlannedQuantity(event.target.value.trim()); setIdempotencyKey(null) }} inputMode="decimal" autoComplete="off" disabled={!canCreate || saving} required aria-invalid={plannedQuantity.length > 0 && !quantityIsValid} />
                <small>Use an exact positive decimal, up to six places.</small>
              </label>
              <label>
                <span>Target date</span>
                <input type="date" value={dueOn} onChange={event => { setDueOn(event.target.value); setIdempotencyKey(null) }} disabled={!canCreate || saving} required />
              </label>
            </div>
            {selectedRecipe && (
              <div className="production-plan-preview">
                <div className="production-plans-section-title"><div><h4>Direct recipe requirement preview</h4><span>{selectedProduct?.sku} · recipe revision {selectedRecipe.revision}</span></div></div>
                {planPreview.length === 0 ? <p className="production-plans-muted">This recipe has no direct lines.</p> : (
                  <div className="production-plan-table-wrap">
                    <table>
                      <thead><tr><th>Item</th><th>Type</th><th>Required quantity</th><th>Requirement</th></tr></thead>
                      <tbody>{planPreview.map(({ line, quantity, unit, product }) => (
                        <tr key={`${line.line_number}-${line.child_product_id}`}>
                          <td><strong>{product?.sku ?? line.child_product_id}</strong><small>{product?.product_name ?? 'Product name unavailable'}</small></td>
                          <td>{lineTypeLabel(line)}</td>
                          <td>{quantity} {unit}</td>
                          <td>{line.is_required ? 'Required' : 'Optional'}{line.line_type === 'PACKAGING' ? ' · not issued here' : ''}</td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
            {!canCreate && canView && <p className="production-plans-muted">Your role can view plans but does not have the existing Production create permission.</p>}
            {selectedProduct && !selectedProduct.base_unit && <p className="production-plans-message error" role="alert">Set an inventory base unit for this product in Product master before planning.</p>}
            {selectedRecipe && !recipeUnitsReady && <p className="production-plans-message error" role="alert">Set a base unit for every recipe item and make each recipe line unit or conversion target match it.</p>}
            {products.length === 0 && <p className="production-plans-muted">No active products are available for planning.</p>}
            {products.length > 0 && !loadingRecipes && recipes.length === 0 && <p className="production-plans-muted">Create a recipe revision for this product before adding a plan.</p>}
            <div className="production-plan-form-actions">
              <button type="submit" disabled={!canCreate || !selectedProduct?.base_unit || !selectedRecipe || !recipeUnitsReady || !quantityIsValid || !dueOn || saving}>
                {saving ? <LoaderCircle size={16} className="production-plans-spinner" /> : <Plus size={16} />}
                {saving ? 'Saving…' : 'Save plan draft'}
              </button>
            </div>
          </form>

          <section className="production-plan-list" aria-labelledby="production-plan-list-title">
            <header className="production-plans-section-title">
              <div><h3 id="production-plan-list-title">Saved plan drafts</h3><span>{drafts.length} shown · immutable and audit logged</span></div>
              <button type="button" className="production-plan-reload" onClick={() => void loadPlans().catch(caught => setError(caught instanceof Error ? caught.message : 'Unable to reload plans.'))} disabled={saving}><RefreshCw size={15} /> Refresh</button>
            </header>
            {drafts.length === 0 ? <p className="production-plans-muted">No production plan drafts have been saved.</p> : drafts.map(draft => {
              const product = productById.get(draft.product_id)
              return <article className="production-plan-card" key={draft.id}>
                <header>
                  <div><strong>{product?.sku ?? draft.product_id} · {product?.product_name ?? 'Product unavailable'}</strong><small>Recipe revision {draft.recipe_revision}</small></div>
                  <span className="production-plan-date"><CalendarClock size={15} /> {draft.due_on}</span>
                </header>
                <p>Plan quantity: <strong>{draft.planned_quantity} {draft.product_base_unit ?? ''}</strong></p>
                <div className="production-plan-table-wrap">
                  <table>
                    <thead><tr><th>Planned requirement</th><th>Type</th><th>Quantity</th><th>Required?</th></tr></thead>
                    <tbody>{draft.requirements.map(line => {
                      const item = productById.get(line.child_product_id)
                      return <tr key={`${draft.id}-${line.line_number}`}>
                        <td><strong>{item?.sku ?? line.child_product_id}</strong><small>{item?.product_name ?? 'Product name unavailable'}</small></td>
                        <td>{lineTypeLabel(line)}{line.line_type === 'PACKAGING' ? ' · packing estimate' : ''}</td>
                        <td>{line.quantity} {line.quantity_unit}</td>
                        <td>{line.is_required ? 'Yes' : 'Optional'}</td>
                      </tr>
                    })}</tbody>
                  </table>
                </div>
                <small className="production-plan-created">Created {new Date(draft.created_at).toLocaleString()}</small>
              </article>
            })}
            {hasMore && <button className="production-plan-load-more" type="button" onClick={() => void loadPlans(offset, true).catch(caught => setError(caught instanceof Error ? caught.message : 'Unable to load older plans.'))}>Load older plans</button>}
          </section>
        </>
      )}
    </section>
  )
}
