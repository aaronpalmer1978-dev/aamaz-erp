from fastapi import HTTPException

import audit_logs
import main
from test_security import BUSINESS, TestClient, set_context


def test_owner_audit_list_is_tenant_scoped_paginated_and_value_redacted(monkeypatch):
    set_context('owner')
    module_checks = []
    captured = {}

    async def require_view(business_id, user, business, module_key):
        module_checks.append((str(business_id), module_key))

    async def query_rows(table, token, params, **kwargs):
        captured.update(table=table, token=token, params=params)
        return [{
            'id': 71,
            'actor_user_id': 'synthetic-actor-id',
            'entity_type': 'customer',
            'entity_id': 'synthetic-customer-id',
            'action': 'customer_updated',
            'details': {
                'changed_fields': ['customer_name', 'email', 'Bad field', 'a' * 81],
                'before': {'customer_name': 'Synthetic Private Name', 'email': 'synthetic@example.invalid'},
                'after': {'customer_name': 'Another Synthetic Name', 'email': 'new@example.invalid'},
            },
            'created_at': '2026-11-07T08:00:00Z',
        }, {
            'id': 70,
            'actor_user_id': 'synthetic-older-actor',
            'entity_type': 'customer',
            'entity_id': 'synthetic-older-customer',
            'action': 'customer_created',
            'details': {'changed_fields': ['customer_name']},
            'created_at': '2026-11-06T08:00:00Z',
        }]

    monkeypatch.setattr(audit_logs, 'require_module_view', require_view)
    monkeypatch.setattr(audit_logs, 'query_rows', query_rows)
    with TestClient(main.app) as client:
        response = client.get(
            f'/api/business/{BUSINESS}/audit-log?entity_type=customer&limit=1&offset=25'
        )

    assert response.status_code == 200
    assert module_checks == [(BUSINESS, 'administration')]
    assert captured['table'] == 'business_audit_events'
    assert captured['token'] == 'test-token'
    assert captured['params'] == {
        'select': 'id,actor_user_id,entity_type,entity_id,action,details,created_at',
        'business_id': f'eq.{BUSINESS}',
        'entity_type': 'eq.customer',
        'order': 'created_at.desc,id.desc',
        'limit': '2',
        'offset': '25',
    }
    result = response.json()
    assert result == {
        'events': [{
            'id': 71,
            'actor_user_id': 'synthetic-actor-id',
            'entity_type': 'customer',
            'entity_id': 'synthetic-customer-id',
            'action': 'customer_updated',
            'changed_fields': ['customer_name', 'email'],
            'created_at': '2026-11-07T08:00:00Z',
        }],
        'limit': 1,
        'offset': 25,
        'has_more': True,
    }
    assert 'Synthetic Private Name' not in response.text
    assert 'synthetic@example.invalid' not in response.text
    assert 'before' not in response.text
    assert 'after' not in response.text


def test_non_owner_cannot_read_business_audit_log(monkeypatch):
    set_context('admin')

    async def unexpected(*args, **kwargs):
        raise AssertionError('Audit rows must not be queried for non-owners')

    monkeypatch.setattr(audit_logs, 'query_rows', unexpected)
    monkeypatch.setattr(audit_logs, 'require_module_view', unexpected)
    with TestClient(main.app) as client:
        response = client.get(f'/api/business/{BUSINESS}/audit-log')
    assert response.status_code == 403


def test_owner_cannot_query_audit_events_for_an_unverified_business(monkeypatch):
    set_context('owner')

    async def unexpected(*args, **kwargs):
        raise AssertionError('Audit rows must not be queried for another business')

    monkeypatch.setattr(audit_logs, 'query_rows', unexpected)
    monkeypatch.setattr(audit_logs, 'require_module_view', unexpected)
    with TestClient(main.app) as client:
        response = client.get(f'/api/business/33333333-3333-4333-8333-333333333333/audit-log')
    assert response.status_code == 403


def test_owner_must_have_administration_module_view(monkeypatch):
    set_context('owner')

    async def deny_view(*args, **kwargs):
        raise HTTPException(status_code=403, detail='Insufficient module permissions')

    async def unexpected(*args, **kwargs):
        raise AssertionError('Audit rows must not be queried without module view access')

    monkeypatch.setattr(audit_logs, 'require_module_view', deny_view)
    monkeypatch.setattr(audit_logs, 'query_rows', unexpected)
    with TestClient(main.app) as client:
        response = client.get(f'/api/business/{BUSINESS}/audit-log')
    assert response.status_code == 403


def test_audit_log_rejects_unknown_entity_types_and_unbounded_pagination():
    set_context('owner')
    with TestClient(main.app) as client:
        invalid_type = client.get(f'/api/business/{BUSINESS}/audit-log?entity_type=invoice')
        invalid_limit = client.get(f'/api/business/{BUSINESS}/audit-log?limit=1000')
        invalid_offset = client.get(f'/api/business/{BUSINESS}/audit-log?offset=10001')
    assert invalid_type.status_code == 422
    assert invalid_limit.status_code == 422
    assert invalid_offset.status_code == 422


def test_business_audit_log_filters_operational_events_without_exposing_details(monkeypatch):
    set_context('owner')
    module_checks = []
    captured = []

    async def require_view(business_id, user, business, module_key):
        module_checks.append(module_key)

    async def query_rows(table, token, params, **kwargs):
        captured.append(params)
        entity_type = params['entity_type'].removeprefix('eq.')
        return [{
            'id': len(captured),
            'actor_user_id': 'synthetic-actor-id',
            'entity_type': entity_type,
            'entity_id': 'synthetic-entity-id',
            'action': f'{entity_type}_event_recorded',
            'details': {
                'product_id': 'synthetic-product-id',
                'quantity_delta': 5,
                'before_quantity': 10,
                'after_quantity': 15,
                'reason': 'synthetic private reason',
                'customer_id': 'synthetic-customer-id',
                'details': {'email': 'synthetic@example.invalid'},
            },
            'created_at': '2026-11-07T08:00:00Z',
        }]

    monkeypatch.setattr(audit_logs, 'require_module_view', require_view)
    monkeypatch.setattr(audit_logs, 'query_rows', query_rows)
    event_types = (
        'stock_movement', 'sales_order', 'stocktake', 'product_recipe',
        'accounting_account', 'journal_draft', 'supplier_product', 'procurement_plan',
    )
    with TestClient(main.app) as client:
        responses = [
            client.get(f'/api/business/{BUSINESS}/audit-log?entity_type={entity_type}')
            for entity_type in event_types
        ]

    assert module_checks == ['administration'] * len(event_types)
    assert [params['entity_type'] for params in captured] == [
        f'eq.{entity_type}' for entity_type in event_types
    ]
    for response, entity_type in zip(responses, event_types):
        assert response.status_code == 200
        event = response.json()['events'][0]
        assert event['entity_type'] == entity_type
        assert event['changed_fields'] == []
        assert 'synthetic private reason' not in response.text
        assert 'synthetic@example.invalid' not in response.text
        assert 'quantity_delta' not in response.text
        assert 'product_id' not in response.text
