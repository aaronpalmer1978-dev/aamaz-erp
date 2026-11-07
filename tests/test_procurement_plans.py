from decimal import Decimal
from uuid import UUID

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

import main
import procurement_plans
from test_security import BUSINESS, OTHER, TestClient, set_context


def plan_body(**overrides):
    return {
        'idempotency_key': 'synthetic-procurement-plan-001',
        'lines': [
            {
                'supplier_product_id': '40000000-0000-0000-0000-000000000001',
                'purchase_quantity': '2.500000',
            },
        ],
        **overrides,
    }


def test_procurement_plan_requires_exact_positive_quantity_strings():
    request = procurement_plans.ProcurementPlanDraftCreate(**plan_body())
    assert request.lines[0].purchase_quantity == Decimal('2.500000')
    assert request.lines[0].purchase_quantity.as_tuple().exponent == -6

    for changes in (
        {'purchase_quantity': 2.5},
        {'purchase_quantity': '0'},
        {'purchase_quantity': '-1'},
        {'purchase_quantity': '1.0000001'},
        {'purchase_quantity': '1000000000000'},
        {'unexpected': 'field'},
    ):
        body = plan_body(lines=[{**plan_body()['lines'][0], **changes}])
        with pytest.raises(ValidationError):
            procurement_plans.ProcurementPlanDraftCreate(**body)


def test_procurement_plan_rejects_duplicate_items_and_invalid_idempotency():
    line = plan_body()['lines'][0]
    with pytest.raises(ValidationError):
        procurement_plans.ProcurementPlanDraftCreate(**plan_body(lines=[line, line]))
    with pytest.raises(ValidationError):
        procurement_plans.ProcurementPlanDraftCreate(**plan_body(idempotency_key='  '))
    with pytest.raises(ValidationError):
        procurement_plans.ProcurementPlanDraftCreate(**plan_body(unexpected='value'))


@pytest.mark.parametrize('role', ['admin', 'manager', 'staff', 'accountant', 'read_only'])
def test_procurement_endpoints_are_owner_only_before_database_queries(monkeypatch, role):
    def unexpected(*args, **kwargs):
        raise AssertionError('Non-owner procurement access must stop before database queries')

    monkeypatch.setattr(procurement_plans, 'query_rows', unexpected)
    monkeypatch.setattr(procurement_plans, 'procurement_rpc', unexpected)
    set_context(role)
    with TestClient(main.app) as client:
        choices = client.get(f'/api/business/{BUSINESS}/purchasing/supplier-items')
        drafts = client.get(f'/api/business/{BUSINESS}/purchasing/plans')
        create = client.request('POST', f'/api/business/{BUSINESS}/purchasing/plans', json=plan_body())
    assert choices.status_code == drafts.status_code == create.status_code == 403


def test_supplier_item_choices_are_paged_tenant_scoped_and_use_only_display_fields(monkeypatch):
    set_context('owner')
    calls = []
    supplier_id = '30000000-0000-0000-0000-000000000002'
    product_id = '30000000-0000-0000-0000-000000000003'

    async def rows(table, token, params, **kwargs):
        calls.append((table, params))
        if table == 'business_supplier_products':
            return [{
                'id': '40000000-0000-0000-0000-000000000001',
                'business_id': BUSINESS,
                'supplier_id': supplier_id,
                'product_id': product_id,
                'supplier_item_code': 'SYN-ITEM-1',
                'supplier_product_name': 'Synthetic spool',
                'purchase_unit': 'spool',
                'inventory_unit': 'g',
                'units_per_purchase_unit': '1000.000000000',
            }]
        if table == 'business_suppliers':
            return [{'id': supplier_id, 'supplier_name': 'Synthetic Supplier', 'is_active': True}]
        if table == 'business_products':
            return [{'id': product_id, 'sku': 'SYN-FIL-001', 'product_name': 'Synthetic filament', 'is_active': True}]
        raise AssertionError(table)

    monkeypatch.setattr(procurement_plans, 'query_rows', rows)
    with TestClient(main.app) as client:
        response = client.get(f'/api/business/{BUSINESS}/purchasing/supplier-items?limit=20&offset=40')
    assert response.status_code == 200
    assert response.json()['offset'] == 40
    assert response.json()['supplier_items'][0]['supplier_name'] == 'Synthetic Supplier'
    assert response.json()['supplier_items'][0]['product_name'] == 'Synthetic filament'
    assert response.json()['supplier_items'][0]['units_per_purchase_unit'] == '1000.000000000'
    assert calls[0][1]['business_id'] == f'eq.{BUSINESS}'
    assert calls[0][1]['limit'] == '21'
    assert response.json()['next_offset'] == 41
    assert 'email' not in response.json()['supplier_items'][0]


