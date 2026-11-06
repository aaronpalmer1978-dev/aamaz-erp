import asyncio
from types import SimpleNamespace
from uuid import UUID

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials
import httpx


class TestClient:
    __test__ = False

    def __init__(self, app):
        self.app = app

    def __enter__(self):
        return self

    def __exit__(self, *args):
        pass

    def request(self, method, path, **kwargs):
        async def run():
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=self.app), base_url="http://test") as client:
                return await client.request(method, path, **kwargs)
        return asyncio.run(run())

    def get(self, path, **kwargs):
        return self.request("GET", path, **kwargs)

    def patch(self, path, **kwargs):
        return self.request("PATCH", path, **kwargs)

import auth
import main
import users
from users import ACTIONS, default_permissions

BUSINESS = '11111111-1111-4111-8111-111111111111'
USER = '22222222-2222-4222-8222-222222222222'
OTHER = '33333333-3333-4333-8333-333333333333'
ROLES = ('owner', 'admin', 'manager', 'staff', 'accountant', 'read_only')


def test_health_and_missing_auth():
    with TestClient(main.app) as client:
        assert client.get('/api/health').status_code == 200
        assert client.get('/api/auth/me').status_code == 401
        assert client.get(f'/api/business/{BUSINESS}/settings').status_code == 401


@pytest.mark.parametrize('role', ROLES)
def test_tenant_guard(role):
    context = {'memberships': [{'business_id': BUSINESS, 'role': role}]}
    assert auth.require_business_role(BUSINESS, {role}, context)['role'] == role
    with pytest.raises(HTTPException) as exc:
        auth.require_business_role(OTHER, set(ROLES), context)
    assert exc.value.status_code == 403


@pytest.mark.parametrize('role', ROLES)
def test_default_actions_are_restricted(role):
    permissions = default_permissions(role)
    for module, flags in permissions.items():
        for action in ACTIONS:
            if role == 'owner':
                assert flags[f'can_{action}'] is True
            elif role == 'admin' and action == 'edit':
                assert flags['can_edit'] is (module == 'business_configuration')
            elif action != 'view':
                assert flags[f'can_{action}'] is False
    assert all(not any(flags.values()) for flags in default_permissions('unknown').values())


@pytest.fixture(scope='module')
def key():
    return rsa.generate_private_key(public_exponent=65537, key_size=2048)


@pytest.mark.parametrize('change', [None, 'expired', 'audience', 'issuer', 'subject', 'missing_exp', 'role', 'signature'])
def test_jwt_validation(monkeypatch, key, change):
    import time
    claims = {'sub': USER, 'iss': 'https://supabase.invalid/auth/v1',
              'aud': 'authenticated', 'iat': int(time.time()) - 10,
              'exp': int(time.time()) + 600, 'role': 'authenticated'}
    if change == 'expired': claims['exp'] = int(time.time()) - 1
    if change == 'audience': claims['aud'] = 'wrong'
    if change == 'issuer': claims['iss'] = 'https://attacker.invalid'
    if change == 'subject': claims['sub'] = 'not-a-uuid'
    if change == 'missing_exp': del claims['exp']
    if change == 'role': claims['role'] = 'service_role'
    signing_key = rsa.generate_private_key(public_exponent=65537, key_size=2048) if change == 'signature' else key
    token = jwt.encode(claims, signing_key, algorithm='RS256')
    monkeypatch.setattr(auth, 'get_jwks_client', lambda url: SimpleNamespace(
        get_signing_key_from_jwt=lambda token: SimpleNamespace(key=key.public_key())))
    credentials = HTTPAuthorizationCredentials(scheme='Bearer', credentials=token)
    if change is None:
        assert asyncio.run(auth.get_current_user(credentials))['user_id'] == USER
    else:
        with pytest.raises(HTTPException) as exc:
            asyncio.run(auth.get_current_user(credentials))
        assert exc.value.status_code == (403 if change == 'role' else 401)


def set_context(role, tenant=BUSINESS):
    main.app.dependency_overrides[auth.get_current_user] = lambda: {
        'user_id': USER, 'email': 'user@example.com', 'access_token': 'test-token'}
    main.app.dependency_overrides[auth.get_current_business] = lambda: {
        'user_id': USER, 'memberships': [{'business_id': tenant, 'role': role, 'is_active': True}]}


