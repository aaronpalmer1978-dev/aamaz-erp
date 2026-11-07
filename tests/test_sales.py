import sales
import users
from test_security import BUSINESS, OTHER, TestClient, set_context


def test_owner_creates_quantity_only_order_through_authenticated_rpc(monkeypatch):
    set_context('owner')

    async def permission_rows(table, token, params, **kwargs):
        if table == 'business_memberships':
            return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return []
        raise AssertionError(table)

    monkeypatch.setattr(users, 'query_rows', permission_rows)
    captured = {}

    async def capture_rpc(name, token, payload):
        captured.update(name=name, token=token, payload=payload)
        return {'order_id': OTHER, 'status': 'captured', 'replayed': False}

    monkeypatch.setattr(sales, 'sales_rpc', capture_rpc)
    with TestClient(__import__('main').app) as client:
        response = client.request('POST',
            f'/api/business/{BUSINESS}/sales/orders',
            json={
                'customer_id': OTHER,
                'channel': 'manual',
                'lines': [{'product_id': OTHER, 'quantity': '1.250'}],
                'idempotency_key': ' order-create-001 ',
            },
        )

    assert response.status_code == 201
    assert response.json()['status'] == 'captured'
    assert captured == {
        'name': 'aamaz_create_sales_order',
        'token': 'test-token',
        'payload': {
            'p_business_id': BUSINESS,
            'p_customer_id': OTHER,
            'p_channel': 'manual',
            'p_lines': [{'product_id': OTHER, 'quantity': '1.250'}],
            'p_idempotency_key': 'order-create-001',
        },
    }


def test_non_owner_cannot_create_orders_without_approved_role_permissions(monkeypatch):
    set_context('admin')
    calls = []

    async def permission_rows(table, token, params, **kwargs):
        if table == 'business_memberships':
            return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return []
        raise AssertionError(table)

    async def unexpected_rpc(*args, **kwargs):
        calls.append((args, kwargs))
        raise AssertionError('Unauthorized order creation reached the database RPC')

    monkeypatch.setattr(users, 'query_rows', permission_rows)
    monkeypatch.setattr(sales, 'sales_rpc', unexpected_rpc)
    with TestClient(__import__('main').app) as client:
        response = client.request('POST',
            f'/api/business/{BUSINESS}/sales/orders',
            json={
                'customer_id': OTHER,
                'channel': 'online',
                'lines': [{'product_id': OTHER, 'quantity': '1'}],
                'idempotency_key': 'admin-create-001',
            },
        )
    assert response.status_code == 403
    assert calls == []


def test_duplicate_products_and_non_finite_quantities_are_rejected_before_rpc(monkeypatch):
    set_context('owner')

    async def permission_rows(table, token, params, **kwargs):
        if table == 'business_memberships':
            return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return []
        raise AssertionError(table)

    calls = []

    async def unexpected_rpc(*args, **kwargs):
        calls.append((args, kwargs))
        raise AssertionError('Invalid quantities reached the database RPC')

    monkeypatch.setattr(users, 'query_rows', permission_rows)
    monkeypatch.setattr(sales, 'sales_rpc', unexpected_rpc)
    with TestClient(__import__('main').app) as client:
        duplicate = client.request('POST',
            f'/api/business/{BUSINESS}/sales/orders',
            json={
                'customer_id': OTHER,
                'channel': 'manual',
                'lines': [
                    {'product_id': OTHER, 'quantity': '1'},
                    {'product_id': OTHER, 'quantity': '2'},
                ],
                'idempotency_key': 'duplicate-lines-001',
            },
        )
        infinity = client.request('POST',
            f'/api/business/{BUSINESS}/sales/orders',
            json={
                'customer_id': OTHER,
                'channel': 'manual',
                'lines': [{'product_id': OTHER, 'quantity': 'Infinity'}],
                'idempotency_key': 'infinite-quantity-001',
            },
        )
    assert duplicate.status_code == 422
    assert infinity.status_code == 422
    assert calls == []


