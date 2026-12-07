import asyncio
import json
from pathlib import Path

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

import main
import products
import users
from test_security import BUSINESS, OTHER, TestClient, set_context


def test_product_projection_requires_shared_physical_inventory_schema():
    # Product reads include the canonical physical identity introduced by
    # migration 037; deployments must apply that migration before this API.
    assert 'inventory_item_id' in products.PRODUCT_COLUMNS


def test_product_projection_includes_default_production_lead_time():
    assert 'default_production_lead_time_minutes' in products.PRODUCT_COLUMNS


def test_product_list_and_detail_return_the_saved_lead_time(monkeypatch):
    set_context('owner')
    product_rows(monkeypatch)
    product = {
        'id': OTHER, 'business_id': BUSINESS, 'sku': 'SYN-LEAD-READ',
        'product_name': 'Synthetic lead-time read', 'default_production_lead_time_minutes': 90,
    }

    async def request(method, business_id, token, **kwargs):
        assert method == 'GET'
        assert str(business_id) == BUSINESS
        return [product]

    monkeypatch.setattr(products, 'product_request', request)
    with TestClient(main.app) as client:
        listing = client.get(f'/api/business/{BUSINESS}/products')
        detail = client.get(f'/api/business/{BUSINESS}/products/{OTHER}')

    assert listing.status_code == 200
    assert listing.json()['products'][0]['default_production_lead_time_minutes'] == 90
    assert detail.status_code == 200
    assert detail.json()['product']['default_production_lead_time_minutes'] == 90


def test_product_lead_time_accepts_nullable_nonnegative_whole_minutes():
    assert products.ProductCreate(sku='SYN-LEAD-001', product_name='Synthetic lead time').default_production_lead_time_minutes is None
    assert products.ProductCreate(
        sku='SYN-LEAD-002', product_name='Synthetic no delay', default_production_lead_time_minutes=0,
    ).default_production_lead_time_minutes == 0
    assert products.ProductUpdate(default_production_lead_time_minutes=90).model_dump(exclude_unset=True) == {
        'default_production_lead_time_minutes': 90,
    }
    assert products.ProductUpdate(default_production_lead_time_minutes=None).model_dump(exclude_unset=True) == {
        'default_production_lead_time_minutes': None,
    }
    assert products.ProductUpdate(product_name='Updated name').model_dump(exclude_unset=True) == {
        'product_name': 'Updated name',
    }


@pytest.mark.parametrize('value', [-1, 1.5, True, '90', 2_147_483_648])
def test_product_lead_time_rejects_negative_fractional_or_out_of_range_values(value):
    with pytest.raises(ValidationError):
        products.ProductCreate(
            sku='SYN-LEAD-003', product_name='Synthetic invalid lead time',
            default_production_lead_time_minutes=value,
        )


def test_owner_product_lead_time_create_update_and_explicit_clear_use_existing_tenant_contract(monkeypatch):
    set_context('owner')
    product_rows(monkeypatch)
    requests = []

    async def request(method, business_id, token, **kwargs):
        requests.append((method, str(business_id), kwargs.get('payload')))
        return [{'id': OTHER, **(kwargs.get('payload') or {})}]

    monkeypatch.setattr(products, 'product_request', request)
    with TestClient(main.app) as client:
        created = client.request('POST', f'/api/business/{BUSINESS}/products', json={
            'sku': 'SYN-LEAD-004', 'product_name': 'Synthetic lead time',
            'default_production_lead_time_minutes': 120,
        })
        preserved = client.request('PATCH', f'/api/business/{BUSINESS}/products/{OTHER}', json={'product_name': 'Renamed'})
        updated = client.request('PATCH', f'/api/business/{BUSINESS}/products/{OTHER}', json={
            'default_production_lead_time_minutes': 0,
        })
        cleared = client.request('PATCH', f'/api/business/{BUSINESS}/products/{OTHER}', json={
            'default_production_lead_time_minutes': None,
        })

    assert created.status_code == 201
    assert created.json()['product']['default_production_lead_time_minutes'] == 120
    assert preserved.status_code == 200
    assert updated.status_code == 200
    assert cleared.status_code == 200
    assert requests[0] == ('POST', BUSINESS, {
        'sku': 'SYN-LEAD-004', 'legacy_sku': None, 'product_name': 'Synthetic lead time',
        'description': None, 'category': None, 'sub_category': None, 'base_unit': None,
        'track_stock': False, 'default_production_lead_time_minutes': 120, 'business_id': BUSINESS,
    })
    assert requests[1][2] == {'product_name': 'Renamed'}
    assert requests[2][2] == {'default_production_lead_time_minutes': 0}
    assert requests[3][2] == {'default_production_lead_time_minutes': None}