@pytest.mark.parametrize('role', ROLES)
def test_settings_edit_role_boundary(monkeypatch, role):
    calls = []
    async def fake_rows(table, token, params, **kwargs):
        if table == 'business_memberships':
            return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return []
        raise AssertionError(table)
    async def fake_request(*args):
        calls.append(args)
        return {'business_id': BUSINESS}
    monkeypatch.setattr(users, 'query_rows', fake_rows)
    monkeypatch.setattr(main, 'settings_request', fake_request)
    set_context(role)
    with TestClient(main.app) as client:
        response = client.patch(f'/api/business/{BUSINESS}/settings', json={'invoice_prefix': 'TEST'})
    assert response.status_code == (200 if role in {'owner', 'admin'} else 403)
    assert bool(calls) == (role in {'owner', 'admin'})


def test_admin_explicitly_denied_settings_edit_is_rejected(monkeypatch):
    calls = []
    async def fake_rows(table, token, params, **kwargs):
        if table == 'business_memberships':
            return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return [{'module_key': 'business_configuration', 'can_view': True, 'can_edit': False}]
        raise AssertionError(table)
    async def fake_request(*args):
        calls.append(args)
        return {'business_id': BUSINESS}
    monkeypatch.setattr(users, 'query_rows', fake_rows)
    monkeypatch.setattr(main, 'settings_request', fake_request)
    set_context('admin')
    with TestClient(main.app) as client:
        response = client.patch(f'/api/business/{BUSINESS}/settings', json={'invoice_prefix': 'DENIED'})
    assert response.status_code == 403
    assert calls == []


@pytest.mark.parametrize('role', ['admin', 'manager', 'staff', 'accountant', 'read_only'])
def test_access_mutation_requires_owner(role):
    set_context(role)
    with TestClient(main.app) as client:
        response = client.patch(f'/api/business/{BUSINESS}/users/{OTHER}/role', json={'role': 'admin'})
    assert response.status_code == 403


def test_cross_business_owner_denied():
    set_context('owner', OTHER)
    with TestClient(main.app) as client:
        response = client.patch(f'/api/business/{BUSINESS}/users/{OTHER}/active', json={'is_active': False})
    assert response.status_code == 403


def test_service_key_absence_fails_closed():
    set_context('owner')
    with TestClient(main.app) as client:
        response = client.patch(f'/api/business/{BUSINESS}/users/{OTHER}/role', json={'role': 'admin'})
    assert response.status_code == 503


def test_owner_role_cannot_be_assigned_via_api():
    set_context('owner')
    with TestClient(main.app) as client:
        response = client.patch(f'/api/business/{BUSINESS}/users/{OTHER}/role', json={'role': 'owner'})
    assert response.status_code == 422


def test_other_profile_edit_requires_owner():
    set_context('admin')
    with TestClient(main.app) as client:
        response = client.patch(f'/api/business/{BUSINESS}/profiles/{OTHER}', json={'first_name': 'Test'})
    assert response.status_code == 403


def test_unknown_settings_fields_rejected():
    set_context('owner')
    with TestClient(main.app) as client:
        response = client.patch(f'/api/business/{BUSINESS}/settings', json={'business_id': OTHER})
    assert response.status_code == 422


def test_profile_patch_preserves_omitted_fields(monkeypatch):
    import user_profiles
    set_context('owner')
    captured = {}
    async def fake_request(*args, **kwargs):
        captured.update(kwargs['payload'])
        return [{'user_id': USER}]
    monkeypatch.setattr(user_profiles, 'request_profiles', fake_request)
    with TestClient(main.app) as client:
        assert client.patch(f'/api/business/{BUSINESS}/profiles/{USER}', json={'first_name': 'Test'}).status_code == 200
    assert captured == {'first_name': 'Test'}


@pytest.mark.parametrize('status_code', [200, 500])
def test_nonobject_rpc_response_fails_closed(monkeypatch, status_code):
    import access_management
    settings = auth.Settings(_env_file=None, supabase_url='https://supabase.invalid',
                             supabase_publishable_key='test', supabase_secret_key='test-secret')
    monkeypatch.setattr(access_management, 'get_settings', lambda: settings)
    class FakeClient:
        def __init__(self, **kwargs): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *args): pass
        async def post(self, *args, **kwargs):
            return SimpleNamespace(status_code=status_code, json=lambda: [])
    monkeypatch.setattr(access_management.httpx, 'AsyncClient', FakeClient)
    with pytest.raises(HTTPException) as exc:
        asyncio.run(access_management.privileged_rpc(UUID(BUSINESS), USER, 'member_role', {}))
    assert exc.value.status_code == 503


def test_empty_profile_patch_rejected():
    set_context('owner')
    with TestClient(main.app) as client:
        response = client.patch(f'/api/business/{BUSINESS}/profiles/{USER}', json={})
    assert response.status_code == 400
