import pytest
from fastapi import HTTPException
from pydantic import ValidationError

import main
import product_templates
import users
from test_security import BUSINESS, OTHER, TestClient, set_context


def membership_rows(monkeypatch, permissions=None):
    async def rows(table, token, params, **kwargs):
        if table == 'business_memberships':
            return [{'id': 'membership-id'}]
        if table == 'business_member_permissions':
            return permissions or []
        raise AssertionError(table)
    monkeypatch.setattr(users, 'query_rows', rows)


def template_payload(**overrides):
    return {
        'template_name': 'Spider', 'description': 'Viability estimate', 'category': 'Figurines',
        'viability_notes': 'Check whether a two-colour print is worth selling.',
        'expected_rrp': '12.50',
        'costing_snapshot': {
            'unit_cost': '5.000000', 'units_per_batch': 4,
            'print_minutes_per_batch': '90',
            'material_lines': [{'rate_key': 'material.pla', 'grams_per_batch': '42'}],
            'rate_snapshot': {'material.pla': {'rate_value': '35.000000'}},
        },
        'idempotency_key': 'tpl-create-1',
        **overrides,
    }


def test_template_model_requires_exact_money_and_costing_snapshot():
    model = product_templates.ProductTemplateCreate(**template_payload())
    assert model.template_name == 'Spider'
    assert model.expected_rrp == product_templates.Decimal('12.50')

    for invalid in ('12.501', 12.50, '0', '-1'):
        with pytest.raises(ValidationError):
            product_templates.ProductTemplateCreate(**template_payload(expected_rrp=invalid))
    with pytest.raises(ValidationError):
        product_templates.ProductTemplateCreate(**template_payload(costing_snapshot={}))
    with pytest.raises(ValidationError):
        product_templates.ProductTemplateCreate(**template_payload(template_name='  '))


def test_owner_saves_tpl_estimate_without_creating_sku_or_product(monkeypatch):
    set_context('owner')
    membership_rows(monkeypatch)
    captured = {}

    async def request(method, business_id, token, **kwargs):
        captured.update(method=method, business_id=str(business_id), token=token, **kwargs)
        return {'template': {'template_code': 'TPL-1', 'lifecycle_status': 'draft'}, 'replayed': False}

    monkeypatch.setattr(product_templates, 'template_request', request)
    with TestClient(main.app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/product-templates', json=template_payload())

    assert response.status_code == 201
    assert response.json()['template']['template_code'] == 'TPL-1'
    assert captured['rpc'] == 'aamaz_create_business_product_template'
    assert captured['payload']['p_business_id'] == BUSINESS
    assert captured['payload']['p_expected_rrp'] == '12.50'
    assert captured['payload']['p_viability_notes'].startswith('Check whether')
    assert captured['payload']['p_costing_snapshot']['unit_cost'] == '5.000000'


def test_template_listing_is_business_scoped_and_bounded(monkeypatch):
    set_context('staff')
    membership_rows(monkeypatch)
    captured = {}

    async def request(method, business_id, token, **kwargs):
        captured.update(method=method, business_id=str(business_id), token=token, **kwargs)
        return [{'template_code': 'TPL-1', 'expected_rrp_text': '12.50'}]

    monkeypatch.setattr(product_templates, 'template_request', request)
    with TestClient(main.app) as client:
        response = client.request('GET', f'/api/business/{BUSINESS}/product-templates?q=spider&limit=15')

    assert response.status_code == 200
    assert response.json()['templates'][0]['template_code'] == 'TPL-1'
    assert response.json()['templates'][0]['expected_rrp'] == '12.50'
    assert captured['params']['business_id'] == f'eq.{BUSINESS}'
    assert captured['params']['limit'] == '15'
    assert captured['params']['lifecycle_status'] == 'neq.archived'
    assert 'spider' in captured['params']['or'].lower()


def test_template_create_requires_module_create_permission(monkeypatch):
    set_context('admin')
    membership_rows(monkeypatch, [])

    async def unexpected(*args, **kwargs):
        raise AssertionError('Denied TPL create must not call the database')

    monkeypatch.setattr(product_templates, 'template_request', unexpected)
    with TestClient(main.app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/product-templates', json=template_payload())
    assert response.status_code == 403


def test_cross_business_template_write_is_denied_before_database_call(monkeypatch):
    set_context('owner')
    called = []

    async def unexpected(*args, **kwargs):
        called.append(True)
        raise AssertionError('Cross-business TPL write must not reach the database')

    monkeypatch.setattr(product_templates, 'template_request', unexpected)
    with TestClient(main.app) as client:
        response = client.request('POST', f'/api/business/{OTHER}/product-templates', json=template_payload())
    assert response.status_code == 403
    assert called == []


def test_tpl_updates_and_archives_use_audited_rpc_contracts(monkeypatch):
    set_context('owner')
    membership_rows(monkeypatch)
    calls = []

    async def request(method, business_id, token, **kwargs):
        calls.append((method, kwargs['rpc'], kwargs['payload']))
        return {'template': {'template_code': 'TPL-1', 'lifecycle_status': 'draft'}}

    monkeypatch.setattr(product_templates, 'template_request', request)
    template_id = '44444444-4444-4444-8444-444444444444'
    with TestClient(main.app) as client:
        update_payload = template_payload()
        update_payload.pop('idempotency_key')
        update_payload['reason'] = 'Updated batch estimate'
        updated = client.request('PATCH', f'/api/business/{BUSINESS}/product-templates/{template_id}', json={
            **update_payload,
        })
        archived = client.request('POST', f'/api/business/{BUSINESS}/product-templates/{template_id}/archive', json={
            'reason': 'Not viable after a second estimate',
        })
    assert updated.status_code == 200
    assert archived.status_code == 200
    assert calls[0][1] == 'aamaz_update_business_product_template'
    assert calls[1][1] == 'aamaz_archive_business_product_template'


def test_database_authorization_errors_are_sanitized():
    error = product_templates.template_error(400, {'code': '42501'})
    assert isinstance(error, HTTPException)
    assert error.status_code == 403
