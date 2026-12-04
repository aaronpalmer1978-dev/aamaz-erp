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
  assert.equal(free.is_active, true)
  assert.equal(free.visibility, 'point_of_sale')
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
  assert.equal(contract.quoteRequiredBehavior.staff_discovery_permission, 'sales_markets:view')
  assert.equal(contract.quoteRequiredBehavior.staff_can_discover_when_granted, true)
  assert.equal(contract.quoteRequiredBehavior.fixed_price_checkout_allowed, false)
  assert.equal(contract.posDiscoveryDenial.http_status, 403)
  assert.equal(contract.posDiscoveryDenial.reason, 'missing_sales_markets_view')
})

test('proposal uses only C1-confirmed existing module/action grants', () => {
  assert.equal(contract.metadata.permission_model, 'existing_generic_module_action_registry')
  assert.equal(contract.metadata.new_permission_keys_proposed, false)
  assert.deepEqual(contract.permissionGrants, {
    managementCatalogRead: 'inventory_products:view',
    serviceDefinitionCreate: 'inventory_products:create',
    serviceDefinitionEditArchive: 'inventory_products:edit',
    priceCurrentHistoryRead: 'inventory_products:view',
    priceCreateRevise: ['inventory_products:view', 'inventory_products:edit'],
    posDiscovery: 'sales_markets:view',
    new_permission_keys_proposed: false,
    service_table_readable_with_pos_grant_only: false,
  })
  assert.equal(contract.existingRoleDefaults.admin_has_catalog_write_default, false)
  assert.equal(contract.existingRoleDefaults.manager_has_catalog_write_default, false)
  assert.equal(contract.existingRoleDefaults.staff_has_catalog_write_default, false)
  assert.equal(contract.existingRoleDefaults.admin_manager_staff_have_existing_inventory_view_default, true)
  assert.equal(contract.existingRoleDefaults.admin_manager_staff_have_existing_pos_view_default, true)
  assert.equal(contract.existingRoleDefaults.owner_controlled_explicit_grants_supported, true)
  assert.equal(contract.permissionGrants.service_table_readable_with_pos_grant_only, false)
})

test('C1 money, date, revision, retry and conflict mechanics are captured while currency stays open', () => {
  const rules = contract.priceWriteRules
  assert.equal(rules.database_type, 'numeric(14,2)')
  assert.equal(rules.minimum, '0.00')
  assert.equal(rules.maximum, '999999999999.99')
  assert.equal(rules.decimal_places_max, 2)
  assert.equal(rules.response_scale, 2)
  assert.equal(rules.write_date_rule, 'effective_on_gte_current_date')
  assert.equal(rules.reject_exponent_nan_infinity_negative_binary_float, true)
  assert.equal(rules.currency_source, 'canonical_tenant_setting_unresolved')
  assert.equal(rules.snapshot_currency_per_version, true)

  const chain = contract.revisionIntegrity
  assert.equal(chain.same_business_service_effective_date, true)
  assert.equal(chain.one_root_per_business_service_date, true)
  assert.equal(chain.one_child_per_predecessor, true)
  assert.equal(chain.lock_strategy, 'transaction_advisory_business_service_date')
  assert.equal(chain.unique_constraint_race_guard, true)
  assert.equal(chain.same_key_same_fingerprint_replayed, true)
  assert.equal(chain.same_key_changed_fingerprint_conflict, true)
  assert.equal(chain.conflict_response, '409_generic_reload')

  assert.equal(contract.metadata.currency_source_status, 'canonical_tenant_setting_unconfirmed')
  assert.equal(contract.metadata.multi_minor_unit_currency_support, 'not_established')
  assert.equal(contract.metadata.price_basis_fixed_only_for_executable_consumers, true)
  assert.equal(contract.metadata.non_fixed_uom_status, 'open')
})

test('effective-date selection records the C1 response but shared approval remains pending', () => {
  assert.equal(contract.metadata.effective_price_selection, 'c1_technical_response_incorporated')
  assert.equal(contract.metadata.price_conflict_handling, 'c1_technical_response_incorporated')
  assert.equal(contract.metadata.tax_owner, 'Mod 7 (Tax)')
  assert.equal(contract.metadata.codex_7_role, 'Development Planner')
  const selection = contract.effectivePriceSelectionProposal
  assert.equal(selection.eligible_effective_on_rule, 'less_than_or_equal_to_as_of')
  assert.equal(selection.primary_order, 'effective_on_descending')
  assert.equal(selection.revision_selection, 'terminal_revision_for_selected_date')
  assert.equal(selection.duplicate_root_status, 409)
  assert.equal(selection.ambiguous_revision_status, 409)
  assert.equal(selection.codex1_technical_response, 'incorporated_from_7400067222')
  assert.equal(selection.shared_contract_approval, 'pending')
})

test('cross-tenant reference example uses a distinct tenant and remains a denial case', () => {
  const { tenantB, crossTenantAttempt, denial } = contract
  assert.equal(crossTenantAttempt.business_id, tenantB.id)
  assert.notEqual(crossTenantAttempt.service_id, tenantB.service_id)
  assert.equal(denial.http_status, 404)
  assert.equal(denial.discloses_foreign_existence, false)
})

test('authorization denial examples do not leak role or tenant data', () => {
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
  assert.equal(contract.metadata.version, '0.6')
  assert.deepEqual(contract.metadata.supported_visibility, ['internal', 'point_of_sale'])
  assert.equal(contract.metadata.supported_visibility.includes('public_catalog'), false)
  assert.equal(contract.metadata.service_read_permission_mapping, 'confirmed_by_c1_response_7400067222')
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
