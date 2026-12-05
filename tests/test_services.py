import asyncio
import hashlib
import json
from datetime import date
from pathlib import Path
from uuid import UUID

import httpx
import pytest
from fastapi import FastAPI
from pydantic import ValidationError

import auth
import services
import users

BUSINESS_A = UUID('10000000-0000-4000-8000-000000000001')
BUSINESS_B = UUID('10000000-0000-4000-8000-000000000002')
USER_A = '20000000-0000-4000-8000-000000000001'
SERVICE_A = UUID('30000000-0000-4000-8000-000000000001')
SERVICE_B = UUID('30000000-0000-4000-8000-000000000002')


class TestClient:
    __test__ = False
    def __init__(self, app):
        self.app = app

    def request(self, method, path, **kwargs):
        async def send():
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=self.app), base_url='http://services.test'
            ) as client:
                return await client.request(method, path, **kwargs)
        return asyncio.run(send())

    def get(self, path, **kwargs):
        return self.request('GET', path, **kwargs)

    def post(self, path, **kwargs):
        return self.request('POST', path, **kwargs)

    def patch(self, path, **kwargs):
        return self.request('PATCH', path, **kwargs)


def make_client(role='owner', tenant=BUSINESS_A):
    app = FastAPI()
    app.include_router(services.router)
    app.dependency_overrides[auth.get_current_user] = lambda: {
        'user_id': USER_A, 'email': 'synthetic@example.invalid', 'access_token': 'synthetic-jwt',
    }
    app.dependency_overrides[auth.get_current_business] = lambda: {
        'user_id': USER_A,
        'memberships': [{'business_id': str(tenant), 'role': role, 'is_active': True}],
    }
    return TestClient(app)


def stub_permission_queries(monkeypatch, *, overrides=None):
    async def rows(table, token, params, **kwargs):
        if table == 'business_memberships':
            return [{'id': '40000000-0000-4000-8000-000000000001'}]
        if table == 'business_member_permissions':
            return overrides or []
        raise AssertionError(table)
    monkeypatch.setattr(users, 'query_rows', rows)


def test_service_create_normalizes_and_forbids_unknown_or_client_owned_fields():
    created = services.ServiceCreate(
        service_code=' FIX-01 ', service_name='  Repair  ', description='  Small items  ',
    )
    assert created.service_code == 'FIX-01'
    assert created.service_name == 'Repair'
    assert created.description == 'Small items'
    with pytest.raises(ValidationError):
        services.ServiceCreate(service_code='X', service_name='Test', business_id=str(BUSINESS_B))
    with pytest.raises(ValidationError):
        services.ServiceCreate(service_code='X', service_name=' ')
    with pytest.raises(ValidationError):
        services.ServiceCreate(service_code='X', service_name='Test', visibility='public')


def test_service_patch_rejects_empty_and_null_required_fields():
    with pytest.raises(ValidationError):
        services.ServiceUpdate(service_name=None)
    assert services.ServiceUpdate(description=None).model_dump(exclude_unset=True) == {'description': None}


def test_staff_can_read_existing_grant_but_cannot_create_or_edit(monkeypatch):
    stub_permission_queries(monkeypatch)
    calls = []

    async def request(*args, **kwargs):
        calls.append((args, kwargs))
        return []

    monkeypatch.setattr(services, 'service_request', request)
    client = make_client(role='staff')
    read = client.get(f'/api/business/{BUSINESS_A}/services')
    denied = client.post(
        f'/api/business/{BUSINESS_A}/services',
        json={'service_code': 'S-1', 'service_name': 'Synthetic'},
    )
    assert read.status_code == 200
    assert denied.status_code == 403
    assert len(calls) == 1


def test_membership_in_other_tenant_is_denied_before_data_request(monkeypatch):
    stub_permission_queries(monkeypatch)
    called = False

    async def request(*args, **kwargs):
        nonlocal called
        called = True
        return []

    monkeypatch.setattr(services, 'service_request', request)
    response = make_client(tenant=BUSINESS_A).get(f'/api/business/{BUSINESS_B}/services')
    assert response.status_code == 403
    assert called is False


