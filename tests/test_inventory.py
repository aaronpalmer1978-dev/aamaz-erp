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
        'business_stock_control': [{'product_id': OTHER, 'inventory_item_id': BUSINESS, 'quantity_on_hand': '2.000', 'stock_unit': 'each', 'updated_at': '2026-11-07T00:00:00Z'}],
        'business_products': [{'id': OTHER, 'inventory_item_id': BUSINESS, 'sku': 'AAZ-SYN-001', 'product_name': 'Synthetic Product', 'base_unit': 'each', 'is_active': True}],
        'business_stock_movements': [{'id': OTHER, 'product_id': OTHER, 'inventory_item_id': BUSINESS, 'quantity_delta': '2.000', 'stock_unit': 'each'}],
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
    assert stock.json()['stock'][0]['stock_unit'] == 'each'
    assert movements.status_code == 200
    assert movements.json()['movements'][0]['stock_unit'] == 'each'
    assert status.status_code == 200
    assert status.json()['posting_enabled'] is False
    assert all(params['business_id'] == f'eq.{BUSINESS}' for _, params in calls)


def test_owner_links_a_product_through_the_audited_physical_item_rpc(monkeypatch):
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
            return SimpleNamespace(status_code=200, json=lambda: {
                'product_id': OTHER,
                'inventory_item_id': BUSINESS,
                'replayed': False,
            })

    monkeypatch.setattr(inventory.httpx, 'AsyncClient', FakeClient)
    with TestClient(__import__('main').app) as client:
        response = client.request('POST',
            f'/api/business/{BUSINESS}/inventory/products/{OTHER}/physical-item',
            json={
                'inventory_item_id': BUSINESS,
                'reason': '  Same physical item  ',
                'idempotency_key': '  physical-link-001  ',
            },
        )

    assert response.status_code == 200
    assert captured['url'].endswith('/rpc/aamaz_link_business_product_inventory_item')
    assert captured['headers']['Authorization'] == 'Bearer test-token'
    assert captured['payload'] == {
        'p_business_id': BUSINESS,
        'p_product_id': OTHER,
        'p_inventory_item_id': BUSINESS,
        'p_reason': 'Same physical item',
        'p_idempotency_key': 'physical-link-001',
    }


def test_owner_starts_stocktake_with_only_explicitly_selected_products(monkeypatch):
    set_context('owner')
    permission_rows(monkeypatch)
    captured = {}

    async def capture_rpc(name, token, payload):
        captured.update(name=name, token=token, payload=payload)
        return {'stocktake_id': OTHER, 'status': 'draft', 'line_count': 1, 'replayed': False}

    monkeypatch.setattr(inventory, 'stocktake_rpc', capture_rpc)
    with TestClient(__import__('main').app) as client:
        response = client.request('POST',
            f'/api/business/{BUSINESS}/inventory/stocktakes',
            json={'product_ids': [OTHER], 'idempotency_key': '  take-001  '},
        )

    assert response.status_code == 201
    assert response.json()['status'] == 'draft'
    assert captured == {
        'name': 'aamaz_create_stocktake',
        'token': 'test-token',
        'payload': {
            'p_business_id': BUSINESS,
            'p_product_ids': [OTHER],
            'p_idempotency_key': 'take-001',
        },
    }


def test_duplicate_product_selection_is_rejected_before_database_call(monkeypatch):
    set_context('owner')
    calls = []

    async def unexpected(*args, **kwargs):
        calls.append(args)
        raise AssertionError('Invalid stocktake selection reached the database')

    monkeypatch.setattr(inventory, 'stocktake_rpc', unexpected)
    with TestClient(__import__('main').app) as client:
        response = client.request('POST',
            f'/api/business/{BUSINESS}/inventory/stocktakes',
            json={'product_ids': [OTHER, OTHER], 'idempotency_key': 'take-duplicate'},
        )
    assert response.status_code == 422
    assert calls == []