def test_owner_fulfilment_action_passes_line_quantities_to_database(monkeypatch):
    set_context('owner')

    async def permission_rows(table, token, params, **kwargs):
        if table == 'business_memberships':
            return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return []
        raise AssertionError(table)

    captured = {}

    async def capture_rpc(name, token, payload):
        captured.update(name=name, token=token, payload=payload)
        return {'order_id': OTHER, 'status': 'partially_fulfilled', 'replayed': False}

    monkeypatch.setattr(users, 'query_rows', permission_rows)
    monkeypatch.setattr(sales, 'sales_rpc', capture_rpc)
    with TestClient(__import__('main').app) as client:
        response = client.request(
            'POST',
            f'/api/business/{BUSINESS}/sales/orders/{OTHER}/fulfil',
            json={
                'idempotency_key': 'fulfil-order-001',
                'quantities': [{'line_id': OTHER, 'quantity': '0.750'}],
            },
        )
    assert response.status_code == 200
    assert captured['name'] == 'aamaz_transition_sales_order'
    assert captured['payload'] == {
        'p_business_id': BUSINESS,
        'p_order_id': OTHER,
        'p_action': 'fulfil',
        'p_quantities': [{'line_id': OTHER, 'quantity': '0.750'}],
        'p_reason': None,
        'p_idempotency_key': 'fulfil-order-001',
    }


def test_admin_requires_explicit_approval_permission_for_order_actions(monkeypatch):
    set_context('admin')

    async def permission_rows(table, token, params, **kwargs):
        if table == 'business_memberships':
            return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return [{'module_key': 'sales_markets', 'can_view': True, 'can_approve': False}]
        raise AssertionError(table)

    calls = []

    async def unexpected_rpc(*args, **kwargs):
        calls.append((args, kwargs))
        raise AssertionError('Unauthorized order action reached the database RPC')

    monkeypatch.setattr(users, 'query_rows', permission_rows)
    monkeypatch.setattr(sales, 'sales_rpc', unexpected_rpc)
    with TestClient(__import__('main').app) as client:
        response = client.request(
            'POST',
            f'/api/business/{BUSINESS}/sales/orders/{OTHER}/reserve',
            json={'idempotency_key': 'reserve-denied-001'},
        )
    assert response.status_code == 403
    assert calls == []