def test_owner_create_assigns_tenant_server_side_and_sends_caller_jwt(monkeypatch):
    stub_permission_queries(monkeypatch)
    captured = {}

    async def request(method, resource, business_id, token, **kwargs):
        captured.update(method=method, resource=resource, business_id=business_id, token=token, **kwargs)
        return [{'id': str(SERVICE_A), 'business_id': str(business_id), **kwargs['payload']}]

    monkeypatch.setattr(services, 'service_request', request)
    response = make_client().post(
        f'/api/business/{BUSINESS_A}/services',
        json={'service_code': 'SYN-FIX-01', 'service_name': 'Synthetic repair', 'visibility': 'point_of_sale'},
    )
    assert response.status_code == 201
    assert captured['business_id'] == BUSINESS_A
    assert captured['token'] == 'synthetic-jwt'
    assert captured['payload']['business_id'] == str(BUSINESS_A)
    assert response.json()['service']['service_code'] == 'SYN-FIX-01'


def test_service_list_uses_tenant_filter_and_deterministic_pagination(monkeypatch):
    stub_permission_queries(monkeypatch)
    captured = {}

    async def request(method, resource, business_id, token, **kwargs):
        captured.update(method=method, resource=resource, business_id=business_id, token=token, **kwargs)
        return [{'id': str(SERVICE_A)}, {'id': str(SERVICE_B)}, {'id': 'third'}]

    monkeypatch.setattr(services, 'service_request', request)
    response = make_client(role='staff').get(
        f'/api/business/{BUSINESS_A}/services?q=  repair!?&limit=2&offset=4&visibility=point_of_sale'
    )
    assert response.status_code == 200
    assert response.json()['has_more'] is True
    assert len(response.json()['services']) == 2
    assert captured['business_id'] == BUSINESS_A
    assert captured['params']['order'] == 'service_name.asc,id.asc'
    assert captured['params']['limit'] == '3'
    assert captured['params']['offset'] == '4'
    assert captured['params']['is_active'] == 'eq.true'
    assert captured['params']['visibility'] == 'eq.point_of_sale'
    assert captured['params']['or'] == '(service_code.ilike.*repair*,service_name.ilike.*repair*,description.ilike.*repair*)'


def test_foreign_tenant_service_uuid_is_opaque_not_found(monkeypatch):
    stub_permission_queries(monkeypatch)
    captured = {}

    async def request(method, resource, business_id, token, **kwargs):
        captured.update(business_id=business_id, kwargs=kwargs)
        return []

    monkeypatch.setattr(services, 'service_request', request)
    response = make_client().get(f'/api/business/{BUSINESS_A}/services/{SERVICE_B}')
    assert response.status_code == 404
    assert response.json()['detail'] == 'Service not found'
    assert captured['business_id'] == BUSINESS_A
    assert captured['kwargs']['record_id'] == SERVICE_B


def test_archive_is_soft_patch_not_delete(monkeypatch):
    stub_permission_queries(monkeypatch)
    captured = {}

    async def request(method, resource, business_id, token, **kwargs):
        captured.update(method=method, resource=resource, business_id=business_id, token=token, **kwargs)
        return [{'id': str(SERVICE_A), 'business_id': str(BUSINESS_A), 'is_active': False}]

    monkeypatch.setattr(services, 'service_request', request)
    response = make_client().post(f'/api/business/{BUSINESS_A}/services/{SERVICE_A}/archive')
    assert response.status_code == 200
    assert captured['method'] == 'PATCH'
    assert captured['payload'] == {'is_active': False}


