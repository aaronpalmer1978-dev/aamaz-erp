export type DemoProduct = {
  id: string
  inventory_item_id?: string
  business_id: string
  sku: string
  legacy_sku: string | null
  product_name: string
  description: string | null
  category: string | null
  sub_category: string | null
  base_unit: string | null
  track_stock: boolean
  default_production_lead_time_minutes: number | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export type DemoPrice = {
  id: string
  product_id: string
  effective_on: string
  price_inclusive: string
  tax_class: 'taxable' | 'gst_free' | 'input_taxed' | 'out_of_scope'
  gst_registered: boolean
  gst_rate: string
  pricing_method: 'target_margin' | 'markup' | 'manual'
  pricing_percentage: string | null
  unit_cost_estimate: string | null
  reason: string
  supersedes_price_id: string | null
  created_at: string
  rate_snapshot: Record<string, { id: string; rate_value: string; rate_unit: string; effective_on: string }>
}

export type DemoManualGrossAmount = {
  product_id: string
  gross_amount_aud: string
  currency_code: 'AUD'
  updated_at: string
}

export type DemoProductTemplate = {
  id: string
  business_id: string
  template_number: number
  template_code: string
  template_name: string
  description: string | null
  category: string | null
  viability_notes: string | null
  lifecycle_status: 'draft' | 'archived'
  expected_rrp: string
  costing_snapshot: Record<string, unknown>
  idempotency_key: string
  last_change_reason: string
  revision_history: Array<{ recorded_at: string; reason: string; before: Record<string, unknown>; after: Record<string, unknown> }>
  created_at: string
  updated_at: string
}

export type DemoMarketCloseout = {
  id: string
  event_id: string
  event_name: string
  event_date: string
  reported_sales: string
  cash_takings: string
  eftpos_takings: string
  eftpos_fees: string
  variance: string
  variance_reason: string
  close_reason: string
  closed_at: string
}

export type DemoRateVersion = {
  id: string
  business_id: string
  rate_key: 'gst.taxable' | 'material.pla' | 'material.petg' | 'material.tpu' | 'material.abs' | 'electricity.tariff' | 'printer.power' | 'labour.hourly'
  rate_value: string
  rate_unit: string
  effective_on: string
  reason: string
  supersedes_rate_id: string | null
  created_by: string | null
  created_at: string
}

type DemoState = {
  version: 1
  products: DemoProduct[]
  prices: DemoPrice[]
  manualGrossAmounts: DemoManualGrossAmount[]
  productTemplates: DemoProductTemplate[]
  rateVersions: DemoRateVersion[]
  closeouts: DemoMarketCloseout[]
  marketEvents: unknown[]
  marketStock: Record<string, unknown>
}

const STORE_KEY = 'aamaz-erp-synthetic-demo-v1'
const BUSINESS_ID = '10000000-0000-0000-0000-000000000001'
const memoryStore: { value: DemoState | null } = { value: null }

function now() { return new Date().toISOString() }
function localDate() {
  const current = new Date()
  return new Date(current.getTime() - current.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

function seededState(): DemoState {
  const stamp = now()
  const product = (id: string, sku: string, product_name: string, category: string): DemoProduct => ({
    id, business_id: BUSINESS_ID, sku, legacy_sku: null, product_name,
    description: 'Synthetic demonstration product.', category, sub_category: null,
    base_unit: 'each', track_stock: true, default_production_lead_time_minutes: null,
    is_active: true, created_at: stamp, updated_at: stamp,
  })
  const defaults: Array<[DemoRateVersion['rate_key'], string, string]> = [
    ['gst.taxable','0.100000','fraction'], ['material.pla','35.000000','AUD/kg'],
    ['material.petg','38.000000','AUD/kg'], ['material.tpu','40.000000','AUD/kg'],
    ['material.abs','45.000000','AUD/kg'], ['electricity.tariff','0.190000','AUD/kWh'],
    ['printer.power','0.100000','kW'], ['labour.hourly','30.000000','AUD/hour'],
  ]
  return {
    version: 1,
    products: [
      product('30000000-0000-0000-0000-000000000001', 'DRAGON-RED', 'Dragon figurine · red', 'Figurines'),
      product('30000000-0000-0000-0000-000000000002', 'DRAGON-BLUE', 'Dragon figurine · blue', 'Figurines'),
      product('30000000-0000-0000-0000-000000000003', 'PLANTER-MINI', 'Mini succulent planter', 'Planters'),
      product('30000000-0000-0000-0000-000000000004', 'STAND-BLK', 'Display stand · black', 'Accessories'),
    ],
    prices: [],
    manualGrossAmounts: [],
    productTemplates: [],
    rateVersions: defaults.map(([rate_key, rate_value, rate_unit]) => ({
      id: `demo-initial-${rate_key}`, business_id: BUSINESS_ID, rate_key, rate_value, rate_unit,
      effective_on: localDate(), reason: 'Synthetic demonstration baseline', supersedes_rate_id: null,
      created_by: null, created_at: stamp,
    })),
    closeouts: [],
    marketEvents: [],
    marketStock: {},
  }
}

function getState(): DemoState {
  if (typeof window === 'undefined') {
    memoryStore.value ??= seededState()
    return memoryStore.value
  }
  const raw = window.localStorage.getItem(STORE_KEY)
  if (!raw) return seededState()
  try {
    const parsed = JSON.parse(raw) as DemoState
      if (parsed.version === 1 && Array.isArray(parsed.products) && Array.isArray(parsed.prices) && Array.isArray(parsed.closeouts)) {
      const seed = seededState()
      return {
        ...parsed,
          products: parsed.products.map(product => ({
            ...product,
            default_production_lead_time_minutes: product.default_production_lead_time_minutes ?? null,
          })),
          manualGrossAmounts: Array.isArray(parsed.manualGrossAmounts) ? parsed.manualGrossAmounts : [],
          productTemplates: Array.isArray(parsed.productTemplates)
            ? parsed.productTemplates.map(template => ({ ...template, revision_history: template.revision_history ?? [] }))
            : [],
        rateVersions: Array.isArray(parsed.rateVersions) ? parsed.rateVersions : seed.rateVersions,
        marketEvents: Array.isArray(parsed.marketEvents) ? parsed.marketEvents : [], marketStock: parsed.marketStock ?? {},
      }
    }
  } catch { /* Invalid demo cache is replaced with safe synthetic defaults. */ }
  return seededState()
}

function saveState(state: DemoState) {
  if (typeof window === 'undefined') {
    memoryStore.value = state
    return
  }
  window.localStorage.setItem(STORE_KEY, JSON.stringify(state))
}

export function listDemoProducts(options: { includeInactive?: boolean; query?: string } = {}): DemoProduct[] {
  const query = options.query?.trim().toLocaleLowerCase() ?? ''
  return getState().products
    .filter(product => options.includeInactive || product.is_active)
    .filter(product => !query || `${product.sku} ${product.legacy_sku ?? ''} ${product.product_name} ${product.category ?? ''}`.toLocaleLowerCase().includes(query))
    .sort((a, b) => a.sku.localeCompare(b.sku))
}

export function getDemoManualGrossAmount(productId: string): DemoManualGrossAmount | null {
  return getState().manualGrossAmounts.find(amount => amount.product_id === productId) ?? null
}

export function saveDemoManualGrossAmount(productId: string, amountText: string): DemoManualGrossAmount {
  const text = amountText.trim()
  if (!/^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,2})?$/.test(text)) {
    throw new Error('Enter an AUD amount with no more than two decimal places.')
  }
  const [whole, fraction = ''] = text.split('.')
  const normalized = `${whole}.${fraction.padEnd(2, '0')}`
  if (/^0\.00$/.test(normalized)) throw new Error('The manual catalog amount must be greater than zero.')
  const state = getState()
  if (!state.products.some(product => product.id === productId)) throw new Error('Product was not found in the local synthetic demo.')
  const saved = { product_id: productId, gross_amount_aud: normalized, currency_code: 'AUD' as const, updated_at: now() }
  state.manualGrossAmounts = [...state.manualGrossAmounts.filter(item => item.product_id !== productId), saved]
  saveState(state)
  return saved
}

export function listDemoProductTemplates(options: { includeArchived?: boolean; query?: string } = {}): DemoProductTemplate[] {
  const query = options.query?.trim().toLocaleLowerCase() ?? ''
  return getState().productTemplates
    .filter(template => options.includeArchived || template.lifecycle_status !== 'archived')
    .filter(template => !query || `${template.template_code} ${template.template_name} ${template.category ?? ''}`.toLocaleLowerCase().includes(query))
    .sort((a, b) => b.template_number - a.template_number)
}

export function saveDemoProductTemplate(input: {
  template_name: string
  description?: string | null
  category?: string | null
  viability_notes?: string | null
  expected_rrp: string
  costing_snapshot: Record<string, unknown>
  idempotency_key: string
}): { template: DemoProductTemplate; replayed: boolean } {
  const state = getState()
  const name = input.template_name.trim()
  const idempotencyKey = input.idempotency_key.trim()
  const expectedRrp = input.expected_rrp.trim()
  const rrpDigits = expectedRrp.replace('.', '')
  if (!name || !idempotencyKey || !/^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,2})?$/.test(expectedRrp) || BigInt(rrpDigits) <= 0n) {
    throw new Error('Enter a working name, positive price and save key.')
  }
  const existing = state.productTemplates.find(template => template.idempotency_key === idempotencyKey)
  const normalized = {
    template_name: name,
    description: input.description?.trim() || null,
    category: input.category?.trim() || null,
    viability_notes: input.viability_notes?.trim() || null,
    expected_rrp: expectedRrp,
    costing_snapshot: input.costing_snapshot,
  }
  if (existing) {
    const prior = {
      template_name: existing.template_name, description: existing.description, category: existing.category,
      viability_notes: existing.viability_notes, expected_rrp: existing.expected_rrp,
      costing_snapshot: existing.costing_snapshot,
    }
    if (JSON.stringify(prior) !== JSON.stringify(normalized)) throw new Error('This save key was already used for a different TPL estimate.')
    return { template: existing, replayed: true }
  }
  const templateNumber = Math.max(0, ...state.productTemplates.map(template => template.template_number)) + 1
  const stamp = now()
  const template: DemoProductTemplate = {
    id: crypto.randomUUID(), business_id: BUSINESS_ID, template_number: templateNumber,
    template_code: `TPL-${templateNumber}`, ...normalized, lifecycle_status: 'draft',
    idempotency_key: idempotencyKey, last_change_reason: 'Initial viability estimate',
    revision_history: [],
    created_at: stamp, updated_at: stamp,
  }
  state.productTemplates = [...state.productTemplates, template]
  saveState(state)
  return { template, replayed: false }
}

