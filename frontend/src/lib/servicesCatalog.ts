export type ServiceVisibility = 'internal' | 'point_of_sale'

export type ServiceRecord = {
  id: string
  business_id: string
  service_code: string
  service_name: string
  description: string | null
  category: string | null
  sub_category: string | null
  visibility: ServiceVisibility
  is_active: boolean
  created_at: string
  updated_at: string
}

export type ServicePrice = {
  id: string
  effective_on: string
  amount: string
  currency_code: string
  currency_scale: number
  price_basis: 'fixed'
}

export type ServicePriceHistoryItem = ServicePrice & {
  business_id: string
  service_id: string
  supersedes_price_id: string | null
  reason: string
  created_at: string
}

export type ServicesPage = {
  services: ServiceRecord[]
  limit: number
  offset: number
  has_more: boolean
}

export type ServicePriceStatus = 'fixed_price' | 'quote_required'
export type CurrentServicePrice = {
  price: ServicePrice | null
  pricing_status: ServicePriceStatus
  as_of: string
}

export type ServiceInput = {
  service_code: string
  service_name: string
  description: string | null
  category: string | null
  sub_category: string | null
  visibility: ServiceVisibility
}

export type ServicePriceInput = {
  effective_on: string
  amount: string
  reason: string
  idempotency_key: string
}

export function buildServicesPageParams(query: string, includeInactive: boolean, offset: number): URLSearchParams {
  const params = new URLSearchParams()
  const trimmed = query.trim()
  if (trimmed) params.set('q', trimmed)
  if (includeInactive) params.set('include_inactive', 'true')
  params.set('limit', '50')
  params.set('offset', String(offset))
  return params
}

export function isFixedPriceStatus(current: CurrentServicePrice): boolean {
  return current.pricing_status === 'fixed_price' && current.price !== null
}

export function validateServicePriceInput(input: ServicePriceInput): string | null {
  const amount = input.amount.trim()
  if (!/^(?:0|[1-9][0-9]*)(?:\.[0-9]{1,2})?$/.test(amount)) {
    return 'Enter a non-negative AUD amount with no more than two decimal places.'
  }
  if (amount.split('.')[0].length > 12) return 'Amount exceeds the supported maximum.'
  if (!input.reason.trim() || input.reason.trim().length < 3) return 'Enter a reason of at least three characters.'
  if (!input.effective_on) return 'Choose an effective date.'
  return null
}

export function canonicalPriceAmount(input: string): string {
  const value = input.trim()
  if (!/^(?:0|[1-9][0-9]*)(?:\.[0-9]{1,2})?$/.test(value)) {
    throw new Error('Invalid AUD amount')
  }
  return value.includes('.') ? value.padEnd(value.indexOf('.') + 3, '0') : `${value}.00`
}
