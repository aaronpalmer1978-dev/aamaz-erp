export type StocktakeWorkflowType = 'full' | 'quick' | 'custom'
export type StocktakeDecision = 'approve' | 'return' | 'reject'

export type StocktakeProduct = {
  id: string
  sku: string
  product_name: string
  track_stock: boolean
  inventory_item_id: string
  base_unit?: string | null
  is_active: boolean
}

export type StocktakeLine = {
  id: string
  stocktake_id: string
  product_id: string
  inventory_item_id: string
  location_id?: string
  stock_unit?: string | null
  counted_quantity: string | null
  baseline_quantity: string | null
  current_quantity?: string
  baseline_revision: number | null
  current_revision?: number
  stock_changed_after_count?: boolean
  movement_count_since_count?: number
  variance?: string | null
  variance_explanation?: string | null
  product?: StocktakeProduct | null
}

export type StocktakeObservation = {
  id: string
  stocktake_id: string
  inventory_item_id: string
  location_id: string
  counted_quantity: string | null
  baseline_quantity: string | null
  baseline_revision: number | null
  current_quantity?: string
  current_revision?: number
  stock_changed_after_count?: boolean
  movement_count_since_count?: number
  variance?: string | null
  variance_explanation?: string | null
  item_name?: string
  stock_unit?: string | null
}

export type StocktakeRecord = {
  id: string
  status: 'draft' | 'submitted' | 'reviewed' | 'posted' | 'closed' | 'cancelled' | string
  created_at: string
  created_by?: string | null
  reviewed_at?: string | null
  posted_at?: string | null
  correction_of_stocktake_id?: string | null
  original_stocktake_id?: string | null
  lines?: StocktakeLine[]
  observations?: StocktakeObservation[]
}

export type StocktakeListResponse = {
  active: StocktakeRecord | null
  history: StocktakeRecord[]
  limit: number
}

export type StocktakeProductResponse = { products: StocktakeProduct[]; limit: number }
export type InventoryStatusResponse = { business_id: string; posting_enabled: boolean }
export type StocktakeMutationResponse = {
  stocktake_id: string
  status: string
  replayed?: boolean
  correction_of_stocktake_id?: string
  [key: string]: unknown
}

export type StocktakeCreateInput = {
  workflowType: StocktakeWorkflowType
  productIds: string[]
  locationIds: string[]
  idempotencyKey: string
  templateRevisionId?: string
}

export type StocktakeAdapter = {
  writesEnabled: boolean
  listProducts(): Promise<StocktakeProductResponse>
  listStocktakes(): Promise<StocktakeListResponse>
  getStatus(): Promise<InventoryStatusResponse>
  create(input: StocktakeCreateInput): Promise<StocktakeMutationResponse>
  saveLineCount(stocktakeId: string, lineId: string, countedQuantity: string | null, idempotencyKey: string): Promise<StocktakeMutationResponse>
  saveObservationCount(stocktakeId: string, observationId: string, countedQuantity: string | null, idempotencyKey: string): Promise<StocktakeMutationResponse>
  submit(stocktakeId: string, idempotencyKey: string): Promise<StocktakeMutationResponse>
  review(stocktakeId: string, decision: StocktakeDecision, comment: string, idempotencyKey: string): Promise<StocktakeMutationResponse>
  post(stocktakeId: string, idempotencyKey: string): Promise<StocktakeMutationResponse>
  createCorrection(stocktakeId: string, reason: string, idempotencyKey: string): Promise<StocktakeMutationResponse>
}

export class StocktakeApiError extends Error {
  readonly status?: number
  constructor(message: string, status?: number) {
    super(message)
    this.name = 'StocktakeApiError'
    this.status = status
  }
}

type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>

