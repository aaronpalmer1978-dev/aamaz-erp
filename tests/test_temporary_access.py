"""Prototype integration checks; SQL/RLS execution is deliberately separate."""
import asyncio
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import httpx
import pytest
from fastapi import HTTPException
from pydantic import ValidationError

import auth
import main
import temporary_access
import users
from test_security import BUSINESS, OTHER, USER, TestClient, set_context

_read_database_feature_flag = users.is_temporary_access_enabled

NOW = datetime(2026, 11, 6, 12, tzinfo=timezone.utc)


def grant(**changes):
    row = {'id': OTHER, 'grant_kind': 'permission', 'temporary_role': None,
           'module_key': 'finance_accounting',
           'starts_at': (NOW - timedelta(minutes=1)).isoformat(),
           'expires_at': (NOW + timedelta(hours=1)).isoformat(), 'revoked_at': None}
    row.update(changes)
    return row


def payload(**changes):
    data = {'membership_id': OTHER, 'grant_kind': 'permission',
            'temporary_role': None, 'module_key': 'finance_accounting',
            'starts_at': NOW.isoformat(),
            'expires_at': (NOW + timedelta(days=1)).isoformat(), 'reason': 'Audit review'}
    data.update(changes)
    return data


def enable(monkeypatch, *, secret=None):
    settings = auth.Settings(_env_file=None, supabase_url='https://supabase.invalid',
                             supabase_publishable_key='test', supabase_secret_key=secret)
    for module in (auth, temporary_access, users):
        monkeypatch.setattr(module, 'get_settings', lambda: settings)
    async def enabled(_token=None):
        assert _token in {'test-token', 'synthetic'}
        return True
    monkeypatch.setattr(users, 'is_temporary_access_enabled', enabled)
    monkeypatch.setattr(temporary_access, 'is_temporary_access_enabled', enabled)


def test_feature_flag_read_without_caller_token_fails_closed(monkeypatch):
    settings = auth.Settings(_env_file=None, supabase_url='https://supabase.invalid',
                             supabase_publishable_key='test', supabase_secret_key=None)
    monkeypatch.setattr(users, 'get_settings', lambda: settings)
    class NoNetworkClient:
        def __init__(self, **kwargs):
            raise AssertionError('feature flag must fail closed without the authenticated caller token')
    monkeypatch.setattr(httpx, 'AsyncClient', NoNetworkClient)
    assert asyncio.run(_read_database_feature_flag(None)) is False


@pytest.mark.parametrize(('status', 'body', 'expected'), [
    (200, True, True),
    (200, False, False),
    (200, {'enabled': True}, False),
    (500, True, False),
])
def test_feature_flag_read_uses_authenticated_rpc_and_fails_closed(monkeypatch, status, body, expected):
    caller_token = 'synthetic-user-token'
    settings = auth.Settings(_env_file=None, supabase_url='https://supabase.invalid',
                             supabase_publishable_key='synthetic-publishable-key', supabase_secret_key=None)
    monkeypatch.setattr(users, 'get_settings', lambda: settings)
    observed = {}
    class FakeResponse:
        status_code = status
        def raise_for_status(self):
            if status >= 400:
                raise httpx.HTTPStatusError('synthetic failure', request=httpx.Request('POST', 'https://supabase.invalid'),
                                            response=httpx.Response(status))
        def json(self):
            return body
    class FakeClient:
        def __init__(self, **kwargs): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *args): pass
        async def post(self, url, **kwargs):
            observed.update(url=url, **kwargs)
            return FakeResponse()
    monkeypatch.setattr(httpx, 'AsyncClient', FakeClient)
    assert asyncio.run(_read_database_feature_flag(caller_token)) is expected
    assert observed['url'].endswith('/rest/v1/rpc/aamaz_temporary_access_is_enabled')
    assert observed['headers']['apikey'] == 'synthetic-publishable-key'
    assert observed['headers']['Authorization'] == f'Bearer {caller_token}'
    assert observed['json'] == {}


@pytest.mark.parametrize('path,method', [('', 'GET'), ('', 'POST')])
def test_disabled_routes_fail_closed(monkeypatch, path, method):
    set_context('owner')
    async def disabled(_token=None):
        return False
    monkeypatch.setattr(temporary_access, 'is_temporary_access_enabled', disabled)
    with TestClient(main.app) as client:
        response = client.request(method, f'/api/business/{BUSINESS}/temporary-access{path}', json=payload())
    assert response.status_code == 503


