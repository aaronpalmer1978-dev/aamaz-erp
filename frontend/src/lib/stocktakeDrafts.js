import { openingStockFixtures } from './openingStockDraft.js'
import { SYNTHETIC_EXPECTED_STOCK_VERSION } from './stocktakeDiscrepancyPreview.js'

const KEY_PREFIX = 'marketnexa.synthetic.stocktakes.v1'
const findTenant = id => openingStockFixtures.tenants.find(row => row.id === id)

export function emptyStocktakeState(tenantId) { return { tenantId, templates: [], drafts: [], selectedDraftId: null, sequence: 0, audit: [] } }
function record(state, entityId, action, now) { return { ...state, audit: [...state.audit, { entityId, action, at: now }] } }
function result(state, error) { return error ? { state, error } : { state } }

export function loadStocktakeState(storage, tenantId) {
  if (!findTenant(tenantId)) return emptyStocktakeState(null)
  try {
    const parsed = JSON.parse(storage.getItem(`${KEY_PREFIX}:${tenantId}`) || 'null')
    if (isValidStocktakeState(parsed, tenantId)) return parsed
  } catch { /* invalid/disallowed storage starts empty */ }
  return emptyStocktakeState(tenantId)
}

function validTimestamp(value) { return typeof value === 'string' && Number.isFinite(Date.parse(value)) }
function validCount(value) { return value === '' || (typeof value === 'string' && /^(?:0|[1-9]\d*)(?:\.\d{1,3})?$/.test(value) && Number.isFinite(Number(value))) }
function validScopeLine(line, tenantId, lineIds, scopes, countRequired = false) {
  if (!line || typeof line !== 'object' || typeof line.itemId !== 'string' || typeof line.locationId !== 'string' || typeof line.unit !== 'string') return false
  const item = openingStockFixtures.items.find(row => row.id === line.itemId && row.tenantId === tenantId)
  const location = openingStockFixtures.locations.find(row => row.id === line.locationId && row.tenantId === tenantId)
  const scope = `${line.itemId}:${line.locationId}`
  if (!item || !location || line.unit !== item.unit || scopes.has(scope)) return false
  if (countRequired && (typeof line.id !== 'string' || !line.id || lineIds.has(line.id) || !validCount(line.countedQuantity))) return false
  if (countRequired) lineIds.add(line.id)
  scopes.add(scope)
  return true
}
function isValidStocktakeState(state, tenantId) {
  if (!state || typeof state !== 'object' || state.tenantId !== tenantId || !Array.isArray(state.templates) || !Array.isArray(state.drafts) ||
    !Number.isSafeInteger(state.sequence) || state.sequence < 0 || !Array.isArray(state.audit) ||
    !(state.selectedDraftId === null || typeof state.selectedDraftId === 'string')) return false
  const templateIds = new Set()
  for (const template of state.templates) {
    if (!template || typeof template !== 'object' || typeof template.id !== 'string' || !template.id || templateIds.has(template.id) ||
      template.tenantId !== tenantId || typeof template.name !== 'string' || !template.name.trim() || !Array.isArray(template.lines) ||
      template.lines.length === 0 || !validTimestamp(template.updatedAt)) return false
    templateIds.add(template.id)
    const scopes = new Set()
    for (const line of template.lines) if (!validScopeLine(line, tenantId, new Set(), scopes)) return false
  }
  const draftIds = new Set()
  for (const draft of state.drafts) {
    if (!draft || typeof draft !== 'object' || typeof draft.id !== 'string' || !draft.id || draftIds.has(draft.id) ||
      draft.tenantId !== tenantId || typeof draft.templateId !== 'string' || typeof draft.templateName !== 'string' ||
      !['editing', 'reviewed', 'cancelled'].includes(draft.status) || !Array.isArray(draft.lines) ||
      !validTimestamp(draft.updatedAt)) return false
    draftIds.add(draft.id)
    const lineIds = new Set()
    const scopes = new Set()
    for (const line of draft.lines) if (!validScopeLine(line, tenantId, lineIds, scopes, true)) return false
    if (draft.status === 'reviewed' && (!draft.lines.length || draft.lines.some(line => line.countedQuantity === ''))) return false
  }
  if (state.selectedDraftId !== null && !state.drafts.some(draft => draft.id === state.selectedDraftId && draft.status !== 'cancelled')) return false
  const actions = new Set(['template-created', 'template-edited', 'template-removed', 'draft-created-from-template', 'count-entered', 'count-line-added', 'count-line-removed', 'draft-reviewed-no-post', 'draft-returned-to-editing', 'draft-cancelled', 'draft-reset'])
  return state.audit.every(entry => entry && typeof entry === 'object' && typeof entry.entityId === 'string' && entry.entityId && actions.has(entry.action) && validTimestamp(entry.at))
}

