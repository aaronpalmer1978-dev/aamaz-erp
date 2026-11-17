export const MASTER_DATA_PAGE_SIZE = 100

export function buildMasterDataPageParams(
  query: string,
  includeInactive: boolean,
  offset: number,
  limit = MASTER_DATA_PAGE_SIZE,
): URLSearchParams {
  const params = new URLSearchParams()
  if (query.trim()) params.set('q', query.trim())
  if (includeInactive) params.set('include_inactive', 'true')
  params.set('limit', String(limit))
  params.set('offset', String(offset))
  return params
}

export function pageNumber(offset: number, limit = MASTER_DATA_PAGE_SIZE): number {
  return Math.floor(offset / limit) + 1
}

export function nextPageOffset(offset: number, hasMore: boolean, limit = MASTER_DATA_PAGE_SIZE): number {
  return hasMore ? offset + limit : offset
}

export function previousPageOffset(offset: number, limit = MASTER_DATA_PAGE_SIZE): number {
  return Math.max(0, offset - limit)
}