def test_disabled_feature_allows_only_owner_audited_revoke(monkeypatch):
    set_context('owner')
    async def disabled(_token=None):
        return False
    monkeypatch.setattr(temporary_access, 'is_temporary_access_enabled', disabled)
    observed = []
    async def rpc(business_id, actor_id, operation, body):
        observed.append((str(business_id), actor_id, operation, body))
        return {'id': OTHER, 'revoked': True}
    monkeypatch.setattr(temporary_access, 'temporary_rpc', rpc)
    with TestClient(main.app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/temporary-access/{OTHER}/revoke')
    assert response.status_code == 200
    assert observed == [(BUSINESS, USER, 'revoke', {'grant_id': OTHER})]

    # The disabled-state exception does not grant management access to other roles
    # or to an Owner acting across a different business.
    for role, business in [('admin', BUSINESS), ('manager', BUSINESS), ('staff', BUSINESS),
                           ('accountant', BUSINESS), ('read_only', BUSINESS), ('owner', OTHER)]:
        set_context(role, OTHER if business == OTHER else BUSINESS)
        with TestClient(main.app) as client:
            denied = client.request('POST', f'/api/business/{BUSINESS}/temporary-access/{OTHER}/revoke')
        assert denied.status_code == 403
    assert len(observed) == 1


def test_temporary_access_route_uses_database_flag_rpc(monkeypatch):
    """The API route must enforce the same disabled state that database RLS sees."""
    set_context('owner')
    settings = auth.Settings(_env_file=None, supabase_url='https://supabase.invalid',
                             supabase_publishable_key='synthetic-publishable-key',
                             supabase_secret_key=None)
    monkeypatch.setattr(users, 'get_settings', lambda: settings)
    monkeypatch.setattr(temporary_access, 'is_temporary_access_enabled', _read_database_feature_flag)
    observed = {}

    class FakeResponse:
        status_code = 200

        def raise_for_status(self):
            pass

        def json(self):
            return False

    class FakeClient:
        def __init__(self, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            pass

        async def post(self, url, **kwargs):
            observed.update(url=url, **kwargs)
            return FakeResponse()

    # Replace only the backend helper's HTTP client; keep the ASGI test client real.
    monkeypatch.setattr(users, 'httpx', SimpleNamespace(AsyncClient=FakeClient))
    with TestClient(main.app) as client:
        response = client.get(f'/api/business/{BUSINESS}/temporary-access')

    assert response.status_code == 503
    assert observed['url'].endswith('/rest/v1/rpc/aamaz_temporary_access_is_enabled')
    assert observed['headers']['apikey'] == 'synthetic-publishable-key'
    assert observed['headers']['Authorization'] == 'Bearer test-token'
    assert observed['json'] == {}


@pytest.mark.parametrize('role', ['admin', 'manager', 'staff', 'accountant', 'read_only'])
@pytest.mark.parametrize('path,method', [('', 'GET'), ('', 'POST'), (f'/{OTHER}/revoke', 'POST')])
def test_management_stays_owner_only(monkeypatch, role, path, method):
    enable(monkeypatch)
    set_context(role)
    with TestClient(main.app) as client:
        response = client.request(method, f'/api/business/{BUSINESS}/temporary-access{path}', json=payload())
    assert response.status_code == 403


@pytest.mark.parametrize('path,method', [('', 'GET'), ('', 'POST'), (f'/{OTHER}/revoke', 'POST')])
def test_other_business_owner_cannot_manage(monkeypatch, path, method):
    enable(monkeypatch)
    set_context('owner', OTHER)
    with TestClient(main.app) as client:
        response = client.request(method, f'/api/business/{BUSINESS}/temporary-access{path}', json=payload())
    assert response.status_code == 403


def test_enabled_route_requires_auth(monkeypatch):
    enable(monkeypatch)
    with TestClient(main.app) as client:
        assert client.get(f'/api/business/{BUSINESS}/temporary-access').status_code == 401


def test_default_permissions_do_not_query_missing_table(monkeypatch):
    set_context('staff')
    calls = []
    async def rows(table, *args, **kwargs):
        calls.append(table)
        if table == 'business_memberships': return [{'id': OTHER}]
        if table == 'business_member_permissions': return []
        raise AssertionError('Temporary table queried while disabled')
    monkeypatch.setattr(users, 'query_rows', rows)
    with TestClient(main.app) as client:
        response = client.get(f'/api/business/{BUSINESS}/permissions/me')
    assert response.status_code == 200
    assert response.json()['temporary_grants'] == []
    assert response.json()['temporary_access_enabled'] is False
    assert calls == ['business_memberships', 'business_member_permissions']


@pytest.mark.parametrize('changes', [
    {'expires_at': NOW.isoformat()},
    {'starts_at': (NOW + timedelta(seconds=1)).isoformat()},
    {'revoked_at': NOW.isoformat()},
    {'starts_at': 'invalid'},
    {'starts_at': '2026-11-06T11:00:00'},
    {'expires_at': None},
    {'expires_at': (NOW + timedelta(days=31)).isoformat()},
    {'module_key': 'unknown'},
    {'module_key': []},
    {'grant_kind': 'role', 'temporary_role': 'owner', 'module_key': None},
    {'grant_kind': 'role', 'temporary_role': [], 'module_key': None},
])
def test_invalid_inactive_or_revoked_grants_add_nothing(changes):
    permissions = users.default_permissions('read_only')
    before = users.default_permissions('read_only')
    assert users.apply_temporary_view_grants(permissions, [grant(**changes)], NOW) == []
    assert permissions == before


@pytest.mark.parametrize('row', [grant(starts_at=NOW.isoformat()),
                                  grant(grant_kind='role', temporary_role='admin', module_key=None)])
def test_valid_grant_only_adds_views(row):
    permissions = users.default_permissions('read_only')
    assert users.apply_temporary_view_grants(permissions, [row], NOW) == [row]
    assert permissions['finance_accounting']['can_view'] is True
    for flags in permissions.values():
        assert all(flags[f'can_{action}'] is False for action in ('create', 'edit', 'delete', 'approve'))


def test_expiry_restores_permanent_denial_without_scheduler():
    row = grant()
    permissions = users.default_permissions('read_only')
    users.apply_temporary_view_grants(permissions, [row], NOW)
    assert permissions['finance_accounting']['can_view'] is True
    fresh = users.default_permissions('read_only')
    assert users.apply_temporary_view_grants(fresh, [row], datetime.fromisoformat(row['expires_at'])) == []
    assert fresh['finance_accounting']['can_view'] is False


@pytest.mark.parametrize('changes', [
    {'reason': '   '},
    {'starts_at': '2026-11-06T12:00:00'},
    {'expires_at': NOW.isoformat()},
    {'expires_at': (NOW + timedelta(days=30, seconds=1)).isoformat()},
    {'grant_kind': 'role', 'temporary_role': 'owner', 'module_key': None},
    {'grant_kind': 'role', 'temporary_role': 'admin'},
    {'module_key': None},
])
def test_bad_request_shape_or_window_rejected(changes):
    with pytest.raises(ValidationError):
        temporary_access.TemporaryGrant(**payload(**changes))


def test_owner_request_passes_verified_actor_and_normalized_payload(monkeypatch):
    enable(monkeypatch)
    set_context('owner')
    captured = {}
    async def rpc(business_id, actor_id, operation, body):
        captured.update(actor=actor_id, operation=operation, body=body, business=str(business_id))
        return {'id': OTHER}
    monkeypatch.setattr(temporary_access, 'temporary_rpc', rpc)
    with TestClient(main.app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/temporary-access',
                                  json=payload(reason='  Audit review  '))
    assert response.status_code == 201
    assert captured['actor'] == USER
    assert captured['business'] == BUSINESS
    assert captured['operation'] == 'grant'
    assert captured['body']['reason'] == 'Audit review'


def test_missing_service_secret_never_calls_management_rpc(monkeypatch):
    enable(monkeypatch)
    set_context('owner')
    with TestClient(main.app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/temporary-access', json=payload())
    assert response.status_code == 503


@pytest.mark.parametrize('status', [200, 500])
def test_malformed_rpc_response_is_sanitized(monkeypatch, status):
    enable(monkeypatch, secret='test-server-key')
    class FakeClient:
        def __init__(self, **kwargs): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *args): pass
        async def post(self, *args, **kwargs):
            return SimpleNamespace(status_code=status, json=lambda: [])
    monkeypatch.setattr(httpx, 'AsyncClient', FakeClient)
    with pytest.raises(HTTPException) as exc:
        asyncio.run(temporary_access.temporary_rpc(BUSINESS, USER, 'grant', {}))
    assert exc.value.status_code == 503


@pytest.mark.parametrize('role', ['read_only', 'owner'])
def test_enabled_permission_resolution_is_tenant_scoped_and_preserves_role(monkeypatch, role):
    enable(monkeypatch)
    set_context(role)
    monkeypatch.setattr(users, 'datetime', SimpleNamespace(now=lambda zone: NOW,
                                                         fromisoformat=datetime.fromisoformat))
    observed = []
    async def rows(table, token, params, **kwargs):
        observed.append((table, params))
        if table == 'business_memberships': return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return [{'module_key': 'finance_accounting', 'can_view': False}]
        if table == 'business_temporary_access': return [grant()]
        raise AssertionError(table)
    monkeypatch.setattr(users, 'query_rows', rows)
    with TestClient(main.app) as client:
        response = client.get(f'/api/business/{BUSINESS}/permissions/me')
    assert response.status_code == 200
    body = response.json()
    assert body['role'] == role
    # A saved explicit deny takes precedence over a temporary grant.
    assert body['permissions']['finance_accounting']['can_view'] is (role == 'owner')
    assert body['permissions']['finance_accounting']['can_edit'] is (role == 'owner')
    assert body['temporary_access_enabled'] is True
    params = observed[-1][1]
    assert params['business_id'] == f'eq.{BUSINESS}'
    assert params['membership_id'] == f'eq.{OTHER}'
    assert params['revoked_at'] == 'is.null'


def test_temporary_admin_view_does_not_authorize_settings_write(monkeypatch):
    enable(monkeypatch)
    set_context('read_only')
    async def rows(table, token, params, **kwargs):
        if table == 'business_memberships':
            return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return []
        if table == 'business_temporary_access':
            return [grant(grant_kind='role', temporary_role='admin', module_key=None)]
        raise AssertionError(table)
    monkeypatch.setattr(users, 'query_rows', rows)
    with TestClient(main.app) as client:
        response = client.patch(f'/api/business/{BUSINESS}/settings', json={'invoice_prefix': 'TEST'})
    assert response.status_code == 403


@pytest.mark.parametrize('grant_changes', [
    {},
    {'starts_at': (NOW + timedelta(minutes=1)).isoformat()},
    {'expires_at': NOW.isoformat()},
    {'revoked_at': NOW.isoformat()},
])
def test_settings_read_requires_effective_business_configuration_view(monkeypatch, grant_changes):
    enable(monkeypatch)
    set_context('read_only')
    monkeypatch.setattr(users, 'datetime', SimpleNamespace(now=lambda zone: NOW,
                                                          fromisoformat=datetime.fromisoformat))
    grant_row = grant(module_key='business_configuration', **grant_changes)
    async def rows(table, token, params, **kwargs):
        if table == 'business_memberships': return [{'id': OTHER}]
        if table == 'business_member_permissions': return []
        if table == 'business_temporary_access': return [grant_row]
        raise AssertionError(table)
    calls = []
    async def settings_request(*args):
        calls.append(args)
        return {'business_id': BUSINESS}
    monkeypatch.setattr(users, 'query_rows', rows)
    monkeypatch.setattr(main, 'settings_request', settings_request)
    with TestClient(main.app) as client:
        response = client.get(f'/api/business/{BUSINESS}/settings')
    allowed = grant_changes == {}
    assert response.status_code == (200 if allowed else 403)
    assert bool(calls) is allowed


def test_staff_and_accountant_keep_existing_business_settings_read_access(monkeypatch):
    for role in ('staff', 'accountant'):
        set_context(role)
        async def rows(table, token, params, **kwargs):
            if table == 'business_memberships': return [{'id': OTHER}]
            if table == 'business_member_permissions': return []
            raise AssertionError('Temporary table must not be read while disabled')
        calls = []
        async def settings_request(*args):
            calls.append(args)
            return {'business_id': BUSINESS}
        monkeypatch.setattr(users, 'query_rows', rows)
        monkeypatch.setattr(main, 'settings_request', settings_request)
        with TestClient(main.app) as client:
            response = client.get(f'/api/business/{BUSINESS}/settings')
        assert response.status_code == 200
        assert len(calls) == 1


def test_explicit_view_deny_blocks_temporary_settings_grant(monkeypatch):
    enable(monkeypatch)
    set_context('read_only')
    calls = []
    async def rows(table, token, params, **kwargs):
        if table == 'business_memberships': return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return [{'module_key': 'business_configuration', 'can_view': False}]
        if table == 'business_temporary_access': return [grant(module_key='business_configuration')]
        raise AssertionError(table)
    async def settings_request(*args):
        calls.append(args)
        return {'business_id': BUSINESS}
    monkeypatch.setattr(users, 'query_rows', rows)
    monkeypatch.setattr(main, 'settings_request', settings_request)
    with TestClient(main.app) as client:
        response = client.get(f'/api/business/{BUSINESS}/settings')
    assert response.status_code == 403
    assert calls == []
