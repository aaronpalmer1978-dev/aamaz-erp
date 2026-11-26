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
  varianceExplanation: string | null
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
    return {
    id: line.id,
    kind: 'line',
    locationId: typeof line.location_id === 'string' ? line.location_id : '',
    itemId: typeof line.inventory_item_id === 'string' ? line.inventory_item_id : '',
    label: line.product?.sku ? `${line.product.sku} · ${line.product.product_name}` : (typeof line.product_id === 'string' ? line.product_id : ''),
    unit: line.stock_unit ?? line.product?.base_unit ?? '—',
    countedQuantity: line.counted_quantity,
    baselineQuantity: line.baseline_quantity,
    currentQuantity: line.current_quantity ?? null,
    variance: line.variance ?? null,
    varianceExplanation: line.variance_explanation ?? null,
    stale: line.stock_changed_after_count === true,
    movementCount: line.movement_count_since_count ?? 0,
    }
  })
  const observations: CountTarget[] = observationRows.map((candidate: unknown) => {
    const observation = (candidate && typeof candidate === 'object' ? candidate : {}) as StocktakeObservation
    return {
    id: observation.id,
    kind: 'observation',
    locationId: typeof observation.location_id === 'string' ? observation.location_id : '',
    itemId: typeof observation.inventory_item_id === 'string' ? observation.inventory_item_id : '',
    label: typeof observation.item_name === 'string' ? observation.item_name : (typeof observation.inventory_item_id === 'string' ? observation.inventory_item_id : ''),
    unit: observation.stock_unit ?? '—',
    countedQuantity: observation.counted_quantity,
    baselineQuantity: observation.baseline_quantity,
    currentQuantity: observation.current_quantity ?? null,
    variance: observation.variance ?? null,
    varianceExplanation: observation.variance_explanation ?? null,
    stale: observation.stock_changed_after_count === true,
    movementCount: observation.movement_count_since_count ?? (observation.stock_changed_after_count ? 1 : 0),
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
  return record.status === 'draft' && targets.length > 0 && locationScopeIsValid(targets)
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
    return typeof row.locationId === 'string' && row.locationId.trim().length > 0
      && typeof row.itemId === 'string' && row.itemId.trim().length > 0
  })
}

export function canReviewRecord(record: StocktakeRecord, targets: CountTarget[], pendingInputs: Record<string, string>): boolean {
  return record.status === 'submitted' && locationScopeIsValid(targets) && targets.every(target => !target.stale && target.countedQuantity !== null
    && (pendingInputs[targetKey(target)] === undefined || pendingInputs[targetKey(target)] === target.countedQuantity))
}

export function canPostRecord(record: StocktakeRecord, targets: CountTarget[]): boolean {
  return record.status === 'reviewed' && locationScopeIsValid(targets) && targets.every(target => !target.stale)
}
