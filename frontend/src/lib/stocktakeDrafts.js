import { openingStockFixtures } from './openingStockDraft.js'
import { SYNTHETIC_EXPECTED_STOCK_VERSION, syntheticExpectedStock } from './stocktakeDiscrepancyPreview.js'

const KEY_PREFIX = 'marketnexa.synthetic.stocktakes.v1'
const findTenant = id => openingStockFixtures.tenants.find(row => row.id === id)
export const syntheticClosedStocktakeFixtures = openingStockFixtures.tenants.map((tenant, index) => {
  const lines = syntheticExpectedStock.filter(row => row.tenantId === tenant.id).map(row => ({ itemId: row.itemId, locationId: row.locationId, unit: row.unit, countedQuantity: row.quantity, varianceExplanation: '' }))
  return lines.length ? {
    id: `synthetic-closed-stocktake-${index + 1}`, tenantId: tenant.id, status: 'closed', postedAt: '2026-11-01T00:00:00.000Z', closedAt: '2026-11-01T00:00:00.000Z',
    lines, movementReferences: lines.map((_, lineIndex) => `synthetic-stocktake-movement-${index + 1}-${lineIndex + 1}`),
  } : null
}).filter(Boolean)

export function emptyStocktakeState(tenantId) { return { tenantId, templates: [], drafts: [], selectedDraftId: null, sequence: 0, audit: [] } }
function record(state, entityId, action, now, metadata = {}) { return { ...state, audit: [...state.audit, { entityId, action, at: now, ...metadata }] } }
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
const preparationModes = new Set(['template', 'full', 'quick', 'custom'])
function validScopeLine(line, tenantId, lineIds, scopes, countRequired = false) {
  if (!line || typeof line !== 'object' || typeof line.itemId !== 'string' || typeof line.locationId !== 'string' || typeof line.unit !== 'string') return false
  const item = openingStockFixtures.items.find(row => row.id === line.itemId && row.tenantId === tenantId)
  const location = openingStockFixtures.locations.find(row => row.id === line.locationId && row.tenantId === tenantId)
  const scope = `${line.itemId}:${line.locationId}`
  if (!item || !location || line.unit !== item.unit || scopes.has(scope)) return false
  if (countRequired && (typeof line.id !== 'string' || !line.id || lineIds.has(line.id) || !validCount(line.countedQuantity))) return false
  if (countRequired && line.varianceExplanation !== undefined && (typeof line.varianceExplanation !== 'string' || line.varianceExplanation.length > 500)) return false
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
      draft.tenantId !== tenantId || !(draft.templateId === null || typeof draft.templateId === 'string') || typeof draft.templateName !== 'string' ||
      !['editing', 'submitted', 'reviewed', 'approved', 'cancelled'].includes(draft.status) || !Array.isArray(draft.lines) ||
      !validTimestamp(draft.updatedAt)) return false
    if (draft.preparationMode !== undefined && !preparationModes.has(draft.preparationMode)) return false
    draftIds.add(draft.id)
    const lineIds = new Set()
    const scopes = new Set()
    let highestGeneratedLineNumber = 0
    for (const line of draft.lines) if (!validScopeLine(line, tenantId, lineIds, scopes, true)) return false
    const lineIdPrefix = `${draft.id}-line-`
    for (const line of draft.lines) {
      if (!line.id.startsWith(lineIdPrefix)) continue
      const suffix = line.id.slice(lineIdPrefix.length)
      if (!/^\d+$/.test(suffix)) continue
      const lineNumber = Number(suffix)
      if (!Number.isSafeInteger(lineNumber) || lineNumber < 1) return false
      highestGeneratedLineNumber = Math.max(highestGeneratedLineNumber, lineNumber)
    }
    if (draft.nextLineNumber !== undefined && (!Number.isSafeInteger(draft.nextLineNumber) || draft.nextLineNumber <= highestGeneratedLineNumber)) return false
    if (['full', 'quick'].includes(draft.preparationMode) &&
      (!openingStockFixtures.locations.some(row => row.id === draft.locationId && row.tenantId === tenantId) ||
        draft.lines.some(line => line.locationId !== draft.locationId))) return false
    if (['submitted', 'reviewed', 'approved'].includes(draft.status) && (!draft.lines.length || draft.lines.some(line => line.countedQuantity === ''))) return false
    if (draft.reviewReturnReason !== undefined && (typeof draft.reviewReturnReason !== 'string' || draft.reviewReturnReason.length > 500)) return false
    if (draft.recountNumber !== undefined && (!Number.isSafeInteger(draft.recountNumber) || draft.recountNumber < 0)) return false
    if (draft.correctionOfStocktakeId !== undefined && (!draft.correctionOfStocktakeId || draft.correctionOfStocktakeId === draft.id)) return false
    if (draft.correctionReason !== undefined && (typeof draft.correctionReason !== 'string' || !draft.correctionReason.trim() || draft.correctionReason.length > 500)) return false
    if (draft.recountHistory !== undefined && (!Array.isArray(draft.recountHistory) || !draft.recountHistory.every(entry => {
      if (!entry || !['submitted', 'reviewed'].includes(entry.fromStatus) || !validTimestamp(entry.at) ||
        (entry.reason !== undefined && (typeof entry.reason !== 'string' || entry.reason.length > 500)) ||
        (entry.expectedFixtureVersion !== undefined && typeof entry.expectedFixtureVersion !== 'string') || !Array.isArray(entry.lines)) return false
      const historyIds = new Set()
      const historyScopes = new Set()
      return entry.lines.length > 0 && entry.lines.every(line => line && line.countedQuantity !== '' && validScopeLine(line, tenantId, historyIds, historyScopes, true))
    }))) return false
  }
  for (const draft of state.drafts) {
    if (draft.correctionOfStocktakeId !== undefined) {
      const source = syntheticClosedStocktakeFixtures.find(row => row.id === draft.correctionOfStocktakeId && row.tenantId === tenantId && row.status === 'closed')
      if (!source || !validTimestamp(source.postedAt) || source.movementReferences.length !== source.lines.length || !draft.correctionReason || source.lines.length !== draft.lines.length ||
        source.lines.some(line => !draft.lines.some(corrected => corrected.itemId === line.itemId && corrected.locationId === line.locationId && corrected.unit === line.unit))) return false
    }
  }
  if (state.selectedDraftId !== null && !state.drafts.some(draft => draft.id === state.selectedDraftId && draft.status !== 'cancelled')) return false
  const actions = new Set(['template-created', 'template-edited', 'template-removed', 'draft-created-from-template', 'draft-created-from-scope', 'count-entered', 'count-explanation-entered', 'count-line-added', 'count-line-removed', 'draft-submitted', 'draft-reviewed-no-post', 'draft-approved-no-post', 'draft-returned-to-editing', 'correction-draft-created', 'draft-cancelled', 'draft-reset'])
  return state.audit.every(entry => entry && typeof entry === 'object' && typeof entry.entityId === 'string' && entry.entityId && actions.has(entry.action) && validTimestamp(entry.at) &&
    (entry.reason === undefined || (typeof entry.reason === 'string' && entry.reason.length <= 500)) &&
    (entry.actorRole === undefined || ['owner', 'admin', 'staff'].includes(entry.actorRole)) &&
    (entry.relatedDraftId === undefined || draftIds.has(entry.relatedDraftId)) &&
    (entry.relatedStocktakeFixtureId === undefined || syntheticClosedStocktakeFixtures.some(row => row.id === entry.relatedStocktakeFixtureId && row.tenantId === tenantId && row.status === 'closed')) &&
    (entry.fromStatus === undefined || ['editing', 'submitted', 'reviewed', 'approved', 'cancelled'].includes(entry.fromStatus)) &&
    (entry.toStatus === undefined || ['editing', 'submitted', 'reviewed', 'approved', 'cancelled'].includes(entry.toStatus)) &&
    (entry.recountNumber === undefined || (Number.isSafeInteger(entry.recountNumber) && entry.recountNumber > 0)))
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
  const draft = { id, tenantId: state.tenantId, templateId: template.id, templateName: template.name, preparationMode: 'template', expectedFixtureVersion: SYNTHETIC_EXPECTED_STOCK_VERSION, status: 'editing', recountNumber: 0, lines: template.lines.map((line, index) => ({ id: `${id}-line-${index + 1}`, ...line, countedQuantity: '', varianceExplanation: '' })), nextLineNumber: template.lines.length + 1, updatedAt: now }
  const next = { ...state, drafts: [...state.drafts, draft], selectedDraftId: id, sequence }
  return { state: record(next, id, 'draft-created-from-template', now) }
}

