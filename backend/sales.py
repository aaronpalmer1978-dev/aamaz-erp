"""Quantity-only customer orders with controlled stock reservation/fulfilment."""
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator

from auth import get_current_business, get_current_user, get_settings, require_business_role
from users import query_rows, require_module_action, require_module_view

router = APIRouter(prefix='/api/business/{business_id}/sales/orders', tags=['Sales Orders'])


class OrderLine(BaseModel):
    model_config = ConfigDict(extra='forbid')
    product_id: UUID
    quantity: Decimal = Field(gt=0, max_digits=18, decimal_places=3)

    @field_validator('quantity')
    @classmethod
    def finite_quantity(cls, value: Decimal) -> Decimal:
        if not value.is_finite() or value <= 0:
            raise ValueError('Order quantity must be finite and greater than zero')
        return value


class SalesOrderCreate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    customer_id: UUID
    channel: Literal['online', 'manual', 'telephone']
    lines: list[OrderLine] = Field(min_length=1, max_length=100)
    idempotency_key: str = Field(min_length=1, max_length=80)

    @field_validator('idempotency_key', mode='before')
    @classmethod
    def trim_key(cls, value):
        return value.strip() if isinstance(value, str) else value

    @field_validator('lines')
    @classmethod
    def unique_products(cls, value: list[OrderLine]) -> list[OrderLine]:
        products = [line.product_id for line in value]
        if len(products) != len(set(products)):
            raise ValueError('Each product may appear once in an order')
        return value


class FulfilmentLine(BaseModel):
    model_config = ConfigDict(extra='forbid')
    line_id: UUID
    quantity: Decimal = Field(gt=0, max_digits=18, decimal_places=3)

    @field_validator('quantity')
    @classmethod
    def finite_quantity(cls, value: Decimal) -> Decimal:
        if not value.is_finite() or value <= 0:
            raise ValueError('Fulfilment quantity must be finite and greater than zero')
        return value


class FulfilmentRequest(BaseModel):
    model_config = ConfigDict(extra='forbid')
    quantities: list[FulfilmentLine] = Field(min_length=1, max_length=100)
    idempotency_key: str = Field(min_length=1, max_length=80)

    @field_validator('idempotency_key', mode='before')
    @classmethod
    def trim_key(cls, value):
        return value.strip() if isinstance(value, str) else value

    @field_validator('quantities')
    @classmethod
    def unique_lines(cls, value: list[FulfilmentLine]) -> list[FulfilmentLine]:
        lines = [item.line_id for item in value]
        if len(lines) != len(set(lines)):
            raise ValueError('A line may be fulfilled once per request')
        return value


class OrderAction(BaseModel):
    model_config = ConfigDict(extra='forbid')
    idempotency_key: str = Field(min_length=1, max_length=80)

    @field_validator('idempotency_key', mode='before')
    @classmethod
    def trim_key(cls, value):
        return value.strip() if isinstance(value, str) else value


class CancelRequest(OrderAction):
    reason: str = Field(min_length=1, max_length=500)

    @field_validator('reason', mode='before')
    @classmethod
    def trim_reason(cls, value):
        return value.strip() if isinstance(value, str) else value


async def sales_rpc(
    name: str,
    token: str,
    payload: dict,
) -> dict:
    settings = get_settings()
    headers = {
        'apikey': settings.supabase_publishable_key,
        'Authorization': f'Bearer {token}',
        'Content-Type': 'application/json',
    }
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.post(
                f'{settings.supabase_url.rstrip("/")}/rest/v1/rpc/{name}',
                headers=headers,
                json=payload,
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail='Sales order service unavailable') from exc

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
        detail = {
            '23514': 'Insufficient available stock or stock changed before fulfilment',
            '55000': 'Inventory posting is disabled',
        }.get(code, 'Sales order action rejected')
        raise HTTPException(status_code=status, detail=detail)
    try:
        result = response.json()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail='Invalid sales order service response') from exc
    if not isinstance(result, dict) or not result.get('order_id') or not result.get('status'):
        raise HTTPException(status_code=503, detail='Invalid sales order service response')
    return result


def require_order_role(business_id: UUID, business: dict) -> dict:
    # Sales permissions for non-owner staff are not yet approved. Limit writes
    # to owners; Admins may act only when explicit Sales module permissions exist.
    return require_business_role(str(business_id), {'owner', 'admin'}, business)


async def transition(
    business_id: UUID,
    order_id: UUID,
    action: str,
    token: str,
    idempotency_key: str,
    *,
    quantities: list[dict] | None = None,
    reason: str | None = None,
) -> dict:
    return await sales_rpc('aamaz_transition_sales_order', token, {
        'p_business_id': str(business_id),
        'p_order_id': str(order_id),
        'p_action': action,
        'p_quantities': quantities if quantities is not None else [],
        'p_reason': reason,
        'p_idempotency_key': idempotency_key,
    })