def test_v2_stocktake_creation_is_owner_admin_only_and_forwards_scope(monkeypatch):
    set_context('owner')
    permission_rows(monkeypatch)
    captured = {}

    async def capture_rpc(name, token, payload):
        captured.update(name=name, token=token, payload=payload)
        return {'stocktake_id': OTHER, 'status': 'draft', 'line_count': 1, 'replayed': False}

    monkeypatch.setattr(inventory, 'stocktake_rpc', capture_rpc)
    with TestClient(__import__('main').app) as client:
        response = client.request('POST',f'/api/business/{BUSINESS}/inventory/stocktakes', json={
            'workflow_version': 2,
            'workflow_type': 'full',
            'product_ids': [OTHER],
            'location_ids': [BUSINESS],
            'idempotency_key': 'workflow-create-001',
        })
    assert response.status_code == 201
    assert captured == {
        'name': 'aamaz_create_stocktake_v2',
        'token': 'test-token',
        'payload': {
            'p_business_id': BUSINESS,
            'p_stocktake_type': 'full',
            'p_template_revision_id': None,
            'p_product_ids': [OTHER],
            'p_location_ids': [BUSINESS],
            'p_idempotency_key': 'workflow-create-001',
        },
    }

    set_context('staff')
    permission_rows(monkeypatch, [{
        'module_key': 'inventory_products', 'can_view': True, 'can_create': True,
    }])
    calls = []

    async def unexpected(*args, **kwargs):
        calls.append(args)
        raise AssertionError('Staff stocktake creation must be denied before the RPC')

    monkeypatch.setattr(inventory, 'stocktake_rpc', unexpected)
    with TestClient(__import__('main').app) as client:
        response = client.request('POST',f'/api/business/{BUSINESS}/inventory/stocktakes', json={
            'workflow_version': 2,
            'workflow_type': 'full',
            'product_ids': [OTHER],
            'idempotency_key': 'staff-create-denied',
        })
    assert response.status_code == 403
    assert calls == []


def test_admin_with_create_permission_can_create_v2_stocktake(monkeypatch):
    set_context('admin')
    permission_rows(monkeypatch, [{
        'module_key': 'inventory_products', 'can_view': True, 'can_create': True,
    }])
    captured = {}

    async def capture_rpc(name, token, payload):
        captured.update(name=name, token=token, payload=payload)
        return {'stocktake_id': OTHER, 'status': 'draft', 'line_count': 1, 'replayed': False}

    monkeypatch.setattr(inventory, 'stocktake_rpc', capture_rpc)
    with TestClient(__import__('main').app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/inventory/stocktakes', json={
            'workflow_version': 2,
            'workflow_type': 'full',
            'product_ids': [OTHER],
            'idempotency_key': 'admin-create-v2',
        })
    assert response.status_code == 201
    assert captured['name'] == 'aamaz_create_stocktake_v2'
    assert captured['payload']['p_idempotency_key'] == 'admin-create-v2'


def test_authorized_staff_count_uses_v2_rpc_and_caller_token(monkeypatch):
    set_context('staff')
    permission_rows(monkeypatch, [{
        'module_key': 'inventory_products', 'can_view': True, 'can_create': True,
    }])
    captured = {}

    async def capture_rpc(name, token, payload):
        captured.update(name=name, token=token, payload=payload)
        return {'stocktake_id': OTHER, 'status': 'counting', 'replayed': False}

    monkeypatch.setattr(inventory, 'stocktake_rpc', capture_rpc)
    with TestClient(__import__('main').app) as client:
        response = client.request('POST',
            f'/api/business/{BUSINESS}/inventory/stocktakes/{OTHER}/lines/{BUSINESS}/count',
            json={'workflow_version': 2, 'counted_quantity': '3.250', 'idempotency_key': 'staff-count-001'},
        )
    assert response.status_code == 200
    assert captured == {
        'name': 'aamaz_save_stocktake_count_v2',
        'token': 'test-token',
        'payload': {
            'p_business_id': BUSINESS,
            'p_stocktake_id': OTHER,
            'p_line_id': BUSINESS,
            'p_observation_id': None,
            'p_counted_quantity': '3.250',
            'p_idempotency_key': 'staff-count-001',
        },
    }


def test_staff_without_create_grant_cannot_count_or_submit(monkeypatch):
    set_context('staff')
    permission_rows(monkeypatch, [{'module_key': 'inventory_products', 'can_view': True, 'can_create': False}])
    calls = []

    async def unexpected(*args, **kwargs):
        calls.append(args)
        raise AssertionError('Unpermissioned stocktake action reached the database')

    monkeypatch.setattr(inventory, 'stocktake_rpc', unexpected)
    with TestClient(__import__('main').app) as client:
        count = client.request('POST',
            f'/api/business/{BUSINESS}/inventory/stocktakes/{OTHER}/lines/{OTHER}/count',
            json={'workflow_version': 2, 'counted_quantity': '1', 'idempotency_key': 'staff-no-create-count'},
        )
        submit = client.request('POST',
            f'/api/business/{BUSINESS}/inventory/stocktakes/{OTHER}/submit',
            json={'idempotency_key': 'staff-no-create-submit'},
        )
    assert count.status_code == 403
    assert submit.status_code == 403
    assert calls == []


