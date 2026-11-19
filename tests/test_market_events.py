from datetime import date
from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

import auth
import market_events
import users
from test_security import BUSINESS, OTHER, TestClient, set_context


def enable(monkeypatch):
    settings = auth.Settings(
        _env_file=None,
        supabase_url='https://supabase.invalid',
        supabase_publishable_key='test-public-key',
        supabase_secret_key=None,
        market_pos_enabled=True,
    )
    monkeypatch.setattr(auth, 'get_settings', lambda: settings)
    monkeypatch.setattr(market_events, 'get_settings', lambda: settings)
    monkeypatch.setattr(users, 'get_settings', lambda: settings)
    async def temporary_access_disabled(_token=None):
        return False
    monkeypatch.setattr(users, 'is_temporary_access_enabled', temporary_access_disabled)


def empty_permissions(table, token, params, **kwargs):
    if table == 'business_memberships':
        return [{'id': OTHER}]
    if table == 'business_member_permissions':
        return []
    if table == 'business_market_event_access_grants':
        return []
    raise AssertionError(table)


def test_market_posting_routes_fail_closed_by_default():
    set_context('owner')
    with TestClient(__import__('main').app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/market/events', json={
            'event_name': 'Synthetic market', 'event_date': '2026-11-15',
            'idempotency_key': 'event-1',
        })
    assert response.status_code == 503


def test_owner_creates_event_with_verified_actor_and_normalized_request(monkeypatch):
    enable(monkeypatch)
    set_context('owner')
    captured = {}

    async def rows(table, token, params, **kwargs):
        return empty_permissions(table, token, params, **kwargs)

    async def rpc(name, token, payload):
        captured.update(name=name, token=token, payload=payload)
        return {'event_id': OTHER, 'status': 'open', 'replayed': False}

    monkeypatch.setattr(users, 'query_rows', rows)
    monkeypatch.setattr(market_events, 'market_rpc', rpc)
    with TestClient(__import__('main').app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/market/events', json={
            'event_name': '  Sunday Market  ', 'event_date': '2026-11-15',
            'venue': '  Synthetic hall  ', 'idempotency_key': ' event-create-001 ',
        })
    assert response.status_code == 201
    assert captured == {
        'name': 'aamaz_create_market_event', 'token': 'test-token',
        'payload': {
            'p_business_id': BUSINESS, 'p_event_name': 'Sunday Market',
            'p_event_date': '2026-11-15', 'p_venue': 'Synthetic hall',
            'p_idempotency_key': 'event-create-001',
        },
    }


def test_owner_granted_member_can_reserve_event_stock(monkeypatch):
    enable(monkeypatch)
    set_context('read_only')
    calls = []

    async def rows(table, token, params, **kwargs):
        calls.append((table, params.copy()))
        if table == 'business_memberships':
            return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return []
        if table == 'business_market_event_access_grants':
            return [{'id': 'grant-id'}]
        raise AssertionError(table)

    async def rpc(name, token, payload):
        calls.append((name, payload))
        return {'event_id': OTHER, 'status': 'open', 'replayed': False}

    monkeypatch.setattr(users, 'query_rows', rows)
    monkeypatch.setattr(market_events, 'query_rows', rows)
    monkeypatch.setattr(market_events, 'market_rpc', rpc)
    with TestClient(__import__('main').app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/market/events/{OTHER}/allocations', json={
            'items': [{'product_id': OTHER, 'quantity': '2.500'}],
            'idempotency_key': 'reserve-001',
        })
    assert response.status_code == 200
    assert ('aamaz_reserve_market_stock', {
        'p_business_id': BUSINESS, 'p_event_id': OTHER,
        'p_items': [{'product_id': OTHER, 'quantity': '2.500'}],
        'p_idempotency_key': 'reserve-001',
    }) in calls
    assert any(table == 'business_market_event_access_grants'
               and params['revoked_at'] == 'is.null' for table, params in calls if isinstance(table, str))


def test_revoked_event_grant_does_not_reach_database_rpc(monkeypatch):
    enable(monkeypatch)
    set_context('read_only')
    calls = []

    async def rows(table, token, params, **kwargs):
        if table == 'business_memberships':
            return [{'id': OTHER}]
        if table == 'business_market_event_access_grants':
            return []
        raise AssertionError(table)

    async def rpc(*args, **kwargs):
        calls.append((args, kwargs))
        raise AssertionError('Revoked grant reached the market RPC')

    monkeypatch.setattr(market_events, 'query_rows', rows)
    monkeypatch.setattr(market_events, 'market_rpc', rpc)
    with TestClient(__import__('main').app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/market/events/{OTHER}/allocations', json={
            'items': [{'product_id': OTHER, 'quantity': '1'}], 'idempotency_key': 'reserve-002',
        })
    assert response.status_code == 403
    assert calls == []


