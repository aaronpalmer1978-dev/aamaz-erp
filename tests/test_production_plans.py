from datetime import date
from decimal import Decimal
from uuid import UUID

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

import main
import production_plans
import users
from test_security import BUSINESS, OTHER, TestClient, set_context


def plan_body(**overrides):
    return {
        'product_id': '30000000-0000-0000-0000-000000000001',
        'recipe_version_id': '40000000-0000-0000-0000-000000000001',
        'planned_quantity': '12.500000',
        'due_on': '2026-12-05',
        'idempotency_key': 'synthetic-production-plan-001',
        **overrides,
    }


def test_plan_quantity_requires_exact_decimal_text_and_valid_calendar_date():
    request = production_plans.ProductionPlanDraftCreate(**plan_body())
    assert request.planned_quantity == Decimal('12.500000')
    assert request.planned_quantity.as_tuple().exponent == -6
    assert request.due_on == date(2026, 12, 5)

    for overrides in (
        {'planned_quantity': 12.5},
        {'planned_quantity': '0'},
        {'planned_quantity': '-1'},
        {'planned_quantity': '1.0000001'},
        {'planned_quantity': '1000000000000'},
        {'due_on': '2026-99-01'},
        {'idempotency_key': '  '},
        {'unexpected': 'field'},
    ):
        with pytest.raises(ValidationError):
            production_plans.ProductionPlanDraftCreate(**plan_body(**overrides))


def test_direct_recipe_requirement_math_uses_decimal_precision():
    requirement = production_plans.serialize_requirement({
        'line_number': 1,
        'line_type': 'PRINT',
        'child_product_id': '30000000-0000-0000-0000-000000000002',
        'quantity': '3.125000',
        'quantity_unit': 'g',
        'base_unit': 'kg',
        'conversion_to_base': '0.001000000',
        'is_required': True,
        'notes': 'synthetic material',
    }, Decimal('12.000000'), 'kg')
    assert requirement['quantity'] == '0.0375'
    assert requirement['quantity_unit'] == 'kg'
    assert requirement['entered_quantity_unit'] == 'g'
    assert requirement['planning_only'] is True
    assert requirement['conversion_to_base'] == '0.001000000'


