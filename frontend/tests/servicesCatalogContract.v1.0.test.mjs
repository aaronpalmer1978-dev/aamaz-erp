import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const fixtureUrl = new URL('./fixtures/servicesCatalogContract.v1.0.json', import.meta.url)
const contract = JSON.parse(await readFile(fixtureUrl, 'utf8'))

function isExactAmountAtScale(value, scale) {
  if (typeof value !== 'string' || !Number.isInteger(scale) || scale < 0 || scale > 6) return false
  if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value)) return false
  const [whole, fraction = ''] = value.split('.')
  return whole.length <= 12 && fraction.length <= scale && fraction.length <= 6
}

function canonicalManifestBytes(input) {
  const bytes = Buffer.isBuffer(input) ? input : Buffer.from(input)
  if (bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf]))) throw new TypeError('BOM is not allowed')
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  const normalized = text.replace(/\r\n/g, '\n')
  if (normalized.includes('\r')) throw new TypeError('bare CR is not allowed')
  if (!normalized.endsWith('\n') || normalized.endsWith('\n\n')) throw new TypeError('exactly one final LF is required')
  return Buffer.from(normalized, 'utf8')
}

function serializeZeroAtScale(scale) {
  if (!Number.isInteger(scale) || scale < 0 || scale > 6) throw new RangeError('unsupported currency scale')
  return scale === 0 ? '0' : `0.${'0'.repeat(scale)}`
}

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
  assert.equal('currency_code' in priceRequest, false)
  assert.equal('currency_scale' in priceRequest, false)
  assert.equal('tax_treatment_ref' in priceRequest, false)
  assert.equal('tax_treatment_ref' in price, false)
  assert.equal('stock_movement_id' in price, false)
  assert.equal('accounting_event_id' in price, false)
})

