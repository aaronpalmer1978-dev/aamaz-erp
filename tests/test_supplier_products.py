from decimal import Decimal
from uuid import UUID

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

import main
import supplier_products
from test_security import BUSINESS, OTHER, TestClient, set_context


def payload(**overrides):
    return {
        'supplier_id': OTHER,
        'product_id': str(UUID(int=45)),
        'supplier_item_code': '  SYN-SUP-001  ',
        'supplier_product_name': '  Synthetic 1kg spool  ',
        'purchase_unit': ' SPOOL ',
        'inventory_unit': ' G ',
        'units_per_purchase_unit': '1000.000000000',
        'notes': '  synthetic conversion  ',
        **overrides,
    }


def test_supplier_product_input_normalizes_explicit_units_and_keeps_decimal_exact():
    request = supplier_products.SupplierProductCreate(**payload())
    assert request.purchase_unit == 'spool'
    assert request.inventory_unit == 'g'
    assert request.units_per_purchase_unit == Decimal('1000.000000000')
    assert request.supplier_item_code == 'SYN-SUP-001'
    assert request.supplier_product_name == 'Synthetic 1kg spool'


@pytest.mark.parametrize('field,value', [
    ('purchase_unit', 'g each'),
    ('inventory_unit', 'g each'),
    ('purchase_unit', ''),
    ('units_per_purchase_unit', '0'),
    ('units_per_purchase_unit', '-1'),
    ('units_per_purchase_unit', '1.0000000001'),
    ('supplier_id', None),
    ('unexpected_financial_field', '42.00'),
])
def test_supplier_product_rejects_invalid_units_conversions_and_extra_fields(field, value):
    data = payload()
    data[field] = value
    with pytest.raises(ValidationError):
        supplier_products.SupplierProductCreate(**data)


