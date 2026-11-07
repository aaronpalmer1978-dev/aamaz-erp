"""Recipe-backed production plan drafts with no stock or financial effects."""
import re
from datetime import date
from decimal import Decimal, InvalidOperation, localcontext
from typing import Annotated
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from auth import get_current_business, get_current_user, get_settings
from users import query_rows, require_module_action, require_module_view

router = APIRouter(prefix='/api/business/{business_id}/production', tags=['Production planning'])
PLAN_COLUMNS = (
    'id,business_id,product_id,recipe_version_id,planned_quantity,due_on,created_by,created_at'
)
PRODUCT_COLUMNS = 'id,base_unit'
LINE_COLUMNS = (
    'recipe_version_id,line_number,line_type,child_product_id,quantity,quantity_unit,'
    'base_unit,conversion_to_base,is_required,notes'
)
QUANTITY_TEXT = re.compile(r'^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$')
MAX_QUANTITY = Decimal('999999999999.999999')


class ProductionPlanDraftCreate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    product_id: UUID
    recipe_version_id: UUID
    planned_quantity: Decimal = Field(gt=0, max_digits=18, decimal_places=6)
    due_on: date
    idempotency_key: str = Field(min_length=1, max_length=120)

    @field_validator('planned_quantity', mode='before')
    @classmethod
    def require_exact_quantity_text(cls, value):
        if not isinstance(value, str) or not QUANTITY_TEXT.fullmatch(value):
            raise ValueError('Planned quantity must be an exact decimal string with up to six places')
        return value

    @field_validator('idempotency_key', mode='before')
    @classmethod
    def normalize_idempotency_key(cls, value):
        return value.strip() if isinstance(value, str) else value

    @model_validator(mode='after')
    def validate_values(self):
        if not self.planned_quantity.is_finite() or self.planned_quantity > MAX_QUANTITY:
            raise ValueError('Planned quantity is outside the supported range')
        if len(self.idempotency_key) == 0:
            raise ValueError('An idempotency key is required')
        return self


def production_plan_error(code: str) -> HTTPException:
    status = {
        '42501': 403,
        'P0002': 404,
        '23505': 409,
        '23503': 409,
        '23514': 422,
        '22023': 409,
        '22003': 422,
        '22P02': 422,
    }.get(code, 503)
    return HTTPException(status_code=status, detail='Production plan draft rejected')


async def create_production_plan_draft(
    business_id: UUID, token: str, request: ProductionPlanDraftCreate,
) -> dict:
    settings = get_settings()
    headers = {
        'apikey': settings.supabase_publishable_key,
        'Authorization': f'Bearer {token}',
        'Content-Type': 'application/json',
    }
    payload = {
        'p_business_id': str(business_id),
        'p_product_id': str(request.product_id),
        'p_recipe_version_id': str(request.recipe_version_id),
        'p_planned_quantity': str(request.planned_quantity),
        'p_due_on': request.due_on.isoformat(),
        'p_idempotency_key': request.idempotency_key,
    }
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.post(
                f'{settings.supabase_url.rstrip("/")}/rest/v1/rpc/aamaz_create_production_plan_draft',
                headers=headers,
                json=payload,
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail='Production planning service unavailable') from exc
    if response.status_code >= 400:
        try:
            body = response.json()
            code = body.get('code', '') if isinstance(body, dict) else ''
        except ValueError:
            code = ''
        raise production_plan_error(code)
    try:
        result = response.json()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail='Invalid production planning response') from exc
    if not isinstance(result, dict) or not result.get('plan_draft_id'):
        raise HTTPException(status_code=503, detail='Invalid production planning response')
    return result


def serialize_requirement(
    line: dict,
    planned_quantity: Decimal,
    product_base_unit: str | None = None,
) -> dict:
    try:
        item_quantity = Decimal(str(line['quantity']))
        conversion = Decimal(str(line.get('conversion_to_base') or '1'))
        if (
            not item_quantity.is_finite()
            or not planned_quantity.is_finite()
            or not conversion.is_finite()
            or conversion <= 0
        ):
            raise InvalidOperation
        with localcontext() as context:
            context.prec = 50
            required_quantity = item_quantity * planned_quantity * conversion
            required_quantity_text = format(required_quantity.normalize(context), 'f')
    except (KeyError, ValueError, TypeError, InvalidOperation, ArithmeticError) as exc:
        raise HTTPException(status_code=503, detail='Invalid production recipe data') from exc
    return {
        'line_number': line['line_number'],
        'line_type': line['line_type'],
        'product_id': line['child_product_id'],
        'per_unit_quantity': format(item_quantity, 'f'),
        'quantity': required_quantity_text,
        'quantity_unit': product_base_unit or line['base_unit'] or line['quantity_unit'],
        'entered_quantity_unit': line['quantity_unit'],
        'base_unit': line['base_unit'],
        'conversion_to_base': line['conversion_to_base'],
        'is_required': line['is_required'],
        'notes': line['notes'],
        'planning_only': True,
    }


