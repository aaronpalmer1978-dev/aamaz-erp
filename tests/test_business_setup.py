from uuid import UUID

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

import auth
import business_setup
import main
from test_security import BUSINESS, OTHER, USER, TestClient, set_context


def synthetic_abn() -> str:
    """Create a checksum-valid synthetic test value without any real business data."""
    for prefix_number in range(1234567890, 1234568890):
        prefix = str(prefix_number)
        for check_digit in '0123456789':
            value = prefix + check_digit
            if business_setup.is_valid_abn(value):
                return value
    raise AssertionError('Unable to make a synthetic checksum-valid ABN')


def request_body(**overrides):
    return {
        'idempotency_key': '10000000-0000-0000-0000-000000000001',
        'legal_name': 'Synthetic First Business',
        'trading_name': 'Synthetic Shop',
        'country_code': 'AU',
        'currency_code': 'AUD',
        'timezone': 'Australia/Perth',
        'abn': None,
        'contact_email': 'owner@first.invalid',
        'contact_phone': None,
        'website': None,
        'address_line_1': None,
        'address_line_2': None,
        'suburb': 'Synthetic Suburb',
        'state_region': 'WA',
        'postcode': '6000',
        'registration_status': 'not_registered',
        'registration_effective_from': None,
        **overrides,
    }


def test_first_business_model_checks_country_fields_abn_and_gst_effective_date():
    valid = request_body(abn=synthetic_abn())
    assert business_setup.FirstBusinessCreate(**valid).registration_status == 'not_registered'
    assert business_setup.is_valid_abn(synthetic_abn())
    assert not business_setup.is_valid_abn('12345678901')

    for changes in (
        {'abn': '12345678901'},
        {'state_region': 'Australia'},
        {'timezone': 'Not/A_Timezone'},
        {'registration_status': 'registered', 'registration_effective_from': None},
        {'registration_status': 'not_registered', 'registration_effective_from': '2026-01-01'},
    ):
        with pytest.raises(ValidationError):
            business_setup.FirstBusinessCreate(**request_body(**changes))


def test_international_business_does_not_require_abn_or_au_gst_status():
    request = business_setup.FirstBusinessCreate(**request_body(
        country_code='NZ', currency_code='NZD', timezone='Pacific/Auckland',
        abn=None, state_region='Wellington', registration_status=None,
        registration_effective_from=None,
    ))
    assert request.country_code == 'NZ'
    assert request.abn is None


def test_first_business_creation_is_disabled_by_default(monkeypatch):
    settings = auth.Settings(_env_file=None, supabase_url='https://supabase.invalid',
        supabase_publishable_key='public', supabase_secret_key='secret',
        business_creation_enabled=False, temporary_access_enabled=False)
    monkeypatch.setattr(business_setup, 'get_settings', lambda: settings)
    set_context('owner')
    calls = []
    monkeypatch.setattr(business_setup, 'call_business_rpc', lambda *args, **kwargs: calls.append(args))
    with TestClient(main.app) as client:
        response = client.request('POST', '/api/onboarding/business', json=request_body())
    assert response.status_code == 404
    assert calls == []


def test_first_business_creation_uses_authenticated_actor_and_server_rpc(monkeypatch):
    settings = auth.Settings(_env_file=None, supabase_url='https://supabase.invalid',
        supabase_publishable_key='public', supabase_secret_key='server-only',
        business_creation_enabled=True, temporary_access_enabled=False)
    monkeypatch.setattr(business_setup, 'get_settings', lambda: settings)
    set_context('owner')
    captured = {}

    async def rpc(name, payload):
        captured.update(name=name, payload=payload)
        return {'status': 'created', 'business_id': OTHER, 'role': 'owner',
                'business_name': 'Synthetic Shop'}

    monkeypatch.setattr(business_setup, 'call_business_rpc', rpc)
    body = request_body(abn=synthetic_abn())
    with TestClient(main.app) as client:
        response = client.request('POST', '/api/onboarding/business', json=body)

    assert response.status_code == 201
    assert response.json() == {
        'status': 'created', 'business_id': OTHER,
        'business_name': 'Synthetic Shop', 'role': 'owner',
    }
    assert captured['name'] == 'aamaz_create_first_business'
    assert captured['payload']['p_actor_user_id'] == USER
    assert captured['payload']['p_contact_profile']['contact_email'] == 'owner@first.invalid'
    assert captured['payload']['p_gst_profile'] == {
        'registration_status': 'not_registered', 'registration_effective_from': None,
    }
    assert 'actor_user_id' not in captured['payload']


def test_profile_patch_uses_authorized_membership_and_preserves_partial_payload(monkeypatch):
    set_context('owner')
    calls = []

    async def allow_action(*args):
        calls.append(('permission', args[0], args[3], args[4]))

    async def rpc(name, payload):
        calls.append((name, payload))
        return {'status': 'updated', 'business_id': BUSINESS, 'fields_changed': ['trading_name']}

    monkeypatch.setattr(business_setup, 'require_module_action', allow_action)
    monkeypatch.setattr(business_setup, 'call_business_rpc', rpc)
    with TestClient(main.app) as client:
        response = client.patch(f'/api/business/{BUSINESS}/profile', json={'trading_name': 'Synthetic New Name'})
    assert response.status_code == 200
    assert calls[0] == ('permission', UUID(BUSINESS), 'business_configuration', 'edit')
    assert calls[1][0] == 'aamaz_update_business_profile'
    assert calls[1][1]['p_business_profile'] == {'trading_name': 'Synthetic New Name'}
    assert calls[1][1]['p_contact_profile'] == {}


def test_profile_patch_denies_staff_and_rejects_tax_activation_fields(monkeypatch):
    set_context('staff')

    async def deny(*args):
        raise HTTPException(status_code=403, detail='denied')

    monkeypatch.setattr(business_setup, 'require_module_action', deny)
    calls = []
    monkeypatch.setattr(business_setup, 'call_business_rpc', lambda *args, **kwargs: calls.append(args))
    with TestClient(main.app) as client:
        denied = client.patch(f'/api/business/{BUSINESS}/profile', json={'legal_name': 'No'} )
        tax_field = client.patch(f'/api/business/{BUSINESS}/profile', json={'gst_registered': True})
    assert denied.status_code == 403
    assert tax_field.status_code == 422
    assert calls == []


def test_profile_read_never_infers_tax_collection_from_legacy_flag(monkeypatch):
    set_context('owner')

    async def allow_view(*args):
        return None

    async def read_rows(table, token, params):
        if table == 'businesses':
            return [{'id': BUSINESS, 'legal_name': 'Synthetic Business', 'country_code': 'AU'}]
        if table == 'business_settings':
            return [{'business_id': BUSINESS, 'gst_registered': True}]
        return []

    monkeypatch.setattr(business_setup, 'require_module_view', allow_view)
    monkeypatch.setattr(business_setup, 'read_rows', read_rows)
    with TestClient(main.app) as client:
        response = client.get(f'/api/business/{BUSINESS}/profile')

    assert response.status_code == 200
    assert response.json()['tax_collection_enabled'] is False
    assert 'gst_registered' not in response.json()