def test_owner_creates_supplier_product_with_decimal_string_payload(monkeypatch):
    set_context('owner')
    captured = {}

    async def request(method, business_id, token, **kwargs):
        captured.update(method=method, business_id=str(business_id), token=token, **kwargs)
        return [{'id': OTHER, **kwargs['payload']}]

    monkeypatch.setattr(supplier_products, 'supplier_product_request', request)
    with TestClient(main.app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/supplier-products', json=payload())

    assert response.status_code == 201
    assert response.json()['supplier_product']['inventory_unit'] == 'g'
    assert captured['method'] == 'POST'
    assert captured['business_id'] == BUSINESS
    assert captured['token'] == 'test-token'
    assert Decimal(captured['payload']['units_per_purchase_unit']) == Decimal('1000')


def test_supplier_product_catalog_is_owner_only_before_any_query(monkeypatch):
    for role in ('staff', 'admin', 'manager', 'accountant', 'viewer'):
        set_context(role)

        async def unexpected(*args, **kwargs):
            raise AssertionError('Supplier product data must not be queried for non-owners')

        monkeypatch.setattr(supplier_products, 'supplier_product_request', unexpected)
        with TestClient(main.app) as client:
            response = client.get(f'/api/business/{BUSINESS}/supplier-products')
        assert response.status_code == 403


def test_owner_list_is_business_scoped_hides_inactive_and_can_include_them(monkeypatch):
    set_context('owner')
    calls = []

    async def request(method, business_id, token, **kwargs):
        calls.append((method, str(business_id), token, kwargs.get('params')))
        return []

    monkeypatch.setattr(supplier_products, 'supplier_product_request', request)
    with TestClient(main.app) as client:
        default = client.get(f'/api/business/{BUSINESS}/supplier-products')
        all_rows = client.get(f'/api/business/{BUSINESS}/supplier-products?include_inactive=true')

    assert default.status_code == 200
    assert default.json() == {'supplier_products': [], 'limit': 200, 'offset': 0, 'has_more': False}
    assert calls[0][:3] == ('GET', BUSINESS, 'test-token')
    assert calls[0][3]['is_active'] == 'eq.true'
    assert calls[0][3]['order'] == 'supplier_id.asc,product_id.asc,purchase_unit.asc,id.asc'
    assert calls[0][3]['limit'] == '201'
    assert calls[0][3]['offset'] == '0'
    assert 'is_active' not in calls[1][3]


def test_supplier_product_list_uses_bounded_stable_pagination(monkeypatch):
    set_context('owner')
    calls = []
    returned = [{'id': str(UUID(int=value))} for value in (1, 2, 3)]

    async def request(method, business_id, token, **kwargs):
        calls.append(kwargs['params'])
        return returned

    monkeypatch.setattr(supplier_products, 'supplier_product_request', request)
    with TestClient(main.app) as client:
        response = client.get(f'/api/business/{BUSINESS}/supplier-products?limit=2&offset=7')

    assert response.status_code == 200
    assert response.json() == {
        'supplier_products': returned[:2], 'limit': 2, 'offset': 7, 'has_more': True,
    }
    assert calls[0]['limit'] == '3'
    assert calls[0]['offset'] == '7'
    assert calls[0]['order'] == 'supplier_id.asc,product_id.asc,purchase_unit.asc,id.asc'


@pytest.mark.parametrize('query', ['limit=0', 'limit=501', 'offset=-1'])
def test_supplier_product_list_rejects_invalid_pagination_before_query(monkeypatch, query):
    set_context('owner')

    async def unexpected(*args, **kwargs):
        raise AssertionError('Invalid pagination must be rejected before querying supplier items')

    monkeypatch.setattr(supplier_products, 'supplier_product_request', unexpected)
    with TestClient(main.app) as client:
        response = client.get(f'/api/business/{BUSINESS}/supplier-products?{query}')

    assert response.status_code == 422


def test_owner_can_update_conversion_and_deactivate_without_relinking_or_deleting(monkeypatch):
    set_context('owner')
    calls = []

    async def request(method, business_id, token, **kwargs):
        calls.append((method, str(business_id), kwargs))
        return [{'id': str(UUID(int=46)), 'is_active': kwargs['payload'].get('is_active', True)}]

    monkeypatch.setattr(supplier_products, 'supplier_product_request', request)
    mapping_id = str(UUID(int=46))
    with TestClient(main.app) as client:
        updated = client.patch(
            f'/api/business/{BUSINESS}/supplier-products/{mapping_id}',
            json={'purchase_unit': ' case ', 'units_per_purchase_unit': '12.500000000'},
        )
        inactive = client.patch(
            f'/api/business/{BUSINESS}/supplier-products/{mapping_id}',
            json={'is_active': False},
        )

    assert updated.status_code == 200
    assert calls[0][0:2] == ('PATCH', BUSINESS)
    assert calls[0][2]['supplier_product_id'] == UUID(mapping_id)
    assert calls[0][2]['payload']['purchase_unit'] == 'case'
    assert Decimal(calls[0][2]['payload']['units_per_purchase_unit']) == Decimal('12.5')
    assert inactive.status_code == 200
    assert calls[1][2]['payload'] == {'is_active': False}


def test_supplier_product_update_rejects_null_required_values_and_unknown_price_fields(monkeypatch):
    set_context('owner')

    async def unexpected(*args, **kwargs):
        raise AssertionError('Invalid supplier product requests must not reach the database')

    monkeypatch.setattr(supplier_products, 'supplier_product_request', unexpected)
    mapping_id = str(UUID(int=46))
    with TestClient(main.app) as client:
        empty = client.patch(f'/api/business/{BUSINESS}/supplier-products/{mapping_id}', json={})
        null_unit = client.patch(
            f'/api/business/{BUSINESS}/supplier-products/{mapping_id}', json={'inventory_unit': None},
        )
        price = client.request('POST',
            f'/api/business/{BUSINESS}/supplier-products', json=payload(price='99.99'),
        )

    assert empty.status_code == 400
    assert null_unit.status_code == 422
    assert price.status_code == 422


def test_supplier_product_duplicate_error_is_sanitized(monkeypatch):
    set_context('owner')

    async def duplicate(*args, **kwargs):
        raise HTTPException(status_code=409, detail='Supplier product request rejected')

    monkeypatch.setattr(supplier_products, 'supplier_product_request', duplicate)
    with TestClient(main.app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/supplier-products', json=payload())

    assert response.status_code == 409
    assert response.json()['detail'] == 'Supplier product request rejected'


