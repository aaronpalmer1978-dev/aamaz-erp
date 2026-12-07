from datetime import date
from uuid import UUID

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

import auth
import business_calendar
import main
import users
from test_security import BUSINESS, OTHER, TestClient, set_context

USER = '22222222-2222-4222-8222-222222222222'
VIEW_ID = '44444444-4444-4444-8444-444444444444'


def clear_context():
    main.app.dependency_overrides.pop(auth.get_current_user, None)
    main.app.dependency_overrides.pop(auth.get_current_business, None)


def test_calendar_models_reject_unknown_or_invalid_configuration():
    layer = business_calendar.CalendarLayerCreate(
        layer_key='market.deadlines', source_module='sales_markets', display_label=' Market deadlines '
    )
    assert layer.layer_key == 'market.deadlines'
    assert layer.display_label == 'Market deadlines'
    assert business_calendar.CalendarSavedViewCreate(
        view_name=' My view ',
        filters={'selected_layer_keys': ['market.deadlines'], 'location_ids': [OTHER]},
    ).view_name == 'My view'

    for data in (
        {'layer_key': 'Market Deadlines', 'source_module': 'sales_markets', 'display_label': 'X'},
        {'layer_key': 'sales_markets.events', 'source_module': 'new_module', 'display_label': 'X'},
    ):
        with pytest.raises(ValidationError):
            business_calendar.CalendarLayerCreate(**data)
    for filters in (
        {'selected_layer_keys': ['bad key']},
        {'selected_layer_keys': ['market.deadlines', 'market.deadlines']},
        {'location_ids': ['not-a-uuid']},
        {'grant_access': True},
    ):
        with pytest.raises(ValidationError):
            business_calendar.CalendarViewFilters(**filters)


def test_staff_can_save_private_view_but_payload_cannot_choose_user(monkeypatch):
    set_context('staff')
    async def permission_rows(table, token, params, **kwargs):
        if table == 'business_memberships':
            return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return []
        raise AssertionError(table)

    captured = {}
    async def fake_request(table, method, business_id, token, **kwargs):
        captured.update(table=table, method=method, business_id=str(business_id), token=token, **kwargs)
        payload = kwargs['payload']
        return [{
            'id': VIEW_ID, 'business_id': str(business_id), 'user_id': USER,
            'view_name': payload['view_name'], 'filters': payload['filters'],
            'created_at': '2026-12-07T10:00:00Z', 'updated_at': '2026-12-07T10:00:00Z',
        }]

    monkeypatch.setattr(users, 'query_rows', permission_rows)
    monkeypatch.setattr(business_calendar, 'calendar_request', fake_request)
    try:
        with TestClient(main.app) as client:
            response = client.request('POST', f'/api/business/{BUSINESS}/calendar/views', json={
                'view_name': 'My markets',
                'filters': {'selected_layer_keys': ['market.deadlines']},
            })
        assert response.status_code == 201
        assert response.json()['view']['user_id'] == USER
        assert captured['table'] == 'business_calendar_saved_views'
        assert captured['business_id'] == BUSINESS
        assert captured['token'] == 'test-token'
        assert captured['payload']['business_id'] == BUSINESS
        assert 'user_id' not in captured['payload']
    finally:
        clear_context()


def test_saved_view_list_is_filtered_to_authenticated_user(monkeypatch):
    set_context('staff')
    async def permission_rows(table, token, params, **kwargs):
        if table == 'business_memberships':
            return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return []
        raise AssertionError(table)

    captured = {}
    async def fake_request(table, method, business_id, token, **kwargs):
        captured.update(table=table, method=method, business_id=str(business_id), **kwargs)
        return [{'id': VIEW_ID, 'business_id': str(business_id), 'user_id': USER,
                 'view_name': 'Private', 'filters': {}, 'created_at': 'x', 'updated_at': 'x'}]

    monkeypatch.setattr(users, 'query_rows', permission_rows)
    monkeypatch.setattr(business_calendar, 'calendar_request', fake_request)
    try:
        with TestClient(main.app) as client:
            response = client.get(f'/api/business/{BUSINESS}/calendar/views')
        assert response.status_code == 200
        assert captured['params']['user_id'] == f'eq.{USER}'
        assert response.json()['views'][0]['user_id'] == USER
    finally:
        clear_context()


def test_staff_cannot_create_layer_without_existing_edit_permission(monkeypatch):
    set_context('staff')
    async def permission_rows(table, token, params, **kwargs):
        if table == 'business_memberships':
            return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return []
        raise AssertionError(table)

    async def unexpected(*args, **kwargs):
        raise AssertionError('Staff must be rejected before database mutation')

    monkeypatch.setattr(users, 'query_rows', permission_rows)
    monkeypatch.setattr(business_calendar, 'calendar_request', unexpected)
    try:
        with TestClient(main.app) as client:
            response = client.request('POST', f'/api/business/{BUSINESS}/calendar/layers', json={
                'layer_key': 'market.deadlines', 'source_module': 'sales_markets', 'display_label': 'Markets',
            })
        assert response.status_code == 403
    finally:
        clear_context()


