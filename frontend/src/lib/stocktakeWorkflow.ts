import type { StocktakeLine, StocktakeObservation, StocktakeRecord } from './stocktakeApi.js'

export type StocktakeCapabilities = {
  canCreate: boolean
  canCount: boolean
  canSubmit: boolean
  canReview: boolean
  canPost: boolean
  canCreateCorrection: boolean
}

export class IdempotencyKeyCache {
  private readonly keys = new Map<string, string>()

  get(operation: string, createKey: () => string = () => crypto.randomUUID()): string {
    const existing = this.keys.get(operation)
    if (existing) return existing
    const key = createKey()
    this.keys.set(operation, key)
    return key
  }

  clear(operation: string): void { this.keys.delete(operation) }
  has(operation: string): boolean { return this.keys.has(operation) }
}

export function optionsForTenant<T extends { businessId: string }>(options: T[], businessId: string): T[] {
  return options.filter(option => option.businessId === businessId)
}

export function getStocktakeCapabilities(role: string, postingEnabled: boolean, writesEnabled: boolean): StocktakeCapabilities {
  const normalized = role.trim().toLocaleLowerCase()
  const ownerOrAdmin = normalized === 'owner' || normalized === 'admin'
  const operationalMember = ownerOrAdmin || normalized === 'staff'
  return {
    canCreate: ownerOrAdmin,
    canCount: operationalMember,
    canSubmit: operationalMember,
    canReview: ownerOrAdmin,
    canPost: ownerOrAdmin && postingEnabled && writesEnabled,
    canCreateCorrection: ownerOrAdmin && writesEnabled,
  }
}

export type CountValidation = { valid: true; value: string | null } | { valid: false; message: string }

export function validateStocktakeCount(input: string): CountValidation {
  const value = input.trim()
  if (!value) return { valid: true, value: null }
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,3})?$/.test(value)) {
    return { valid: false, message: 'Enter a nonnegative count with no more than three decimal places, or leave it blank.' }
  }
  const numeric = Number(value)
  if (!Number.isFinite(numeric) || numeric < 0) return { valid: false, message: 'Count must be a finite nonnegative quantity.' }
  return { valid: true, value }
}

export type CountTarget = {
  id: string
  kind: 'line' | 'observation'
  locationId: string
  itemId: string
  label: string
  unit: string
  countedQuantity: string | null
  baselineQuantity: string | null
  currentQuantity: string | null
  variance: string | null
  reviewClassification: string | null
  reviewComment: string | null
  aggregateBalances: Array<{ variantId: string; variantCode: string; locationId: string; quantity: string }>
  reconciliationStatus: string | null
  stale: boolean
  movementCount: number
}