@router.get('/plans')
async def list_production_plan_drafts(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
    limit: Annotated[int, Query(ge=1, le=10)] = 10,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    await require_module_view(business_id, user, business, 'production')
    await require_module_view(business_id, user, business, 'inventory_products')
    rows = await query_rows('business_production_plan_drafts', user['access_token'], {
        'select': PLAN_COLUMNS,
        'business_id': f'eq.{business_id}',
        'order': 'due_on.asc,created_at.desc',
        'limit': str(limit + 1),
        'offset': str(offset),
    })
    has_more = len(rows) > limit
    drafts = rows[:limit]
    if not drafts:
        return {'plan_drafts': [], 'limit': limit, 'offset': offset, 'has_more': False}

    recipe_ids = sorted({str(UUID(row['recipe_version_id'])) for row in drafts})
    recipe_versions = await query_rows('business_product_recipe_versions', user['access_token'], {
        'select': 'id,revision',
        'business_id': f'eq.{business_id}',
        'id': f'in.({",".join(recipe_ids)})',
        'limit': str(len(recipe_ids)),
    })
    recipe_revisions = {str(row['id']): row['revision'] for row in recipe_versions}
    lines = await query_rows('business_product_recipe_lines', user['access_token'], {
        'select': LINE_COLUMNS,
        'business_id': f'eq.{business_id}',
        'recipe_version_id': f'in.({",".join(recipe_ids)})',
        'order': 'recipe_version_id.asc,line_number.asc',
        'limit': '1000',
    })
    grouped: dict[str, list[dict]] = {recipe_id: [] for recipe_id in recipe_ids}
    for line in lines:
        recipe_id = str(line.get('recipe_version_id', ''))
        if recipe_id in grouped:
            grouped[recipe_id].append(line)

    serialized = []
    product_ids = {str(UUID(row['product_id'])) for row in drafts}
    product_ids.update(str(UUID(line['child_product_id'])) for line in lines)
    product_units = []
    sorted_product_ids = sorted(product_ids)
    # Keep each PostgREST `in` filter comfortably below common URL and row caps.
    for start in range(0, len(sorted_product_ids), 500):
        product_batch = sorted_product_ids[start:start + 500]
        product_units.extend(await query_rows('business_products', user['access_token'], {
            'select': PRODUCT_COLUMNS,
            'business_id': f'eq.{business_id}',
            'id': f'in.({",".join(product_batch)})',
            'limit': str(len(product_batch)),
        }))
    base_units = {str(row['id']): row.get('base_unit') for row in product_units}
    for row in drafts:
        try:
            quantity = Decimal(str(row['planned_quantity']))
            recipe_id = str(UUID(row['recipe_version_id']))
        except (KeyError, ValueError, TypeError, InvalidOperation) as exc:
            raise HTTPException(status_code=503, detail='Invalid production plan data') from exc
        serialized.append({
            **row,
            'planned_quantity': format(quantity, 'f'),
            'recipe_revision': recipe_revisions.get(recipe_id),
            'product_base_unit': base_units.get(str(row['product_id'])),
            'requirements': [
                serialize_requirement(
                    line, quantity, base_units.get(str(line['child_product_id']))
                )
                for line in grouped[recipe_id]
            ],
        })
    return {
        'plan_drafts': serialized,
        'limit': limit,
        'offset': offset,
        'has_more': has_more,
    }


@router.post('/plans', status_code=201)
async def create_production_plan(
    business_id: UUID,
    request: ProductionPlanDraftCreate,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'production')
    await require_module_view(business_id, user, business, 'inventory_products')
    await require_module_action(business_id, user, business, 'production', 'create')

    # Verify the chosen item and recipe before the database RPC. The RPC repeats
    # the critical tenant, active-product, recipe-parent and permission checks.
    product = await query_rows('business_products', user['access_token'], {
        'select': PRODUCT_COLUMNS,
        'business_id': f'eq.{business_id}',
        'id': f'eq.{request.product_id}',
        'is_active': 'eq.true',
        'limit': '1',
    })
    if not product:
        raise HTTPException(status_code=404, detail='Active product not found')
    if not product[0].get('base_unit'):
        raise HTTPException(status_code=422, detail='Set the product inventory base unit before creating a production plan')
    recipe = await query_rows('business_product_recipe_versions', user['access_token'], {
        'select': 'id,parent_product_id',
        'business_id': f'eq.{business_id}',
        'id': f'eq.{request.recipe_version_id}',
        'parent_product_id': f'eq.{request.product_id}',
        'limit': '1',
    })
    if not recipe:
        raise HTTPException(status_code=404, detail='Recipe version not found for product')

    result = await create_production_plan_draft(business_id, user['access_token'], request)
    return {'plan_draft': result}