@pytest.mark.parametrize('role', ['admin', 'staff'])
def test_non_owner_cannot_update_product_lead_time_through_api(role, monkeypatch):
    set_context(role)
    product_rows(monkeypatch)

    async def unexpected(*args, **kwargs):
        raise AssertionError('Unauthorized product lead-time write must be denied before data access')

    monkeypatch.setattr(products, 'product_request', unexpected)
    with TestClient(main.app) as client:
        response = client.patch(
            f'/api/business/{BUSINESS}/products/{OTHER}',
            json={'default_production_lead_time_minutes': 90},
        )
    assert response.status_code == 403


def product_rows(monkeypatch, permission_rows=None):
    async def rows(table, token, params, **kwargs):
        if table == 'business_memberships':
            assert params['business_id'] == f'eq.{BUSINESS}'
            return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return permission_rows or []
        raise AssertionError(table)
    monkeypatch.setattr(users, 'query_rows', rows)


def test_owner_creates_normalized_product_in_active_business(monkeypatch):
    set_context('owner')
    product_rows(monkeypatch)
    fixture = json.loads(
        (Path(__file__).parent / 'fixtures' / 'product_master_reconciliation.json').read_text()
    )
    source = fixture['synthetic_source_row']
    captured = {}

    async def request(method, business_id, token, **kwargs):
        captured.update(method=method, business_id=str(business_id), token=token, **kwargs)
        return [{'id': OTHER, **kwargs['payload']}]

    monkeypatch.setattr(products, 'product_request', request)
    with TestClient(main.app) as client:
        response = client.request('POST',
            f'/api/business/{BUSINESS}/products',
            json={
                'sku': source['SKU'],
                'legacy_sku': source['Legacy SKU'],
                'product_name': source['Product Name'],
                'category': source['Category'],
            },
        )
    assert response.status_code == 201
    assert response.json()['product']['sku'] == fixture['expected_api_payload']['sku']
    assert captured['method'] == 'POST'
    assert captured['business_id'] == BUSINESS
    assert captured['token'] == 'test-token'
    expected = dict(fixture['expected_api_payload'], business_id=BUSINESS)
    assert captured['payload'] == expected


def test_product_base_unit_is_normalized_and_rejects_ambiguous_labels():
    request = products.ProductCreate(
        sku='SYN-UNIT-001', product_name='Synthetic Unit Product', base_unit=' G '
    )
    assert request.base_unit == 'g'

    with pytest.raises(ValidationError):
        products.ProductCreate(
            sku='SYN-UNIT-002', product_name='Synthetic Invalid Unit', base_unit='g each'
        )


def test_stock_tracking_requires_an_explicit_inventory_unit():
    request = products.ProductCreate(
        sku='SYN-TRACK-001', product_name='Synthetic Tracked Item', base_unit='each', track_stock=True
    )
    assert request.track_stock is True
    assert request.base_unit == 'each'

    with pytest.raises(ValidationError):
        products.ProductCreate(sku='SYN-TRACK-002', product_name='Missing Unit', track_stock=True)

    with pytest.raises(ValidationError):
        products.ProductUpdate(track_stock=True, base_unit=None)


def test_staff_search_is_tenant_filtered_and_only_returns_active_by_default(monkeypatch):
    set_context('staff')
    product_rows(monkeypatch)
    captured = {}

    async def request(method, business_id, token, **kwargs):
        captured.update(method=method, business_id=str(business_id), token=token, **kwargs)
        return []

    monkeypatch.setattr(products, 'product_request', request)
    with TestClient(main.app) as client:
        response = client.get(f'/api/business/{BUSINESS}/products?q=AAZ-00')
    assert response.status_code == 200
    assert response.json() == {'products': [], 'limit': 100, 'offset': 0, 'has_more': False}
    assert captured['business_id'] == BUSINESS
    assert captured['params']['is_active'] == 'eq.true'
    assert captured['params']['or'] == '(sku.ilike.*AAZ-00*,product_name.ilike.*AAZ-00*)'
    assert captured['params']['order'] == 'sku.asc'