export function saveStocktakeState(storage, state, tenantId) {
  if (!findTenant(tenantId) || !isValidStocktakeState(state, tenantId)) return false
  try { storage.setItem(`${KEY_PREFIX}:${tenantId}`, JSON.stringify(state)); return true } catch { return false }
}

export function createTemplate(state, actorRole, input, now) {
  if (!findTenant(state.tenantId)) return result(state, 'Select a valid tenant.')
  if (!['owner', 'admin', 'staff'].includes(actorRole)) return result(state, 'This role cannot prepare stocktake templates.')
  const name = input.name.trim()
  if (!name) return result(state, 'Enter a template name.')
  if (state.templates.some(row => row.name.toLocaleLowerCase() === name.toLocaleLowerCase())) return result(state, 'A template with this name already exists.')
  const selected = input.lines ?? []
  if (!selected.length) return result(state, 'Select at least one item and location.')
  const lines = []
  for (const line of selected) {
    const item = openingStockFixtures.items.find(row => row.id === line.itemId && row.tenantId === state.tenantId)
    const location = openingStockFixtures.locations.find(row => row.id === line.locationId && row.tenantId === state.tenantId)
    if (!item || !location) return result(state, 'Every item and location must belong to the selected tenant.')
    if (line.unit !== item.unit) return result(state, `Choose the supported unit for ${item.name}.`)
    if (lines.some(row => row.itemId === line.itemId && row.locationId === line.locationId)) return result(state, 'A template cannot contain the same item and location twice.')
    lines.push({ itemId: item.id, locationId: location.id, unit: item.unit })
  }
  const id = `template-${state.sequence + 1}`
  const next = { ...state, templates: [...state.templates, { id, tenantId: state.tenantId, name, lines, updatedAt: now }], sequence: state.sequence + 1 }
  return { state: record(next, id, 'template-created', now) }
}

export function updateTemplate(state, actorRole, templateId, input, now) {
  if (!['owner', 'admin', 'staff'].includes(actorRole)) return result(state, 'This role cannot edit stocktake templates.')
  const current = state.templates.find(row => row.id === templateId && row.tenantId === state.tenantId)
  if (!current) return result(state, 'Template not found in this tenant.')
  const name = input.name.trim()
  if (!name) return result(state, 'Enter a template name.')
  if (state.templates.some(row => row.id !== templateId && row.name.toLocaleLowerCase() === name.toLocaleLowerCase())) return result(state, 'A template with this name already exists.')
  if (!input.lines?.length) return result(state, 'Select at least one item and location.')
  const lines = []
  for (const line of input.lines) {
    const item = openingStockFixtures.items.find(row => row.id === line.itemId && row.tenantId === state.tenantId)
    const location = openingStockFixtures.locations.find(row => row.id === line.locationId && row.tenantId === state.tenantId)
    if (!item || !location) return result(state, 'Every item and location must belong to the selected tenant.')
    if (line.unit !== item.unit) return result(state, `Choose the supported unit for ${item.name}.`)
    if (lines.some(row => row.itemId === line.itemId && row.locationId === line.locationId)) return result(state, 'A template cannot contain the same item and location twice.')
    lines.push({ itemId: item.id, locationId: location.id, unit: item.unit })
  }
  const next = { ...state, templates: state.templates.map(row => row.id === templateId ? { ...row, name, lines, updatedAt: now } : row) }
  return { state: record(next, templateId, 'template-edited', now) }
}