def test_authorized_staff_can_submit_with_create_permission(monkeypatch):
    set_context('staff')
    permission_rows(monkeypatch, [{
        'module_key': 'inventory_products', 'can_view': True, 'can_create': True,
    }])
    captured = {}

    async def capture_rpc(name, token, payload):
        captured.update(name=name, token=token, payload=payload)
        return {'stocktake_id': OTHER, 'status': 'submitted', 'replayed': False}

    monkeypatch.setattr(inventory, 'stocktake_rpc', capture_rpc)
    with TestClient(__import__('main').app) as client:
        response = client.request('POST',
            f'/api/business/{BUSINESS}/inventory/stocktakes/{OTHER}/submit',
            json={'idempotency_key': 'staff-submit-001'},
        )
    assert response.status_code == 200
    assert captured == {
        'name': 'aamaz_submit_stocktake_v2',
        'token': 'test-token',
        'payload': {
            'p_business_id': BUSINESS,
            'p_stocktake_id': OTHER,
            'p_idempotency_key': 'staff-submit-001',
        },
    }


def test_owner_can_review_v2_but_staff_cannot_even_with_approve_override(monkeypatch):
    set_context('owner')
    permission_rows(monkeypatch)
    captured = {}

    async def capture_rpc(name, token, payload):
        captured.update(name=name, token=token, payload=payload)
        return {'stocktake_id': OTHER, 'status': 'reviewed', 'replayed': False}

    monkeypatch.setattr(inventory, 'stocktake_rpc', capture_rpc)
    with TestClient(__import__('main').app) as client:
        response = client.request('POST',
            f'/api/business/{BUSINESS}/inventory/stocktakes/{OTHER}/review',
            json={
                'workflow_version': 2,
                'decision': 'approve',
                'comment': 'Synthetic variance checked',
                'idempotency_key': 'owner-review-v2',
            },
        )
    assert response.status_code == 200
    assert captured == {
        'name': 'aamaz_review_stocktake_v2',
        'token': 'test-token',
        'payload': {
            'p_business_id': BUSINESS,
            'p_stocktake_id': OTHER,
            'p_decision': 'approve',
            'p_comment': 'Synthetic variance checked',
            'p_classifications': None,
            'p_idempotency_key': 'owner-review-v2',
        },
    }

    set_context('staff')
    permission_rows(monkeypatch, [{
        'module_key': 'inventory_products', 'can_view': True, 'can_approve': True,
    }])
    calls = []

    async def unexpected(*args, **kwargs):
        calls.append(args)
        raise AssertionError('Staff review must be denied before the RPC')

    monkeypatch.setattr(inventory, 'stocktake_rpc', unexpected)
    with TestClient(__import__('main').app) as client:
        response = client.request('POST',
            f'/api/business/{BUSINESS}/inventory/stocktakes/{OTHER}/review',
            json={'workflow_version': 2, 'decision': 'approve', 'comment': 'Denied', 'idempotency_key': 'staff-review-v2'},
        )
    assert response.status_code == 403
    assert calls == []


def test_owner_can_post_v2_and_staff_cannot_post(monkeypatch):
    set_context('owner')
    permission_rows(monkeypatch)
    captured = {}

    async def capture_rpc(name, token, payload):
        captured.update(name=name, token=token, payload=payload)
        return {'stocktake_id': OTHER, 'status': 'posted', 'posted_lines': 1, 'replayed': False}

    monkeypatch.setattr(inventory, 'stocktake_rpc', capture_rpc)
    with TestClient(__import__('main').app) as client:
        response = client.request('POST',
            f'/api/business/{BUSINESS}/inventory/stocktakes/{OTHER}/post',
            json={'workflow_version': 2, 'idempotency_key': 'owner-post-v2'},
        )
    assert response.status_code == 200
    assert captured['name'] == 'aamaz_post_stocktake_v2'
    assert captured['payload']['p_idempotency_key'] == 'owner-post-v2'

    set_context('staff')
    permission_rows(monkeypatch, [{
        'module_key': 'inventory_products', 'can_view': True, 'can_approve': True,
    }])
    calls = []

    async def unexpected(*args, **kwargs):
        calls.append(args)
        raise AssertionError('Staff posting must be denied before the RPC')

    monkeypatch.setattr(inventory, 'stocktake_rpc', unexpected)
    with TestClient(__import__('main').app) as client:
        response = client.request('POST',
            f'/api/business/{BUSINESS}/inventory/stocktakes/{OTHER}/post',
            json={'workflow_version': 2, 'idempotency_key': 'staff-post-v2'},
        )
    assert response.status_code == 403
    assert calls == []