def test_product_list_supports_bounded_business_scoped_pagination(monkeypatch):
    set_context('staff')
    product_rows(monkeypatch)
    captured = {}

    async def request(method, business_id, token, **kwargs):
        captured.update(method=method, business_id=str(business_id), token=token, **kwargs)
        return []

    monkeypatch.setattr(products, 'product_request', request)
    with TestClient(main.app) as client:
        response = client.get(f'/api/business/{BUSINESS}/products?limit=500&offset=500')

    assert response.status_code == 200
    assert response.json() == {'products': [], 'limit': 500, 'offset': 500, 'has_more': False}
    assert captured['params']['limit'] == '501'
    assert captured['params']['offset'] == '500'
    assert captured['business_id'] == BUSINESS


def test_product_list_reports_another_page(monkeypatch):
    set_context('staff')
    product_rows(monkeypatch)
    captured = {}

    async def request(method, business_id, token, **kwargs):
        captured.update(kwargs)
        return [{'id': str(index)} for index in range(3)]

    monkeypatch.setattr(products, 'product_request', request)
    with TestClient(main.app) as client:
        response = client.get(f'/api/business/{BUSINESS}/products?limit=2&offset=4')

    assert response.status_code == 200
    assert response.json() == {
        'products': [{'id': '0'}, {'id': '1'}], 'limit': 2, 'offset': 4, 'has_more': True,
    }
    assert captured['params']['limit'] == '3'
    assert captured['params']['offset'] == '4'


def test_barcode_product_query_is_limited_to_active_stock_tracked_items(monkeypatch):
    set_context('staff')
    product_rows(monkeypatch)
    captured = {}

    async def request(method, business_id, token, **kwargs):
        captured.update(kwargs)
        return []

    monkeypatch.setattr(products, 'product_request', request)
    with TestClient(main.app) as client:
        response = client.get(f'/api/business/{BUSINESS}/products?stock_tracked_only=true')

    assert response.status_code == 200
    assert captured['params']['is_active'] == 'eq.true'
    assert captured['params']['track_stock'] == 'eq.true'


def test_product_list_rejects_unbounded_pagination(monkeypatch):
    set_context('staff')
    product_rows(monkeypatch)

    async def unexpected(*args, **kwargs):
        raise AssertionError('Invalid pagination must be rejected before querying products')

    monkeypatch.setattr(products, 'product_request', unexpected)
    with TestClient(main.app) as client:
        too_many = client.get(f'/api/business/{BUSINESS}/products?limit=501')
        negative = client.get(f'/api/business/{BUSINESS}/products?offset=-1')

    assert too_many.status_code == 422
    assert negative.status_code == 422


def test_explicit_product_view_deny_blocks_api_before_resource_query(monkeypatch):
    set_context('staff')
    product_rows(monkeypatch, [{'module_key': 'inventory_products', 'can_view': False}])

    async def unexpected(*args, **kwargs):
        raise AssertionError('Product data request must not be made')

    monkeypatch.setattr(products, 'product_request', unexpected)
    with TestClient(main.app) as client:
        response = client.get(f'/api/business/{BUSINESS}/products')
    assert response.status_code == 403


def test_product_detail_is_scoped_by_business_and_product_id(monkeypatch):
    set_context('staff')
    product_rows(monkeypatch)
    captured = {}

    async def request(method, business_id, token, **kwargs):
        captured.update(method=method, business_id=str(business_id), product_id=str(kwargs.get('product_id')))
        return [{'id': OTHER, 'sku': 'AAZ-001', 'product_name': 'Widget'}]

    monkeypatch.setattr(products, 'product_request', request)
    with TestClient(main.app) as client:
        response = client.get(f'/api/business/{BUSINESS}/products/{OTHER}')
    assert response.status_code == 200
    assert response.json()['product']['sku'] == 'AAZ-001'
    assert captured == {'method': 'GET', 'business_id': BUSINESS, 'product_id': OTHER}


def test_non_owner_cannot_create_products(monkeypatch):
    set_context('admin')
    product_rows(monkeypatch)

    async def unexpected(*args, **kwargs):
        raise AssertionError('Product write must not be made')

    monkeypatch.setattr(products, 'product_request', unexpected)
    with TestClient(main.app) as client:
        response = client.request('POST',
            f'/api/business/{BUSINESS}/products',
            json={'sku': 'AAZ-001', 'product_name': 'Widget'},
        )
    assert response.status_code == 403