def test_explicit_admin_edit_denial_blocks_layer_mutation(monkeypatch):
    set_context('admin')
    async def permission_rows(table, token, params, **kwargs):
        if table == 'business_memberships':
            return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return [{'module_key': 'business_configuration', 'can_view': True, 'can_edit': False}]
        raise AssertionError(table)

    async def unexpected(*args, **kwargs):
        raise AssertionError('Explicit permission denial must stop the database request')

    monkeypatch.setattr(users, 'query_rows', permission_rows)
    monkeypatch.setattr(business_calendar, 'calendar_request', unexpected)
    try:
        with TestClient(main.app) as client:
            response = client.patch(f'/api/business/{BUSINESS}/calendar/layers/{VIEW_ID}',
                                    json={'is_enabled': True})
        assert response.status_code == 403
    finally:
        clear_context()


def test_explicit_edit_without_view_denies_layer_create_and_update(monkeypatch):
    set_context('admin')
    calls = []

    async def permission_rows(table, token, params, **kwargs):
        if table == 'business_memberships':
            return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return [{'module_key': 'business_configuration', 'can_view': False, 'can_edit': True}]
        raise AssertionError(table)

    async def unexpected(*args, **kwargs):
        calls.append((args, kwargs))
        raise AssertionError('Edit without view must be rejected before database mutation')

    monkeypatch.setattr(users, 'query_rows', permission_rows)
    monkeypatch.setattr(business_calendar, 'calendar_request', unexpected)
    try:
        with TestClient(main.app) as client:
            created = client.request('POST', f'/api/business/{BUSINESS}/calendar/layers', json={
                'layer_key': 'market.edit-only', 'source_module': 'sales_markets',
                'display_label': 'Edit only',
            })
            updated = client.request('PATCH', f'/api/business/{BUSINESS}/calendar/layers/{VIEW_ID}',
                                     json={'is_enabled': True})
        assert created.status_code == 403
        assert updated.status_code == 403
        assert calls == []
    finally:
        clear_context()


def test_cross_tenant_api_call_is_denied_before_calendar_read(monkeypatch):
    set_context('owner')
    async def unexpected(*args, **kwargs):
        raise AssertionError('Cross-tenant request must not reach the calendar table')

    monkeypatch.setattr(business_calendar, 'calendar_request', unexpected)
    try:
        with TestClient(main.app) as client:
            response = client.get(f'/api/business/{OTHER}/calendar/layers')
        assert response.status_code == 403
    finally:
        clear_context()


def test_calendar_request_maps_rls_denial_without_leaking_database_details(monkeypatch):
    assert business_calendar.calendar_error(401, {'code': '42501'}).status_code == 403
    assert business_calendar.calendar_error(409, {'code': '23505'}).status_code == 409
    assert business_calendar.calendar_error(400, {'code': '23514', 'message': 'private table details'}).detail == \
        'Calendar configuration request rejected'


def test_source_module_denial_omits_events_before_calling_adapter(monkeypatch):
    set_context('staff')
    called = []
    async def permission_rows(table, token, params, **kwargs):
        if table == 'business_memberships':
            return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return [{'module_key': 'sales_markets', 'can_view': False}]
        raise AssertionError(table)

    async def fake_request(table, method, business_id, token, **kwargs):
        return [{'business_id': str(business_id), 'layer_key': 'market.deadlines',
                 'source_module': 'sales_markets', 'is_enabled': True}]

    async def adapter(**kwargs):
        called.append(kwargs)
        return []

    monkeypatch.setattr(users, 'query_rows', permission_rows)
    monkeypatch.setattr(business_calendar, 'calendar_request', fake_request)
    business_calendar.CALENDAR_SOURCE_ADAPTERS['sales_markets'] = adapter
    try:
        with TestClient(main.app) as client:
            response = client.get(f'/api/business/{BUSINESS}/calendar/events', params={
                'from': '2026-12-07T00:00:00Z', 'to': '2026-12-08T00:00:00Z',
            })
        assert response.status_code == 200
        assert response.json() == {'events': [], 'complete': True}
        assert called == []
    finally:
        business_calendar.CALENDAR_SOURCE_ADAPTERS.pop('sales_markets', None)
        clear_context()