export function stocktakeTargets(record: StocktakeRecord): CountTarget[] {
  // Treat API payloads as runtime data: a nullable/malformed nested row must
  // become an invalid target that fails closed, rather than crashing render.
  const lineRows: unknown[] = Array.isArray(record?.lines) ? record.lines : []
  const observationRows: unknown[] = Array.isArray(record?.observations) ? record.observations : []
  const lines: CountTarget[] = lineRows.map((candidate: unknown) => {
    const line = (candidate && typeof candidate === 'object' ? candidate : {}) as StocktakeLine
    const product = line.product && typeof line.product === 'object' ? line.product : null
    const review = line.review && typeof line.review === 'object' ? line.review : null
    return {
      id: typeof line.id === 'string' ? line.id : '',
      kind: 'line',
      locationId: typeof line.location_id === 'string' ? line.location_id : '',
      itemId: typeof line.inventory_item_id === 'string' ? line.inventory_item_id : '',
      label: product?.sku ? `${product.sku} · ${product.product_name}` : (typeof line.product_id === 'string' ? line.product_id : ''),
      unit: typeof line.stock_unit === 'string' ? line.stock_unit : (typeof product?.base_unit === 'string' ? product.base_unit : '—'),
      countedQuantity: typeof line.counted_quantity === 'string' ? line.counted_quantity : null,
      baselineQuantity: typeof line.baseline_quantity === 'string' ? line.baseline_quantity : null,
      currentQuantity: typeof line.current_quantity === 'string' ? line.current_quantity : null,
      variance: typeof line.variance === 'string' ? line.variance : null,
      reviewClassification: typeof review?.variance_classification === 'string' ? review.variance_classification : null,
      reviewComment: typeof review?.review_comment === 'string' ? review.review_comment : (typeof record.review_comment === 'string' ? record.review_comment : null),
      aggregateBalances: [],
      reconciliationStatus: null,
      stale: line.stock_changed_after_count === true
        || (line.baseline_revision !== null && line.baseline_revision !== undefined && line.current_revision !== undefined && line.baseline_revision !== line.current_revision)
        || (line.baseline_location_revision !== null && line.baseline_location_revision !== undefined && line.current_location_revision !== undefined && line.baseline_location_revision !== line.current_location_revision),
      movementCount: typeof line.movement_count_since_count === 'number' && Number.isFinite(line.movement_count_since_count) ? line.movement_count_since_count : 0,
    }
  })
  const observations: CountTarget[] = observationRows.map((candidate: unknown) => {
    const observation = (candidate && typeof candidate === 'object' ? candidate : {}) as StocktakeObservation
    const product = observation.product && typeof observation.product === 'object' ? observation.product : null
    const balances = Array.isArray(observation.current_variant_balances) ? observation.current_variant_balances : []
    const reconciliation = observation.reconciliation_case && typeof observation.reconciliation_case === 'object' ? observation.reconciliation_case : null
    return {
      id: typeof observation.id === 'string' ? observation.id : '',
      kind: 'observation',
      locationId: typeof observation.location_id === 'string' ? observation.location_id : '',
      // An aggregate observation is product/location scoped; it must not be
      // assigned to one of the product's physical variants.
      itemId: typeof observation.product_id === 'string' ? observation.product_id : '',
      label: product?.sku ? `${product.sku} · ${product.product_name} (aggregate)` : `${typeof observation.product_id === 'string' ? observation.product_id : 'Unidentified product'} (aggregate)`,
      unit: typeof observation.unit === 'string' ? observation.unit : '—',
      countedQuantity: typeof observation.counted_quantity === 'string' ? observation.counted_quantity : null,
      baselineQuantity: typeof observation.expected_quantity === 'string' ? observation.expected_quantity : null,
      currentQuantity: typeof observation.current_quantity === 'string' ? observation.current_quantity : null,
      variance: typeof observation.variance === 'string' ? observation.variance : null,
      reviewClassification: null,
      reviewComment: typeof record.review_comment === 'string' ? record.review_comment : null,
      aggregateBalances: balances.map(balance => ({
        variantId: typeof balance?.variant_id === 'string' ? balance.variant_id : '',
        variantCode: typeof balance?.variant_code === 'string' ? balance.variant_code : '',
        locationId: typeof balance?.location_id === 'string' ? balance.location_id : '',
        quantity: typeof balance?.quantity_on_hand === 'string' ? balance.quantity_on_hand : '',
      })),
      reconciliationStatus: typeof reconciliation?.case_status === 'string' ? reconciliation.case_status : null,
      stale: observation.revision_evidence_changed === true,
      movementCount: observation.revision_evidence_changed === true ? 1 : 0,
    }
  })
  return [...lines, ...observations]
}

export function allTargetsCounted(targets: CountTarget[], pendingInputs: Record<string, string>): boolean {
  return targets.length > 0 && targets.every(target => {
    const input = pendingInputs[targetKey(target)]
    return input === undefined ? target.countedQuantity !== null : input.trim() !== '' && validateStocktakeCount(input).valid
  })
}

/** Submission must use persisted counts, never unsaved browser inputs. */
export function canSubmitRecord(record: StocktakeRecord, targets: CountTarget[], pendingInputs: Record<string, string>): boolean {
  return ['draft', 'counting', 'returned'].includes(record.status) && targets.length > 0 && locationScopeIsValid(targets)
    && targets.every(target => target.countedQuantity !== null && !target.stale
      && (pendingInputs[targetKey(target)] === undefined || pendingInputs[targetKey(target)] === target.countedQuantity))
}

export function targetKey(target: Pick<CountTarget, 'kind' | 'id'>): string {
  return `${target.kind}:${target.id}`
}

export function locationScopeIsValid(targets: unknown): boolean {
  return Array.isArray(targets) && targets.length > 0 && targets.every(target => {
    if (!target || typeof target !== 'object') return false
    const row = target as Partial<CountTarget>
    return (row.kind === 'line' || row.kind === 'observation')
      && typeof row.id === 'string' && row.id.trim().length > 0
      && typeof row.locationId === 'string' && row.locationId.trim().length > 0
      && typeof row.itemId === 'string' && row.itemId.trim().length > 0
  })
}

export function targetsUseKnownLocations(targets: CountTarget[], locationIds: ReadonlySet<string>): boolean {
  return locationScopeIsValid(targets) && targets.every(target => locationIds.has(target.locationId))
}

export function canReviewRecord(record: StocktakeRecord, targets: CountTarget[], pendingInputs: Record<string, string>): boolean {
  return ['submitted', 'under_review'].includes(record.status) && locationScopeIsValid(targets) && targets.every(target => !target.stale && target.countedQuantity !== null
    && (pendingInputs[targetKey(target)] === undefined || pendingInputs[targetKey(target)] === target.countedQuantity))
}

export function canPostRecord(record: StocktakeRecord, targets: CountTarget[]): boolean {
  return record.status === 'reviewed' && locationScopeIsValid(targets) && targets.every(target => !target.stale)
}