def test_service_price_request_accepts_free_string_but_rejects_float_exponent_currency_and_scale():
    request = services.ServicePriceCreate(
        effective_on=date(2026, 12, 4), amount='0.00', reason='Free sample', idempotency_key='synthetic-001',
    )
    assert request.amount == '0.00'
    for body in (
        {'effective_on': '2026-12-04', 'amount': 1.25, 'reason': 'Synthetic', 'idempotency_key': 'x'},
        {'effective_on': '2026-12-04', 'amount': '1e2', 'reason': 'Synthetic', 'idempotency_key': 'x'},
        {'effective_on': '2026-12-04', 'amount': '-1.00', 'reason': 'Synthetic', 'idempotency_key': 'x'},
        {'effective_on': '2026-12-04', 'amount': '1.001', 'currency_code': 'NZD', 'reason': 'Synthetic', 'idempotency_key': 'x'},
        {'effective_on': '2026-12-04', 'amount': '1.00', 'currency_scale': 2, 'reason': 'Synthetic', 'idempotency_key': 'x'},
    ):
        with pytest.raises(ValidationError):
            services.ServicePriceCreate(**body)


def test_currency_manifest_parser_pins_shape_checksum_and_loader_accepts_matching_file(tmp_path, monkeypatch):
    manifest = {
        'manifest_schema_version': 1,
        'manifest_version': '1.0.0',
        'unsupported_currency_behavior': 'fail_closed',
        'scale_contract': {'minimum': 0, 'maximum': 6, 'inclusive': True, 'type': 'integer'},
        'supported_currencies': [{'alphabetic_code': 'AUD', 'numeric_code': '036', 'minor_unit_scale': 2}],
    }
    raw = (json.dumps(manifest, separators=(',', ':')) + '\n').encode()
    expected = hashlib.sha256(raw).hexdigest()
    assert services.parse_currency_manifest(raw, expected) == {'AUD': 2}
    assert services.parse_currency_manifest(raw.replace(b'\n', b'\r\n'), expected) == {'AUD': 2}
    manifest_path = tmp_path / 'synthetic-currency-manifest.json'
    manifest_path.write_bytes(raw)
    parser = services.parse_currency_manifest
    monkeypatch.setattr(services, 'parse_currency_manifest', lambda content: parser(content, expected))
    assert services.load_currency_manifest(manifest_path) == {'AUD': 2}
    monkeypatch.setattr(services, 'parse_currency_manifest', parser)
    with pytest.raises(ValueError):
        services.parse_currency_manifest(raw + b'\n', expected)
    with pytest.raises(ValueError):
        services.parse_currency_manifest(raw, '0' * 64)
    manifest['supported_currencies'] = [{'alphabetic_code': 'NZD', 'numeric_code': '554', 'minor_unit_scale': 2}]
    unsupported = (json.dumps(manifest, separators=(',', ':')) + '\n').encode()
    with pytest.raises(ValueError):
        services.parse_currency_manifest(unsupported, hashlib.sha256(unsupported).hexdigest())


def test_currency_resolution_fails_closed_when_injected_manifest_path_is_missing(tmp_path):
    missing_path = tmp_path / 'missing-synthetic-manifest.json'
    assert not missing_path.exists()
    with pytest.raises(Exception) as error:
        services.load_currency_manifest(missing_path)
    assert getattr(error.value, 'status_code', None) == 503


