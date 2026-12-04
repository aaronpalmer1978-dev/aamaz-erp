export const openingStockFixtures = {
  tenants: [
    { id: '91000000-0000-0000-0000-000000000001', name: 'Synthetic Clothing Co' },
    { id: '91000000-0000-0000-0000-000000000002', name: 'Synthetic Hardware Co' },
  ],
  items: [
    { id: '94000000-0000-0000-0000-000000000001', name: 'Synthetic shirt · Blue / M', unit: 'each', tenantId: '91000000-0000-0000-0000-000000000001' },
    { id: '94000000-0000-0000-0000-000000000002', name: 'Synthetic bolt · 10 mm', unit: 'each', tenantId: '91000000-0000-0000-0000-000000000002' },
  ],
  locations: [
    { id: '93000000-0000-0000-0000-000000000001', name: 'Main store', tenantId: '91000000-0000-0000-0000-000000000001' },
    { id: '93000000-0000-0000-0000-000000000002', name: 'Main store', tenantId: '91000000-0000-0000-0000-000000000002' },
    { id: '93000000-0000-0000-0000-000000000003', name: 'Overflow store', tenantId: '91000000-0000-0000-0000-000000000001' },
  ],
}

export function createOpeningStockState(tenantId = null) { return { tenantId, drafts: [], selectedDraftId: null, sequence: 0, audit: [] } }
function audit(state, draftId, action, now) { return { ...state, audit: [...state.audit, { draftId, action, at: now }] } }
function updateDraft(state, draftId, now, action, mutate) {
  const draft = state.drafts.find(row => row.id === draftId)
  if (!draft || draft.status !== 'editing') return state
  return audit({ ...state, drafts: state.drafts.map(row => row.id === draftId ? { ...mutate(row), updatedAt: now } : row) }, draftId, action, now)
}

export function createDraft(state, tenantId, actorRole, now) {
  const tenant = openingStockFixtures.tenants.find(row => row.id === tenantId)
  if (!tenant) return { state, error: 'Select a valid tenant.' }
  if (state.tenantId && state.tenantId !== tenantId) return { state, error: 'Switch to this tenant context before creating a draft.' }
  if (!['owner', 'admin', 'staff'].includes(actorRole)) return { state, error: 'This role cannot prepare an opening stock draft.' }
  let sequence = state.sequence
  if (!Number.isSafeInteger(sequence) || sequence < 0) return { state, error: 'This synthetic draft sequence is invalid.' }
  let id
  do {
    if (sequence >= Number.MAX_SAFE_INTEGER) {
      return { state, error: 'This synthetic draft sequence cannot allocate another unique draft ID.' }
    }
    sequence += 1
    id = `draft-${sequence}`
  } while (state.drafts.some(row => row.id === id))
  const draft = { id, tenantId, tenantName: tenant.name, status: 'editing', lines: [], updatedAt: now }
  return { state: audit({ ...state, tenantId, drafts: [...state.drafts, draft], selectedDraftId: id, sequence }, id, 'created', now) }
}

export function saveLine(state, draftId, line, now) {
  const draft = state.drafts.find(row => row.id === draftId)
  if (!draft || draft.status !== 'editing') return { state, error: 'This draft is not editable.' }
  if (state.tenantId && draft.tenantId !== state.tenantId) return { state, error: 'This draft is outside the active tenant context.' }
  const item = openingStockFixtures.items.find(row => row.id === line.itemId && row.tenantId === draft.tenantId)
  const location = openingStockFixtures.locations.find(row => row.id === line.locationId && row.tenantId === draft.tenantId)
  if (!item || !location) return { state, error: 'Choose an item and location belonging to this tenant.' }
  if (line.unit !== item.unit) return { state, error: 'Choose the item’s supported unit.' }
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,3})?$/.test(line.quantity) || Number(line.quantity) <= 0 || !Number.isFinite(Number(line.quantity))) return { state, error: 'Enter a positive quantity with no more than three decimal places.' }
  if (draft.lines.some(row => row.id !== line.id && row.itemId === line.itemId && row.locationId === line.locationId)) return { state, error: 'This item already has a line for that location. Edit the existing line instead.' }
  return { state: updateDraft(state, draftId, now, draft.lines.some(row => row.id === line.id) ? 'line-updated' : 'line-added', current => ({ ...current,
    lines: current.lines.some(row => row.id === line.id) ? current.lines.map(row => row.id === line.id ? { ...line } : row) : [...current.lines, { ...line }],
  })) }
}

