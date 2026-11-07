from decimal import Decimal
from uuid import UUID

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

import business_rates
import main
import users
from test_security import BUSINESS, OTHER, TestClient, set_context


def request_body(**overrides):
    return {
        'rate_key': 'material.pla',
        'rate_value': '35.125000',
        'effective_on': '2026-12-01',
        'reason': 'Synthetic material estimate update',
        'idempotency_key': 'synthetic-rate-save-001',
        **overrides,
    }


def test_rate_input_requires_exact_decimal_strings_and_supported_ranges():
    request = business_rates.BusinessRateVersionCreate(**request_body())
    assert request.rate_value == Decimal('35.125000')
    assert request.rate_value.as_tuple().exponent == -6

    for overrides in (
        {'rate_value': 35.12},
        {'rate_value': '1.0000001'},
        {'rate_value': '-0.01'},
        {'rate_key': 'gst.taxable', 'rate_value': '1.000001'},
        {'rate_key': 'not-a-rate', 'rate_value': '1'},
        {'reason': '  '},
        {'idempotency_key': ' '},
        {'extra': 'forbidden'},
    ):
        with pytest.raises(ValidationError):
            business_rates.BusinessRateVersionCreate(**request_body(**overrides))


def test_create_rate_is_business_scoped_and_keeps_decimal_text(monkeypatch):
    set_context('owner')
    checks = []
    async def allow_view(*args):
        checks.append(('view', args[0], args[3]))

    async def allow_action(*args):
        checks.append(('edit', args[0], args[3], args[4]))

    monkeypatch.setattr(business_rates, 'require_module_view', allow_view)
    monkeypatch.setattr(business_rates, 'require_module_action', allow_action)
    captured = {}

    async def request(method, business_id, token, **kwargs):
        captured.update(method=method, business_id=str(business_id), token=token, **kwargs)
        return [{
            'id': str(UUID(int=81)), 'business_id': str(business_id),
            'rate_key': 'material.pla', 'rate_value': 35.125,
            'rate_unit': 'AUD/kg', 'effective_on': '2026-12-01',
            'reason': 'Synthetic material estimate update',
            'supersedes_rate_id': None, 'created_by': str(UUID(int=7)),
            'created_at': '2026-11-07T10:00:00Z',
        }]

    monkeypatch.setattr(business_rates, 'business_rate_request', request)
    with TestClient(main.app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/rates', json=request_body())

    assert response.status_code == 201
    assert response.json()['rate_version']['rate_value'] == '35.125'
    assert checks == [
        ('view', UUID(BUSINESS), 'business_configuration'),
        ('edit', UUID(BUSINESS), 'business_configuration', 'edit'),
    ]
    assert captured['method'] == 'POST'
    assert captured['business_id'] == BUSINESS
    assert captured['token'] == 'test-token'
    assert captured['payload']['rate_value'] == '35.125000'
    assert 'rate_unit' not in captured['payload']
    assert captured['payload']['business_id'] == BUSINESS


def test_create_rate_rejects_staff_before_rate_service(monkeypatch):
    set_context('staff')
    async def rows(table, token, params, **kwargs):
        if table == 'business_memberships':
            return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return []
        raise AssertionError(f'Unexpected permission query: {table}')

    async def unexpected(*args, **kwargs):
        raise AssertionError('Staff without edit permission must not reach rates')

    monkeypatch.setattr(users, 'query_rows', rows)
    monkeypatch.setattr(business_rates, 'business_rate_request', unexpected)
    with TestClient(main.app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/rates', json=request_body())
    assert response.status_code == 403


def test_explicit_admin_edit_deny_blocks_rate_change(monkeypatch):
    set_context('admin')
    async def rows(table, token, params, **kwargs):
        if table == 'business_memberships':
            return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return [{'module_key': 'business_configuration', 'can_view': True, 'can_edit': False}]
        raise AssertionError(f'Unexpected permission query: {table}')

    async def unexpected(*args, **kwargs):
        raise AssertionError('Explicit edit denial must stop the rate request')

    monkeypatch.setattr(users, 'query_rows', rows)
    monkeypatch.setattr(business_rates, 'business_rate_request', unexpected)
    with TestClient(main.app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/rates', json=request_body())
    assert response.status_code == 403


def test_rate_history_reads_are_paged_and_decimal_values_are_strings(monkeypatch):
    set_context('staff')
    async def allow_view(*args):
        return None

    monkeypatch.setattr(business_rates, 'require_module_view', allow_view)
    captured = {}

    async def request(method, business_id, token, **kwargs):
        captured.update(method=method, business_id=str(business_id), token=token, **kwargs)
        return [{
            'id': str(UUID(int=82)), 'business_id': str(business_id),
            'rate_key': 'electricity.tariff', 'rate_value': 0.19,
            'rate_unit': 'AUD/kWh', 'effective_on': '2026-11-07',
            'reason': 'Synthetic baseline', 'supersedes_rate_id': None,
            'created_by': None, 'created_at': '2026-11-07T10:00:00Z',
        }]

    monkeypatch.setattr(business_rates, 'business_rate_request', request)
    with TestClient(main.app) as client:
        response = client.request('GET', f'/api/business/{BUSINESS}/rates?limit=250&offset=500')

    assert response.status_code == 200
    assert response.json()['rate_versions'][0]['rate_value'] == '0.19'
    assert response.json()['limit'] == 250
    assert response.json()['offset'] == 500
    assert captured['params']['order'] == 'effective_on.desc,created_at.desc'
    assert captured['params']['limit'] == '250'
    assert captured['params']['offset'] == '500'
    assert captured['business_id'] == BUSINESS


def test_same_idempotency_key_replays_identical_rate_record(monkeypatch):
    set_context('owner')
    async def allow_permission(*args):
        return None

    monkeypatch.setattr(business_rates, 'require_module_view', allow_permission)
    monkeypatch.setattr(business_rates, 'require_module_action', allow_permission)
    body = request_body()
    existing = {
        'id': str(UUID(int=83)), 'business_id': BUSINESS,
        'rate_key': body['rate_key'], 'rate_value': Decimal(body['rate_value']),
        'rate_unit': 'AUD/kg', 'effective_on': body['effective_on'],
        'reason': body['reason'], 'supersedes_rate_id': None,
        'idempotency_key': body['idempotency_key'], 'created_by': None,
        'created_at': '2026-11-07T10:00:00Z',
    }
    calls = []

    async def request(method, business_id, token, **kwargs):
        calls.append((method, kwargs))
        if method == 'POST':
            raise HTTPException(status_code=409, detail='Duplicate request')
        return [existing]

    monkeypatch.setattr(business_rates, 'business_rate_request', request)
    with TestClient(main.app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/rates', json=body)

    assert response.status_code == 201
    assert response.json()['replayed'] is True
    assert response.json()['rate_version']['id'] == str(UUID(int=83))
    assert calls[1][1]['params']['idempotency_key'] == f"eq.{body['idempotency_key']}"


def test_unversioned_gst_setting_update_is_no_longer_accepted(monkeypatch):
    set_context('owner')
    calls = []
    async def fake_request(*args):
        calls.append(args)
        return {'business_id': BUSINESS}

    monkeypatch.setattr(main, 'settings_request', fake_request)
    with TestClient(main.app) as client:
        response = client.request('PATCH', f'/api/business/{BUSINESS}/settings', json={'gst_rate': 0.15})
    assert response.status_code == 422
    assert calls == []
