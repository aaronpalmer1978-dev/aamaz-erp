import { openingStockFixtures } from './openingStockDraft.js'

export const SYNTHETIC_EXPECTED_STOCK_VERSION = 'synthetic-expected-stock-v1'

// Fixed demo fixtures only. These are not reads from stock balances or inventory APIs.
export const syntheticExpectedStock = [
  { tenantId: openingStockFixtures.tenants[0].id, itemId: openingStockFixtures.items[0].id, locationId: openingStockFixtures.locations[0].id, unit: 'each', quantity: '12' },
  { tenantId: openingStockFixtures.tenants[0].id, itemId: openingStockFixtures.items[0].id, locationId: openingStockFixtures.locations[2].id, unit: 'each', quantity: '4.5' },
  { tenantId: openingStockFixtures.tenants[1].id, itemId: openingStockFixtures.items[1].id, locationId: openingStockFixtures.locations[1].id, unit: 'each', quantity: '100' },
]

const validQuantity = value => typeof value === 'string' && /^(?:0|[1-9]\d*)(?:\.\d{1,3})?$/.test(value) && Number.isFinite(Number(value))
const toMilli = value => {
  const [whole, fraction = ''] = value.split('.')
  return BigInt(whole) * 1000n + BigInt(fraction.padEnd(3, '0') || '0')
}
const formatMilli = value => {
  const absolute = value < 0n ? -value : value
  const whole = absolute / 1000n
  const fraction = String(absolute % 1000n).padStart(3, '0').replace(/0+$/, '')
  return `${value < 0n ? '-' : ''}${whole}${fraction ? `.${fraction}` : ''}`
}

export function previewStocktakeDiscrepancies(draft, tenantId, actorRole, expectedRows = syntheticExpectedStock, fixtureVersion = SYNTHETIC_EXPECTED_STOCK_VERSION) {
  if (!['owner', 'admin', 'staff'].includes(actorRole)) return { status: 'unavailable', feedback: 'Your role cannot view this synthetic stocktake preview.', lines: [] }
  if (!draft || draft.tenantId !== tenantId || !Array.isArray(draft.lines)) return { status: 'unavailable', feedback: 'This stocktake is outside the selected tenant or has invalid draft data.', lines: [] }
  if (draft.expectedFixtureVersion !== fixtureVersion) return { status: 'stale', feedback: 'Synthetic expected quantities changed or are unavailable. Recreate this draft from its template before comparing counts.', lines: [] }

  const lines = []
  for (const line of draft.lines) {
    if (!line || typeof line !== 'object' || typeof line.itemId !== 'string' || typeof line.locationId !== 'string' || !validQuantity(line.countedQuantity)) {
      return { status: 'invalid', feedback: 'One or more counts are blank or invalid. Complete valid counts before reviewing differences.', lines: [] }
    }
    const item = openingStockFixtures.items.find(row => row.id === line.itemId && row.tenantId === tenantId)
    const location = openingStockFixtures.locations.find(row => row.id === line.locationId && row.tenantId === tenantId)
    const expected = expectedRows.find(row => row.tenantId === tenantId && row.itemId === line.itemId && row.locationId === line.locationId)
    if (!item || !location || !expected || expected.unit !== item.unit || !validQuantity(expected.quantity)) {
      return { status: 'stale', feedback: 'A synthetic expected quantity is missing or no longer matches this tenant, item, or location. Recreate the draft before comparing counts.', lines: [] }
    }
    const differenceMilli = toMilli(line.countedQuantity) - toMilli(expected.quantity)
    lines.push({ lineId: line.id, expectedQuantity: expected.quantity, countedQuantity: line.countedQuantity, difference: formatMilli(differenceMilli), status: differenceMilli === 0n ? 'match' : differenceMilli > 0n ? 'surplus' : 'shortage' })
  }

  const varianceCount = lines.filter(line => line.status !== 'match').length
  return {
    status: 'ready',
    lines,
    varianceCount,
    feedback: varianceCount === 0
      ? 'All counts match the synthetic expected quantities. This preview does not approve or post a stocktake.'
      : `${varianceCount} count${varianceCount === 1 ? '' : 's'} differ from synthetic expected quantities. Variances require authorized review; none are accepted or posted here.`,
  }
}