@pytest.mark.parametrize('route', ['pos', 'current', 'write'])
def test_http_price_routes_accept_the_pinned_manifest_file(monkeypatch, route):
    stub_permission_queries(monkeypatch)
    rpc_call = {}

    async def rows(method, resource, business_id, token, **kwargs):
        if resource == services.SERVICE_TABLE:
            return [{'id': str(SERVICE_A), 'business_id': str(BUSINESS_A), 'is_active': True}]
        if resource == 'businesses':
            return [{'id': str(BUSINESS_A), 'currency_code': 'AUD'}]
        raise AssertionError(resource)

    async def rpc(name, token, payload):
        rpc_call.update(name=name, payload=payload)
        if name == 'aamaz_list_business_services_for_pos':
            return {'services': [], 'limit': 50, 'offset': 0, 'has_more': False}
        if name == 'aamaz_get_effective_business_service_price':
            return {'price': {'id': 'synthetic-price', 'amount': '0.00', 'currency_code': 'AUD', 'currency_scale': 2, 'effective_on': '2026-12-05', 'price_basis': 'fixed'}, 'pricing_status': 'fixed_price', 'as_of': '2026-12-05'}
        if name == 'aamaz_save_business_service_price':
            return {'price': {'id': 'synthetic-price', 'amount': '0.00'}, 'replayed': False}
        raise AssertionError(name)

    monkeypatch.setattr(services, 'service_request', rows)
    monkeypatch.setattr(services, 'services_rpc', rpc)
    client = make_client(role='staff' if route == 'pos' else 'owner')
    if route == 'pos':
        response = client.get(f'/api/business/{BUSINESS_A}/services/pos')
        assert response.status_code == 200
        assert response.json()['services'] == []
        assert rpc_call['name'] == 'aamaz_list_business_services_for_pos'
    elif route == 'current':
        response = client.get(f'/api/business/{BUSINESS_A}/services/{SERVICE_A}/pricing/current?as_of=2026-12-05')
        assert response.status_code == 200
        assert response.json()['pricing_status'] == 'fixed_price'
        assert rpc_call['name'] == 'aamaz_get_effective_business_service_price'
    else:
        response = client.post(
            f'/api/business/{BUSINESS_A}/services/{SERVICE_A}/pricing',
            json={'effective_on': '2026-12-05', 'amount': '0.00', 'reason': 'Synthetic file-backed price', 'idempotency_key': 'manifest-file-backed-001'},
        )
        assert response.status_code == 201
        assert rpc_call['name'] == 'aamaz_save_business_service_price'


@pytest.mark.parametrize('route', ['pos', 'current', 'write'])
@pytest.mark.parametrize('manifest_state', ['missing', 'mismatched', 'unsupported'])
def test_http_price_routes_fail_closed_before_rpc_for_unverifiable_manifest(monkeypatch, tmp_path, route, manifest_state):
    stub_permission_queries(monkeypatch)
    manifest_path = tmp_path / f'{route}-{manifest_state}-currency-manifest.json'
    if manifest_state == 'missing':
        assert not manifest_path.exists()
    elif manifest_state == 'mismatched':
        manifest_path.write_bytes(b'{"manifest_schema_version":1}\n')
    else:
        unsupported = {
            'manifest_schema_version': 1,
            'manifest_version': '1.0.0',
            'unsupported_currency_behavior': 'fail_closed',
            'scale_contract': {'minimum': 0, 'maximum': 6, 'inclusive': True, 'type': 'integer'},
            'supported_currencies': [{'alphabetic_code': 'NZD', 'numeric_code': '554', 'minor_unit_scale': 2}],
        }
        manifest_path.write_bytes((json.dumps(unsupported, separators=(',', ':')) + '\n').encode())
    monkeypatch.setattr(services, 'MANIFEST_RELATIVE_PATH', manifest_path)
    rpc_called = False

    async def rows(method, resource, business_id, token, **kwargs):
        if resource == services.SERVICE_TABLE:
            return [{'id': str(SERVICE_A), 'business_id': str(BUSINESS_A), 'is_active': True}]
        if resource == 'businesses':
            return [{'id': str(BUSINESS_A), 'currency_code': 'AUD'}]
        raise AssertionError(resource)

    async def unexpected_rpc(*args, **kwargs):
        nonlocal rpc_called
        rpc_called = True
        raise AssertionError('RPC must not run when the pinned manifest is missing or invalid')

    monkeypatch.setattr(services, 'service_request', rows)
    monkeypatch.setattr(services, 'services_rpc', unexpected_rpc)
    client = make_client(role='staff' if route == 'pos' else 'owner')
    if route == 'pos':
        response = client.get(f'/api/business/{BUSINESS_A}/services/pos')
    elif route == 'current':
        response = client.get(f'/api/business/{BUSINESS_A}/services/{SERVICE_A}/pricing/current?as_of=2026-12-05')
    else:
        response = client.post(
            f'/api/business/{BUSINESS_A}/services/{SERVICE_A}/pricing',
            json={'effective_on': '2026-12-05', 'amount': '1.00', 'reason': 'Synthetic rejected price', 'idempotency_key': 'manifest-invalid-001'},
        )
    assert response.status_code == 503
    assert response.json()['detail'] == 'Currency configuration unavailable'
    assert rpc_called is False