def test_staff_can_enter_pending_market_sale(monkeypatch):
    enable(monkeypatch)
    set_context('staff')
    captured = {}

    async def rows(table, token, params, **kwargs):
        return empty_permissions(table, token, params, **kwargs)

    async def rpc(name, token, payload):
        captured.update(name=name, payload=payload)
        return {'sale_id': OTHER, 'status': 'pending', 'replayed': False}

    monkeypatch.setattr(users, 'query_rows', rows)
    monkeypatch.setattr(market_events, 'market_rpc', rpc)
    with TestClient(__import__('main').app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/market/events/{OTHER}/sales', json={
            'items': [{'product_id': OTHER, 'quantity': '1.250'}],
            'idempotency_key': 'sale-001',
        })
    assert response.status_code == 201
    assert response.json()['status'] == 'pending'
    assert captured == {
        'name': 'aamaz_record_market_sale',
        'payload': {
            'p_business_id': BUSINESS, 'p_event_id': OTHER,
            'p_items': [{'product_id': OTHER, 'quantity': '1.250'}],
            'p_idempotency_key': 'sale-001',
        },
    }


def test_staff_cannot_approve_market_sale(monkeypatch):
    enable(monkeypatch)
    set_context('staff')
    calls = []
    monkeypatch.setattr(market_events, 'market_rpc', lambda *args, **kwargs: calls.append(args))
    with TestClient(__import__('main').app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/market/sales/{OTHER}/review', json={
            'decision': 'approve', 'idempotency_key': 'review-001',
        })
    assert response.status_code == 403
    assert calls == []


def test_admin_approval_calls_separate_review_rpc(monkeypatch):
    enable(monkeypatch)
    set_context('admin')
    captured = {}

    async def rows(table, token, params, **kwargs):
        return empty_permissions(table, token, params, **kwargs)

    async def rpc(name, token, payload):
        captured.update(name=name, payload=payload)
        return {'sale_id': OTHER, 'status': 'approved', 'replayed': False}

    monkeypatch.setattr(users, 'query_rows', rows)
    monkeypatch.setattr(market_events, 'market_rpc', rpc)
    with TestClient(__import__('main').app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/market/sales/{OTHER}/review', json={
            'decision': 'approve', 'reason': 'Count checked', 'idempotency_key': 'review-002',
        })
    assert response.status_code == 200
    assert captured['name'] == 'aamaz_review_market_sale'
    assert captured['payload']['p_decision'] == 'approve'
    assert captured['payload']['p_reason'] == 'Count checked'


def test_owner_only_grants_and_revokes_market_event_access(monkeypatch):
    enable(monkeypatch)
    set_context('owner')
    calls = []

    async def rpc(name, token, payload):
        calls.append((name, payload))
        return {'membership_id': OTHER, 'granted': True}

    monkeypatch.setattr(market_events, 'market_rpc', rpc)
    with TestClient(__import__('main').app) as client:
        grant = client.request('POST', f'/api/business/{BUSINESS}/market/event-access', json={
            'membership_id': OTHER, 'reason': '  Event coverage  ',
        })
        revoke = client.request('POST', f'/api/business/{BUSINESS}/market/event-access/{OTHER}/revoke', json={
            'membership_id': OTHER, 'reason': 'Coverage ended',
        })
    assert grant.status_code == 201
    assert revoke.status_code == 200
    assert calls[0][1]['p_operation'] == 'grant'
    assert calls[0][1]['p_reason'] == 'Event coverage'
    assert calls[1][1]['p_operation'] == 'revoke'


def test_market_request_models_reject_duplicate_products_and_weak_rejections():
    with pytest.raises(ValidationError):
        market_events.MarketItemsRequest(items=[
            {'product_id': OTHER, 'quantity': '1'},
            {'product_id': OTHER, 'quantity': '2'},
        ], idempotency_key='duplicate')
    with pytest.raises(ValidationError):
        market_events.MarketSaleReview(decision='reject', reason=' ', idempotency_key='reject-1')
    event = market_events.MarketEventCreate(
        event_name=' Synthetic Event ', event_date=date(2026, 11, 15),
        venue=' ', idempotency_key=' event-key ',
    )
    assert event.event_name == 'Synthetic Event'
    assert event.venue is None
    assert event.idempotency_key == 'event-key'