export function removeTemplate(state, actorRole, templateId, now) {
  if (!['owner', 'admin'].includes(actorRole)) return result(state, 'Only an Owner or Admin can remove a reusable template.')
  if (!state.templates.some(row => row.id === templateId && row.tenantId === state.tenantId)) return result(state, 'Template not found in this tenant.')
  return { state: record({ ...state, templates: state.templates.filter(row => row.id !== templateId) }, templateId, 'template-removed', now) }
}

export function createCountDraft(state, actorRole, templateId, now) {
  if (!['owner', 'admin', 'staff'].includes(actorRole)) return result(state, 'This role cannot prepare a stocktake draft.')
  const template = state.templates.find(row => row.id === templateId && row.tenantId === state.tenantId)
  if (!template) return result(state, 'Template not found in this tenant.')
  let sequence = state.sequence
  let id
  do {
    if (sequence >= Number.MAX_SAFE_INTEGER) return result(state, 'No unique stocktake draft ID is available.')
    sequence += 1
    id = `stocktake-${sequence}`
  } while (state.drafts.some(row => row.id === id))
  const draft = { id, tenantId: state.tenantId, templateId: template.id, templateName: template.name, expectedFixtureVersion: SYNTHETIC_EXPECTED_STOCK_VERSION, status: 'editing', lines: template.lines.map((line, index) => ({ id: `${id}-line-${index + 1}`, ...line, countedQuantity: '' })), updatedAt: now }
  const next = { ...state, drafts: [...state.drafts, draft], selectedDraftId: id, sequence }
  return { state: record(next, id, 'draft-created-from-template', now) }
}

export function editCount(state, actorRole, draftId, lineId, quantity, now) {
  const draft = state.drafts.find(row => row.id === draftId && row.tenantId === state.tenantId)
  if (!draft || draft.status !== 'editing') return result(state, 'This stocktake draft is locked or unavailable.')
  if (!['owner', 'admin', 'staff'].includes(actorRole)) return result(state, 'This role cannot enter stocktake counts.')
  if (quantity !== '' && (!/^(?:0|[1-9]\d*)(?:\.\d{1,3})?$/.test(quantity) || !Number.isFinite(Number(quantity)))) return result(state, 'Enter a nonnegative count with no more than three decimal places, or leave it blank.')
  if (!draft.lines.some(row => row.id === lineId)) return result(state, 'Count line not found in this draft.')
  const next = { ...state, drafts: state.drafts.map(row => row.id === draftId ? { ...row, lines: row.lines.map(line => line.id === lineId ? { ...line, countedQuantity: quantity } : line), updatedAt: now } : row) }
  return { state: record(next, draftId, 'count-entered', now) }
}

export function addCountLine(state, actorRole, draftId, itemId, locationId, now) {
  const draft = state.drafts.find(row => row.id === draftId && row.tenantId === state.tenantId)
  if (!draft || draft.status !== 'editing') return result(state, 'This stocktake draft is locked or unavailable.')
  if (!['owner', 'admin', 'staff'].includes(actorRole)) return result(state, 'This role cannot edit stocktake lines.')
  const item = openingStockFixtures.items.find(row => row.id === itemId && row.tenantId === state.tenantId)
  const location = openingStockFixtures.locations.find(row => row.id === locationId && row.tenantId === state.tenantId)
  if (!item || !location) return result(state, 'Choose an item and location belonging to this tenant.')
  if (draft.lines.some(row => row.itemId === itemId && row.locationId === locationId)) return result(state, 'This item and location are already in the draft.')
  const line = { id: `${draftId}-line-${draft.lines.length + 1}`, itemId, locationId, unit: item.unit, countedQuantity: '' }
  const next = { ...state, drafts: state.drafts.map(row => row.id === draftId ? { ...row, lines: [...row.lines, line], updatedAt: now } : row) }
  return { state: record(next, draftId, 'count-line-added', now) }
}