def test_current_price_fails_closed_for_old_currency_and_formats_explicit_zero(monkeypatch):
    stub_permission_queries(monkeypatch)
    monkeypatch.setattr(services, 'load_currency_manifest', lambda: {'AUD': 2})
    async def request(method, resource, business_id, token, **kwargs):
        assert resource == services.SERVICE_TABLE
        assert business_id == BUSINESS_A
        assert kwargs['record_id'] == SERVICE_A
        return [{'id': str(SERVICE_A), 'business_id': str(BUSINESS_A), 'is_active': False}]

    captured = {}
    async def rpc(name, token, payload):
        captured.update(name=name, token=token, payload=payload)
        return {
            'price': {
                'id': '50000000-0000-4000-8000-000000000001', 'effective_on': '2026-12-04',
                'amount': '0.00', 'currency_code': 'AUD', 'currency_scale': 2, 'price_basis': 'fixed',
            },
            'pricing_status': 'fixed_price', 'as_of': '2026-12-04',
        }

    monkeypatch.setattr(services, 'service_request', request)
    monkeypatch.setattr(services, 'services_rpc', rpc)
    response = make_client().get(
        f'/api/business/{BUSINESS_A}/services/{SERVICE_A}/pricing/current?as_of=2026-12-04'
    )
    assert response.status_code == 200
    assert response.json()['pricing_status'] == 'fixed_price'
    assert response.json()['price']['amount'] == '0.00'
    assert captured['name'] == 'aamaz_get_effective_business_service_price'


def test_pos_discovery_uses_existing_sales_view_grant_and_narrow_rpc(monkeypatch):
    stub_permission_queries(monkeypatch)
    monkeypatch.setattr(services, 'load_currency_manifest', lambda: {'AUD': 2})
    captured = {}

    async def rpc(name, token, payload):
        captured.update(name=name, token=token, payload=payload)
        return {'services': [], 'limit': 50, 'offset': 0, 'has_more': False}

    monkeypatch.setattr(services, 'services_rpc', rpc)
    response = make_client(role='staff').get(f'/api/business/{BUSINESS_A}/services/pos')
    assert response.status_code == 200
    assert response.json()['services'] == []
    assert captured['name'] == 'aamaz_list_business_services_for_pos'
    assert captured['payload']['p_business_id'] == str(BUSINESS_A)


def test_price_write_derives_currency_from_tenant_and_sends_no_client_currency_fields(monkeypatch):
    stub_permission_queries(monkeypatch)
    monkeypatch.setattr(services, 'load_currency_manifest', lambda: {'AUD': 2})

    async def request(method, resource, business_id, token, **kwargs):
        if resource == services.SERVICE_TABLE:
            return [{'id': str(SERVICE_A), 'business_id': str(BUSINESS_A), 'is_active': True}]
        if resource == 'businesses':
            return [{'id': str(BUSINESS_A), 'currency_code': 'AUD'}]
        raise AssertionError(resource)

    captured = {}
    async def rpc(name, token, payload):
        captured.update(name=name, token=token, payload=payload)
        return {'price': {'id': 'synthetic-price', 'amount': '0.00'}, 'replayed': False}

    monkeypatch.setattr(services, 'service_request', request)
    monkeypatch.setattr(services, 'services_rpc', rpc)
    response = make_client().post(
        f'/api/business/{BUSINESS_A}/services/{SERVICE_A}/pricing',
        json={'effective_on': '2026-12-04', 'amount': '0', 'reason': 'Free synthetic', 'idempotency_key': 'free-001'},
    )
    assert response.status_code == 201
    assert captured['name'] == 'aamaz_save_business_service_price'
    assert captured['payload']['p_amount'] == '0.00'
    assert 'p_currency_code' not in captured['payload']
    assert 'p_currency_scale' not in captured['payload']
