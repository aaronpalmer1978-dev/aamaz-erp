from datetime import date, timedelta
from uuid import UUID

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

import main
import product_costing
from test_security import BUSINESS, OTHER, TestClient, set_context


RATE_ROWS = [
    {'id': 'pla-old', 'rate_key': 'material.pla', 'rate_value': '30', 'rate_unit': 'AUD/kg', 'effective_on': '2026-01-01', 'created_at': '2026-01-01T00:00:00Z'},
    {'id': 'pla-current', 'rate_key': 'material.pla', 'rate_value': '40', 'rate_unit': 'AUD/kg', 'effective_on': '2026-10-01', 'created_at': '2026-10-01T00:00:00Z'},
    {'id': 'pla-future', 'rate_key': 'material.pla', 'rate_value': '99', 'rate_unit': 'AUD/kg', 'effective_on': '2026-12-01', 'created_at': '2026-12-01T00:00:00Z'},
    {'id': 'tariff', 'rate_key': 'electricity.tariff', 'rate_value': '0.19', 'rate_unit': 'AUD/kWh', 'effective_on': '2026-01-01', 'created_at': '2026-01-01T00:00:00Z'},
    {'id': 'power', 'rate_key': 'printer.power', 'rate_value': '0.10', 'rate_unit': 'kW', 'effective_on': '2026-01-01', 'created_at': '2026-01-01T00:00:00Z'},
    {'id': 'labour', 'rate_key': 'labour.hourly', 'rate_value': '30', 'rate_unit': 'AUD/hour', 'effective_on': '2026-01-01', 'created_at': '2026-01-01T00:00:00Z'},
    {'id': 'gst', 'rate_key': 'gst.taxable', 'rate_value': '0.10', 'rate_unit': 'fraction', 'effective_on': '2026-01-01', 'created_at': '2026-01-01T00:00:00Z'},
    {'id': 'gst-future', 'rate_key': 'gst.taxable', 'rate_value': '0.15', 'rate_unit': 'fraction', 'effective_on': '2026-12-01', 'created_at': '2026-12-01T00:00:00Z'},
]


def body(**overrides):
    return {
        'estimate_date': '2026-11-07',
        'units_per_batch': 10,
        'material_lines': [{'rate_key': 'material.pla', 'grams_per_batch': '100'}],
        'print_minutes_per_batch': '120',
        'setup_labour_minutes_per_batch': '30',
        'labour_minutes_per_unit': '3',
        'other_cost_lines': [
            {'description': 'Packaging', 'amount': '0.50', 'basis': 'per_unit'},
            {'description': 'Hardware', 'amount': '2.00', 'basis': 'per_batch'},
        ],
        'tax_class': 'taxable',
        'pricing_method': 'target_margin',
        'pricing_percentage': '50',
        'manual_price_inclusive': None,
        **overrides,
    }


def test_batch_cost_splits_batch_and_per_unit_inputs_and_suggests_gst_inclusive_price():
    request = product_costing.ProductCostingPreview(**body())

    estimate = product_costing.calculate_product_costing(request, RATE_ROWS, gst_registered=True)

    assert estimate['material_cost_batch'] == '4.000000'
    assert estimate['electricity_cost_batch'] == '0.038000'
    assert estimate['labour_minutes_per_batch'] == '60'
    assert estimate['labour_cost_batch'] == '30.000000'
    assert estimate['other_cost_batch'] == '7.000000'
    assert estimate['batch_cost'] == '41.038000'
    assert estimate['unit_cost'] == '4.103800'
    assert estimate['price_ex_gst'] == '8.21'
    assert estimate['gst_amount'] == '0.82'
    assert estimate['price_inclusive'] == '9.03'
    assert estimate['rate_snapshot']['material.pla']['id'] == 'pla-current'
    assert estimate['rate_snapshot']['gst.taxable']['rate_value'] == '0.10'


