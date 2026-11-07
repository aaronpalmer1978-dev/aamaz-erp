"""Business-scoped stock reads and default-off inventory adjustments."""
from decimal import Decimal
from typing import Annotated
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator

from auth import get_current_business, get_current_user, get_settings, require_business_role
from users import query_rows, require_module_action, require_module_view

router = APIRouter(prefix='/api/business/{business_id}/inventory', tags=['Inventory'])


class InventoryAdjustment(BaseModel):
    model_config = ConfigDict(extra='forbid')
    product_id: UUID
    quantity_delta: Decimal = Field(max_digits=18, decimal_places=3)
    reason: str = Field(min_length=1, max_length=500)
    idempotency_key: str = Field(min_length=1, max_length=120)
    reverses_movement_id: UUID | None = None

    @field_validator('quantity_delta')
    @classmethod
    def validate_quantity_delta(cls, value: Decimal) -> Decimal:
        if not value.is_finite() or value == 0:
            raise ValueError('Quantity delta must be a finite, nonzero amount')
        return value

    @field_validator('reason', 'idempotency_key', mode='before')
    @classmethod
    def trim_required_text(cls, value):
        if isinstance(value, str):
            return value.strip()
        return value


async def post_adjustment(business_id: UUID, token: str, request: InventoryAdjustment) -> dict:
    settings = get_settings()
    headers = {
        'apikey': settings.supabase_publishable_key,
        'Authorization': f'Bearer {token}',
        'Content-Type': 'application/json',
    }
    payload = {
        'p_business_id': str(business_id),
        'p_product_id': str(request.product_id),
        'p_quantity_delta': str(request.quantity_delta),
        'p_reason': request.reason,
        'p_idempotency_key': request.idempotency_key,
        'p_reverses_movement_id': (
            str(request.reverses_movement_id) if request.reverses_movement_id else None
        ),
    }
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.post(
                f'{settings.supabase_url.rstrip("/")}/rest/v1/rpc/aamaz_record_inventory_adjustment',
                headers=headers,
                json=payload,
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail='Inventory service unavailable') from exc

    if response.status_code >= 400:
        try:
            body = response.json()
            code = body.get('code', '') if isinstance(body, dict) else ''
        except ValueError:
            code = ''
        status = {
            '42501': 403,
            'P0002': 404,
            '23514': 422,
            '22023': 422,
            '23505': 409,
            '55000': 409,
        }.get(code, 503)
        detail = 'Inventory adjustment rejected'
        if code == '55000':
            detail = 'Inventory posting is disabled'
        raise HTTPException(status_code=status, detail=detail)
    try:
        result = response.json()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail='Invalid inventory service response') from exc
    if not isinstance(result, dict) or not isinstance(result.get('movement'), dict):
        raise HTTPException(status_code=503, detail='Invalid inventory service response')
    return result


@router.get('/status')
async def inventory_status(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'inventory_products')
    rows = await query_rows('business_inventory_settings', user['access_token'], {
        'select': 'posting_enabled',
        'business_id': f'eq.{business_id}',
        'limit': '1',
    })
    # Missing settings fail closed; the migration trigger creates the disabled row.
    return {'business_id': str(business_id), 'posting_enabled': bool(rows and rows[0].get('posting_enabled') is True)}


@router.get('/stock')
async def list_stock_control(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'inventory_products')
    balances = await query_rows('business_stock_control', user['access_token'], {
        'select': 'product_id,quantity_on_hand,updated_at',
        'business_id': f'eq.{business_id}',
        'order': 'product_id.asc',
        'limit': '1000',
    })
    products = await query_rows('business_products', user['access_token'], {
        'select': 'id,sku,product_name,is_active',
        'business_id': f'eq.{business_id}',
        'limit': '1000',
    })
    by_id = {product['id']: product for product in products}
    stock = [
        {'product': by_id.get(row['product_id']), **row}
        for row in balances
    ]
    return {'stock': stock, 'limit': 1000}


@router.get('/movements')
async def list_stock_movements(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'inventory_products')
    rows = await query_rows('business_stock_movements', user['access_token'], {
        'select': 'id,product_id,movement_type,quantity_delta,quantity_before,quantity_after,reason,idempotency_key,reverses_movement_id,actor_user_id,created_at',
        'business_id': f'eq.{business_id}',
        'order': 'created_at.desc,id.desc',
        'limit': '100',
    })
    return {'movements': rows, 'limit': 100}


@router.post('/adjustments', status_code=201)
async def record_inventory_adjustment(
    business_id: UUID,
    request: InventoryAdjustment,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_business_role(str(business_id), {'owner', 'admin'}, business)
    await require_module_view(business_id, user, business, 'inventory_products')
    await require_module_action(business_id, user, business, 'inventory_products', 'approve')
    result = await post_adjustment(business_id, user['access_token'], request)
    return result