export function updateDemoProductTemplate(templateId: string, input: {
  template_name: string
  description?: string | null
  category?: string | null
  viability_notes?: string | null
  expected_rrp: string
  costing_snapshot: Record<string, unknown>
  reason: string
}): DemoProductTemplate {
  const state = getState()
  const existing = state.productTemplates.find(template => template.id === templateId)
  const reason = input.reason.trim()
  if (!existing || existing.lifecycle_status !== 'draft') throw new Error('Draft TPL estimate was not found.')
  if (reason.length < 3 || !input.template_name.trim() || !/^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,2})?$/.test(input.expected_rrp) || BigInt(input.expected_rrp.replace('.', '')) <= 0n) {
    throw new Error('Enter a working name, positive price and update reason.')
  }
  const stamp = now()
  const before = {
    template_name: existing.template_name, description: existing.description,
    category: existing.category, viability_notes: existing.viability_notes,
    expected_rrp: existing.expected_rrp, costing_snapshot: existing.costing_snapshot,
  }
  const after = {
    template_name: input.template_name.trim(), description: input.description?.trim() || null,
    category: input.category?.trim() || null, viability_notes: input.viability_notes?.trim() || null,
    expected_rrp: input.expected_rrp.trim(), costing_snapshot: input.costing_snapshot,
  }
  const updated: DemoProductTemplate = {
    ...existing, ...after, last_change_reason: reason, updated_at: stamp,
    revision_history: [...existing.revision_history, { recorded_at: stamp, reason, before, after }],
  }
  state.productTemplates = state.productTemplates.map(template => template.id === templateId ? updated : template)
  saveState(state)
  return updated
}