def test_owner_can_create_linked_correction_but_staff_cannot(monkeypatch):
    set_context('owner')
    permission_rows(monkeypatch)
    captured = {}

    async def capture_rpc(name, token, payload):
        captured.update(name=name, token=token, payload=payload)
        return {'stocktake_id': OTHER, 'status': 'draft', 'line_count': 1, 'replayed': False}

    monkeypatch.setattr(inventory, 'stocktake_rpc', capture_rpc)
    with TestClient(__import__('main').app) as client:
        response = client.request('POST',
            f'/api/business/{BUSINESS}/inventory/stocktakes/{OTHER}/corrections',
            json={'reason': 'Verified correction', 'idempotency_key': 'owner-correction-001'},
        )
    assert response.status_code == 201
    assert captured == {
        'name': 'aamaz_create_stocktake_correction',
        'token': 'test-token',
        'payload': {
            'p_business_id': BUSINESS,
            'p_original_stocktake_id': OTHER,
            'p_reason': 'Verified correction',
            'p_idempotency_key': 'owner-correction-001',
        },
    }

    set_context('staff')
    permission_rows(monkeypatch, [{'module_key': 'inventory_products', 'can_view': True, 'can_approve': True}])
    calls = []

    async def unexpected(*args, **kwargs):
        calls.append(args)
        raise AssertionError('Staff correction must be denied before the RPC')

    monkeypatch.setattr(inventory, 'stocktake_rpc', unexpected)
    with TestClient(__import__('main').app) as client:
        response = client.request('POST',
            f'/api/business/{BUSINESS}/inventory/stocktakes/{OTHER}/corrections',
            json={'reason': 'Attempted by staff', 'idempotency_key': 'staff-correction-denied'},
        )
    assert response.status_code == 403
    assert calls == []


def test_count_api_preserves_blank_and_zero_and_uses_user_token(monkeypatch):
    set_context('owner')
    permission_rows(monkeypatch)
    captured = []

    async def capture_rpc(name, token, payload):
        captured.append((name, token, payload))
        return {'stocktake_id': OTHER, 'line_id': OTHER, 'status': 'draft', 'replayed': False}

    monkeypatch.setattr(inventory, 'stocktake_rpc', capture_rpc)
    with TestClient(__import__('main').app) as client:
        blank = client.request('POST',
            f'/api/business/{BUSINESS}/inventory/stocktakes/{OTHER}/lines/{OTHER}/count',
            json={'counted_quantity': None, 'idempotency_key': 'count-blank'},
        )
        counted_zero = client.request('POST',
            f'/api/business/{BUSINESS}/inventory/stocktakes/{OTHER}/lines/{OTHER}/count',
            json={'counted_quantity': '0', 'idempotency_key': 'count-zero'},
        )

    assert blank.status_code == 200
    assert counted_zero.status_code == 200
    assert captured[0][0] == 'aamaz_save_stocktake_count'
    assert captured[0][1] == 'test-token'
    assert captured[0][2]['p_counted_quantity'] is None
    assert captured[1][2]['p_counted_quantity'] == '0'


def test_stocktake_count_rejects_negative_and_excess_precision():
    set_context('owner')
    with TestClient(__import__('main').app) as client:
        negative = client.request('POST',
            f'/api/business/{BUSINESS}/inventory/stocktakes/{OTHER}/lines/{OTHER}/count',
            json={'counted_quantity': '-1', 'idempotency_key': 'count-negative'},
        )
        precise = client.request('POST',
            f'/api/business/{BUSINESS}/inventory/stocktakes/{OTHER}/lines/{OTHER}/count',
            json={'counted_quantity': '1.0001', 'idempotency_key': 'count-precise'},
        )
    assert negative.status_code == 422
    assert precise.status_code == 422


def test_only_admin_can_review_even_if_owner_has_default_inventory_approval(monkeypatch):
    set_context('owner')
    calls = []

    async def unexpected(*args, **kwargs):
        calls.append(args)
        raise AssertionError('Non-admin review reached the database')

    monkeypatch.setattr(inventory, 'stocktake_rpc', unexpected)
    with TestClient(__import__('main').app) as client:
        response = client.request('POST',
            f'/api/business/{BUSINESS}/inventory/stocktakes/{OTHER}/review',
            json={'selected_line_ids': [OTHER], 'idempotency_key': 'review-owner'},
        )
    assert response.status_code == 403
    assert calls == []


