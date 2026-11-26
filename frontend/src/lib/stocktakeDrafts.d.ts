export type CountLine = { id: string; itemId: string; locationId: string; unit: string; countedQuantity: string; varianceExplanation?: string }
export type CountDraft = { id: string; tenantId: string; templateId: string | null; templateName: string; preparationMode?: 'template' | 'full' | 'quick' | 'custom'; locationId?: string | null; reviewReturnReason?: string; expectedFixtureVersion?: string; nextLineNumber?: number; recountNumber?: number; recountHistory?: Array<{ fromStatus: 'submitted' | 'reviewed'; at: string; expectedFixtureVersion?: string; reason?: string; lines: CountLine[] }>; correctionOfStocktakeId?: string; correctionReason?: string; status: 'editing' | 'submitted' | 'reviewed' | 'approved' | 'cancelled'; lines: CountLine[]; updatedAt: string }
export type StocktakeTemplate = { id: string; tenantId: string; name: string; lines: Array<{ itemId: string; locationId: string; unit: string }>; updatedAt: string }
export type StocktakeState = { tenantId: string; templates: StocktakeTemplate[]; drafts: CountDraft[]; selectedDraftId: string | null; sequence: number; audit: Array<{ entityId: string; action: string; at: string; reason?: string; actorRole?: string; fromStatus?: string; toStatus?: string; recountNumber?: number; relatedDraftId?: string; relatedStocktakeFixtureId?: string }> }
export type SyntheticClosedStocktakeFixture = { id: string; tenantId: string; status: 'closed'; postedAt: string; closedAt: string; lines: CountLine[]; movementReferences: string[] }
export function emptyStocktakeState(tenantId: string): StocktakeState
export const syntheticClosedStocktakeFixtures: SyntheticClosedStocktakeFixture[]
export function loadStocktakeState(storage: Pick<Storage, 'getItem'>, tenantId: string): StocktakeState
export function saveStocktakeState(storage: Pick<Storage, 'setItem'>, state: StocktakeState, tenantId: string): boolean
export function createTemplate(state: StocktakeState, actorRole: string, input: { name: string; lines: StocktakeTemplate['lines'] }, now: string): { state: StocktakeState; error?: string }
export function updateTemplate(state: StocktakeState, actorRole: string, templateId: string, input: { name: string; lines: StocktakeTemplate['lines'] }, now: string): { state: StocktakeState; error?: string }
export function removeTemplate(state: StocktakeState, actorRole: string, templateId: string, now: string): { state: StocktakeState; error?: string }
export function createCountDraft(state: StocktakeState, actorRole: string, templateId: string, now: string): { state: StocktakeState; error?: string }
export function createCountDraftFromScope(state: StocktakeState, actorRole: string, input: { mode: 'full' | 'quick' | 'custom'; locationId?: string; name?: string; lines: Array<{ itemId: string; locationId?: string }> }, now: string): { state: StocktakeState; error?: string }
export function editCount(state: StocktakeState, actorRole: string, draftId: string, lineId: string, quantity: string, now: string): { state: StocktakeState; error?: string }
export function editCountExplanation(state: StocktakeState, actorRole: string, draftId: string, lineId: string, explanation: string, now: string): { state: StocktakeState; error?: string }
export function addCountLine(state: StocktakeState, actorRole: string, draftId: string, itemId: string, locationId: string, now: string): { state: StocktakeState; error?: string }
export function removeCountLine(state: StocktakeState, actorRole: string, draftId: string, lineId: string, now: string): { state: StocktakeState; error?: string }
export function submitCountDraft(state: StocktakeState, actorRole: string, draftId: string, now: string): { state: StocktakeState; error?: string }
export function reviewCountDraft(state: StocktakeState, actorRole: string, draftId: string, now: string): { state: StocktakeState; error?: string }
export function approveCountDraft(state: StocktakeState, actorRole: string, draftId: string, now: string): { state: StocktakeState; error?: string }
export function returnCountDraftToEditing(state: StocktakeState, actorRole: string, draftId: string, now: string, reason?: string): { state: StocktakeState; error?: string }
export function createLinkedCorrectionDraft(state: StocktakeState, actorRole: string, sourceStocktakeFixtureId: string, reason: string, now: string): { state: StocktakeState; error?: string }
export function cancelCountDraft(state: StocktakeState, actorRole: string, draftId: string, now: string): { state: StocktakeState; error?: string }
export function resetCountDraft(state: StocktakeState, actorRole: string, draftId: string, now: string): { state: StocktakeState; error?: string }
