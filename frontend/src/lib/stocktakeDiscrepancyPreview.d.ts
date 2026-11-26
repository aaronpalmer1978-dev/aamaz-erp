import type { CountDraft } from './stocktakeDrafts.js'

export const SYNTHETIC_EXPECTED_STOCK_VERSION: string
export const syntheticExpectedStock: Array<{ tenantId: string; itemId: string; locationId: string; unit: string; quantity: string }>
export type DiscrepancyLinePreview = { lineId: string; expectedQuantity: string; countedQuantity: string; difference: string; status: 'match' | 'surplus' | 'shortage' }
export type DiscrepancyPreview = { status: 'ready'; lines: DiscrepancyLinePreview[]; varianceCount: number; feedback: string } | { status: 'invalid' | 'stale' | 'unavailable'; lines: []; feedback: string }
export function previewStocktakeDiscrepancies(draft: CountDraft, tenantId: string, actorRole: string, expectedRows?: typeof syntheticExpectedStock, fixtureVersion?: string): DiscrepancyPreview
