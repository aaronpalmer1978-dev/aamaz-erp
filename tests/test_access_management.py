"""Role defaults and additive purchasing permissions."""
import asyncio

import auth
import main
import users
from access_management import PurchasingPermissionChange
from fastapi import HTTPException
from pydantic import ValidationError
import pytest

from test_security import BUSINESS, OTHER, USER, TestClient, set_context


def test_role_group_defaults_remain_the_baseline():
    owner = users.default_permissions('owner')['purchasing']
    admin = users.default_permissions('admin')['purchasing']
    manager = users.default_permissions('manager')['purchasing']
    staff = users.default_permissions('staff')['purchasing']

    assert all(owner.values())
    assert admin['can_view'] is True
    assert all(admin[f'can_{action}'] is False for action in ('create', 'edit', 'delete', 'approve'))
    assert admin['can_receive'] is False
    assert all(value is False for value in manager.values())
    assert all(value is False for value in staff.values())


@pytest.mark.parametrize(('granted', 'expected_status'), [(True, 200), (False, 403)])
def test_receive_action_requires_its_own_member_grant(monkeypatch, granted, expected_status):
    async def rows(table, token, params, **kwargs):
        if table == 'business_memberships':
            return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return [{'module_key': 'purchasing', 'can_view': True, 'can_create': True,
                     'can_edit': False, 'can_delete': False, 'can_approve': False,
                     'can_receive': granted}]
        raise AssertionError(f'unexpected table: {table}')

    monkeypatch.setattr(users, 'require_business_role', lambda *_args, **_kwargs: {'role': 'staff'})
    monkeypatch.setattr(users, 'query_rows', rows)
    user = {'access_token': 'synthetic', 'user_id': USER}
    business = {'business_id': BUSINESS}

    if granted:
        result = asyncio.run(users.require_module_action(
            BUSINESS, user, business, 'purchasing', 'receive',
        ))
        assert result['role'] == 'staff'
    else:
        with pytest.raises(HTTPException) as exc:
            asyncio.run(users.require_module_action(
                BUSINESS, user, business, 'purchasing', 'receive',
            ))
        assert exc.value.status_code == expected_status


def test_receive_action_is_not_valid_outside_purchasing(monkeypatch):
    user = {'access_token': 'synthetic', 'user_id': USER}
    with pytest.raises(HTTPException) as exc:
        asyncio.run(users.require_module_action(
            BUSINESS, user, {'business_id': BUSINESS}, 'sales_markets', 'receive',
        ))
    assert exc.value.status_code == 400


@pytest.mark.parametrize('role', ['staff', 'manager', 'accountant', 'read_only'])
def test_member_grant_adds_purchasing_actions_without_changing_role_defaults(monkeypatch, role):
    async def rows(table, token, params, **kwargs):
        assert table == 'business_member_permissions'
        return [{'module_key': 'purchasing', 'can_view': True, 'can_create': True,
                 'can_edit': False, 'can_delete': False, 'can_approve': True,
                 'can_receive': True}]

    monkeypatch.setattr(users, 'query_rows', rows)
    result = asyncio.run(users.resolve_effective_permissions(
        BUSINESS, {'access_token': 'synthetic'}, {'role': role}, OTHER,
    ))
    permissions, active_grants = result
    assert active_grants == []
    assert permissions['purchasing']['can_view'] is True
    assert permissions['purchasing']['can_create'] is True
    assert permissions['purchasing']['can_approve'] is False
    assert permissions['purchasing']['can_receive'] is True
    baseline = users.default_permissions(role)
    for module in baseline:
        if module != 'purchasing':
            assert permissions[module] == baseline[module]


@pytest.mark.parametrize('changes', [
    {'reason': '   '},
    {'reason': 'ok'},
    {'reason': 'x' * 501},
    {'can_approve': 'yes'},
    {'unexpected': True},
])
def test_purchasing_permission_request_is_strict_and_auditable(changes):
    payload = {'can_create': True, 'can_approve': False, 'can_receive': True,
               'reason': 'Coverage while owner away'}
    with pytest.raises(ValidationError):
        PurchasingPermissionChange(**(payload | changes))


def test_owner_can_save_additional_access_through_privileged_rpc(monkeypatch):
    set_context('owner')
    captured = {}

    async def rpc(business_id, actor_id, membership_id, request):
        captured.update(business_id=str(business_id), actor_id=actor_id,
                        membership_id=str(membership_id), body=request.model_dump())
        return {'membership_id': str(membership_id), 'changed': True}

    monkeypatch.setattr('access_management.privileged_purchasing_permission_rpc', rpc)
    request = {'can_create': True, 'can_approve': False, 'can_receive': True,
               'reason': 'Coverage during leave'}
    with TestClient(main.app) as client:
        response = client.request('PUT',
            f'/api/business/{BUSINESS}/users/{OTHER}/purchasing-permissions', json=request,
        )

    assert response.status_code == 200
    assert captured == {
        'business_id': BUSINESS,
        'actor_id': USER,
        'membership_id': OTHER,
        'body': request,
    }


@pytest.mark.parametrize('role', ['admin', 'manager', 'staff', 'accountant', 'read_only'])
def test_only_owner_can_manage_additional_purchasing_access(monkeypatch, role):
    set_context(role)

    async def unexpected(*args, **kwargs):
        raise AssertionError('Non-owner must be denied before privileged work')

    monkeypatch.setattr('access_management.privileged_purchasing_permission_rpc', unexpected)
    with TestClient(main.app) as client:
        response = client.request('PUT',
            f'/api/business/{BUSINESS}/users/{OTHER}/purchasing-permissions',
            json={'can_create': True, 'can_approve': False, 'can_receive': True,
                  'reason': 'Synthetic test'},
        )
    assert response.status_code == 403


def test_owner_can_read_only_the_selected_membership_grant(monkeypatch):
    set_context('owner')
    observed = {}

    async def rows(table, token, params, **kwargs):
        observed.update(table=table, token=token, params=params, kwargs=kwargs)
        return [{'can_create': True, 'can_approve': False, 'can_receive': True}]

    monkeypatch.setattr('access_management.query_rows', rows)
    with TestClient(main.app) as client:
        response = client.get(f'/api/business/{BUSINESS}/users/{OTHER}/purchasing-permissions')

    assert response.status_code == 200
    assert response.json() == {
        'membership_id': OTHER, 'can_create': True, 'can_approve': False, 'can_receive': True,
    }
    assert observed['table'] == 'business_member_permissions'
    assert observed['params']['business_id'] == f'eq.{BUSINESS}'
    assert observed['params']['membership_id'] == f'eq.{OTHER}'
    assert observed['params']['module_key'] == 'eq.purchasing'


def test_purchasing_permission_rpc_fails_closed_without_privileged_credentials(monkeypatch):
    settings = auth.Settings(
        _env_file=None, supabase_url='https://supabase.invalid',
        supabase_publishable_key='test-public-key', supabase_secret_key=None,
    )
    monkeypatch.setattr('access_management.get_settings', lambda: settings)
    with pytest.raises(HTTPException) as exc:
        asyncio.run(__import__('access_management').privileged_purchasing_permission_rpc(
            BUSINESS, USER, OTHER,
            PurchasingPermissionChange(
                can_create=True, can_approve=False, can_receive=True, reason='Synthetic test',
            ),
        ))
    assert exc.value.status_code == 503
