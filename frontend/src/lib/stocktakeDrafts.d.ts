export type CountLine = { id: string; itemId: string; locationId: string; unit: string; countedQuantity: string }
export type CountDraft = { id: string; tenantId: string; templateId: string; templateName: string; expectedFixtureVersion?: string; status: 'editing' | 'reviewed' | 'cancelled'; lines: CountLine[]; updatedAt: string }
export type StocktakeTemplate = { id: string; tenantId: string; name: string; lines: Array<{ itemId: string; locationId: string; unit: string }>; updatedAt: string }
export type StocktakeState = { tenantId: string; templates: StocktakeTemplate[]; drafts: CountDraft[]; selectedDraftId: string | null; sequence: number; audit: Array<{ entityId: string; action: string; at: string }> }
export function emptyStocktakeState(tenantId: string): StocktakeState
export function loadStocktakeState(storage: Pick<Storage, 'getItem'>, tenantId: string): StocktakeState
export function saveStocktakeState(storage: Pick<Storage, 'setItem'>, state: StocktakeState, tenantId: string): boolean
export function createTemplate(state: StocktakeState, actorRole: string, input: { name: string; lines: StocktakeTemplate['lines'] }, now: string): { state: StocktakeState; error?: string }
export function updateTemplate(state: StocktakeState, actorRole: string, templateId: string, input: { name: string; lines: StocktakeTemplate['lines'] }, now: string): { state: StocktakeState; error?: string }
export function removeTemplate(state: StocktakeState, actorRole: string, templateId: string, now: string): { state: StocktakeState; error?: string }
export function createCountDraft(state: StocktakeState, actorRole: string, templateId: string, now: string): { state: StocktakeState; error?: string }
export function editCount(state: StocktakeState, actorRole: string, draftId: string, lineId: string, quantity: string, now: string): { state: StocktakeState; error?: string }
export function addCountLine(state: StocktakeState, actorRole: string, draftId: string, itemId: string, locationId: string, now: string): { state: StocktakeState; error?: string }
export function removeCountLine(state: StocktakeState, actorRole: string, draftId: string, lineId: string, now: string): { state: StocktakeState; error?: string }
export function reviewCountDraft(state: StocktakeState, actorRole: string, draftId: string, now: string): { state: StocktakeState; error?: string }
export function returnCountDraftToEditing(state: StocktakeState, actorRole: string, draftId: string, now: string): { state: StocktakeState; error?: string }
export function cancelCountDraft(state: StocktakeState, actorRole: string, draftId: string, now: string): { state: StocktakeState; error?: string }
export function resetCountDraft(state: StocktakeState, actorRole: string, draftId: string, now: string): { state: StocktakeState; error?: string }