export function removeLine(state, draftId, lineId, now) { return updateDraft(state, draftId, now, 'line-removed', draft => ({ ...draft, lines: draft.lines.filter(line => line.id !== lineId) })) }
export function reviewDraft(state, draftId, now) {
  const draft = state.drafts.find(row => row.id === draftId)
  if (!draft || draft.status !== 'editing') return { state, error: 'This draft is not editable.' }
  if (state.tenantId && draft.tenantId !== state.tenantId) return { state, error: 'This draft is outside the active tenant context.' }
  if (!draft.lines.length) return { state, error: 'Add at least one valid line before review.' }
  const reviewed = { ...state, drafts: state.drafts.map(row => row.id === draftId ? { ...row, lines: row.lines.map(line => ({ ...line })), status: 'reviewed', updatedAt: now } : row) }
  return { state: audit(reviewed, draftId, 'reviewed', now) }
}
export function returnToEditing(state, draftId, actorRole, now) {
  const draft = state.drafts.find(row => row.id === draftId)
  if (!draft || draft.status !== 'reviewed') return { state, error: 'Only a reviewed draft can be returned to editing.' }
  if (state.tenantId && draft.tenantId !== state.tenantId) return { state, error: 'This draft is outside the active tenant context.' }
  if (!['owner', 'admin'].includes(actorRole)) return { state, error: 'Only an Owner or Admin can return a reviewed draft to editing.' }
  return { state: audit({ ...state, drafts: state.drafts.map(row => row.id === draftId ? { ...row, status: 'editing', updatedAt: now } : row) }, draftId, 'returned-to-editing', now) }
}
export function cancelDraft(state, draftId, actorRole, now) {
  const draft = state.drafts.find(row => row.id === draftId)
  if (!draft || draft.status === 'cancelled') return { state, error: 'This draft cannot be cancelled.' }
  if (state.tenantId && draft.tenantId !== state.tenantId) return { state, error: 'This draft is outside the active tenant context.' }
  if (!['owner', 'admin'].includes(actorRole)) return { state, error: 'Only an Owner or Admin can cancel a draft.' }
  return { state: audit({ ...state, drafts: state.drafts.map(row => row.id === draftId ? { ...row, status: 'cancelled', updatedAt: now } : row), selectedDraftId: null }, draftId, 'cancelled', now) }
}

export function switchTenant(state, tenantId) {
  if (!openingStockFixtures.tenants.some(tenant => tenant.id === tenantId)) return { ...state, selectedDraftId: null }
  const drafts = state.drafts.filter(draft => draft.tenantId === tenantId)
  return { ...state, tenantId, drafts, selectedDraftId: drafts.some(draft => draft.id === state.selectedDraftId) ? state.selectedDraftId : null }
}

export function loadTenantState(storage, tenantId) {
  if (!openingStockFixtures.tenants.some(tenant => tenant.id === tenantId)) return createOpeningStockState()
  try {
    const parsed = JSON.parse(storage.getItem(`marketnexa.synthetic.opening-stock.v1:${tenantId}`) ?? 'null')
    if (isValidOpeningStockState(parsed, tenantId)) return parsed
  } catch { /* corrupt or unavailable synthetic storage starts empty */ }
  return createOpeningStockState(tenantId)
}

function isValidOpeningStockState(state, tenantId) {
  if (!state || typeof state !== 'object' || state.tenantId !== tenantId || !Array.isArray(state.drafts) ||
      !Number.isSafeInteger(state.sequence) || state.sequence < 0 || !Array.isArray(state.audit) ||
      !(state.selectedDraftId === null || typeof state.selectedDraftId === 'string')) return false
  const tenant = openingStockFixtures.tenants.find(row => row.id === tenantId)
  const draftIds = new Set()
  let highestGeneratedSequence = 0
  for (const draft of state.drafts) {
    if (!draft || typeof draft !== 'object' || typeof draft.id !== 'string' || !draft.id || draftIds.has(draft.id) ||
        draft.tenantId !== tenantId || draft.tenantName !== tenant.name ||
        !['editing', 'reviewed', 'cancelled'].includes(draft.status) || !Array.isArray(draft.lines) ||
        typeof draft.updatedAt !== 'string' || !Number.isFinite(Date.parse(draft.updatedAt))) return false
    draftIds.add(draft.id)
    const generatedId = /^draft-(\d+)$/.exec(draft.id)
    if (generatedId) {
      const generatedSequence = Number(generatedId[1])
      if (!Number.isSafeInteger(generatedSequence) || generatedSequence < 1) return false
      highestGeneratedSequence = Math.max(highestGeneratedSequence, generatedSequence)
    }
    const lineIds = new Set()
    const scopes = new Set()
    for (const line of draft.lines) {
      if (!line || typeof line !== 'object' || typeof line.id !== 'string' || !line.id || lineIds.has(line.id) ||
          typeof line.itemId !== 'string' || typeof line.locationId !== 'string' ||
          typeof line.quantity !== 'string' || typeof line.unit !== 'string') return false
      const item = openingStockFixtures.items.find(row => row.id === line.itemId && row.tenantId === tenantId)
      const location = openingStockFixtures.locations.find(row => row.id === line.locationId && row.tenantId === tenantId)
      const scope = `${line.itemId}:${line.locationId}`
      if (!item || !location || line.unit !== item.unit || scopes.has(scope) ||
          !/^(?:0|[1-9]\d*)(?:\.\d{1,3})?$/.test(line.quantity) || Number(line.quantity) <= 0 || !Number.isFinite(Number(line.quantity))) return false
      lineIds.add(line.id)
      scopes.add(scope)
    }
  }
  if (state.sequence < highestGeneratedSequence) return false
  if (state.selectedDraftId !== null && !state.drafts.some(draft => draft.id === state.selectedDraftId && draft.status !== 'cancelled')) return false
  const actions = new Set(['created', 'line-added', 'line-updated', 'line-removed', 'reviewed', 'returned-to-editing', 'cancelled'])
  if (!state.audit.every(entry => entry && typeof entry === 'object' && typeof entry.draftId === 'string' && draftIds.has(entry.draftId) &&
      actions.has(entry.action) && typeof entry.at === 'string' && Number.isFinite(Date.parse(entry.at)))) return false
  return true
}

export function saveTenantState(storage, state, tenantId) {
  if (!openingStockFixtures.tenants.some(tenant => tenant.id === tenantId) || !isValidOpeningStockState(state, tenantId)) return false
  try { storage.setItem(`marketnexa.synthetic.opening-stock.v1:${tenantId}`, JSON.stringify(state)); return true }
  catch { return false }
}