export function saveDemoProduct(input: Partial<DemoProduct> & Pick<DemoProduct, 'sku' | 'product_name'>, productId?: string): DemoProduct {
  const state = getState()
  const sku = input.sku.trim().toUpperCase()
  const name = input.product_name.trim()
  if (!sku || !name) throw new Error('SKU and product name are required.')
  const leadTime = input.default_production_lead_time_minutes
  if (leadTime !== undefined && leadTime !== null
    && (!Number.isInteger(leadTime) || leadTime < 0 || leadTime > 2_147_483_647)) {
    throw new Error('Production lead time must be a non-negative whole number of minutes.')
  }
  if (state.products.some(row => row.id !== productId && row.sku.toLocaleUpperCase() === sku)) throw new Error('A product with this SKU already exists in the demo business.')
  const stamp = now()
  const existing = state.products.find(row => row.id === productId)
  const result: DemoProduct = {
    id: existing?.id ?? crypto.randomUUID(), business_id: BUSINESS_ID, sku,
    legacy_sku: input.legacy_sku?.trim() || null,
    product_name: name, description: input.description?.trim() || null,
    category: input.category?.trim() || null, sub_category: input.sub_category?.trim() || null,
    base_unit: input.base_unit?.trim().toLowerCase() || null,
    default_production_lead_time_minutes: leadTime === undefined
      ? existing?.default_production_lead_time_minutes ?? null
      : leadTime,
    track_stock: input.track_stock ?? false, is_active: input.is_active ?? existing?.is_active ?? true,
    created_at: existing?.created_at ?? stamp, updated_at: stamp,
  }
  if (existing) state.products = state.products.map(row => row.id === productId ? result : row)
  else state.products = [...state.products, result]
  saveState(state)
  return result
}