def test_market_closeout_model_reconciles_cash_eftpos_fees_and_variance():
    balanced = market_events.MarketCloseoutRequest(
        reported_sales='100.00', cash_takings='40.00', eftpos_takings='60.00',
        eftpos_fees='1.50', close_reason='End of market', idempotency_key='closeout-1',
    )
    assert balanced.reported_sales - balanced.cash_takings - balanced.eftpos_takings == 0
    assert balanced.eftpos_takings - balanced.eftpos_fees == 58.50
    with pytest.raises(ValidationError, match='variance'):
        market_events.MarketCloseoutRequest(
            reported_sales='100.00', cash_takings='40.00', eftpos_takings='59.00',
            eftpos_fees='1.50', close_reason='End of market', idempotency_key='closeout-2',
        )
    variance = market_events.MarketCloseoutRequest(
        reported_sales='100.00', cash_takings='40.00', eftpos_takings='59.00',
        eftpos_fees='1.50', variance_reason='Till was short by one dollar',
        close_reason='End of market', idempotency_key='closeout-3',
    )
    assert variance.reported_sales - variance.cash_takings - variance.eftpos_takings == 1
    with pytest.raises(ValidationError, match='fees'):
        market_events.MarketCloseoutRequest(
            reported_sales='100.00', cash_takings='40.00', eftpos_takings='60.00',
            eftpos_fees='61.00', close_reason='End of market', idempotency_key='closeout-4',
        )


def test_only_owner_can_close_market_event_and_closeout_payload_is_decimal(monkeypatch):
    enable(monkeypatch)
    calls = []

    async def rows(table, token, params, **kwargs):
        return empty_permissions(table, token, params, **kwargs)

    async def rpc(name, token, payload):
        calls.append((name, payload))
        return {'reconciliation': {'id': OTHER, 'variance_amount': '1.00'}, 'replayed': False}

    monkeypatch.setattr(users, 'query_rows', rows)
    monkeypatch.setattr(market_events, 'market_rpc', rpc)
    with TestClient(__import__('main').app) as client:
        set_context('manager')
        denied = client.request('POST', f'/api/business/{BUSINESS}/market/events/{OTHER}/closeout', json={
            'reported_sales': '100.00', 'cash_takings': '40.00', 'eftpos_takings': '59.00',
            'eftpos_fees': '1.00', 'variance_reason': 'One dollar short',
            'close_reason': 'Close of day', 'idempotency_key': 'market-close-1',
        })
        set_context('owner')
        closed = client.request('POST', f'/api/business/{BUSINESS}/market/events/{OTHER}/closeout', json={
            'reported_sales': '100.00', 'cash_takings': '40.00', 'eftpos_takings': '59.00',
            'eftpos_fees': '1.00', 'variance_reason': 'One dollar short',
            'close_reason': 'Close of day', 'idempotency_key': 'market-close-1',
        })
    assert denied.status_code == 403
    assert closed.status_code == 200
    assert calls == [('aamaz_close_market_event', {
        'p_business_id': BUSINESS, 'p_event_id': OTHER,
        'p_reported_sales': '100.00', 'p_cash_takings': '40.00',
        'p_eftpos_takings': '59.00', 'p_eftpos_fees': '1.00',
        'p_variance_reason': 'One dollar short', 'p_close_reason': 'Close of day',
        'p_idempotency_key': 'market-close-1',
    })]


def test_market_grant_adds_only_required_view_permissions_and_respects_denials(monkeypatch):
    enable(monkeypatch)
    set_context('read_only')

    async def rows(table, token, params, **kwargs):
        if table == 'business_memberships':
            return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return [{'module_key': 'sales_markets', 'can_view': False}]
        if table == 'business_market_event_access_grants':
            return [{'id': 'active-grant'}]
        raise AssertionError(table)

    monkeypatch.setattr(users, 'query_rows', rows)
    from users import resolve_effective_permissions
    import asyncio
    permissions, _ = asyncio.run(resolve_effective_permissions(
        BUSINESS,
        {'user_id': '22222222-2222-4222-8222-222222222222', 'access_token': 'test-token'},
        {'role': 'read_only'}, OTHER,
    ))
    assert permissions['sales_markets']['can_view'] is False
    assert permissions['inventory_products']['can_view'] is True
    assert all(not permissions[module][f'can_{action}']
               for module in permissions for action in ('create', 'edit', 'delete', 'approve'))


def test_market_rpc_sanitizes_disabled_and_validation_errors(monkeypatch):
    enable(monkeypatch)
    class FakeResponse:
        status_code = 400
        def json(self): return {'code': '55000', 'message': 'do not leak internals'}
    class FakeClient:
        def __init__(self, **kwargs): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *args): pass
        async def post(self, *args, **kwargs): return FakeResponse()
    monkeypatch.setattr(market_events.httpx, 'AsyncClient', FakeClient)
    import asyncio
    with pytest.raises(HTTPException) as exc:
        asyncio.run(market_events.market_rpc('rpc', 'token', {}))
    assert exc.value.status_code == 503
    assert 'do not leak' not in exc.value.detail