def test_owner_archives_and_reactivates_without_delete(monkeypatch):
    set_context('owner')
    product_rows(monkeypatch)
    requests = []

    async def request(method, business_id, token, **kwargs):
        requests.append((method, kwargs['payload']))
        return [{'id': OTHER, 'is_active': kwargs['payload']['is_active']}]

    monkeypatch.setattr(products, 'product_request', request)
    with TestClient(main.app) as client:
        archived = client.patch(f'/api/business/{BUSINESS}/products/{OTHER}', json={'is_active': False})
        restored = client.patch(f'/api/business/{BUSINESS}/products/{OTHER}', json={'is_active': True})
    assert archived.status_code == 200
    assert restored.status_code == 200
    assert requests == [('PATCH', {'is_active': False}), ('PATCH', {'is_active': True})]


def test_empty_patch_and_null_required_fields_are_rejected(monkeypatch):
    set_context('owner')
    product_rows(monkeypatch)
    with TestClient(main.app) as client:
        empty = client.patch(f'/api/business/{BUSINESS}/products/{OTHER}', json={})
        null_sku = client.patch(f'/api/business/{BUSINESS}/products/{OTHER}', json={'sku': None})
        null_tracking = client.patch(f'/api/business/{BUSINESS}/products/{OTHER}', json={'track_stock': None})
    assert empty.status_code == 400
    assert null_sku.status_code == 422
    assert null_tracking.status_code == 422


def test_duplicate_product_response_is_sanitized(monkeypatch):
    set_context('owner')
    product_rows(monkeypatch)

    async def duplicate(*args, **kwargs):
        raise HTTPException(status_code=409, detail='Product request rejected')

    monkeypatch.setattr(products, 'product_request', duplicate)
    with TestClient(__import__('main').app) as client:
        response = client.request('POST',
            f'/api/business/{BUSINESS}/products',
            json={'sku': 'AAZ-001', 'product_name': 'Widget'},
        )
    assert response.status_code == 409
    assert response.json()['detail'] == 'Product request rejected'


@pytest.mark.parametrize(('value', 'expected'), [
    ('12', '12.00'), ('12.5', '12.50'), ('12.50', '12.50'),
])
def test_manual_gross_amount_normalizes_to_two_decimal_places(value, expected):
    assert products.ProductManualGrossAmount(gross_amount_aud=value).gross_amount_aud == expected


@pytest.mark.parametrize('value', [
    '0', '0.00', '-1.00', '1.001', '1e2', '1,25', '1000000000000.00', 12.5, None,
])
def test_manual_gross_amount_rejects_zero_invalid_precision_and_non_string_values(value):
    with pytest.raises(ValidationError):
        products.ProductManualGrossAmount(gross_amount_aud=value)


def test_postgrest_numeric_json_is_returned_as_an_exact_decimal_string(monkeypatch):
    captured = {}
    class Response:
        status_code = 200
        text = '[{"id":"price-id","gross_amount_aud":999999999999.99,"currency_code":"AUD"}]'
    class Client:
        def __init__(self, **kwargs): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *args): return None
        async def request(self, method, url, **kwargs):
            captured.update(method=method, url=url, **kwargs)
            return Response()
    monkeypatch.setattr(products.httpx, 'AsyncClient', Client)
    result = asyncio.run(products.manual_gross_price_request('GET', BUSINESS, OTHER, 'test-token'))
    assert result[0]['gross_amount_aud'] == '999999999999.99'
    assert captured['url'].endswith('/rest/v1/business_product_manual_gross_prices')
    assert captured['params']['business_id'] == f'eq.{BUSINESS}'
    assert captured['params']['product_id'] == f'eq.{OTHER}'


def test_manual_gross_save_uses_tenant_product_upsert_and_authenticated_token(monkeypatch):
    captured = {}
    class Response:
        status_code = 201
        text = '[{"gross_amount_aud":18.70,"currency_code":"AUD"}]'
    class Client:
        def __init__(self, **kwargs): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *args): return None
        async def request(self, method, url, **kwargs):
            captured.update(method=method, url=url, **kwargs)
            return Response()
    monkeypatch.setattr(products.httpx, 'AsyncClient', Client)
    result = asyncio.run(products.manual_gross_price_request(
        'POST', BUSINESS, OTHER, 'synthetic-owner-jwt', gross_amount_aud='18.70',
    ))
    assert result[0]['gross_amount_aud'] == '18.70'
    assert captured['headers']['Authorization'] == 'Bearer synthetic-owner-jwt'
    assert captured['headers']['Prefer'] == 'resolution=merge-duplicates,return=representation'
    assert captured['params']['on_conflict'] == 'business_id,product_id'
    assert captured['json'] == {
        'business_id': BUSINESS, 'product_id': OTHER, 'gross_amount_aud': '18.70', 'currency_code': 'AUD',
    }