def test_create_procurement_plan_uses_owner_gate_and_exact_decimal_rpc_payload(monkeypatch):
    set_context('owner')
    captured = {}

    async def rpc(business_id, token, request):
        captured.update(business_id=str(business_id), token=token, request=request)
        return {'plan_draft_id': '50000000-0000-0000-0000-000000000001', 'replayed': False}

    monkeypatch.setattr(procurement_plans, 'procurement_rpc', rpc)
    with TestClient(main.app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/purchasing/plans', json=plan_body())
    assert response.status_code == 201
    assert captured['business_id'] == BUSINESS
    assert captured['token'] == 'test-token'
    assert captured['request'].lines[0].purchase_quantity == Decimal('2.500000')
    assert response.json()['plan_draft']['replayed'] is False


def test_list_procurement_plan_drafts_groups_snapshots_and_preserves_decimal_text(monkeypatch):
    set_context('owner')
    plan_id = '50000000-0000-0000-0000-000000000001'
    calls = []

    async def rows(table, token, params, **kwargs):
        calls.append((table, params))
        if table == 'business_procurement_plan_drafts':
            return [{
                'id': plan_id,
                'business_id': BUSINESS,
                'idempotency_key': 'synthetic-procurement-plan-001',
                'created_by': '22222222-2222-4222-8222-222222222222',
                'created_at': '2026-12-01T09:00:00+00:00',
            }]
        if table == 'business_procurement_plan_draft_lines':
            return [{
                'id': '60000000-0000-0000-0000-000000000001',
                'business_id': BUSINESS,
                'plan_draft_id': plan_id,
                'line_number': 1,
                'supplier_name_snapshot': 'Synthetic Supplier',
                'product_sku_snapshot': 'SYN-FIL-001',
                'product_name_snapshot': 'Synthetic filament',
                'supplier_item_code_snapshot': 'SYN-ITEM-1',
                'supplier_product_name_snapshot': 'Synthetic spool',
                'purchase_quantity': '2.500000',
                'purchase_unit_snapshot': 'spool',
                'inventory_unit_snapshot': 'g',
                'units_per_purchase_unit_snapshot': '1000.000000000',
                'planned_inventory_quantity': '2500.000000000000000',
            }]
        raise AssertionError(table)

    monkeypatch.setattr(procurement_plans, 'query_rows', rows)
    with TestClient(main.app) as client:
        response = client.get(f'/api/business/{BUSINESS}/purchasing/plans?limit=10&offset=0')
    assert response.status_code == 200
    result = response.json()['plan_drafts'][0]
    assert result['lines'][0]['planned_inventory_quantity'] == '2500.000000000000000'
    assert result['lines'][0]['units_per_purchase_unit_snapshot'] == '1000.000000000'
    assert result['lines'][0]['supplier_name_snapshot'] == 'Synthetic Supplier'
    assert calls[0][1]['business_id'] == f'eq.{BUSINESS}'
    assert calls[1][1]['business_id'] == f'eq.{BUSINESS}'


@pytest.mark.parametrize(('code', 'status'), [
    ('42501', 403), ('P0002', 404), ('23505', 409), ('23503', 409),
    ('23514', 422), ('22023', 409), ('22003', 422), ('22P02', 422), ('XX000', 503),
])
def test_procurement_rpc_error_codes_are_sanitized(code, status):
    response = procurement_plans.procurement_plan_error(code)
    assert isinstance(response, HTTPException)
    assert response.status_code == status
    assert response.detail == 'Procurement plan draft rejected'


def test_database_function_actor_is_not_client_supplied():
    # The route body intentionally contains no actor, supplier name, product name,
    # price, tax, approval, receipt or posting fields.
    request = procurement_plans.ProcurementPlanDraftCreate(**plan_body())
    assert set(request.model_dump()) == {'idempotency_key', 'lines'}
    assert set(request.model_dump()['lines'][0]) == {'supplier_product_id', 'purchase_quantity'}
    assert UUID(str(request.lines[0].supplier_product_id)) == UUID('40000000-0000-0000-0000-000000000001')
