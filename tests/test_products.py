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
