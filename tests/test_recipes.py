from decimal import Decimal
from uuid import UUID

import json
from pathlib import Path

import main
import recipes
import users
from test_security import BUSINESS, OTHER, TestClient, set_context


def permission_rows(monkeypatch, overrides=None):
    async def rows(table, token, params, **kwargs):
        if table == 'business_memberships':
            return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return overrides or []
        raise AssertionError(table)
    monkeypatch.setattr(users, 'query_rows', rows)


def sample_line(child_id=OTHER, **overrides):
    return {
        'line_type': 'PRINT',
        'child_product_id': child_id,
        'quantity': '2.500000',
        'quantity_unit': 'g',
        'is_required': True,
        **overrides,
    }


def test_recipe_request_normalizes_units_and_requires_conversion_pair():
    request = recipes.RecipeCreate(
        idempotency_key=' recipe-001 ',
        lines=[sample_line(quantity_unit=' G ', base_unit='kg', conversion_to_base='0.001')],
    )
    assert request.idempotency_key == 'recipe-001'
    assert request.lines[0].quantity_unit == 'g'
    assert request.lines[0].base_unit == 'kg'
    assert request.lines[0].conversion_to_base == Decimal('0.001')

    try:
        recipes.RecipeCreate(
            idempotency_key='recipe-002',
            lines=[sample_line(base_unit='kg')],
        )
    except ValueError as exc:
        assert 'Base unit and conversion factor' in str(exc)
    else:
        raise AssertionError('conversion metadata must be supplied as a pair')


def test_duplicate_recipe_lines_combine_only_when_units_and_notes_agree():
    first = recipes.RecipeLine(**sample_line(quantity='1.25', notes='blue filament'))
    second = recipes.RecipeLine(**sample_line(quantity='0.75', notes='blue filament', is_required=False))
    merged = recipes.normalized_lines([first, second])
    assert len(merged) == 1
    assert merged[0].quantity == Decimal('2.00')
    assert merged[0].is_required is True
    assert merged[0].notes == 'blue filament'

    conflicting = recipes.RecipeLine(**sample_line(quantity='1', notes='other material'))
    try:
        recipes.normalized_lines([first, conflicting])
    except Exception as exc:
        assert getattr(exc, 'status_code', None) == 422
    else:
        raise AssertionError('conflicting duplicate notes must not be discarded')


def test_synthetic_recipe_reconciliation_matches_both_legacy_source_shapes():
    fixture = json.loads((Path(__file__).parent / 'fixtures' / 'product_recipe_reconciliation.json').read_text())
    assert fixture['headers'] == [
        'Parent SKU', 'Line Number', 'Line Type', 'Child SKU', 'Qty', 'Required?', 'Notes',
    ]
    child_ids = {sku: str(UUID(int=index + 100)) for index, sku in enumerate(fixture['synthetic_units_by_sku'])}
    unit_by_sku = fixture['synthetic_units_by_sku']

    def map_synthetic(rows):
        return recipes.normalized_lines([
            recipes.RecipeLine(
                line_type=row['Line Type'],
                child_product_id=child_ids[row['Child SKU']],
                quantity=Decimal(row['Qty']),
                quantity_unit=unit_by_sku[row['Child SKU']],
                is_required=row['Required?'],
                notes=row['Notes'],
            )
            for row in rows
        ])

    build_lines = map_synthetic(fixture['product_build_lines'])
    product_bom = map_synthetic(fixture['product_bom'])
    expected = [
        (row['line_type'], child_ids[row['child_sku']], Decimal(row['quantity']), row['quantity_unit'], row['is_required'], row['notes'])
        for row in fixture['expected_lines']
    ]
    for actual in (build_lines, product_bom):
        assert [
            (line.line_type, str(line.child_product_id), line.quantity, line.quantity_unit, line.is_required, line.notes)
            for line in actual
        ] == expected


def test_recipe_read_is_business_scoped_and_owner_can_create_draft(monkeypatch):
    set_context('owner')
    permission_rows(monkeypatch)
    calls = []

    async def query(table, token, params, **kwargs):
        calls.append((table, params))
        if table == 'business_products':
            return [{'id': OTHER}]
        if table == 'business_product_recipe_versions':
            return [{'id': str(UUID(int=5)), 'business_id': BUSINESS,
                     'parent_product_id': OTHER, 'revision': 1, 'line_count': 1,
                     'created_by': 'actor', 'created_at': '2026-11-07T00:00:00Z'}]
        if table == 'business_product_recipe_lines':
            return [{'id': str(UUID(int=6)), 'business_id': BUSINESS,
                     'recipe_version_id': str(UUID(int=5)), 'line_number': 1}]
        raise AssertionError(table)

    async def create(business_id, parent_id, token, request):
        calls.append(('create', str(business_id), str(parent_id), token, request.idempotency_key))
        return {'recipe_version_id': str(UUID(int=5)), 'revision': 1, 'line_count': 1, 'replayed': False}

    monkeypatch.setattr(recipes, 'query_rows', query)
    monkeypatch.setattr(recipes, 'create_recipe_version', create)
    with TestClient(main.app) as client:
        listed = client.get(f'/api/business/{BUSINESS}/products/{OTHER}/recipes')
        created = client.request('POST',
            f'/api/business/{BUSINESS}/products/{OTHER}/recipes',
            json={'idempotency_key': 'recipe-api-001', 'lines': [sample_line()]},
        )

    assert listed.status_code == 200
    assert len(listed.json()['recipes']) == 1
    assert listed.json()['recipes'][0]['lines'][0]['line_number'] == 1
    assert created.status_code == 201
    assert created.json()['recipe']['revision'] == 1
    assert calls[0][1]['business_id'] == f'eq.{BUSINESS}'
    assert calls[1][1]['business_id'] == f'eq.{BUSINESS}'
    assert calls[2][1]['business_id'] == f'eq.{BUSINESS}'
    assert calls[-1] == ('create', BUSINESS, OTHER, 'test-token', 'recipe-api-001')


def test_recipe_create_rejects_missing_permission_and_cross_business(monkeypatch):
    set_context('admin')
    permission_rows(monkeypatch)

    async def unexpected(*args, **kwargs):
        raise AssertionError('Recipe mutation must be denied before the database call')

    monkeypatch.setattr(recipes, 'create_recipe_version', unexpected)
    with TestClient(main.app) as client:
        denied = client.request('POST',
            f'/api/business/{BUSINESS}/products/{OTHER}/recipes',
            json={'idempotency_key': 'recipe-api-002', 'lines': [sample_line()]},
        )
    assert denied.status_code == 403

    set_context('owner', tenant=OTHER)
    with TestClient(main.app) as client:
        cross_business = client.request('POST',
            f'/api/business/{BUSINESS}/products/{OTHER}/recipes',
            json={'idempotency_key': 'recipe-api-003', 'lines': [sample_line()]},
        )
    assert cross_business.status_code == 403
