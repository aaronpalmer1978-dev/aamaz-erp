export type OpeningStockItem = { id: string; name: string; unit: string; tenantId: string }
export type OpeningStockLocation = { id: string; name: string; tenantId: string }
export type OpeningStockLine = { id: string; itemId: string; locationId: string; quantity: string; unit: string }
export type OpeningStockDraft = { id: string; tenantId: string; tenantName: string; status: 'editing' | 'reviewed' | 'cancelled'; lines: OpeningStockLine[]; updatedAt: string }
export type OpeningStockState = { tenantId: string | null; drafts: OpeningStockDraft[]; selectedDraftId: string | null; sequence: number; audit: Array<{ draftId: string; action: string; at: string }> }
export const openingStockFixtures: { tenants: Array<{ id: string; name: string }>; items: OpeningStockItem[]; locations: OpeningStockLocation[] }
export function createOpeningStockState(tenantId?: string | null): OpeningStockState
export function createDraft(state: OpeningStockState, tenantId: string, actorRole: string, now: string): { state: OpeningStockState; error?: string }
export function saveLine(state: OpeningStockState, draftId: string, line: OpeningStockLine, now: string): { state: OpeningStockState; error?: string }
export function removeLine(state: OpeningStockState, draftId: string, lineId: string, now: string): OpeningStockState
export function reviewDraft(state: OpeningStockState, draftId: string, now: string): { state: OpeningStockState; error?: string }
export function returnToEditing(state: OpeningStockState, draftId: string, actorRole: string, now: string): { state: OpeningStockState; error?: string }
export function cancelDraft(state: OpeningStockState, draftId: string, actorRole: string, now: string): { state: OpeningStockState; error?: string }
export function switchTenant(state: OpeningStockState, tenantId: string): OpeningStockState
export function loadTenantState(storage: Pick<Storage, 'getItem'>, tenantId: string): OpeningStockState
export function saveTenantState(storage: Pick<Storage, 'setItem'>, state: OpeningStockState, tenantId: string): boolean