def test_markup_and_manual_price_keep_gst_separate_and_tax_class_controls_gst():
    markup = product_costing.ProductCostingPreview(**body(pricing_method='markup', pricing_percentage='50'))
    marked_up = product_costing.calculate_product_costing(markup, RATE_ROWS, gst_registered=True)
    assert marked_up['price_ex_gst'] == '6.16'
    assert marked_up['gst_amount'] == '0.62'
    assert marked_up['price_inclusive'] == '6.78'

    manual = product_costing.ProductCostingPreview(**body(
        pricing_method='manual', pricing_percentage=None, manual_price_inclusive='11.00',
    ))
    taxed = product_costing.calculate_product_costing(manual, RATE_ROWS, gst_registered=True)
    assert taxed['price_ex_gst'] == '10.00'
    assert taxed['gst_amount'] == '1.00'
    assert taxed['price_inclusive'] == '11.00'

    gst_free = product_costing.ProductCostingPreview(**body(
        tax_class='gst_free', pricing_method='manual', pricing_percentage=None,
        manual_price_inclusive='11.00',
    ))
    untaxed = product_costing.calculate_product_costing(gst_free, RATE_ROWS, gst_registered=True)
    assert untaxed['gst_rate'] == '0'
    assert untaxed['gst_amount'] == '0.00'
    assert untaxed['price_inclusive'] == '11.00'

    unregistered = product_costing.calculate_product_costing(manual, RATE_ROWS, gst_registered=False)
    assert unregistered['gst_amount'] == '0.00'
    assert unregistered['price_inclusive'] == '11.00'


@pytest.mark.parametrize('changes', [
    {'material_lines': [{'rate_key': 'material.pla', 'grams_per_batch': 10}]},
    {'material_lines': [
        {'rate_key': 'material.pla', 'grams_per_batch': '10'},
        {'rate_key': 'material.pla', 'grams_per_batch': '5'},
    ]},
    {'pricing_percentage': None},
    {'pricing_percentage': '100'},
    {'pricing_percentage': '1e2'},
    {'tax_class': 'not-a-tax-class'},
    {'manual_price_inclusive': '1.005'},
    {'other_cost_lines': [{'description': '   ', 'amount': '1', 'basis': 'per_batch'}]},
    {'other_cost_lines': [{'description': 'pack', 'amount': '1', 'basis': 'unknown'}]},
    {'material_lines': [], 'print_minutes_per_batch': '0', 'setup_labour_minutes_per_batch': '0', 'labour_minutes_per_unit': '0', 'other_cost_lines': []},
])
def test_preview_rejects_ambiguous_or_inexact_inputs(changes):
    with pytest.raises(ValidationError):
        product_costing.ProductCostingPreview(**body(**changes))


def test_missing_effective_rate_blocks_estimate_without_guessing():
    request = product_costing.ProductCostingPreview(**body())
    with pytest.raises(HTTPException) as exc:
        product_costing.calculate_product_costing(request, [], gst_registered=True)
    assert exc.value.status_code == 422
    assert 'No effective cost rate is configured for' in exc.value.detail


def test_rate_reader_requests_only_the_latest_effective_version_for_each_used_rate(monkeypatch):
    captured = []

    async def rates(method, business_id, token, *, params=None, payload=None):
        captured.append((method, str(business_id), token, params))
        key = params['rate_key'].removeprefix('eq.')
        return [next(row for row in RATE_ROWS if row['rate_key'] == key and row['id'] not in {'pla-old', 'pla-future', 'gst-future'})]

    monkeypatch.setattr(product_costing, 'business_rate_request', rates)
    request = product_costing.ProductCostingPreview(**body())
    from asyncio import run

    rows = run(product_costing.read_effective_rates(
        UUID(BUSINESS), 'test-token', request, gst_registered=True,
    ))

    assert {row['id'] for row in rows} == {'pla-current', 'tariff', 'power', 'labour', 'gst'}
    assert len(captured) == 5
    assert all(call[0] == 'GET' and call[1] == BUSINESS and call[2] == 'test-token' for call in captured)
    assert all(call[3]['effective_on'] == 'lte.2026-11-07' and call[3]['limit'] == '1' for call in captured)


def test_preview_endpoint_is_view_only_business_scoped_and_does_not_persist(monkeypatch):
    set_context('staff')
    checks = []

    async def require_view(business_id, user, business, module):
        checks.append((str(business_id), module))

    async def product_request(method, business_id, token, *, product_id=None, params=None, payload=None):
        assert method == 'GET'
        assert str(business_id) == BUSINESS
        assert token == 'test-token'
        assert product_id is not None
        assert params['is_active'] == 'eq.true'
        return [{'id': str(product_id), 'sku': 'DRAGON-RED', 'product_name': 'Dragon figurine'}]

    async def read_gst(business_id, token):
        assert str(business_id) == BUSINESS
        return True

    async def read_rates(business_id, token, request, gst_registered):
        return RATE_ROWS

    monkeypatch.setattr(product_costing, 'require_module_view', require_view)
    monkeypatch.setattr(product_costing, 'product_request', product_request)
    monkeypatch.setattr(product_costing, 'read_gst_registration', read_gst)
    monkeypatch.setattr(product_costing, 'read_effective_rates', read_rates)
    with TestClient(main.app) as client:
        response = client.request('POST',
            f'/api/business/{BUSINESS}/products/44444444-4444-4444-8444-444444444444/pricing/preview',
            json=body(),
        )

    assert response.status_code == 200
    assert response.json()['estimate']['price_inclusive'] == '9.03'
    assert checks == [(BUSINESS, 'inventory_products')]