def test_admin_with_explicit_inventory_approval_can_review_selected_lines(monkeypatch):
    set_context('admin')
    permission_rows(monkeypatch, [{
        'module_key': 'inventory_products', 'can_view': True, 'can_approve': True,
    }])
    captured = {}

    async def capture_rpc(name, token, payload):
        captured.update(name=name, token=token, payload=payload)
        return {'stocktake_id': OTHER, 'status': 'reviewed', 'selected_count': 1, 'replayed': False}

    monkeypatch.setattr(inventory, 'stocktake_rpc', capture_rpc)
    with TestClient(__import__('main').app) as client:
        response = client.request('POST',
            f'/api/business/{BUSINESS}/inventory/stocktakes/{OTHER}/review',
            json={'selected_line_ids': [OTHER], 'idempotency_key': 'review-admin-001'},
        )

    assert response.status_code == 200
    assert captured['name'] == 'aamaz_review_stocktake'
    assert captured['token'] == 'test-token'
    assert captured['payload']['p_selected_line_ids'] == [OTHER]
    assert captured['payload']['p_idempotency_key'] == 'review-admin-001'


def test_admin_review_requires_explicit_inventory_approval(monkeypatch):
    set_context('admin')
    permission_rows(monkeypatch, [{'module_key': 'inventory_products', 'can_view': True, 'can_approve': False}])

    async def unexpected(*args, **kwargs):
        raise AssertionError('Admin without approval reached the database')

    monkeypatch.setattr(inventory, 'stocktake_rpc', unexpected)
    with TestClient(__import__('main').app) as client:
        response = client.request('POST',
            f'/api/business/{BUSINESS}/inventory/stocktakes/{OTHER}/review',
            json={'selected_line_ids': [OTHER], 'idempotency_key': 'review-no-grant'},
        )
    assert response.status_code == 403


def test_stocktake_list_surfaces_exact_movement_revision_and_variance(monkeypatch):
    set_context('staff')
    line_id = '44444444-4444-4444-8444-444444444444'
    stocktake_id = '55555555-5555-4555-8555-555555555555'
    permission_rows(monkeypatch, tables={
        'business_stocktakes': [{
            'id': stocktake_id, 'status': 'draft', 'created_by': OTHER,
            'created_at': '2026-11-07T00:00:00Z', 'reviewed_by': None,
            'reviewed_at': None, 'posted_by': None, 'posted_at': None,
            'closed_at': None, 'cancelled_at': None,
        }],
        'business_stocktake_lines': [{
            'id': line_id, 'stocktake_id': stocktake_id, 'product_id': OTHER,
            'inventory_item_id': BUSINESS,
            'opening_quantity': '4.000', 'counted_quantity': '6.000',
            'baseline_quantity': '4.000', 'baseline_revision': 2,
            'count_recorded_at': '2026-11-07T00:00:00Z', 'is_selected': False,
        }],
        'business_products': [{
            'id': OTHER, 'inventory_item_id': BUSINESS, 'sku': 'SYN-001', 'product_name': 'Synthetic Product', 'is_active': True,
        }],
        'business_stock_control': [{
            'product_id': OTHER, 'inventory_item_id': BUSINESS, 'quantity_on_hand': '5.000', 'stock_revision': 3,
        }],
    })
    calls = []
    original = inventory.query_rows

    async def capture(table, token, params, **kwargs):
        calls.append((table, params.copy()))
        return await original(table, token, params, **kwargs)

    monkeypatch.setattr(inventory, 'query_rows', capture)
    with TestClient(__import__('main').app) as client:
        response = client.get(f'/api/business/{BUSINESS}/inventory/stocktakes')

    assert response.status_code == 200
    line = response.json()['active']['lines'][0]
    assert line['variance'] == '2.000'
    assert line['movement_count_since_count'] == 1
    assert line['stock_changed_after_count'] is True
    assert line['current_quantity'] == '5.000'
    assert line['product']['sku'] == 'SYN-001'
    assert all(params['business_id'] == f'eq.{BUSINESS}' for _, params in calls)


def test_stale_stocktake_rpc_error_is_returned_as_conflict(monkeypatch):
    set_context('admin')
    permission_rows(monkeypatch, [{'module_key': 'inventory_products', 'can_view': True, 'can_approve': True}])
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
            return SimpleNamespace(status_code=409, json=lambda: {'code': '40001'})

    monkeypatch.setattr(inventory.httpx, 'AsyncClient', FakeClient)
    with TestClient(__import__('main').app) as client:
        response = client.request('POST',
            f'/api/business/{BUSINESS}/inventory/stocktakes/{OTHER}/post',
            json={'idempotency_key': 'stale-post-001'},
        )
    assert response.status_code == 409
    assert 'Stock changed after the count' in response.json()['detail']
