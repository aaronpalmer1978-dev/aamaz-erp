"""Tenant-scoped, versioned product recipes. Recipes never post stock or money."""
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from auth import get_current_business, get_current_user, get_settings
from users import query_rows, require_module_action, require_module_view

router = APIRouter(prefix='/api/business/{business_id}/products', tags=['Product recipes'])
RECIPE_COLUMNS = 'id,business_id,parent_product_id,revision,line_count,created_by,created_at'
LINE_COLUMNS = (
    'id,business_id,recipe_version_id,line_number,line_type,child_product_id,quantity,'
    'quantity_unit,base_unit,conversion_to_base,is_required,notes,created_at'
)


def trim_required(value):
    return value.strip() if isinstance(value, str) else value


class RecipeLine(BaseModel):
    model_config = ConfigDict(extra='forbid')
    line_type: Literal['PRINT', 'HARDWARE', 'BUILD', 'PACKAGING']
    child_product_id: UUID
    quantity: Decimal = Field(gt=0, max_digits=18, decimal_places=6)
    quantity_unit: str = Field(min_length=1, max_length=24, pattern=r'^[a-z0-9][a-z0-9._/-]*$')
    base_unit: str | None = Field(default=None, min_length=1, max_length=24, pattern=r'^[a-z0-9][a-z0-9._/-]*$')
    conversion_to_base: Decimal | None = Field(default=None, gt=0, max_digits=18, decimal_places=9)
    is_required: bool = True
    notes: str | None = Field(default=None, max_length=500)

    @field_validator('quantity_unit', 'base_unit', mode='before')
    @classmethod
    def normalize_units(cls, value):
        return value.strip().lower() if isinstance(value, str) else value

    @field_validator('notes', mode='before')
    @classmethod
    def normalize_notes(cls, value):
        return value.strip() or None if isinstance(value, str) else value

    @model_validator(mode='after')
    def validate_conversion_pair(self):
        if (self.base_unit is None) != (self.conversion_to_base is None):
            raise ValueError('Base unit and conversion factor must be supplied together')
        return self


class RecipeCreate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    idempotency_key: str = Field(min_length=1, max_length=120)
    lines: list[RecipeLine] = Field(min_length=1, max_length=100)

    @field_validator('idempotency_key', mode='before')
    @classmethod
    def normalize_key(cls, value):
        return trim_required(value)

def normalized_lines(lines: list[RecipeLine]) -> list[RecipeLine]:
    """Combine exact duplicate recipe items, preserving requiredness and notes."""
    combined: dict[tuple[str, UUID, str], RecipeLine] = {}
    for line in lines:
        key = (line.line_type, line.child_product_id, line.quantity_unit)
        existing = combined.get(key)
        if existing is None:
            combined[key] = line
            continue
        if (existing.base_unit, existing.conversion_to_base) != (line.base_unit, line.conversion_to_base):
            raise HTTPException(status_code=422, detail='Duplicate item lines have conflicting conversions')
        if existing.notes and line.notes and existing.notes != line.notes:
            raise HTTPException(status_code=422, detail='Duplicate item lines have conflicting notes')
        try:
            quantity = existing.quantity + line.quantity
        except ArithmeticError as exc:
            raise HTTPException(status_code=422, detail='Duplicate quantities cannot be combined') from exc
        if len(quantity.as_tuple().digits) > 18 or max(0, -quantity.as_tuple().exponent) > 6:
            raise HTTPException(status_code=422, detail='Combined quantity exceeds the supported precision')
        combined[key] = existing.model_copy(update={
            'quantity': quantity,
            'is_required': existing.is_required or line.is_required,
            'notes': existing.notes or line.notes,
        })
    return list(combined.values())


async def create_recipe_version(
    business_id: UUID, parent_product_id: UUID, token: str, request: RecipeCreate,
) -> dict:
    settings = get_settings()
    payload = {
        'p_business_id': str(business_id),
        'p_parent_product_id': str(parent_product_id),
        'p_idempotency_key': request.idempotency_key,
        'p_lines': [
            {
                'line_type': line.line_type,
                'child_product_id': str(line.child_product_id),
                'quantity': str(line.quantity),
                'quantity_unit': line.quantity_unit,
                'base_unit': line.base_unit,
                'conversion_to_base': str(line.conversion_to_base) if line.conversion_to_base is not None else None,
                'is_required': line.is_required,
                'notes': line.notes,
            }
            for line in normalized_lines(request.lines)
        ],
    }
    headers = {
        'apikey': settings.supabase_publishable_key,
        'Authorization': f'Bearer {token}',
        'Content-Type': 'application/json',
    }
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.post(
                f'{settings.supabase_url.rstrip("/")}/rest/v1/rpc/aamaz_create_product_recipe_version',
                headers=headers,
                json=payload,
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail='Recipe service unavailable') from exc
    if response.status_code >= 400:
        try:
            body = response.json()
            code = body.get('code', '') if isinstance(body, dict) else ''
        except ValueError:
            code = ''
        status = {
            '42501': 403, 'P0002': 404, '22023': 422, '22003': 422,
            '22P02': 422, '23505': 409, '23514': 422,
        }.get(code, 503)
        raise HTTPException(status_code=status, detail='Recipe version rejected')
    try:
        result = response.json()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail='Invalid recipe service response') from exc
    if not isinstance(result, dict) or not result.get('recipe_version_id'):
        raise HTTPException(status_code=503, detail='Invalid recipe service response')
    return result


@router.get('/{product_id}/recipes')
async def list_product_recipes(
    business_id: UUID,
    product_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'inventory_products')
    parents = await query_rows('business_products', user['access_token'], {
        'select': 'id', 'business_id': f'eq.{business_id}', 'id': f'eq.{product_id}', 'limit': '1',
    })
    if not parents:
        raise HTTPException(status_code=404, detail='Product not found')
    versions = await query_rows('business_product_recipe_versions', user['access_token'], {
        'select': RECIPE_COLUMNS,
        'business_id': f'eq.{business_id}',
        'parent_product_id': f'eq.{product_id}',
        'order': 'revision.desc',
        'limit': '50',
    })
    if not versions:
        return {'product_id': str(product_id), 'recipes': [], 'limit': 50}
    ids = ','.join(row['id'] for row in versions)
    lines = await query_rows('business_product_recipe_lines', user['access_token'], {
        'select': LINE_COLUMNS,
        'business_id': f'eq.{business_id}',
        'recipe_version_id': f'in.({ids})',
        'order': 'recipe_version_id.asc,line_number.asc',
        'limit': '5000',
    })
    grouped: dict[str, list[dict]] = {row['id']: [] for row in versions}
    for line in lines:
        grouped[line['recipe_version_id']].append(line)
    return {
        'product_id': str(product_id),
        'recipes': [{**row, 'lines': grouped[row['id']]} for row in versions],
        'limit': 50,
    }


@router.post('/{product_id}/recipes', status_code=201)
async def create_product_recipe(
    business_id: UUID,
    product_id: UUID,
    request: RecipeCreate,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'inventory_products')
    await require_module_action(business_id, user, business, 'inventory_products', 'create')
    result = await create_recipe_version(business_id, product_id, user['access_token'], request)
    return {'recipe': result}