export function setDemoProductActive(productId: string, isActive: boolean): DemoProduct {
  const state = getState()
  const existing = state.products.find(row => row.id === productId)
  if (!existing) throw new Error('Product was not found in the demo business.')
  const result = { ...existing, is_active: isActive, updated_at: now() }
  state.products = state.products.map(row => row.id === productId ? result : row)
  saveState(state)
  return result
}

export function listDemoPrices(productId: string): DemoPrice[] {
  return getState().prices.filter(row => row.product_id === productId).sort((a, b) => b.effective_on.localeCompare(a.effective_on) || b.created_at.localeCompare(a.created_at))
}

export function currentDemoPrice(productId: string, asOf: string): DemoPrice | null {
  const history = listDemoPrices(productId)
  return history.find(row => row.effective_on <= asOf && !history.some(later => later.effective_on === row.effective_on && later.supersedes_price_id === row.id)) ?? null
}

export function saveDemoPrice(input: Omit<DemoPrice, 'id' | 'created_at' | 'supersedes_price_id'>): DemoPrice {
  const state = getState()
  if (!state.products.some(product => product.id === input.product_id && product.is_active)) throw new Error('Choose an active product before saving a price.')
  const sameDay = listDemoPrices(input.product_id).filter(row => row.effective_on === input.effective_on)
  const previous = sameDay.find(row => !sameDay.some(later => later.supersedes_price_id === row.id)) ?? null
  const result: DemoPrice = {
    ...input, id: crypto.randomUUID(), created_at: now(),
    supersedes_price_id: previous?.id ?? null,
  }
  state.prices = [...state.prices, result]
  saveState(state)
  return result
}