export function createStocktakeAdapter(options: {
  businessId: string
  getAccessToken: () => Promise<string | null>
  fetchImpl?: FetchLike
  baseUrl?: string
  writesEnabled?: boolean
}): StocktakeAdapter {
  const fetchImpl = options.fetchImpl ?? fetch
  const baseUrl = (options.baseUrl ?? 'http://127.0.0.1:8000').replace(/\/$/, '')
  const root = `${baseUrl}/api/business/${encodeURIComponent(options.businessId)}/inventory`
  const writesEnabled = options.writesEnabled === true

  async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
    if (method !== 'GET' && !writesEnabled) {
      throw new StocktakeApiError('Connected stocktake writes are gated pending C6 acceptance.', 423)
    }
    const token = await options.getAccessToken()
    if (!token) throw new StocktakeApiError('Your session has expired. Please sign in again.', 401)
    let response: Response
    try {
      response = await fetchImpl(root + path, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      })
    } catch {
      throw new StocktakeApiError('Stocktake service unavailable. Refresh to confirm the current state before retrying.', 503)
    }
    let result: unknown = {}
    try { result = await response.json() } catch { /* use status fallback below */ }
    if (!response.ok) {
      const detail = typeof result === 'object' && result !== null && 'detail' in result && typeof result.detail === 'string'
        ? result.detail : ''
      const fallback = response.status === 409
        ? 'The stocktake changed or the request conflicted. Refresh and recount before review or posting.'
        : `Stocktake request failed (${response.status}).`
      throw new StocktakeApiError(detail || fallback, response.status)
    }
    return result as T
  }

  async function mutation(path: string, body: unknown): Promise<StocktakeMutationResponse> {
    const result = await request<StocktakeMutationResponse>(path, 'POST', body)
    if (!result || typeof result.stocktake_id !== 'string' || !result.stocktake_id || typeof result.status !== 'string' || !result.status) {
      throw new StocktakeApiError('Invalid stocktake service response. Refresh before taking another action.', 503)
    }
    return result
  }

  function checkWriteKey(key: string, maximum = 110) {
    if (typeof key !== 'string' || key.trim().length < 1 || key.trim().length > maximum) {
      throw new StocktakeApiError(`An idempotency key between 1 and ${maximum} characters is required.`, 422)
    }
  }

  function checkCount(value: string | null) {
    if (value !== null && !/^(?:0|[1-9]\d*)(?:\.\d{1,3})?$/.test(value)) {
      throw new StocktakeApiError('Count must be a nonnegative decimal with no more than three fractional digits, or null for uncounted.', 422)
    }
  }

  return {
    writesEnabled,
    listProducts: () => request<StocktakeProductResponse>('/products'),
    listStocktakes: () => request<StocktakeListResponse>('/stocktakes'),
    getStatus: () => request<InventoryStatusResponse>('/status'),
    create: input => {
      checkWriteKey(input.idempotencyKey, 100)
      if (!input.productIds.length || input.productIds.length > 500 || new Set(input.productIds).size !== input.productIds.length) {
        throw new StocktakeApiError('Select 1–500 unique tracked products.', 422)
      }
      if (input.locationIds.length < 1 || input.locationIds.length > 100 || new Set(input.locationIds).size !== input.locationIds.length) {
        throw new StocktakeApiError('Select 1–100 unique locations for a location-scoped stocktake.', 422)
      }
      if (input.workflowType === 'custom' && !input.templateRevisionId) {
        throw new StocktakeApiError('Custom stocktakes require an approved template revision.', 422)
      }
      return mutation('/stocktakes', {
        workflow_version: 2,
        workflow_type: input.workflowType,
        product_ids: input.productIds,
        location_ids: input.locationIds,
        ...(input.templateRevisionId ? { template_revision_id: input.templateRevisionId } : {}),
        idempotency_key: input.idempotencyKey.trim(),
      })
    },
    saveLineCount: (stocktakeId, lineId, countedQuantity, idempotencyKey) => {
      checkWriteKey(idempotencyKey)
      checkCount(countedQuantity)
      return mutation(`/stocktakes/${encodeURIComponent(stocktakeId)}/lines/${encodeURIComponent(lineId)}/count`, {
        workflow_version: 2,
        counted_quantity: countedQuantity,
        idempotency_key: idempotencyKey.trim(),
      })
    },
    saveObservationCount: (stocktakeId, observationId, countedQuantity, idempotencyKey) => {
      checkWriteKey(idempotencyKey)
      checkCount(countedQuantity)
      return mutation(`/stocktakes/${encodeURIComponent(stocktakeId)}/observations/${encodeURIComponent(observationId)}/count`, {
        workflow_version: 2,
        counted_quantity: countedQuantity,
        idempotency_key: idempotencyKey.trim(),
      })
    },
    submit: (stocktakeId, idempotencyKey) => {
      checkWriteKey(idempotencyKey)
      return mutation(`/stocktakes/${encodeURIComponent(stocktakeId)}/submit`, { idempotency_key: idempotencyKey.trim() })
    },
    review: (stocktakeId, decision, comment, idempotencyKey) => {
      checkWriteKey(idempotencyKey)
      return mutation(`/stocktakes/${encodeURIComponent(stocktakeId)}/review`, {
        workflow_version: 2,
        decision,
        comment: comment.slice(0, 500),
        idempotency_key: idempotencyKey.trim(),
      })
    },
    post: (stocktakeId, idempotencyKey) => {
      checkWriteKey(idempotencyKey)
      return mutation(`/stocktakes/${encodeURIComponent(stocktakeId)}/post`, { workflow_version: 2, idempotency_key: idempotencyKey.trim() })
    },
    createCorrection: (stocktakeId, reason, idempotencyKey) => {
      checkWriteKey(idempotencyKey, 80)
      if (reason.trim().length < 3 || reason.trim().length > 500) throw new StocktakeApiError('Enter a correction reason from 3 to 500 characters.', 422)
      return mutation(`/stocktakes/${encodeURIComponent(stocktakeId)}/corrections`, {
        reason: reason.trim(),
        idempotency_key: idempotencyKey.trim(),
      })
    },
  }
}
