from decimal import Decimal

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

import main
import purchase_orders
from test_security import BUSINESS, TestClient, set_context


SUPPLIER_ITEM = '40000000-0000-0000-0000-000000000001'
ORDER_LINE = '50000000-0000-0000-0000-000000000001'
ORDER_ID = '60000000-0000-0000-0000-000000000001'


async def allow_permission_check(*args):
    return None


def order_body(**overrides):
    return {
        'idempotency_key': 'synthetic-po-001',
        'lines': [{'supplier_product_id': SUPPLIER_ITEM, 'purchase_quantity': '2.500000'}],
        **overrides,
    }


def receipt_body(**overrides):
    return {
        'idempotency_key': 'synthetic-receipt-001',
        'lines': [{'purchase_order_line_id': ORDER_LINE, 'purchase_quantity': '1.250000'}],
        **overrides,
    }


def test_purchase_quantity_models_require_exact_positive_decimal_strings():
    request = purchase_orders.PurchaseOrderCreate(**order_body())
    receipt = purchase_orders.PurchaseReceiptCreate(**receipt_body())
    assert request.lines[0].purchase_quantity == '2.500000'
    assert receipt.lines[0].purchase_quantity == '1.250000'

    for invalid in (2.5, '0', '-1', '1.0000001', '1000000000000', '01', 'NaN'):
        with pytest.raises(ValidationError):
            purchase_orders.PurchaseOrderCreate(**order_body(lines=[{
                'supplier_product_id': SUPPLIER_ITEM, 'purchase_quantity': invalid,
            }]))
        with pytest.raises(ValidationError):
            purchase_orders.PurchaseReceiptCreate(**receipt_body(lines=[{
                'purchase_order_line_id': ORDER_LINE, 'purchase_quantity': invalid,
            }]))


def test_purchase_requests_reject_duplicate_lines_extra_fields_and_empty_keys():
    line = order_body()['lines'][0]
    with pytest.raises(ValidationError):
        purchase_orders.PurchaseOrderCreate(**order_body(lines=[line, line]))
    receive_line = receipt_body()['lines'][0]
    with pytest.raises(ValidationError):
        purchase_orders.PurchaseReceiptCreate(**receipt_body(lines=[receive_line, receive_line]))
    with pytest.raises(ValidationError):
        purchase_orders.PurchaseOrderCreate(**order_body(idempotency_key='   '))
    with pytest.raises(ValidationError):
        purchase_orders.PurchaseOrderCreate(**order_body(unit_price='0.01'))
    with pytest.raises(ValidationError):
        purchase_orders.PurchaseReceiptCreate(**receipt_body(lines=[{**receive_line, 'tax_code': 'GST'}]))