export function createCountDraftFromScope(state, actorRole, input, now) {
  if (!input || typeof input !== 'object') return result(state, 'Choose a valid stocktake preparation scope.')
  if (!findTenant(state.tenantId)) return result(state, 'Select a valid tenant.')
  if (!['owner', 'admin', 'staff'].includes(actorRole)) return result(state, 'This role cannot prepare a stocktake draft.')
  if (!['full', 'quick', 'custom'].includes(input.mode)) return result(state, 'Choose Full, Quick, or Custom preparation.')
  if (input.name !== undefined && (typeof input.name !== 'string' || input.name.length > 80)) return result(state, 'Draft name must be 80 characters or fewer.')
  if (input.lines !== undefined && !Array.isArray(input.lines)) return result(state, 'Choose valid item and location lines.')
  const selected = input.lines ?? []
  if (!selected.length) return result(state, 'Select at least one item and location.')
  if (input.mode !== 'custom' && !openingStockFixtures.locations.some(row => row.id === input.locationId && row.tenantId === state.tenantId)) return result(state, 'Choose a location belonging to this tenant.')
  const lines = []
  for (const line of selected) {
    if (!line || typeof line !== 'object' || typeof line.itemId !== 'string' || !line.itemId ||
      (input.mode === 'custom' && (typeof line.locationId !== 'string' || !line.locationId))) return result(state, 'Choose valid item and location lines.')
    const item = openingStockFixtures.items.find(row => row.id === line.itemId && row.tenantId === state.tenantId)
    const locationId = input.mode === 'custom' ? line.locationId : input.locationId
    const location = openingStockFixtures.locations.find(row => row.id === locationId && row.tenantId === state.tenantId)
    if (!item || !location) return result(state, 'Every item and location must belong to this tenant.')
    if (lines.some(row => row.itemId === item.id && row.locationId === location.id)) return result(state, 'A stocktake cannot include the same item and location twice.')
    lines.push({ itemId: item.id, locationId: location.id, unit: item.unit, countedQuantity: '', varianceExplanation: '' })
  }
  if (input.mode === 'full') {
    const expected = openingStockFixtures.items.filter(row => row.tenantId === state.tenantId).length
    if (lines.length !== expected) return result(state, 'Full preparation must include every synthetic item at the selected location.')
  }
  let sequence = state.sequence
  let id
  do {
    if (sequence >= Number.MAX_SAFE_INTEGER) return result(state, 'No unique stocktake draft ID is available.')
    sequence += 1
    id = `stocktake-${sequence}`
  } while (state.drafts.some(row => row.id === id))
  const title = { full: 'Full stocktake', quick: 'Quick stocktake', custom: 'Custom stocktake' }[input.mode]
  const draft = { id, tenantId: state.tenantId, templateId: null, templateName: input.name?.trim() || title, preparationMode: input.mode, locationId: input.mode === 'custom' ? null : input.locationId, expectedFixtureVersion: SYNTHETIC_EXPECTED_STOCK_VERSION, status: 'editing', recountNumber: 0, lines: lines.map((line, index) => ({ id: `${id}-line-${index + 1}`, ...line })), nextLineNumber: lines.length + 1, updatedAt: now }
  const next = { ...state, drafts: [...state.drafts, draft], selectedDraftId: id, sequence }
  return { state: record(next, id, 'draft-created-from-scope', now) }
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

export function editCountExplanation(state, actorRole, draftId, lineId, explanation, now) {
  const draft = state.drafts.find(row => row.id === draftId && row.tenantId === state.tenantId)
  if (!draft || draft.status !== 'editing') return result(state, 'This stocktake draft is locked or unavailable.')
  if (!['owner', 'admin', 'staff'].includes(actorRole)) return result(state, 'This role cannot enter stocktake explanations.')
  if (typeof explanation !== 'string' || explanation.length > 500) return result(state, 'Explanation must be 500 characters or fewer.')
  if (!draft.lines.some(line => line.id === lineId)) return result(state, 'Count line not found in this draft.')
  const next = { ...state, drafts: state.drafts.map(row => row.id === draftId ? { ...row, lines: row.lines.map(line => line.id === lineId ? { ...line, varianceExplanation: explanation } : line), updatedAt: now } : row) }
  return { state: record(next, draftId, 'count-explanation-entered', now) }
}

export function addCountLine(state, actorRole, draftId, itemId, locationId, now) {
  const draft = state.drafts.find(row => row.id === draftId && row.tenantId === state.tenantId)
  if (!draft || draft.status !== 'editing') return result(state, 'This stocktake draft is locked or unavailable.')
  if (!['owner', 'admin', 'staff'].includes(actorRole)) return result(state, 'This role cannot edit stocktake lines.')
  const item = openingStockFixtures.items.find(row => row.id === itemId && row.tenantId === state.tenantId)
  const location = openingStockFixtures.locations.find(row => row.id === locationId && row.tenantId === state.tenantId)
  if (!item || !location) return result(state, 'Choose an item and location belonging to this tenant.')
  if (draft.lines.some(row => row.itemId === itemId && row.locationId === locationId)) return result(state, 'This item and location are already in the draft.')
  const prefix = `${draftId}-line-`
  const highestExistingLineNumber = draft.lines.reduce((highest, row) => {
    const suffix = typeof row.id === 'string' && row.id.startsWith(prefix) ? row.id.slice(prefix.length) : ''
    const parsed = /^\d+$/.test(suffix) ? Number(suffix) : 0
    return Number.isSafeInteger(parsed) ? Math.max(highest, parsed) : highest
  }, 0)
  let lineNumber = draft.nextLineNumber ?? highestExistingLineNumber + 1
  if (!Number.isSafeInteger(lineNumber) || lineNumber <= highestExistingLineNumber) lineNumber = highestExistingLineNumber + 1
  while (Number.isSafeInteger(lineNumber) && draft.lines.some(row => row.id === `${prefix}${lineNumber}`)) lineNumber += 1
  if (!Number.isSafeInteger(lineNumber) || lineNumber >= Number.MAX_SAFE_INTEGER) return result(state, 'No unique stocktake line ID is available.')
  const line = { id: `${prefix}${lineNumber}`, itemId, locationId, unit: item.unit, countedQuantity: '', varianceExplanation: '' }
  const nextLineNumber = lineNumber + 1
  const next = { ...state, drafts: state.drafts.map(row => row.id === draftId ? { ...row, lines: [...row.lines, line], nextLineNumber, updatedAt: now } : row) }
  return { state: record(next, draftId, 'count-line-added', now) }
}

export function removeCountLine(state, actorRole, draftId, lineId, now) {
  const draft = state.drafts.find(row => row.id === draftId && row.tenantId === state.tenantId)
  if (!draft || draft.status !== 'editing') return result(state, 'This stocktake draft is locked or unavailable.')
  if (!['owner', 'admin', 'staff'].includes(actorRole)) return result(state, 'This role cannot edit stocktake lines.')
  const next = { ...state, drafts: state.drafts.map(row => row.id === draftId ? { ...row, lines: row.lines.filter(line => line.id !== lineId), updatedAt: now } : row) }
  return { state: record(next, draftId, 'count-line-removed', now) }
}

export function submitCountDraft(state, actorRole, draftId, now) {
  const draft = state.drafts.find(row => row.id === draftId && row.tenantId === state.tenantId)
  if (!draft || draft.status !== 'editing') return result(state, 'This stocktake draft is locked or unavailable.')
  if (!['owner', 'admin', 'staff'].includes(actorRole)) return result(state, 'This role cannot submit stocktake counts.')
  if (!draft.lines.length || draft.lines.some(line => line.countedQuantity === '')) return result(state, 'Enter a count for every draft line before submission.')
  const next = { ...state, drafts: state.drafts.map(row => row.id === draftId ? { ...row, status: 'submitted', updatedAt: now } : row) }
  return { state: record(next, draftId, 'draft-submitted', now, { actorRole, fromStatus: 'editing', toStatus: 'submitted' }) }
}

export function reviewCountDraft(state, actorRole, draftId, now) {
  const draft = state.drafts.find(row => row.id === draftId && row.tenantId === state.tenantId)
  if (!draft || draft.status !== 'submitted') return result(state, 'Only a submitted stocktake can be reviewed.')
  if (!['owner', 'admin'].includes(actorRole)) return result(state, 'Only an Owner or Admin can review submitted counts.')
  if (draft.expectedFixtureVersion !== SYNTHETIC_EXPECTED_STOCK_VERSION) return result(state, 'The expected fixture snapshot is stale. Return this draft for recount before review.')
  if (!draft.lines.length || draft.lines.some(line => line.countedQuantity === '')) return result(state, 'Enter a count for every draft line before review.')
  const next = { ...state, drafts: state.drafts.map(row => row.id === draftId ? { ...row, status: 'reviewed', updatedAt: now } : row) }
  return { state: record(next, draftId, 'draft-reviewed-no-post', now, { actorRole, fromStatus: 'submitted', toStatus: 'reviewed' }) }
}

export function approveCountDraft(state, actorRole, draftId, now) {
  const draft = state.drafts.find(row => row.id === draftId && row.tenantId === state.tenantId)
  if (!draft || draft.status !== 'reviewed') return result(state, 'Only a reviewed stocktake can be approved.')
  if (!['owner', 'admin'].includes(actorRole)) return result(state, 'Only an Owner or Admin can approve a stocktake review.')
  if (draft.expectedFixtureVersion !== SYNTHETIC_EXPECTED_STOCK_VERSION) return result(state, 'The expected fixture snapshot is stale. Return this draft for recount before approval.')
  const next = { ...state, drafts: state.drafts.map(row => row.id === draftId ? { ...row, status: 'approved', updatedAt: now } : row) }
  return { state: record(next, draftId, 'draft-approved-no-post', now, { actorRole, fromStatus: 'reviewed', toStatus: 'approved' }) }
}

export function returnCountDraftToEditing(state, actorRole, draftId, now, reason = '') {
  if (!['owner', 'admin'].includes(actorRole)) return result(state, 'Only an Owner or Admin can return a reviewed draft to editing.')
  const draft = state.drafts.find(row => row.id === draftId && row.tenantId === state.tenantId && ['submitted', 'reviewed'].includes(row.status))
  if (!draft) return result(state, 'Submitted or reviewed draft not found in this tenant.')
  if (typeof reason !== 'string' || reason.length > 500) return result(state, 'Correction note must be 500 characters or fewer.')
  if ((draft.recountNumber ?? 0) >= Number.MAX_SAFE_INTEGER) return result(state, 'No further recount sequence is available for this draft.')
  const normalizedReason = reason.trim()
  const recountNumber = (draft.recountNumber ?? 0) + 1
  const history = { fromStatus: draft.status, at: now, expectedFixtureVersion: draft.expectedFixtureVersion ?? '', lines: draft.lines.map(line => ({ ...line })), ...(normalizedReason ? { reason: normalizedReason } : {}) }
  const next = { ...state, drafts: state.drafts.map(row => row.id === draftId ? { ...row, status: 'editing', expectedFixtureVersion: SYNTHETIC_EXPECTED_STOCK_VERSION, reviewReturnReason: normalizedReason, recountNumber, recountHistory: [...(row.recountHistory ?? []), history], lines: row.lines.map(line => ({ ...line, countedQuantity: '', varianceExplanation: '' })), updatedAt: now } : row) }
  return { state: record(next, draftId, 'draft-returned-to-editing', now, { actorRole, fromStatus: draft.status, toStatus: 'editing', recountNumber, ...(normalizedReason ? { reason: normalizedReason } : {}) }) }
}

export function createLinkedCorrectionDraft(state, actorRole, sourceStocktakeFixtureId, reason, now) {
  if (!['owner', 'admin'].includes(actorRole)) return result(state, 'Only an Owner or Admin can prepare a linked correction draft.')
  const source = syntheticClosedStocktakeFixtures.find(row => row.id === sourceStocktakeFixtureId && row.tenantId === state.tenantId && row.status === 'closed' && validTimestamp(row.postedAt) && row.movementReferences.length === row.lines.length && row.movementReferences.length > 0)
  if (!source) return result(state, 'Closed posted stocktake fixture not found in this tenant.')
  if (typeof reason !== 'string' || !reason.trim() || reason.length > 500) return result(state, 'Enter a correction reason of 500 characters or fewer.')
  let sequence = state.sequence
  let id
  do {
    if (sequence >= Number.MAX_SAFE_INTEGER) return result(state, 'No unique stocktake draft ID is available.')
    sequence += 1
    id = `stocktake-${sequence}`
  } while (state.drafts.some(row => row.id === id))
  const draft = {
    id, tenantId: state.tenantId, templateId: null, templateName: 'Stocktake correction',
    preparationMode: 'custom', locationId: null, expectedFixtureVersion: SYNTHETIC_EXPECTED_STOCK_VERSION,
    status: 'editing', correctionOfStocktakeId: source.id, correctionReason: reason.trim(), recountNumber: 0,
    lines: source.lines.map((line, index) => ({ ...line, id: `${id}-line-${index + 1}`, countedQuantity: '', varianceExplanation: '' })),
    nextLineNumber: source.lines.length + 1, updatedAt: now,
  }
  const next = { ...state, drafts: [...state.drafts, draft], selectedDraftId: id, sequence }
  return { state: record(next, id, 'correction-draft-created', now, { actorRole, relatedStocktakeFixtureId: source.id, reason: reason.trim() }) }
}

export function cancelCountDraft(state, actorRole, draftId, now) {
  if (!['owner', 'admin'].includes(actorRole)) return result(state, 'Only an Owner or Admin can cancel a stocktake draft.')
  const draft = state.drafts.find(row => row.id === draftId && row.tenantId === state.tenantId && ['editing', 'submitted', 'reviewed'].includes(row.status))
  if (!draft) return result(state, 'Only an unfinished draft in this tenant can be cancelled.')
  const next = { ...state, drafts: state.drafts.map(row => row.id === draftId ? { ...row, status: 'cancelled', updatedAt: now } : row), selectedDraftId: null }
  return { state: record(next, draftId, 'draft-cancelled', now, { actorRole, fromStatus: draft.status, toStatus: 'cancelled' }) }
}

export function resetCountDraft(state, actorRole, draftId, now) {
  if (!['owner', 'admin'].includes(actorRole)) return result(state, 'Only an Owner or Admin can reset a stocktake draft.')
  const draft = state.drafts.find(row => row.id === draftId && row.tenantId === state.tenantId && row.status === 'editing')
  if (!draft) return result(state, 'Only an editable draft in this tenant can be reset.')
  const next = { ...state, drafts: state.drafts.map(row => row.id === draftId ? { ...row, reviewReturnReason: undefined, lines: row.lines.map(line => ({ ...line, countedQuantity: '', varianceExplanation: '' })), updatedAt: now } : row) }
  return { state: record(next, draftId, 'draft-reset', now) }
}