export function listDemoRates(): DemoRateVersion[] {
  return [...getState().rateVersions].sort((a, b) => b.effective_on.localeCompare(a.effective_on) || b.created_at.localeCompare(a.created_at))
}

export function effectiveDemoRate(rateKey: DemoRateVersion['rate_key'], asOf: string): DemoRateVersion | null {
  const versions = listDemoRates().filter(row => row.rate_key === rateKey && row.effective_on <= asOf)
  return versions.find(row => !versions.some(later => later.effective_on === row.effective_on && later.supersedes_rate_id === row.id)) ?? null
}

export function saveDemoRate(input: {
  rate_key: DemoRateVersion['rate_key']; rate_value: string; rate_unit?: string; effective_on: string
  reason: string; supersedes_rate_id: string | null
}): DemoRateVersion {
  const state = getState()
  const value = input.rate_value.trim()
  if (!/^\d{1,12}(?:\.\d{1,6})?$/.test(value)) throw new Error('Enter a non-negative decimal with up to six decimal places.')
  if (input.rate_key === 'gst.taxable' && Number(value) > 1) throw new Error('GST rate must be a fraction from zero to one.')
  if (input.effective_on < localDate()) throw new Error('A rate version cannot be backdated.')
  const reason = input.reason.trim()
  if (reason.length < 3 || reason.length > 500) throw new Error('Enter a reason between 3 and 500 characters.')
  const sameDay = state.rateVersions.filter(row => row.rate_key === input.rate_key && row.effective_on === input.effective_on)
  if (input.supersedes_rate_id) {
    const prior = sameDay.find(row => row.id === input.supersedes_rate_id)
    if (!prior || sameDay.some(row => row.supersedes_rate_id === prior.id)) throw new Error('Select the latest rate version for this effective date to correct it.')
  } else if (sameDay.length) {
    throw new Error('A rate already exists for this date. Use its correction action instead.')
  }
  const defaults: Record<DemoRateVersion['rate_key'], string> = {
    'gst.taxable':'fraction','material.pla':'AUD/kg','material.petg':'AUD/kg','material.tpu':'AUD/kg',
    'material.abs':'AUD/kg','electricity.tariff':'AUD/kWh','printer.power':'kW','labour.hourly':'AUD/hour',
  }
  const result: DemoRateVersion = {
    id: crypto.randomUUID(), business_id: BUSINESS_ID, rate_key: input.rate_key, rate_value: value,
    rate_unit: defaults[input.rate_key], effective_on: input.effective_on, reason,
    supersedes_rate_id: input.supersedes_rate_id, created_by: null, created_at: now(),
  }
  state.rateVersions = [...state.rateVersions, result]
  saveState(state)
  return result
}

export function getDemoCloseout(eventId: string): DemoMarketCloseout | null {
  return getState().closeouts.find(row => row.event_id === eventId) ?? null
}

export function saveDemoCloseout(closeout: Omit<DemoMarketCloseout, 'id' | 'closed_at'>): DemoMarketCloseout {
  const state = getState()
  if (state.closeouts.some(row => row.event_id === closeout.event_id)) throw new Error('This synthetic event already has a saved closeout.')
  const result = { ...closeout, id: crypto.randomUUID(), closed_at: now() }
  state.closeouts = [...state.closeouts, result]
  saveState(state)
  return result
}

export function readDemoMarketState<TEvent, TStock>(): { events: TEvent[]; stock: Record<string, TStock> } {
  const state = getState()
  return { events: state.marketEvents as TEvent[], stock: state.marketStock as Record<string, TStock> }
}

export function saveDemoMarketState<TEvent, TStock>(events: TEvent[], stock: Record<string, TStock>) {
  const state = getState()
  state.marketEvents = events
  state.marketStock = stock
  saveState(state)
}

export function resetDemoStore() {
  if (typeof window !== 'undefined') window.localStorage.removeItem(STORE_KEY)
  memoryStore.value = null
}