test('approved zero-price rule distinguishes an explicit free fixed price from missing price', () => {
  assert.equal(contract.metadata.zero_price_eligibility, 'approved_explicit_free_fixed_price')
  assert.equal(contract.zeroPriceCandidate.amount, '0.00')
  assert.equal(contract.zeroPriceCandidate.currency_code, 'AUD')
  assert.equal(contract.zeroPriceCandidate.currency_scale, 2)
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

test('inactive services remain readable in management/history and are excluded from new selection', () => {
  const behavior = contract.inactiveServiceBehavior
  assert.equal(behavior.service.is_active, false)
  assert.equal(behavior.managementListWithIncludeInactive.http_status, 200)
  assert.equal(behavior.managementListWithIncludeInactive.returns_inactive, true)
  assert.equal(behavior.managementDetailRead.http_status, 200)
  assert.equal(behavior.managementDetailRead.returns_inactive, true)
  assert.equal(behavior.priceHistoryRead.http_status, 200)
  assert.equal(behavior.priceHistoryRead.returns_immutable_history, true)
  assert.equal(behavior.posDiscovery.included, false)
  assert.equal(behavior.newSaleSelection.http_status, 404)
  assert.equal(behavior.newSaleSelection.indistinguishable_from_unknown, true)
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

test('C1 money, date, revision, retry and conflict mechanics use tenant currency metadata', () => {
  const rules = contract.priceWriteRules
  assert.equal(rules.database_type, 'numeric(18,6)')
  assert.equal(rules.minimum, 'zero_serialized_at_snapped_currency_scale')
  assert.equal(rules.maximum_storage_value, '999999999999.999999')
  assert.equal(rules.decimal_places_max, 'snapped_currency_scale_from_versioned_core_registry')
  assert.equal(rules.response_scale, 'snapped_currency_scale')
  assert.equal(rules.write_date_rule, 'effective_on_gte_current_date')
  assert.equal(rules.reject_exponent_nan_infinity_negative_binary_float, true)
  assert.equal(rules.currency_source, 'businesses.currency_code')
  assert.equal(rules.currency_scale_source, 'versioned_core_currency_metadata_registry')
  assert.deepEqual(rules.currency_scale_bounds, { minimum: 0, maximum: 6, inclusive: true, type: 'integer' })
  assert.equal(rules.client_currency_or_scale_accepted, false)
  assert.equal(rules.snapshot_currency_and_scale_per_version, true)
  assert.equal(rules.validate_exact_scale, true)
  assert.equal(rules.unsupported_currency_or_scale, 'fail_closed')

  const chain = contract.revisionIntegrity
  assert.equal(chain.same_business_service_effective_date, true)
  assert.equal(chain.one_root_per_business_service_date, true)
  assert.equal(chain.one_child_per_predecessor, true)
  assert.equal(chain.lock_strategy, 'transaction_advisory_business_service_date')
  assert.equal(chain.unique_constraint_race_guard, true)
  assert.equal(chain.same_key_same_fingerprint_replayed, true)
  assert.equal(chain.same_key_changed_fingerprint_conflict, true)
  assert.equal(chain.conflict_response, '409_generic_reload')

  assert.equal(contract.metadata.currency_source, 'businesses.currency_code')
  assert.equal(contract.metadata.currency_scale_source, 'versioned_core_currency_metadata_registry')
  assert.equal(contract.metadata.currency_scale_minimum, 0)
  assert.equal(contract.metadata.currency_scale_maximum, 6)
  assert.equal(contract.metadata.currency_scale_must_be_integer, true)
  assert.equal(contract.metadata.multi_minor_unit_currency_support, 'only_aud_scale_2_in_manifest_v1.0.0')
  assert.equal(contract.metadata.price_basis_fixed_only_for_executable_consumers, true)
  assert.equal(contract.metadata.non_fixed_uom, 'deferred_pending_c5_contract')
  assert.equal(contract.metadata.mod7_tax_reference_and_display, 'deferred')
})

test('manifest checksum normalization follows the pinned C1 byte contract', () => {
  const canonical = Buffer.from('{"synthetic":true}\n', 'utf8')
  const windows = Buffer.from('{"synthetic":true}\r\n', 'utf8')
  const expected = crypto.createHash('sha256').update(canonical).digest('hex')
  assert.deepEqual(canonicalManifestBytes(canonical), canonical)
  assert.deepEqual(canonicalManifestBytes(windows), canonical)
  assert.equal(crypto.createHash('sha256').update(canonicalManifestBytes(windows)).digest('hex'), expected)
  assert.throws(() => canonicalManifestBytes(Buffer.from('{"synthetic":true}\r', 'utf8')), /bare CR/)
  assert.throws(() => canonicalManifestBytes(Buffer.from('{"synthetic":true}', 'utf8')), /final LF/)
  assert.throws(() => canonicalManifestBytes(Buffer.from('{"synthetic":true}\n\n', 'utf8')), /final LF/)
  assert.throws(() => canonicalManifestBytes(Buffer.from([0xef,0xbb,0xbf,0x7b,0x7d,0x0a])), /BOM/)
  assert.throws(() => canonicalManifestBytes(Buffer.from([0xc3,0x28])), /encoded data/)
  assert.equal(contract.currencyMetadataContractFixture.manifest_sha256, contract.metadata.manifest_hash_sha256)
})

test('synthetic scale examples accept exact amounts and reject excess precision', () => {
  for (const example of contract.currencyScaleAmountExamples) {
    for (const amount of example.valid) assert.equal(isExactAmountAtScale(amount, example.scale), true, `${amount} at scale ${example.scale}`)
    for (const amount of example.invalid) assert.equal(isExactAmountAtScale(amount, example.scale), false, `${amount} at scale ${example.scale}`)
  }
  assert.equal(isExactAmountAtScale('-1.00', 2), false)
  assert.equal(isExactAmountAtScale('1e2', 2), false)
  assert.equal(isExactAmountAtScale('1000000000000', 2), false)
  assert.equal(isExactAmountAtScale('45.123456', 6), true)
  assert.equal(isExactAmountAtScale('45.1234567', 6), false)
  assert.equal(isExactAmountAtScale('45', -1), false)
  assert.equal(isExactAmountAtScale('45', 7), false)
  assert.equal(isExactAmountAtScale('45', 1.5), false)
  assert.equal(isExactAmountAtScale(1.25, 2), false)
  const registry = contract.currencyMetadataContractFixture
  assert.equal(registry.source_status, 'pinned_owner_approved_core_manifest_artifact_not_runtime_enabled')
  assert.equal(registry.required_registry_source, 'versioned_core_currency_metadata_manifest')
  assert.equal(registry.authoritative_source_path, 'docs/reference/currencies/marketnexa-currency-manifest-v1.0.0.json')
  assert.equal(registry.authoritative_registry_version, '1.0.0')
  assert.equal(registry.manifest_sha256, 'ce52b8358d1905949b354ba005caac320694e0c6878d76e1d0932d4d18414bdf')
  assert.equal(registry.core_pr108_head, 'f94919205b97918bdea79b844ed1fe67a137f464')
  assert.equal(registry.manifest_git_blob_oid, '874c9263a923f1e0a4c6f42ed70c50dca959d617')
  assert.equal(registry.manifest_hash_basis, 'strict_utf8_no_bom_canonical_lf_crlf_pairs_normalized_only')
  assert.equal(registry.supported_code_scale_manifest_present, true)
  assert.equal(registry.currency_code_to_scale_mapping_included, true)
  assert.deepEqual(registry.supportedCurrencies, [{ alphabetic_code: 'AUD', numeric_code: '036', minor_unit_scale: 2, classification: 'currency' }])
  assert.equal(registry.runtime_enabled, false)
  assert.equal(contract.metadata.owner_approved_currency_scope_comment, 7409156030)
  assert.equal(contract.tenantA.currency_code, 'AUD')
  assert.equal(contract.tenantB.currency_code, 'USD')
  assert.equal('scales' in registry, false)
  assert.ok(contract.currencyScaleAmountExamples.every((example) => !('currency_code' in example)))
  assert.equal(registry.failureCases.find((failure) => failure.currency_code === 'USD').reason, 'unsupported_code')
  assert.deepEqual(contract.currencyMetadataContractFixture.scaleBoundaryExamples, {
    minimum: 0,
    maximum: 6,
    validAtMaximum: '45.123456',
    invalidAtNegative: -1,
    invalidAboveMaximum: 7,
  })
  for (const failure of contract.currencyMetadataContractFixture.failureCases) {
    assert.equal(failure.expected, 'fail_closed')
  }
  assert.equal(contract.metadata.currency_registry_source_path, 'docs/reference/currencies/marketnexa-currency-manifest-v1.0.0.json')
  assert.equal(contract.metadata.currency_registry_version, '1.0.0')
  assert.equal(contract.metadata.currency_registry_sha256, 'ce52b8358d1905949b354ba005caac320694e0c6878d76e1d0932d4d18414bdf')
  assert.equal(contract.metadata.supported_currency_manifest_present, true)
  assert.equal(contract.metadata.currency_code_to_scale_mapping_embedded, true)
  assert.equal(contract.metadata.manifest_runtime_enabled, false)
  assert.equal(contract.metadata.manifest_hash_basis, 'strict_utf8_no_bom_canonical_lf_crlf_pairs_normalized_only')
  assert.equal(contract.metadata.manifest_hash_sha256, 'ce52b8358d1905949b354ba005caac320694e0c6878d76e1d0932d4d18414bdf')
  assert.equal(contract.metadata.currency_registry_core_pr108_head, 'f94919205b97918bdea79b844ed1fe67a137f464')
  assert.equal(contract.metadata.manifest_hash_portability_status, 'c1_rule_published_c6_core_artifact_retest_pending')
  assert.equal(registry.manifest_hash_basis, 'strict_utf8_no_bom_canonical_lf_crlf_pairs_normalized_only')
  assert.equal(registry.windows_checkout_raw_bytes_may_differ, true)
  assert.equal(registry.portability_gate, 'c1_rule_published_on_f949192_c6_core_artifact_retest_pending')
  assert.equal(registry.source_snapshot_sha256, '33139b438657d1cee116ba737807ea71d19d6de4b90f799a09c56f0cc6a1b0ff')
  assert.equal(registry.failureCases.find((failure) => failure.currency_code === 'USD').expected, 'fail_closed')
  assert.equal(registry.failureCases.find((failure) => failure.currency_code === 'NZD').expected, 'fail_closed')
  assert.equal(contract.metadata.currency_examples_are_not_support_claims, true)
})

test('free-price zero is serialized at the snapped currency scale', () => {
  for (const example of contract.currencyMetadataContractFixture.zeroSerializationExamples) {
    assert.equal(serializeZeroAtScale(example.scale), example.amount)
  }
  assert.equal(contract.zeroPriceCandidate.amount, '0.00')
  assert.equal(contract.freePricePosProjection.price.currency_scale, 2)
  assert.equal(contract.freePricePosProjection.price.amount, serializeZeroAtScale(2))
  assert.throws(() => serializeZeroAtScale(-1), RangeError)
  assert.throws(() => serializeZeroAtScale(7), RangeError)
})

test('tenant currency changes preserve historical price and fail closed until explicit repricing', () => {
  const change = contract.currencyChangeScenario
  assert.notEqual(change.configured_currency_before, change.configured_currency_after)
  assert.equal(change.oldImmutablePrice.currency_code, change.configured_currency_before)
  assert.equal(change.oldImmutablePrice.currency_scale, 2)
  assert.equal(change.history_preserved_without_relabel_or_fx, true)
  assert.equal(change.fx_conversion_performed, false)
  assert.equal(change.currentProjectionBeforeNewPrice.pricing_status, 'quote_required')
  assert.equal(change.currentProjectionBeforeNewPrice.price, null)
  assert.equal(change.current_manifest_resolution_for_new_currency, 'fail_closed_quote_required_no_price')
  assert.deepEqual(change.pos_projection_after_unsupported_currency, { pricing_status: 'quote_required', price: null })
  assert.equal(change.newPriceMustBeExplicitlyEntered, true)
  assert.equal(change.scenario_status, 'unsupported_currency_example_current_manifest')
  assert.equal(change.future_manifest_support_required_for_currency_after_change, true)
  assert.equal(change.new_currency_supported_by_manifest_v1_0_0, false)
  assert.equal(change.newCurrencyPriceExample, null)
  assert.equal(contract.metadata.currency_change_rule, 'preserve_old_revision_suppress_until_explicit_new_currency_price_no_fx')
})

test('v1.0 remains fixed-price-only and tax-neutral', () => {
  assert.equal(contract.metadata.contract_scope, 'fixed_price_only_tax_neutral')
  assert.equal(contract.price.price_basis, 'fixed')
  assert.equal(contract.priceRequest.price_basis, 'fixed')
  for (const record of [contract.price, contract.priceRequest, contract.posProjection.price]) {
    assert.equal('tax_treatment_ref' in record, false)
    assert.equal('tax_label' in record, false)
    assert.equal('tax_inclusive' in record, false)
    assert.equal('tax_rate' in record, false)
  }
  assert.equal(contract.metadata.non_fixed_uom, 'deferred_pending_c5_contract')
  assert.equal(contract.metadata.mod7_tax_reference_and_display, 'deferred')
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
  assert.equal(contract.metadata.version, '1.0')
  assert.deepEqual(contract.metadata.supported_visibility, ['internal', 'point_of_sale'])
  assert.equal(contract.metadata.supported_visibility.includes('public_catalog'), false)
  assert.equal(contract.metadata.service_read_permission_mapping, 'confirmed_by_c1_response_7400067222')
  assert.equal(contract.metadata.new_permission_keys_proposed, false)
  assert.equal(contract.metadata.contract_scope, 'fixed_price_only_tax_neutral')
})

test('POS discovery projection is read-only catalog data without tax or fulfillment semantics', () => {
  const { posProjection } = contract
  assert.equal(posProjection.visibility, 'point_of_sale')
  assert.equal(posProjection.is_active, true)
  assert.equal(posProjection.pricing_status, 'fixed_price')
  assert.equal(posProjection.price.amount, '45.00')
  assert.equal(typeof posProjection.price.amount, 'string')
  assert.equal(posProjection.price.currency_scale, 2)
  assert.equal('tax_treatment_ref' in posProjection.price, false)
  assert.equal('tax_label' in posProjection.price, false)
  assert.equal('tax_inclusive' in posProjection.price, false)
  for (const forbidden of ['quantity', 'line_total', 'sale_id', 'inventory_item_id', 'consumable_quantity']) {
    assert.equal(forbidden in posProjection, false)
  }
})
