import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const fixtureUrl = new URL('./fixtures/servicesCatalogContract.json', import.meta.url)
const contract = JSON.parse(await readFile(fixtureUrl, 'utf8'))

test('synthetic service catalog fixture keeps tenant ownership and identity immutable', () => {
  const { tenantA, tenantB, service, createRequest } = contract
  assert.notEqual(tenantA.id, tenantB.id)
  assert.equal(service.business_id, tenantA.id)
  assert.notEqual(service.id, tenantA.id)
  assert.equal('business_id' in createRequest, false)
  assert.equal('id' in createRequest, false)
})

test('service catalog fixture is universal and has no physical-stock or posting fields', () => {
  const { createRequest, service } = contract
  assert.equal(createRequest.service_name, 'Small item repair')
  assert.equal(createRequest.category, 'Repair')
  assert.equal(createRequest.visibility, 'point_of_sale')
  for (const record of [createRequest, service]) {
    for (const forbidden of [
      'inventory_item_id', 'stock_location_id', 'quantity_on_hand',
      'consumable_quantity', 'sale_id', 'payment_id', 'journal_id',
    ]) assert.equal(forbidden in record, false, `${forbidden} must stay outside the service definition`)
  }
})

test('price reference is separate, exact-decimal, tenant-scoped, and synthetic', () => {
  const { tenantA, service, priceRequest, price } = contract
  assert.equal(price.business_id, tenantA.id)
  assert.equal(price.service_id, service.id)
  assert.equal(priceRequest.amount, '45.00')
  assert.equal(typeof priceRequest.amount, 'string')
  assert.equal(priceRequest.tax_treatment_ref, null)
  assert.equal('stock_movement_id' in price, false)
  assert.equal('accounting_event_id' in price, false)
})

test('approved zero-price rule distinguishes an explicit free fixed price from missing price', () => {
  assert.equal(contract.metadata.zero_price_eligibility, 'approved_explicit_free_fixed_price')
  assert.equal(contract.zeroPriceCandidate.amount, '0.00')
  assert.equal(typeof contract.zeroPriceCandidate.amount, 'string')
  assert.equal(contract.zeroPriceCandidate.price_basis, 'fixed')
  assert.equal(contract.zeroPriceCandidate.owner_decision_comment, 7183391707)
})

test('free fixed price appears in the POS projection as a fixed 0.00 price', () => {
  const free = contract.freePricePosProjection
  assert.equal(free.pricing_status, 'fixed_price')
  assert.equal(free.price.amount, '0.00')
  assert.equal(typeof free.price.amount, 'string')
  assert.equal(free.price.price_basis, 'fixed')
})

test('quote-required discovery is distinct from a zero-price service', () => {
  const quote = contract.quoteRequiredProjection
  assert.equal(contract.metadata.quote_required_policy, 'approved_staff_discovery_fixed_checkout_waits_for_price')
  assert.equal(quote.is_active, true)
  assert.equal(quote.visibility, 'point_of_sale')
  assert.equal(quote.pricing_status, 'quote_required')
  assert.equal(quote.price, null)
  assert.equal(contract.quoteRequiredBehavior.staff_discovery_access, 'conditional_on_c1_confirmed_existing_read_grant')
  assert.equal(contract.quoteRequiredBehavior.permission_mapping_status, 'pending_c1_confirmation')
  assert.deepEqual(contract.quoteRequiredBehavior.candidate_existing_read_grants, ['inventory_products:view', 'sales_markets:view'])
  assert.equal(contract.quoteRequiredBehavior.fixed_price_checkout_allowed, false)
})

test('proposal uses existing generic permissions and leaves price selection/conflicts gated', () => {
  assert.equal(contract.metadata.permission_model, 'existing_generic_module_action_registry')
  assert.equal(contract.metadata.new_permission_keys_proposed, false)
  assert.equal(contract.metadata.effective_price_selection, 'proposal_pending_codex1_review')
  assert.equal(contract.metadata.price_conflict_handling, 'proposal_pending_codex1_review')
  assert.equal(contract.metadata.tax_owner, 'Mod 7 (Tax)')
  assert.equal(contract.metadata.codex_7_role, 'Development Planner')
  const selection = contract.effectivePriceSelectionProposal
  assert.equal(selection.eligible_effective_on_rule, 'less_than_or_equal_to_as_of')
  assert.equal(selection.primary_order, 'effective_on_descending')
  assert.equal(selection.revision_selection, 'terminal_revision_for_selected_date')
  assert.equal(selection.duplicate_root_status, 409)
  assert.equal(selection.ambiguous_revision_status, 409)
  assert.equal(selection.codex1_approval, 'pending')
})

test('cross-tenant reference example uses a distinct tenant and remains a denial case', () => {
  const { tenantB, crossTenantAttempt, denial } = contract
  assert.equal(crossTenantAttempt.business_id, tenantB.id)
  assert.notEqual(crossTenantAttempt.service_id, tenantB.service_id)
  assert.equal(denial.http_status, 404)
  assert.equal(denial.discloses_foreign_existence, false)
})

test('authorization failures are denied without asserting unresolved role defaults', () => {
  assert.deepEqual(contract.authorizationDenials.map((denial) => denial.http_status), [401, 403, 403])
  assert.deepEqual(contract.authorizationDenials.map((denial) => denial.reason), [
    'unauthenticated', 'no_active_membership', 'missing_module_view_permission',
  ])
  assert.equal(contract.authorizationDenials.some((denial) => 'role' in denial), false)
})

test('the contract fixture declares synthetic-only and non-production scope', () => {
  assert.equal(contract.metadata.synthetic_only, true)
  assert.equal(contract.metadata.runtime_implementation_present, false)
  assert.equal(contract.metadata.posting_authorized, false)
  assert.equal(contract.metadata.version, '0.5')
  assert.deepEqual(contract.metadata.supported_visibility, ['internal', 'point_of_sale'])
  assert.equal(contract.metadata.supported_visibility.includes('public_catalog'), false)
  assert.equal(contract.metadata.service_read_permission_mapping, 'pending_c1_confirmation')
  assert.equal(contract.metadata.new_permission_keys_proposed, false)
})

test('POS discovery projection is read-only catalog data without tax or fulfillment semantics', () => {
  const { posProjection } = contract
  assert.equal(posProjection.visibility, 'point_of_sale')
  assert.equal(posProjection.is_active, true)
  assert.equal(posProjection.pricing_status, 'fixed_price')
  assert.equal(posProjection.price.amount, '45.00')
  assert.equal(typeof posProjection.price.amount, 'string')
  assert.equal('tax_treatment_ref' in posProjection.price, false)
  for (const forbidden of ['quantity', 'line_total', 'sale_id', 'inventory_item_id', 'consumable_quantity']) {
    assert.equal(forbidden in posProjection, false)
  }
})
