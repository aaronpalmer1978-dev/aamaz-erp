from types import SimpleNamespace

import inventory
import users
from test_security import BUSINESS, OTHER, TestClient, set_context


def permission_rows(monkeypatch, rows=None, *, tables=None):
    tables = tables or {}

    async def query(table, token, params, **kwargs):
        if table == 'business_memberships':
            assert params['business_id'] == f'eq.{BUSINESS}'
            return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return rows or []
        if table in tables:
            assert params['business_id'] == f'eq.{BUSINESS}'
            return tables[table]
        raise AssertionError(table)

    monkeypatch.setattr(users, 'query_rows', query)
    monkeypatch.setattr(inventory, 'query_rows', query)


def test_owner_adjustment_uses_user_token_and_passes_idempotency_to_database(monkeypatch):
    set_context('owner')
    permission_rows(monkeypatch)
    captured = {}
    real_async_client = inventory.httpx.AsyncClient

    class FakeClient:
        def __new__(cls, **kwargs):
            if 'transport' in kwargs:
                return real_async_client(**kwargs)
            return super().__new__(cls)

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            pass

        async def post(self, url, *, headers, json):
            captured.update(url=url, headers=headers, payload=json)
            return SimpleNamespace(
                status_code=200,
                json=lambda: {
                    'movement': {'id': OTHER, 'quantity_delta': '2.000'},
                    'quantity_on_hand': 2,
                    'replayed': False,
                },
            )

    monkeypatch.setattr(inventory.httpx, 'AsyncClient', FakeClient)
    with TestClient(__import__('main').app) as client:
        response = client.request('POST',
            f'/api/business/{BUSINESS}/inventory/adjustments',
            json={
                'product_id': OTHER,
                'quantity_delta': '2.000',
                'reason': '  Synthetic count  ',
                'idempotency_key': '  adjustment-001  ',
                'reverses_movement_id': None,
            },
        )

    assert response.status_code == 201
    assert response.json()['quantity_on_hand'] == 2
    assert captured['url'].endswith('/rpc/aamaz_record_inventory_adjustment')
    assert captured['headers']['Authorization'] == 'Bearer test-token'
    assert captured['payload'] == {
        'p_business_id': BUSINESS,
        'p_product_id': OTHER,
        'p_quantity_delta': '2.000',
        'p_reason': 'Synthetic count',
        'p_idempotency_key': 'adjustment-001',
        'p_reverses_movement_id': None,
    }


def test_admin_without_explicit_approval_cannot_post(monkeypatch):
    set_context('admin')
    permission_rows(monkeypatch, [{'module_key': 'inventory_products', 'can_view': True, 'can_approve': False}])

    async def unexpected(*args, **kwargs):
        raise AssertionError('Database posting must not be called')

    monkeypatch.setattr(inventory, 'post_adjustment', unexpected)
    with TestClient(__import__('main').app) as client:
        response = client.request('POST',
            f'/api/business/{BUSINESS}/inventory/adjustments',
            json={
                'product_id': OTHER,
                'quantity_delta': '1',
                'reason': 'Denied attempt',
                'idempotency_key': 'denied-001',
            },
        )
    assert response.status_code == 403


def test_non_admin_cannot_post_even_with_view_access(monkeypatch):
    set_context('staff')
    permission_rows(monkeypatch)

    async def unexpected(*args, **kwargs):
        raise AssertionError('Database posting must not be called')

    monkeypatch.setattr(inventory, 'post_adjustment', unexpected)
    with TestClient(__import__('main').app) as client:
        response = client.request('POST',
            f'/api/business/{BUSINESS}/inventory/adjustments',
            json={
                'product_id': OTHER,
                'quantity_delta': '1',
                'reason': 'Denied attempt',
                'idempotency_key': 'denied-002',
            },
        )
    assert response.status_code == 403


def test_database_default_off_error_is_returned_as_conflict(monkeypatch):
    set_context('owner')
    permission_rows(monkeypatch)
    real_async_client = inventory.httpx.AsyncClient

    class FakeClient:
        def __new__(cls, **kwargs):
            if 'transport' in kwargs:
                return real_async_client(**kwargs)
            return super().__new__(cls)

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            pass

        async def post(self, *args, **kwargs):
            return SimpleNamespace(status_code=409, json=lambda: {'code': '55000'})

    monkeypatch.setattr(inventory.httpx, 'AsyncClient', FakeClient)
    with TestClient(__import__('main').app) as client:
        response = client.request('POST',
            f'/api/business/{BUSINESS}/inventory/adjustments',
            json={
                'product_id': OTHER,
                'quantity_delta': '1',
                'reason': 'Disabled test',
                'idempotency_key': 'disabled-001',
            },
        )
    assert response.status_code == 409
    assert response.json()['detail'] == 'Inventory posting is disabled'


def test_quantity_must_be_nonzero_finite_and_at_most_three_decimals():
    set_context('owner')
    with TestClient(__import__('main').app) as client:
        zero = client.request('POST',
            f'/api/business/{BUSINESS}/inventory/adjustments',
            json={'product_id': OTHER, 'quantity_delta': '0', 'reason': 'Zero', 'idempotency_key': 'zero'},
        )
        too_precise = client.request('POST',
            f'/api/business/{BUSINESS}/inventory/adjustments',
            json={'product_id': OTHER, 'quantity_delta': '1.0001', 'reason': 'Precise', 'idempotency_key': 'precise'},
        )
    assert zero.status_code == 422
    assert too_precise.status_code == 422


def test_stock_and_movement_reads_are_scoped_to_requested_business(monkeypatch):
    set_context('staff')
    calls = []
    permission_rows(monkeypatch, tables={
        'business_stock_control': [{'product_id': OTHER, 'quantity_on_hand': '2.000', 'updated_at': '2026-11-07T00:00:00Z'}],
        'business_products': [{'id': OTHER, 'sku': 'AAZ-SYN-001', 'product_name': 'Synthetic Product', 'is_active': True}],
        'business_stock_movements': [{'id': OTHER, 'product_id': OTHER, 'quantity_delta': '2.000'}],
        'business_inventory_settings': [{'posting_enabled': False}],
    })
    original = inventory.query_rows

    async def capture(table, token, params, **kwargs):
        calls.append((table, params.copy()))
        return await original(table, token, params, **kwargs)

    monkeypatch.setattr(inventory, 'query_rows', capture)
    with TestClient(__import__('main').app) as client:
        stock = client.get(f'/api/business/{BUSINESS}/inventory/stock')
        movements = client.get(f'/api/business/{BUSINESS}/inventory/movements')
        status = client.get(f'/api/business/{BUSINESS}/inventory/status')

    assert stock.status_code == 200
    assert stock.json()['stock'][0]['product']['sku'] == 'AAZ-SYN-001'
    assert movements.status_code == 200
    assert status.status_code == 200
    assert status.json()['posting_enabled'] is False
    assert all(params['business_id'] == f'eq.{BUSINESS}' for _, params in calls)