def test_event_projection_forwards_actor_token_range_and_location_filter(monkeypatch):
    set_context('staff')
    async def permission_rows(table, token, params, **kwargs):
        if table == 'business_memberships':
            return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return []
        raise AssertionError(table)

    async def fake_request(table, method, business_id, token, **kwargs):
        if table == 'business_calendar_saved_views':
            return [{'id': VIEW_ID, 'business_id': str(business_id), 'user_id': USER,
                     'filters': {'selected_layer_keys': ['market.deadlines'],
                                 'location_ids': ['44444444-4444-4444-8444-444444444444']}}]
        assert table == 'business_calendar_layers'
        assert kwargs['params']['is_enabled'] == 'eq.true'
        return [{'business_id': str(business_id), 'layer_key': 'market.deadlines',
                 'source_module': 'sales_markets', 'is_enabled': True}]

    captured = {}
    async def adapter(**kwargs):
        captured.update(kwargs)
        return [{
            'layer_key': 'market.deadlines', 'source_module': 'sales_markets',
            'source_record_type': 'market.application', 'source_record_id': 'market-app-01',
            'source_event_key': 'submission_due', 'source_revision': 'rev-4',
            'event_type': 'market.submission_due', 'title': 'Synthetic deadline',
            'time_kind': 'instant', 'starts_at': '2026-12-07T10:00:00+08:00',
            'ends_at': '2026-12-07T10:15:00+08:00', 'source_timezone': 'Australia/Perth',
            'location_id': None, 'blocks_availability': False,
            'related_source_refs': [], 'href': '/markets/applications/market-app-01',
        }]

    monkeypatch.setattr(users, 'query_rows', permission_rows)
    monkeypatch.setattr(business_calendar, 'calendar_request', fake_request)
    business_calendar.CALENDAR_SOURCE_ADAPTERS['sales_markets'] = adapter
    try:
        with TestClient(main.app) as client:
            response = client.get(f'/api/business/{BUSINESS}/calendar/events', params={
                'from': '2026-12-07T00:00:00Z', 'to': '2026-12-08T00:00:00Z',
                'saved_view_id': VIEW_ID,
            })
        assert response.status_code == 200, response.text
        assert len(response.json()['events']) == 1
        assert response.json()['events'][0]['blocks_availability'] is False
        assert captured['business_id'] == UUID(BUSINESS)
        assert captured['actor_user_id'] == USER
        assert captured['caller_access_token'] == 'test-token'
        assert captured['allowed_layer_keys'] == ['market.deadlines']
        assert [str(value) for value in captured['location_ids']] == ['44444444-4444-4444-8444-444444444444']
    finally:
        business_calendar.CALENDAR_SOURCE_ADAPTERS.pop('sales_markets', None)
        clear_context()


def test_missing_enabled_source_adapter_fails_as_incomplete_calendar(monkeypatch):
    set_context('staff')
    async def permission_rows(table, token, params, **kwargs):
        if table == 'business_memberships':
            return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return []
        raise AssertionError(table)

    async def fake_request(table, method, business_id, token, **kwargs):
        return [{'business_id': str(business_id), 'layer_key': 'market.deadlines',
                 'source_module': 'sales_markets', 'is_enabled': True}]

    monkeypatch.setattr(users, 'query_rows', permission_rows)
    monkeypatch.setattr(business_calendar, 'calendar_request', fake_request)
    business_calendar.CALENDAR_SOURCE_ADAPTERS.pop('sales_markets', None)
    try:
        with TestClient(main.app) as client:
            response = client.get(f'/api/business/{BUSINESS}/calendar/events', params={
                'from': '2026-12-07', 'to': '2026-12-08',
            })
        assert response.status_code == 503
        assert response.json()['detail'] == 'Calendar event sources are incomplete'
    finally:
        clear_context()


def test_calendar_event_contract_rejects_naive_instants_open_redirect_and_mixed_ranges():
    with pytest.raises(ValidationError):
        business_calendar.CalendarEventV1(
            layer_key='market.deadlines', source_module='sales_markets',
            source_record_type='market.application', source_record_id='one', source_event_key='due',
            source_revision='r1', event_type='market.due', title='Due', time_kind='instant',
            starts_at='2026-12-07T10:00:00', ends_at='2026-12-07T11:00:00',
            blocks_availability=False,
        )
    with pytest.raises(ValidationError):
        business_calendar.CalendarEventV1(
            layer_key='market.deadlines', source_module='sales_markets',
            source_record_type='market.application', source_record_id='one', source_event_key='due',
            source_revision='r1', event_type='market.due', title='Due', time_kind='instant',
            starts_at='2026-12-07T10:00:00Z', ends_at='2026-12-07T11:00:00Z',
            blocks_availability=False, href='//attacker.invalid/path',
        )
    assert business_calendar.parse_calendar_boundary('2026-12-07') == date(2026, 12, 7)
    with pytest.raises(HTTPException) as exc:
        business_calendar.parse_calendar_range('2026-12-07', '2026-12-08T00:00:00Z')
    assert exc.value.status_code == 422