@router.get('')
async def list_sales_orders(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_order_role(business_id, business)
    await require_module_view(business_id, user, business, 'sales_markets')
    await require_module_view(business_id, user, business, 'inventory_products')
    orders = await query_rows('business_sales_orders', user['access_token'], {
        'select': 'id,customer_id,channel,status,created_by,created_at,updated_at',
        'business_id': f'eq.{business_id}',
        'order': 'created_at.desc,id.desc',
        'limit': '100',
    })
    order_ids = [row['id'] for row in orders if row.get('id')]
    if not order_ids:
        return {'orders': [], 'limit': 100}
    lines = await query_rows('business_sales_order_lines', user['access_token'], {
        'select': 'id,order_id,product_id,quantity,reserved_quantity,fulfilled_quantity,released_quantity',
        'business_id': f'eq.{business_id}',
        'order_id': 'in.(' + ','.join(order_ids) + ')',
        'order': 'order_id.asc,product_id.asc',
        'limit': '1000',
    })
    product_ids = sorted({row['product_id'] for row in lines if row.get('product_id')})
    products = []
    if product_ids:
        products = await query_rows('business_products', user['access_token'], {
            'select': 'id,sku,product_name,is_active',
            'business_id': f'eq.{business_id}',
            'id': 'in.(' + ','.join(product_ids) + ')',
            'limit': '1000',
        })
    by_order: dict[str, list[dict]] = {order_id: [] for order_id in order_ids}
    for row in lines:
        product = next((item for item in products if item['id'] == row['product_id']), None)
        by_order.setdefault(row['order_id'], []).append({**row, 'product': product})

    # Only return the customer's display name; contact and address fields are not read.
    customer_ids = sorted({row['customer_id'] for row in orders if row.get('customer_id')})
    customers: list[dict] = []
    if customer_ids:
        customers = await query_rows('business_customers', user['access_token'], {
            'select': 'id,customer_name,business_name',
            'business_id': f'eq.{business_id}',
            'id': 'in.(' + ','.join(customer_ids) + ')',
            'limit': '1000',
        })
    customer_by_id = {row['id']: row for row in customers}
    return {
        'orders': [
            {**order, 'customer': customer_by_id.get(order['customer_id']), 'lines': by_order.get(order['id'], [])}
            for order in orders
        ],
        'limit': 100,
    }


@router.post('', status_code=201)
async def create_sales_order(
    business_id: UUID,
    request: SalesOrderCreate,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_order_role(business_id, business)
    await require_module_view(business_id, user, business, 'sales_markets')
    await require_module_view(business_id, user, business, 'inventory_products')
    await require_module_action(business_id, user, business, 'sales_markets', 'create')
    lines = [
        {'product_id': str(line.product_id), 'quantity': str(line.quantity)}
        for line in request.lines
    ]
    result = await sales_rpc('aamaz_create_sales_order', user['access_token'], {
        'p_business_id': str(business_id),
        'p_customer_id': str(request.customer_id),
        'p_channel': request.channel,
        'p_lines': lines,
        'p_idempotency_key': request.idempotency_key,
    })
    return result


@router.post('/{order_id}/reserve')
async def reserve_sales_order(
    business_id: UUID,
    order_id: UUID,
    request: OrderAction,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_order_role(business_id, business)
    await require_module_view(business_id, user, business, 'sales_markets')
    await require_module_view(business_id, user, business, 'inventory_products')
    await require_module_action(business_id, user, business, 'sales_markets', 'approve')
    return await transition(business_id, order_id, 'reserve', user['access_token'], request.idempotency_key)


@router.post('/{order_id}/fulfil')
async def fulfil_sales_order(
    business_id: UUID,
    order_id: UUID,
    request: FulfilmentRequest,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_order_role(business_id, business)
    await require_module_view(business_id, user, business, 'sales_markets')
    await require_module_view(business_id, user, business, 'inventory_products')
    await require_module_action(business_id, user, business, 'sales_markets', 'approve')
    quantities = [
        {'line_id': str(item.line_id), 'quantity': str(item.quantity)}
        for item in request.quantities
    ]
    return await transition(
        business_id, order_id, 'fulfil', user['access_token'], request.idempotency_key,
        quantities=quantities,
    )


@router.post('/{order_id}/cancel')
async def cancel_sales_order(
    business_id: UUID,
    order_id: UUID,
    request: CancelRequest,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_order_role(business_id, business)
    await require_module_view(business_id, user, business, 'sales_markets')
    await require_module_view(business_id, user, business, 'inventory_products')
    await require_module_action(business_id, user, business, 'sales_markets', 'approve')
    return await transition(
        business_id, order_id, 'cancel', user['access_token'], request.idempotency_key,
        reason=request.reason,
    )