def test_create_purchase_order_uses_server_authorized_business_and_exact_rpc_payload(monkeypatch):
    set_context('owner')
    monkeypatch.setattr(purchase_orders, 'require_module_view', allow_permission_check)
    monkeypatch.setattr(purchase_orders, 'require_module_action', allow_permission_check)
    captured = {}

    async def rpc(name, business_id, token, payload):
        captured.update(name=name, business_id=str(business_id), token=token, payload=payload)
        return {'purchase_order_id': ORDER_ID, 'status': 'draft', 'replayed': False}

    monkeypatch.setattr(purchase_orders, 'purchase_rpc', rpc)
    with TestClient(main.app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/purchasing/orders', json=order_body())
    assert response.status_code == 201
    assert captured['name'] == 'aamaz_create_purchase_order'
    assert captured['business_id'] == BUSINESS
    assert captured['token'] == 'test-token'
    assert captured['payload'] == {
        'p_idempotency_key': 'synthetic-po-001',
        'p_lines': [{'supplier_product_id': SUPPLIER_ITEM, 'purchase_quantity': '2.500000'}],
    }
    assert response.json()['purchase_order']['status'] == 'draft'


def test_order_supplier_item_lookup_uses_permission_scoped_rpc(monkeypatch):
    set_context('staff')
    monkeypatch.setattr(purchase_orders, 'require_module_view', allow_permission_check)
    captured = {}

    async def rpc(name, business_id, token, payload):
        captured.update(name=name, business_id=str(business_id), token=token, payload=payload)
        return [{'id': SUPPLIER_ITEM, 'supplier_name': 'Synthetic', 'sku': 'SYN-001',
                 'purchase_unit': 'box', 'inventory_unit': 'each',
                 'units_per_purchase_unit': 6}]

    monkeypatch.setattr(purchase_orders, 'purchase_rpc', rpc)
    with TestClient(main.app) as client:
        response = client.get(f'/api/business/{BUSINESS}/purchasing/order-supplier-items')
    assert response.status_code == 200
    assert response.json()['supplier_items'][0]['id'] == SUPPLIER_ITEM
    assert captured == {
        'name': 'aamaz_list_purchasing_supplier_items',
        'business_id': BUSINESS,
        'token': 'test-token',
        'payload': {},
    }


def test_explicit_view_and_action_checks_happen_before_mutation_rpc(monkeypatch):
    set_context('staff')
    monkeypatch.setattr(purchase_orders, 'require_module_view', allow_permission_check)
    calls = []

    async def deny(*args):
        raise HTTPException(status_code=403, detail='Insufficient module permissions')

    async def rpc(*args, **kwargs):
        calls.append((args, kwargs))
        raise AssertionError('Denied action must not reach Supabase')

    monkeypatch.setattr(purchase_orders, 'require_module_action', deny)
    monkeypatch.setattr(purchase_orders, 'purchase_rpc', rpc)
    with TestClient(main.app) as client:
        create = client.request('POST', f'/api/business/{BUSINESS}/purchasing/orders', json=order_body())
        approve = client.request('POST', f'/api/business/{BUSINESS}/purchasing/orders/{ORDER_ID}/approve',
                                 json={'idempotency_key': 'approve-1'})
        receive = client.request('POST', f'/api/business/{BUSINESS}/purchasing/orders/{ORDER_ID}/receipts',
                                 json=receipt_body())
    assert (create.status_code, approve.status_code, receive.status_code) == (403, 403, 403)
    assert calls == []


def test_approval_and_receipt_routes_forward_exact_payloads(monkeypatch):
    set_context('admin')
    monkeypatch.setattr(purchase_orders, 'require_module_view', allow_permission_check)
    monkeypatch.setattr(purchase_orders, 'require_module_action', allow_permission_check)
    calls = []

    async def rpc(name, business_id, token, payload):
        calls.append((name, str(business_id), token, payload))
        if name == 'aamaz_approve_purchase_order':
            return {'purchase_order_id': ORDER_ID, 'status': 'approved', 'replayed': False}
        return {'receipt_id': '70000000-0000-0000-0000-000000000001',
                'purchase_order_id': ORDER_ID, 'status': 'partially_received', 'replayed': False}

    monkeypatch.setattr(purchase_orders, 'purchase_rpc', rpc)
    with TestClient(main.app) as client:
        approve = client.request('POST', f'/api/business/{BUSINESS}/purchasing/orders/{ORDER_ID}/approve',
                                 json={'idempotency_key': 'approve-1'})
        receive = client.request('POST', f'/api/business/{BUSINESS}/purchasing/orders/{ORDER_ID}/receipts',
                                 json=receipt_body())
    assert approve.status_code == 200
    assert receive.status_code == 201
    assert calls[0][0] == 'aamaz_approve_purchase_order'
    assert calls[0][3] == {'p_purchase_order_id': ORDER_ID, 'p_idempotency_key': 'approve-1'}
    assert calls[1][0] == 'aamaz_receive_purchase_order'
    assert calls[1][3] == {
        'p_purchase_order_id': ORDER_ID,
        'p_idempotency_key': 'synthetic-receipt-001',
        'p_lines': [{'purchase_order_line_id': ORDER_LINE, 'purchase_quantity': '1.250000'}],
    }


def test_purchase_order_list_groups_lines_and_enforces_tenant_filters(monkeypatch):
    set_context('owner')
    monkeypatch.setattr(purchase_orders, 'require_module_view', allow_permission_check)
    calls = []

    async def rows(table, token, params, **kwargs):
        calls.append((table, params))
        if table == 'business_purchase_orders':
            return [{'id': ORDER_ID, 'business_id': BUSINESS, 'status': 'partially_received',
                     'supplier_name_snapshot': 'Synthetic', 'created_at': '2026-11-07T00:00:00+00:00'}]
        if table == 'business_purchase_order_lines':
            return [{'id': ORDER_LINE, 'purchase_order_id': ORDER_ID,
                     'ordered_purchase_quantity': '2.500000', 'received_purchase_quantity': '1.250000'}]
        if table == 'business_purchase_receipts':
            return [{'id': '70000000-0000-0000-0000-000000000001',
                     'purchase_order_id': ORDER_ID, 'created_at': '2026-11-07T01:00:00+00:00'}]
        if table == 'business_purchase_receipt_lines':
            return [{'id': '80000000-0000-0000-0000-000000000001',
                     'receipt_id': '70000000-0000-0000-0000-000000000001',
                     'purchase_quantity': 1.25, 'purchase_unit_snapshot': 'box',
                     'inventory_quantity': 6, 'inventory_unit_snapshot': 'each',
                     'units_per_purchase_unit_snapshot': 6}]
        raise AssertionError(table)

    monkeypatch.setattr(purchase_orders, 'query_rows', rows)
    with TestClient(main.app) as client:
        response = client.get(f'/api/business/{BUSINESS}/purchasing/orders?limit=10&offset=0')
    assert response.status_code == 200
    assert response.json()['purchase_orders'][0]['lines'][0]['received_purchase_quantity'] == '1.250000'
    receipt = response.json()['purchase_orders'][0]['receipts'][0]
    assert receipt['lines'][0]['purchase_quantity'] == '1.25'
    assert receipt['lines'][0]['inventory_quantity'] == '6'
    assert calls[0][1]['business_id'] == f'eq.{BUSINESS}'
    assert calls[1][1]['business_id'] == f'eq.{BUSINESS}'


@pytest.mark.parametrize(('code', 'status'), [
    ('42501', 403), ('P0002', 404), ('23505', 409), ('23503', 409),
    ('23514', 422), ('22023', 422), ('22003', 422), ('22P02', 422),
    ('55000', 409), ('XX000', 503),
])
def test_purchase_database_errors_are_sanitized(code, status):
    response = purchase_orders.purchase_order_error(code)
    assert isinstance(response, HTTPException)
    assert response.status_code == status
    assert 'purchase' in response.detail.lower() or 'receipt' in response.detail.lower()


def test_api_does_not_accept_actor_prices_tax_or_accounting_fields():
    request = purchase_orders.PurchaseOrderCreate(**order_body())
    assert set(request.model_dump()) == {'lines', 'idempotency_key'}
    assert set(request.model_dump()['lines'][0]) == {'supplier_product_id', 'purchase_quantity'}
    assert Decimal(request.lines[0].purchase_quantity) == Decimal('2.500000')