def test_create_plan_enforces_existing_module_permissions_and_calls_rpc(monkeypatch):
    set_context('owner')
    checks = []

    async def allow_view(*args):
        checks.append(('view', args[0], args[3]))

    async def allow_action(*args):
        checks.append(('action', args[0], args[3], args[4]))

    async def rows(table, token, params, **kwargs):
        if table == 'business_products':
            return [{'id': plan_body()['product_id'], 'base_unit': 'each'}]
        if table == 'business_product_recipe_versions':
            return [{'id': plan_body()['recipe_version_id'], 'parent_product_id': plan_body()['product_id']}]
        raise AssertionError(f'Unexpected planning query: {table}')

    captured = {}

    async def create(business_id, token, request):
        captured.update(business_id=str(business_id), token=token, request=request)
        return {'plan_draft_id': '50000000-0000-0000-0000-000000000001', 'replayed': False}

    monkeypatch.setattr(production_plans, 'require_module_view', allow_view)
    monkeypatch.setattr(production_plans, 'require_module_action', allow_action)
    monkeypatch.setattr(production_plans, 'query_rows', rows)
    monkeypatch.setattr(production_plans, 'create_production_plan_draft', create)
    with TestClient(main.app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/production/plans', json=plan_body())

    assert response.status_code == 201
    assert response.json()['plan_draft']['replayed'] is False
    assert captured['business_id'] == BUSINESS
    assert captured['token'] == 'test-token'
    assert captured['request'].planned_quantity == Decimal('12.500000')
    assert captured['request'].due_on == date(2026, 12, 5)
    assert checks == [
        ('view', UUID(BUSINESS), 'production'),
        ('view', UUID(BUSINESS), 'inventory_products'),
        ('action', UUID(BUSINESS), 'production', 'create'),
    ]


def test_staff_without_production_create_permission_is_rejected(monkeypatch):
    set_context('staff')

    async def rows(table, token, params, **kwargs):
        if table == 'business_memberships':
            return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return []
        raise AssertionError(f'Unexpected permission query: {table}')

    async def unexpected(*args, **kwargs):
        raise AssertionError('Production create denial must happen before data queries')

    monkeypatch.setattr(users, 'query_rows', rows)
    monkeypatch.setattr(production_plans, 'query_rows', unexpected)
    with TestClient(main.app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/production/plans', json=plan_body())
    assert response.status_code == 403


def test_create_plan_rejects_wrong_recipe_parent_before_rpc(monkeypatch):
    set_context('owner')

    async def allow(*args):
        return None

    async def rows(table, token, params, **kwargs):
        if table == 'business_products':
            return [{'id': plan_body()['product_id'], 'base_unit': 'each'}]
        if table == 'business_product_recipe_versions':
            return []
        raise AssertionError(f'Unexpected planning query: {table}')

    async def unexpected(*args, **kwargs):
        raise AssertionError('RPC must not run for a recipe from another product')

    monkeypatch.setattr(production_plans, 'require_module_view', allow)
    monkeypatch.setattr(production_plans, 'require_module_action', allow)
    monkeypatch.setattr(production_plans, 'query_rows', rows)
    monkeypatch.setattr(production_plans, 'create_production_plan_draft', unexpected)
    with TestClient(main.app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/production/plans', json=plan_body())
    assert response.status_code == 404


def test_create_plan_requires_explicit_root_base_unit_before_rpc(monkeypatch):
    set_context('owner')

    async def allow(*args):
        return None

    async def rows(table, token, params, **kwargs):
        assert table == 'business_products'
        return [{'id': plan_body()['product_id'], 'base_unit': None}]

    async def unexpected(*args, **kwargs):
        raise AssertionError('RPC must not run without a configured product unit')

    monkeypatch.setattr(production_plans, 'require_module_view', allow)
    monkeypatch.setattr(production_plans, 'require_module_action', allow)
    monkeypatch.setattr(production_plans, 'query_rows', rows)
    monkeypatch.setattr(production_plans, 'create_production_plan_draft', unexpected)
    with TestClient(main.app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/production/plans', json=plan_body())
    assert response.status_code == 422


def test_plan_list_is_paged_and_returns_direct_quantity_reconciliation(monkeypatch):
    set_context('owner')
    calls = []

    async def allow(*args):
        return None

    async def rows(table, token, params, **kwargs):
        calls.append((table, params))
        if table == 'business_production_plan_drafts':
            return [{
                'id': '50000000-0000-0000-0000-000000000001',
                'business_id': BUSINESS,
                'product_id': plan_body()['product_id'],
                'recipe_version_id': plan_body()['recipe_version_id'],
                'planned_quantity': '12.000000',
                'due_on': '2026-12-05',
                'created_by': OTHER,
                'created_at': '2026-11-07T10:00:00Z',
            }]
        if table == 'business_product_recipe_versions':
            return [{'id': plan_body()['recipe_version_id'], 'revision': 3}]
        if table == 'business_product_recipe_lines':
            return [{
                'recipe_version_id': plan_body()['recipe_version_id'],
                'line_number': 1, 'line_type': 'PRINT',
                'child_product_id': '30000000-0000-0000-0000-000000000002',
                'quantity': '3.125000', 'quantity_unit': 'g',
                'base_unit': 'kg', 'conversion_to_base': '0.001000000',
                'is_required': True, 'notes': None,
            }]
        if table == 'business_products':
            return [
                {'id': plan_body()['product_id'], 'base_unit': 'each'},
                {'id': '30000000-0000-0000-0000-000000000002', 'base_unit': 'kg'},
            ]
        raise AssertionError(f'Unexpected planning query: {table}')

    monkeypatch.setattr(production_plans, 'require_module_view', allow)
    monkeypatch.setattr(production_plans, 'query_rows', rows)
    with TestClient(main.app) as client:
        response = client.request('GET', f'/api/business/{BUSINESS}/production/plans?limit=7&offset=14')

    assert response.status_code == 200
    result = response.json()
    assert result['limit'] == 7 and result['offset'] == 14 and result['has_more'] is False
    draft = result['plan_drafts'][0]
    assert draft['recipe_revision'] == 3
    assert draft['product_base_unit'] == 'each'
    assert draft['requirements'][0]['quantity'] == '0.0375'
    assert draft['requirements'][0]['quantity_unit'] == 'kg'
    assert draft['requirements'][0]['planning_only'] is True
    assert calls[0][1]['business_id'] == f'eq.{BUSINESS}'
    assert calls[0][1]['limit'] == '8'
    assert calls[0][1]['offset'] == '14'


def test_database_rejection_messages_are_sanitized():
    assert production_plans.production_plan_error('42501').status_code == 403
    assert production_plans.production_plan_error('22023').status_code == 409
    assert production_plans.production_plan_error('23514').detail == 'Production plan draft rejected'