def test_business_viability_preview_needs_no_product_row_and_creates_no_product(monkeypatch):
    set_context('staff')
    calls = []

    async def require_view(business_id, user, business, module):
        calls.append(('view', str(business_id), module))

    async def unexpected_product_lookup(*args, **kwargs):
        raise AssertionError('TPL viability must not require an existing SKU')

    async def read_gst(business_id, token):
        calls.append(('gst', str(business_id), token))
        return True

    async def read_rates(business_id, token, request, gst_registered):
        calls.append(('rates', request.units_per_batch, gst_registered))
        return RATE_ROWS

    monkeypatch.setattr(product_costing, 'require_module_view', require_view)
    monkeypatch.setattr(product_costing, 'product_request', unexpected_product_lookup)
    monkeypatch.setattr(product_costing, 'read_gst_registration', read_gst)
    monkeypatch.setattr(product_costing, 'read_effective_rates', read_rates)
    with TestClient(main.app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/product-costing/preview', json=body())

    assert response.status_code == 200
    estimate = response.json()['estimate']
    assert estimate['unit_cost'] == '4.103800'
    assert estimate['price_inclusive'] == '9.03'
    assert 'product' not in estimate
    assert calls == [('view', BUSINESS, 'inventory_products'), ('gst', BUSINESS, 'test-token'), ('rates', 10, True)]


def test_business_viability_preview_checks_view_permission_before_reading_rates(monkeypatch):
    set_context('staff')
    calls = []

    async def deny(*args):
        raise HTTPException(status_code=403, detail='Insufficient module permissions')

    async def unexpected(*args, **kwargs):
        calls.append(True)
        raise AssertionError('Denied TPL preview must not read business rates')

    monkeypatch.setattr(product_costing, 'require_module_view', deny)
    monkeypatch.setattr(product_costing, 'read_gst_registration', unexpected)
    monkeypatch.setattr(product_costing, 'read_effective_rates', unexpected)
    with TestClient(main.app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/product-costing/preview', json=body())
    assert response.status_code == 403
    assert calls == []


def test_preview_endpoint_denies_cross_business_before_product_or_rate_reads(monkeypatch):
    set_context('owner')
    called = []

    async def unexpected(*args, **kwargs):
        called.append(True)
        raise AssertionError('Cross-business estimate must be denied before data reads')

    monkeypatch.setattr(product_costing, 'product_request', unexpected)
    with TestClient(main.app) as client:
        response = client.request('POST',
            f'/api/business/{OTHER}/products/44444444-4444-4444-8444-444444444444/pricing/preview',
            json=body(),
        )
    assert response.status_code == 403
    assert called == []


def test_preview_endpoint_checks_inventory_view_permission_before_reads(monkeypatch):
    set_context('staff')
    called = []

    async def deny(*args):
        raise HTTPException(status_code=403, detail='Insufficient module permissions')

    async def unexpected(*args, **kwargs):
        called.append(True)
        raise AssertionError('Denied permission must block product and rate reads')

    monkeypatch.setattr(product_costing, 'require_module_view', deny)
    monkeypatch.setattr(product_costing, 'product_request', unexpected)
    with TestClient(main.app) as client:
        response = client.request('POST',
            f'/api/business/{BUSINESS}/products/44444444-4444-4444-8444-444444444444/pricing/preview',
            json=body(),
        )
    assert response.status_code == 403
    assert called == []


def test_product_price_save_requires_exact_auditable_current_sku_price():
    request = product_costing.ProductPriceSave(
        effective_on=date.today().isoformat(), price_inclusive='9.03', tax_class='taxable',
        pricing_method='target_margin', pricing_percentage='50',
        unit_cost_estimate='4.103800', rate_snapshot={'material.pla': {'rate_value': '40'}},
        reason='Approved market price', idempotency_key='price-save-001',
    )
    assert request.price_inclusive == product_costing.Decimal('9.03')
    assert request.unit_cost_estimate == product_costing.Decimal('4.103800')


@pytest.mark.parametrize('changes', [
    {'price_inclusive': '9.031'},
    {'price_inclusive': '0'},
    {'pricing_percentage': None},
    {'effective_on': 'backdated'},
])
def test_product_price_save_rejects_invalid_precision_or_incomplete_method(changes):
    payload = {
        'effective_on': date.today().isoformat(), 'price_inclusive': '9.03', 'tax_class': 'taxable',
        'pricing_method': 'target_margin', 'pricing_percentage': '50',
        'unit_cost_estimate': '4.103800', 'rate_snapshot': {},
        'reason': 'Approved market price', 'idempotency_key': 'price-save-002',
    }
    if changes.get('effective_on') == 'backdated':
        changes['effective_on'] = (date.today() - timedelta(days=1)).isoformat()
    payload.update(changes)
    with pytest.raises(ValidationError):
        product_costing.ProductPriceSave(**payload)


def test_save_price_api_checks_view_edit_product_and_uses_database_rpc(monkeypatch):
    set_context('owner')
    calls = []

    async def require_view(business_id, user, business, module):
        calls.append(('view', str(business_id), module))

    async def require_action(business_id, user, business, module, action):
        calls.append(('action', str(business_id), module, action))

    async def product_request(method, business_id, token, *, product_id=None, params=None, payload=None):
        calls.append(('product', method, str(business_id), str(product_id), params))
        return [{'id': str(product_id), 'sku': 'DRAGON-RED', 'product_name': 'Dragon figurine'}]

    async def price_rpc(name, token, payload):
        calls.append(('rpc', name, token, payload))
        return {'price': {'id': 'price-id', 'price_inclusive': '9.03'}, 'replayed': False}

    monkeypatch.setattr(product_costing, 'require_module_view', require_view)
    monkeypatch.setattr(product_costing, 'require_module_action', require_action)
    monkeypatch.setattr(product_costing, 'product_request', product_request)
    monkeypatch.setattr(product_costing, 'product_price_rpc', price_rpc)
    with TestClient(main.app) as client:
        response = client.request('POST',
            f'/api/business/{BUSINESS}/products/44444444-4444-4444-8444-444444444444/pricing/save',
            json={
                'effective_on': date.today().isoformat(), 'price_inclusive': '9.03', 'tax_class': 'taxable',
                'pricing_method': 'target_margin', 'pricing_percentage': '50',
                'unit_cost_estimate': '4.103800',
                'rate_snapshot': {'material.pla': {'rate_value': '40'}},
                'reason': 'Approved market price', 'idempotency_key': 'price-save-003',
            },
        )

    assert response.status_code == 200
    assert response.json()['price']['price_inclusive'] == '9.03'
    assert calls[:3] == [
        ('view', BUSINESS, 'inventory_products'),
        ('action', BUSINESS, 'inventory_products', 'edit'),
        ('product', 'GET', BUSINESS, '44444444-4444-4444-8444-444444444444', {'is_active': 'eq.true', 'limit': '2'}),
    ]
    rpc_payload = calls[3][3]
    assert rpc_payload['p_price_inclusive'] == '9.03'
    assert rpc_payload['p_pricing_percentage'] == '50'
    assert rpc_payload['p_tax_class'] == 'taxable'
    assert rpc_payload['p_idempotency_key'] == 'price-save-003'


def test_save_price_api_blocks_cross_business_before_product_or_rpc_reads(monkeypatch):
    set_context('owner')
    called = []

    async def unexpected(*args, **kwargs):
        called.append(True)
        raise AssertionError('Cross-business price save must be denied before data reads')

    monkeypatch.setattr(product_costing, 'product_request', unexpected)
    monkeypatch.setattr(product_costing, 'product_price_rpc', unexpected)
    with TestClient(main.app) as client:
        response = client.request('POST',
            f'/api/business/{OTHER}/products/44444444-4444-4444-8444-444444444444/pricing/save',
            json={
                'effective_on': date.today().isoformat(), 'price_inclusive': '9.03', 'tax_class': 'taxable',
                'pricing_method': 'manual', 'pricing_percentage': None,
                'reason': 'Approved manual price', 'idempotency_key': 'price-save-004',
            },
        )
    assert response.status_code == 403
    assert called == []


def test_current_price_api_is_tenant_scoped_and_reads_via_database_rpc(monkeypatch):
    set_context('owner')
    calls = []

    async def require_view(business_id, user, business, module):
        calls.append(('view', str(business_id), module))

    async def product_request(method, business_id, token, *, product_id=None, params=None, payload=None):
        calls.append(('product', method, str(product_id), params))
        return [{'id': str(product_id), 'sku': 'DRAGON-RED', 'product_name': 'Dragon figurine'}]

    async def price_rpc(name, token, payload):
        calls.append(('rpc', name, payload))
        return {'id': 'saved-price-id', 'price_inclusive': '9.03', 'tax_class': 'taxable'}

    monkeypatch.setattr(product_costing, 'require_module_view', require_view)
    monkeypatch.setattr(product_costing, 'product_request', product_request)
    monkeypatch.setattr(product_costing, 'product_price_rpc', price_rpc)
    with TestClient(main.app) as client:
        response = client.request(
            'GET',
            f'/api/business/{BUSINESS}/products/44444444-4444-4444-8444-444444444444/pricing/current?as_of={date.today().isoformat()}',
        )

    assert response.status_code == 200
    assert response.json()['price']['price_inclusive'] == '9.03'
    assert calls[0] == ('view', BUSINESS, 'inventory_products')
    assert calls[1][0] == 'product' and calls[1][3] == {'is_active': 'eq.true', 'limit': '2'}
    assert calls[2][1] == 'aamaz_get_effective_business_product_price'
    assert calls[2][2]['p_business_id'] == BUSINESS
    assert calls[2][2]['p_as_of'] == date.today().isoformat()


def test_save_price_api_denies_missing_inventory_edit_before_product_read(monkeypatch):
    set_context('staff')
    calls = []

    async def require_view(*args):
        calls.append('view')

    async def deny_action(*args):
        calls.append('action')
        raise HTTPException(status_code=403, detail='Insufficient module permissions')

    async def unexpected(*args, **kwargs):
        calls.append('data')
        raise AssertionError('Missing edit permission must block product/RPC calls')

    monkeypatch.setattr(product_costing, 'require_module_view', require_view)
    monkeypatch.setattr(product_costing, 'require_module_action', deny_action)
    monkeypatch.setattr(product_costing, 'product_request', unexpected)
    monkeypatch.setattr(product_costing, 'product_price_rpc', unexpected)
    with TestClient(main.app) as client:
        response = client.request(
            'POST',
            f'/api/business/{BUSINESS}/products/44444444-4444-4444-8444-444444444444/pricing/save',
            json={
                'effective_on': date.today().isoformat(), 'price_inclusive': '9.03', 'tax_class': 'taxable',
                'pricing_method': 'manual', 'pricing_percentage': None,
                'reason': 'Approved manual price', 'idempotency_key': 'price-save-005',
            },
        )
    assert response.status_code == 403
    assert calls == ['view', 'action']


def test_price_history_api_returns_exact_database_snapshot(monkeypatch):
    set_context('owner')
    calls = []

    async def require_view(business_id, user, business, module):
        calls.append(('view', str(business_id), module))

    async def product_request(method, business_id, token, *, product_id=None, params=None, payload=None):
        calls.append(('product', str(product_id)))
        return [{'id': str(product_id), 'sku': 'DRAGON-RED', 'product_name': 'Dragon figurine'}]

    async def price_rpc(name, token, payload):
        calls.append(('rpc', name, payload))
        return {'prices': [{'id': 'price-id', 'price_inclusive': '9.03', 'gst_rate': '0.100000', 'reason': 'Synthetic'}]}

    monkeypatch.setattr(product_costing, 'require_module_view', require_view)
    monkeypatch.setattr(product_costing, 'product_request', product_request)
    monkeypatch.setattr(product_costing, 'product_price_rpc', price_rpc)
    with TestClient(main.app) as client:
        response = client.request(
            'GET',
            f'/api/business/{BUSINESS}/products/44444444-4444-4444-8444-444444444444/pricing/history?limit=15',
        )
    assert response.status_code == 200
    assert response.json()['prices'][0]['price_inclusive'] == '9.03'
    assert response.json()['prices'][0]['gst_rate'] == '0.100000'
    assert calls[2][1] == 'aamaz_list_business_product_price_history'
    assert calls[2][2]['p_limit'] == 15