export function removeCountLine(state, actorRole, draftId, lineId, now) {
  const draft = state.drafts.find(row => row.id === draftId && row.tenantId === state.tenantId)
  if (!draft || draft.status !== 'editing') return result(state, 'This stocktake draft is locked or unavailable.')
  if (!['owner', 'admin', 'staff'].includes(actorRole)) return result(state, 'This role cannot edit stocktake lines.')
  const next = { ...state, drafts: state.drafts.map(row => row.id === draftId ? { ...row, lines: row.lines.filter(line => line.id !== lineId), updatedAt: now } : row) }
  return { state: record(next, draftId, 'count-line-removed', now) }
}

export function reviewCountDraft(state, actorRole, draftId, now) {
  const draft = state.drafts.find(row => row.id === draftId && row.tenantId === state.tenantId)
  if (!draft || draft.status !== 'editing') return result(state, 'This stocktake draft is locked or unavailable.')
  if (!['owner', 'admin'].includes(actorRole)) return result(state, 'Only an Owner or Admin can review a preparation draft.')
  if (!draft.lines.length || draft.lines.some(line => line.countedQuantity === '')) return result(state, 'Enter a count for every draft line before review.')
  const next = { ...state, drafts: state.drafts.map(row => row.id === draftId ? { ...row, status: 'reviewed', updatedAt: now } : row) }
  return { state: record(next, draftId, 'draft-reviewed-no-post', now) }
}

export function returnCountDraftToEditing(state, actorRole, draftId, now) {
  if (!['owner', 'admin'].includes(actorRole)) return result(state, 'Only an Owner or Admin can return a reviewed draft to editing.')
  const draft = state.drafts.find(row => row.id === draftId && row.tenantId === state.tenantId && row.status === 'reviewed')
  if (!draft) return result(state, 'Reviewed draft not found in this tenant.')
  const next = { ...state, drafts: state.drafts.map(row => row.id === draftId ? { ...row, status: 'editing', updatedAt: now } : row) }
  return { state: record(next, draftId, 'draft-returned-to-editing', now) }
}

export function cancelCountDraft(state, actorRole, draftId, now) {
  if (!['owner', 'admin'].includes(actorRole)) return result(state, 'Only an Owner or Admin can cancel a stocktake draft.')
  const draft = state.drafts.find(row => row.id === draftId && row.tenantId === state.tenantId && row.status === 'editing')
  if (!draft) return result(state, 'Only an editable draft in this tenant can be cancelled.')
  const next = { ...state, drafts: state.drafts.map(row => row.id === draftId ? { ...row, status: 'cancelled', updatedAt: now } : row), selectedDraftId: null }
  return { state: record(next, draftId, 'draft-cancelled', now) }
}

export function resetCountDraft(state, actorRole, draftId, now) {
  if (!['owner', 'admin'].includes(actorRole)) return result(state, 'Only an Owner or Admin can reset a stocktake draft.')
  const draft = state.drafts.find(row => row.id === draftId && row.tenantId === state.tenantId && row.status === 'editing')
  if (!draft) return result(state, 'Only an editable draft in this tenant can be reset.')
  const next = { ...state, drafts: state.drafts.map(row => row.id === draftId ? { ...row, lines: row.lines.map(line => ({ ...line, countedQuantity: '' })), updatedAt: now } : row) }
  return { state: record(next, draftId, 'draft-reset', now) }
}