def test_list_orders_reads_tenant_scoped_lines_and_only_customer_display_fields(monkeypatch):
    set_context('owner')
    order_id = '44444444-4444-4444-8444-444444444444'

    async def permission_rows(table, token, params, **kwargs):
        if table == 'business_memberships':
            return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return []
        raise AssertionError(table)

    calls = []

    async def read_rows(table, token, params, **kwargs):
        calls.append((table, params.copy()))
        assert token == 'test-token'
        assert params['business_id'] == f'eq.{BUSINESS}'
        if table == 'business_sales_orders':
            return [
                {
                    'id': order_id,
                    'customer_id': OTHER,
                    'channel': 'manual',
                    'status': 'reserved',
                    'created_by': OTHER,
                    'created_at': '2026-11-07T00:00:00Z',
                    'updated_at': '2026-11-07T00:00:00Z',
                },
                {
                    'id': '33333333-3333-4333-8333-333333333333',
                    'customer_id': OTHER,
                    'channel': 'manual',
                    'status': 'captured',
                    'created_by': OTHER,
                    'created_at': '2026-11-06T00:00:00Z',
                    'updated_at': '2026-11-06T00:00:00Z',
                },
            ]
        if table == 'business_sales_order_lines':
            return [{
                'id': '55555555-5555-4555-8555-555555555555',
                'order_id': order_id,
                'product_id': '66666666-6666-4666-8666-666666666666',
                'quantity': '2.000',
                'reserved_quantity': '2.000',
                'fulfilled_quantity': '0.000',
                'released_quantity': '0.000',
            }]
        if table == 'business_products':
            return [{'id': '66666666-6666-4666-8666-666666666666', 'sku': 'SYN-001', 'product_name': 'Synthetic Item', 'is_active': True}]
        if table == 'business_customers':
            assert params['select'] == 'id,customer_name,business_name'
            return [{'id': OTHER, 'customer_name': 'Synthetic Customer', 'business_name': 'Synthetic Business'}]
        raise AssertionError(table)

    monkeypatch.setattr(users, 'query_rows', permission_rows)
    monkeypatch.setattr(sales, 'query_rows', read_rows)
    with TestClient(__import__('main').app) as client:
        response = client.get(
            f'/api/business/{BUSINESS}/sales/orders',
            params={
                'limit': 1,
                'before_created_at': '2026-11-08T00:00:00Z',
                'before_id': '77777777-7777-4777-8777-777777777777',
            },
        )

    assert response.status_code == 200
    body = response.json()
    assert body['limit'] == 1
    assert body['has_more'] is True
    assert body['next_cursor'] == {
        'created_at': '2026-11-07T00:00:00Z',
        'id': order_id,
    }
    assert body['orders'][0]['customer']['customer_name'] == 'Synthetic Customer'
    assert body['orders'][0]['lines'][0]['product']['sku'] == 'SYN-001'
    assert [call[0] for call in calls] == [
        'business_sales_orders', 'business_sales_order_lines', 'business_products', 'business_customers'
    ]
    assert all(call[1]['business_id'] == f'eq.{BUSINESS}' for call in calls)
    assert calls[0][1]['limit'] == '2'
    assert calls[0][1]['or'] == (
        '(created_at.lt.2026-11-08T00:00:00+00:00,'
        'and(created_at.eq.2026-11-08T00:00:00+00:00,'
        'id.lt.77777777-7777-4777-8777-777777777777))'
    )


def test_order_list_requires_complete_timezone_aware_cursor(monkeypatch):
    set_context('owner')

    async def permission_rows(table, token, params, **kwargs):
        if table == 'business_memberships':
            return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return []
        raise AssertionError(table)

    async def unexpected(*args, **kwargs):
        raise AssertionError('An invalid cursor must be rejected before database access')

    monkeypatch.setattr(users, 'query_rows', permission_rows)
    monkeypatch.setattr(sales, 'query_rows', unexpected)
    with TestClient(__import__('main').app) as client:
        missing_cursor_half = client.get(
            f'/api/business/{BUSINESS}/sales/orders',
            params={'before_id': '77777777-7777-4777-8777-777777777777'},
        )
        naive_timestamp = client.get(
            f'/api/business/{BUSINESS}/sales/orders',
            params={
                'before_created_at': '2026-11-08T00:00:00',
                'before_id': '77777777-7777-4777-8777-777777777777',
            },
        )

    assert missing_cursor_half.status_code == 422
    assert naive_timestamp.status_code == 422


def test_order_list_empty_page_returns_cursor_contract_and_bounds_limit(monkeypatch):
    set_context('owner')

    async def permission_rows(table, token, params, **kwargs):
        if table == 'business_memberships':
            return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return []
        raise AssertionError(table)

    calls = []

    async def empty_orders(table, token, params, **kwargs):
        calls.append((table, params.copy()))
        return []

    monkeypatch.setattr(users, 'query_rows', permission_rows)
    monkeypatch.setattr(sales, 'query_rows', empty_orders)
    with TestClient(__import__('main').app) as client:
        empty = client.get(f'/api/business/{BUSINESS}/sales/orders')
        oversized = client.get(f'/api/business/{BUSINESS}/sales/orders?limit=11')

    assert empty.status_code == 200
    assert empty.json() == {
        'orders': [], 'limit': 10, 'has_more': False, 'next_cursor': None,
    }
    assert calls[0][0] == 'business_sales_orders'
    assert calls[0][1]['limit'] == '11'
    assert oversized.status_code == 422
