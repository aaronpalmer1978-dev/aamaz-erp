import { useCallback, useEffect, useState } from 'react'
import { Plus, Save } from 'lucide-react'
import type { BusinessContext } from './AuthGate'
import { supabase } from '../lib/supabase'
import './ProductRecipes.css'

type Product = { id: string; sku: string; product_name: string; base_unit: string | null; is_active: boolean }
type RecipeLine = {
  id: string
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
type RecipeVersion = {
  id: string
  revision: number
  line_count: number
  created_at: string
  lines: RecipeLine[]
}
type RecipeResponse = { recipes: RecipeVersion[] }
type DraftLine = {
  line_type: RecipeLine['line_type']
  child_product_id: string
  quantity: string
  quantity_unit: string
  base_unit: string
  conversion_to_base: string
  is_required: boolean
  notes: string
}

const BASE = 'http://127.0.0.1:8000'
const emptyLine = (): DraftLine => ({
  line_type: 'PRINT', child_product_id: '', quantity: '', quantity_unit: '',
  base_unit: '', conversion_to_base: '', is_required: true, notes: '',
})

async function api<T>(path: string, body?: unknown): Promise<T> {
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session) throw new Error('Your session has expired. Please sign in again.')
  const response = await fetch(BASE + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: 'Bearer ' + data.session.access_token,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  const result = await response.json().catch(() => ({})) as { detail?: string; recipe?: unknown }
  if (!response.ok) throw new Error(result.detail ?? 'Request failed (' + response.status + ')')
  return result as T
}

export default function ProductRecipes({ business }: { business: BusinessContext }) {
  const [products, setProducts] = useState<Product[]>([])
  const [selectedProduct, setSelectedProduct] = useState('')
  const [recipes, setRecipes] = useState<RecipeVersion[]>([])
  const [lines, setLines] = useState<DraftLine[]>([emptyLine()])
  const [productsLoading, setProductsLoading] = useState(true)
  const [loadedRecipesFor, setLoadedRecipesFor] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const canManage = business.role === 'owner'
  const root = '/api/business/' + business.id
  const loading = productsLoading || Boolean(selectedProduct && loadedRecipesFor !== selectedProduct)

  const loadRecipes = useCallback(async (productId: string) => {
    if (!productId) return
    try {
      const result = await api<RecipeResponse>(root + '/products/' + productId + '/recipes')
      setRecipes(result.recipes)
      setError('')
    } catch (caught) {
      setRecipes([])
      setError(caught instanceof Error ? caught.message : 'Unable to load recipes')
    } finally {
      setLoadedRecipesFor(productId)
    }
  }, [root])

  useEffect(() => {
    let current = true
    async function loadProducts() {
      const { data, error: queryError } = await supabase.from('business_products')
        .select('id,sku,product_name,base_unit,is_active').eq('business_id', business.id)
        .eq('is_active', true).order('sku').limit(500)
      if (!current) return
      if (queryError) {
        setError('Product list is not available for this role.')
        setProducts([])
        setProductsLoading(false)
        return
      }
      const available = (data ?? []) as Product[]
      setProducts(available)
      setSelectedProduct(previous => previous || available[0]?.id || '')
      setProductsLoading(false)
    }
    void loadProducts()
    return () => { current = false }
  }, [business.id])

  useEffect(() => {
    if (!selectedProduct) return
    let active = true
    api<RecipeResponse>(root + '/products/' + selectedProduct + '/recipes')
      .then(result => {
        if (!active) return
        setRecipes(result.recipes)
        setError('')
      })
      .catch(caught => {
        if (!active) return
        setRecipes([])
        setError(caught instanceof Error ? caught.message : 'Unable to load recipes')
      })
      .finally(() => {
        if (active) setLoadedRecipesFor(selectedProduct)
      })
    return () => { active = false }
  }, [root, selectedProduct])

  function updateLine(index: number, key: keyof DraftLine, value: string | boolean) {
    setLines(current => current.map((line, lineIndex) => lineIndex === index ? { ...line, [key]: value } : line))
  }

  async function saveRecipe(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canManage || saving || !selectedProduct) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api(root + '/products/' + selectedProduct + '/recipes', {
        idempotency_key: crypto.randomUUID(),
        lines: lines.map(line => ({
          line_type: line.line_type,
          child_product_id: line.child_product_id,
          quantity: line.quantity,
          quantity_unit: line.quantity_unit,
          ...(line.base_unit ? { base_unit: line.base_unit } : {}),
          ...(line.conversion_to_base ? { conversion_to_base: line.conversion_to_base } : {}),
          is_required: line.is_required,
          notes: line.notes || null,
        })),
      })
      setLines([emptyLine()])
      setNotice('Draft recipe version saved. It does not change stock or cost.')
      await loadRecipes(selectedProduct)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to save recipe version')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="recipe-root" aria-labelledby="recipe-title">
      <header className="recipe-heading">
        <div>
          <p className="recipe-eyebrow">INVENTORY &amp; PRODUCTS</p>
          <h2 id="recipe-title">Product recipes</h2>
          <p className="recipe-muted">Versioned draft BOMs for catalog planning. No stock, production, cost or accounting postings are created. Unit conversions are stored as metadata only.</p>
        </div>
        <span className="recipe-chip">Draft only</span>
      </header>

      {error && <div className="recipe-message recipe-error" role="alert">{error}</div>}
      {notice && <div className="recipe-message recipe-success" role="status">{notice}</div>}

      <section className="recipe-panel">
        <label className="recipe-product">Parent product
          <select value={selectedProduct} onChange={event => { setSelectedProduct(event.target.value); setNotice('') }}>
            <option value="">Select a product</option>
            {products.map(product => <option key={product.id} value={product.id}>{product.sku} — {product.product_name} · {product.base_unit ?? 'unit not set'}</option>)}
          </select>
        </label>
        {selectedProduct && <p className="recipe-muted">Inventory base unit: {products.find(product => product.id === selectedProduct)?.base_unit ?? 'not set'}. Recipe quantities must reconcile to each child product’s configured unit before a plan can be saved.</p>}
        {products.length === 0 && !loading && <p className="recipe-muted">Add catalog products before building a recipe.</p>}
      </section>

      {canManage && selectedProduct && (
        <form className="recipe-panel recipe-form" onSubmit={saveRecipe}>
          <div className="recipe-subheading"><div><h3>New draft revision</h3><p className="recipe-muted">Repeated item/type/unit lines are combined. Enter units explicitly; no legacy units are assumed. Stored conversion factors do not perform production or stock calculations.</p></div></div>
          {lines.map((line, index) => (
            <fieldset className="recipe-line" key={index}>
              <legend>Line {index + 1}</legend>
              <label>Line type<select required value={line.line_type} onChange={event => updateLine(index, 'line_type', event.target.value)}>
                <option value="PRINT">Printable component</option><option value="HARDWARE">Hardware</option><option value="BUILD">Nested build</option><option value="PACKAGING">Packaging</option>
              </select></label>
              <label>Child item<select required value={line.child_product_id} onChange={event => updateLine(index, 'child_product_id', event.target.value)}>
                <option value="">Select an item</option>
                {products.filter(product => product.id !== selectedProduct).map(product => <option key={product.id} value={product.id}>{product.sku} — {product.product_name} · {product.base_unit ?? 'unit not set'}</option>)}
              </select></label>
              <label>Quantity<input required type="number" min="0.000001" step="0.000001" value={line.quantity} onChange={event => updateLine(index, 'quantity', event.target.value)} /></label>
              <label>Quantity unit<input required maxLength={24} pattern="[a-z0-9][a-z0-9._/-]*" placeholder="e.g. g, each" value={line.quantity_unit} onChange={event => updateLine(index, 'quantity_unit', event.target.value.toLowerCase())} /></label>
              <label>Base unit (optional)<input maxLength={24} value={line.base_unit} onChange={event => updateLine(index, 'base_unit', event.target.value.toLowerCase())} /></label>
              <label>Conversion to base (optional)<input type="number" min="0.000000001" step="any" value={line.conversion_to_base} onChange={event => updateLine(index, 'conversion_to_base', event.target.value)} /></label>
              <label className="recipe-check"><input type="checkbox" checked={line.is_required} onChange={event => updateLine(index, 'is_required', event.target.checked)} /> Required</label>
              <label>Notes<input maxLength={500} value={line.notes} onChange={event => updateLine(index, 'notes', event.target.value)} /></label>
              {lines.length > 1 && <button className="recipe-remove" type="button" onClick={() => setLines(current => current.filter((_, lineIndex) => lineIndex !== index))}>Remove line</button>}
            </fieldset>
          ))}
          <div className="recipe-actions">
            <button className="recipe-button recipe-secondary" type="button" onClick={() => setLines(current => [...current, emptyLine()])} disabled={lines.length >= 100}><Plus size={16} /> Add line</button>
            <button className="recipe-button recipe-primary" type="submit" disabled={saving}>{saving ? 'Saving…' : <><Save size={16} /> Save draft version</>}</button>
          </div>
        </form>
      )}

      <section className="recipe-panel">
        <h3>Saved revisions</h3>
        {loading ? <p className="recipe-muted">Loading recipes…</p> : recipes.length === 0 ? <p className="recipe-muted">No recipe versions saved for this product.</p> : (
          <div className="recipe-versions">{recipes.map(recipe => (
            <article className="recipe-version" key={recipe.id}>
              <header><strong>Revision {recipe.revision}</strong><time>{new Date(recipe.created_at).toLocaleString()}</time><span>{recipe.line_count} lines · Draft</span></header>
              <div className="recipe-table-wrap"><table><thead><tr><th>Type</th><th>Child SKU</th><th>Quantity</th><th>Units</th><th>Required</th><th>Notes</th></tr></thead><tbody>
                {recipe.lines.map(line => {
                  const child = products.find(product => product.id === line.child_product_id)
                  return <tr key={line.id}><td>{line.line_type}</td><td>{child?.sku ?? 'Unavailable'}</td><td>{line.quantity}</td><td>{line.quantity_unit}{line.base_unit ? ` → ${line.base_unit} × ${line.conversion_to_base}` : ''}</td><td>{line.is_required ? 'Yes' : 'No'}</td><td>{line.notes ?? '—'}</td></tr>
                })}
              </tbody></table></div>
            </article>
          ))}</div>
        )}
      </section>
    </section>
  )
}