def test_owner_can_reload_manual_gross_amount_with_exact_saved_string(monkeypatch):
    set_context('owner')
    product_rows(monkeypatch)
    async def query_business(table, token, params, **kwargs):
        assert (table, token, params['id']) == ('businesses', 'test-token', f'eq.{BUSINESS}')
        return [{'id': BUSINESS, 'currency_code': 'AUD'}]
    async def product_request(method, business_id, token, **kwargs):
        assert (method, str(business_id), token, str(kwargs['product_id'])) == ('GET', BUSINESS, 'test-token', OTHER)
        assert kwargs['params'] == {'select': 'id', 'limit': '2'}
        return [{'id': OTHER}]
    async def amount_request(method, business_id, product_id, token, **kwargs):
        assert (method, str(business_id), str(product_id), token) == ('GET', BUSINESS, OTHER, 'test-token')
        return [{'gross_amount_aud': '12.50', 'currency_code': 'AUD'}]
    monkeypatch.setattr(products, 'query_rows', query_business)
    monkeypatch.setattr(products, 'product_request', product_request)
    monkeypatch.setattr(products, 'manual_gross_price_request', amount_request)
    with TestClient(main.app) as client:
        response = client.request('GET', f'/api/business/{BUSINESS}/products/{OTHER}/manual-gross-amount')
    assert response.status_code == 200
    assert response.json()['amount']['gross_amount_aud'] == '12.50'
    assert response.json()['amount']['currency_code'] == 'AUD'


def test_owner_saves_only_tax_neutral_manual_gross_amount(monkeypatch):
    set_context('owner')
    product_rows(monkeypatch)
    calls = []
    async def query_business(*args, **kwargs):
        return [{'id': BUSINESS, 'currency_code': 'AUD'}]
    async def product_request(*args, **kwargs):
        return [{'id': OTHER}]
    async def amount_request(method, business_id, product_id, token, **kwargs):
        calls.append((method, str(business_id), str(product_id), token, kwargs))
        return [{'gross_amount_aud': kwargs['gross_amount_aud'], 'currency_code': 'AUD'}]
    monkeypatch.setattr(products, 'query_rows', query_business)
    monkeypatch.setattr(products, 'product_request', product_request)
    monkeypatch.setattr(products, 'manual_gross_price_request', amount_request)
    with TestClient(main.app) as client:
        response = client.request('PUT',
            f'/api/business/{BUSINESS}/products/{OTHER}/manual-gross-amount',
            json={'gross_amount_aud': '18.7'},
        )
    assert response.status_code == 200
    assert response.json()['amount'] == {'gross_amount_aud': '18.70', 'currency_code': 'AUD'}
    assert calls == [('POST', BUSINESS, OTHER, 'test-token', {'gross_amount_aud': '18.70'})]


def test_manual_gross_amount_is_owner_only_and_denies_other_tenant_product(monkeypatch):
    set_context('admin')
    product_rows(monkeypatch)
    with TestClient(main.app) as client:
        response = client.request('PUT',
            f'/api/business/{BUSINESS}/products/{OTHER}/manual-gross-amount',
            json={'gross_amount_aud': '18.70'},
        )
    assert response.status_code == 403

    set_context('owner')
    product_rows(monkeypatch)
    async def query_business(*args, **kwargs):
        return [{'id': BUSINESS, 'currency_code': 'AUD'}]
    async def product_request(*args, **kwargs):
        return []
    monkeypatch.setattr(products, 'query_rows', query_business)
    monkeypatch.setattr(products, 'product_request', product_request)
    with TestClient(main.app) as client:
        response = client.request('PUT',
            f'/api/business/{BUSINESS}/products/{OTHER}/manual-gross-amount',
            json={'gross_amount_aud': '18.70'},
        )
    assert response.status_code == 404


def test_manual_gross_amount_fails_closed_for_non_aud_business(monkeypatch):
    set_context('owner')
    product_rows(monkeypatch)
    async def query_business(*args, **kwargs):
        return [{'id': BUSINESS, 'currency_code': 'NZD'}]
    async def unexpected(*args, **kwargs):
        raise AssertionError('Non-AUD trial must fail before querying the product price')
    monkeypatch.setattr(products, 'query_rows', query_business)
    monkeypatch.setattr(products, 'product_request', unexpected)
    with TestClient(main.app) as client:
        response = client.request('GET', f'/api/business/{BUSINESS}/products/{OTHER}/manual-gross-amount')
    assert response.status_code == 409
