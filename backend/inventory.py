"""Business-scoped stock reads and default-off inventory adjustments."""
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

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


class PhysicalItemLink(BaseModel):
    model_config = ConfigDict(extra='forbid')
    inventory_item_id: UUID
    reason: str = Field(min_length=3, max_length=500)
    idempotency_key: str = Field(min_length=1, max_length=120)

    @field_validator('reason', 'idempotency_key', mode='before')
    @classmethod
    def trim_link_text(cls, value):
        return value.strip() if isinstance(value, str) else value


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


class StocktakeCreate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    workflow_version: Literal[2] | None = None
    workflow_type: Literal['full', 'quick', 'custom'] | None = None
    template_revision_id: UUID | None = None
    product_ids: list[UUID] | None = Field(default=None, max_length=500)
    location_ids: list[UUID] | None = Field(default=None, max_length=100)
    idempotency_key: str = Field(min_length=1, max_length=100)

    @field_validator('product_ids', 'location_ids')
    @classmethod
    def unique_selection(cls, value: list[UUID] | None) -> list[UUID] | None:
        if value is not None and len(value) != len(set(value)):
            raise ValueError('Each selected item may be included once')
        return value

    @field_validator('idempotency_key', mode='before')
    @classmethod
    def trim_key(cls, value):
        return value.strip() if isinstance(value, str) else value

    @model_validator(mode='after')
    def validate_workflow_shape(self):
        if self.workflow_version == 2:
            if self.workflow_type is None:
                raise ValueError('Workflow type is required for a version 2 stocktake')
            if self.workflow_type == 'custom' and self.template_revision_id is None:
                raise ValueError('Custom stocktakes require a template revision')
            if self.workflow_type != 'custom' and self.template_revision_id is not None:
                raise ValueError('Only custom stocktakes may reference a template revision')
        elif self.workflow_type is not None or self.template_revision_id is not None or self.location_ids is not None:
            raise ValueError('Workflow options require workflow_version 2')
        elif self.product_ids is None or not self.product_ids:
            raise ValueError('At least one product is required for a legacy stocktake')
        return self


class StocktakeCount(BaseModel):
    model_config = ConfigDict(extra='forbid')
    counted_quantity: Decimal | None
    idempotency_key: str = Field(min_length=1, max_length=110)
    workflow_version: Literal[2] | None = None

    @field_validator('counted_quantity')
    @classmethod
    def validate_count(cls, value: Decimal | None) -> Decimal | None:
        if value is not None and (
            not value.is_finite() or value < 0 or value != value.quantize(Decimal('0.001'))
        ):
            raise ValueError('A count must be finite, nonnegative, and have at most three decimals')
        return value

    @field_validator('idempotency_key', mode='before')
    @classmethod
    def trim_key(cls, value):
        return value.strip() if isinstance(value, str) else value


class StocktakeReview(BaseModel):
    model_config = ConfigDict(extra='forbid')
    selected_line_ids: list[UUID] | None = Field(default=None, min_length=1, max_length=500)
    workflow_version: Literal[2] | None = None
    decision: Literal['approve', 'return', 'reject'] | None = None
    comment: str | None = Field(default=None, max_length=500)
    classifications: list[dict] | None = Field(default=None, max_length=500)
    idempotency_key: str = Field(min_length=1, max_length=110)

    @field_validator('selected_line_ids')
    @classmethod
    def unique_lines(cls, value: list[UUID] | None) -> list[UUID] | None:
        if value is not None and len(value) != len(set(value)):
            raise ValueError('Each stocktake line may be selected once')
        return value

    @field_validator('idempotency_key', mode='before')
    @classmethod
    def trim_key(cls, value):
        return value.strip() if isinstance(value, str) else value

    @field_validator('comment', mode='before')
    @classmethod
    def trim_comment(cls, value):
        return value.strip() if isinstance(value, str) else value

    @model_validator(mode='after')
    def validate_review_shape(self):
        if self.workflow_version == 2:
            if self.decision is None or self.selected_line_ids is not None:
                raise ValueError('Version 2 review requires a decision and does not accept selected_line_ids')
        elif self.selected_line_ids is None or self.decision is not None or self.classifications is not None:
            raise ValueError('Legacy review requires selected_line_ids; workflow options require version 2')
        return self


class StocktakeAction(BaseModel):
    model_config = ConfigDict(extra='forbid')
    idempotency_key: str = Field(min_length=1, max_length=110)
    workflow_version: Literal[2] | None = None

    @field_validator('idempotency_key', mode='before')
    @classmethod
    def trim_key(cls, value):
        return value.strip() if isinstance(value, str) else value


class StocktakeCancel(StocktakeAction):
    reason: str = Field(min_length=1, max_length=500)

    @field_validator('reason', mode='before')
    @classmethod
    def trim_reason(cls, value):
        return value.strip() if isinstance(value, str) else value


class StocktakeCorrection(BaseModel):
    model_config = ConfigDict(extra='forbid')
    reason: str = Field(min_length=3, max_length=500)
    idempotency_key: str = Field(min_length=1, max_length=80)

    @field_validator('reason', 'idempotency_key', mode='before')
    @classmethod
    def trim_correction_text(cls, value):
        return value.strip() if isinstance(value, str) else value


async def stocktake_rpc(name: str, token: str, payload: dict) -> dict:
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
        raise HTTPException(status_code=503, detail='Stocktake service unavailable') from exc

    if response.status_code >= 400:
        try:
            body = response.json()
            code = body.get('code', '') if isinstance(body, dict) else ''
        except ValueError:
            code = ''
        status = {
            '42501': 403, 'P0002': 404, '23514': 422, '22023': 422,
            '23505': 409, '55000': 409, '40001': 409,
        }.get(code, 503)
        detail = {
            '55000': 'The stocktake is not open for this action, or stock posting is disabled.',
            '40001': 'Stock changed after the count. Save a new physical count before review or posting.',
            '23514': 'The stocktake variance would create an invalid stock balance.',
        }.get(code, 'Stocktake action rejected')
        raise HTTPException(status_code=status, detail=detail)
    try:
        result = response.json()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail='Invalid stocktake service response') from exc
    if not isinstance(result, dict) or not result.get('stocktake_id') or not result.get('status'):
        raise HTTPException(status_code=503, detail='Invalid stocktake service response')
    return result


async def link_physical_item(
    business_id: UUID, product_id: UUID, token: str, request: PhysicalItemLink,
) -> dict:
    settings = get_settings()
    headers = {
        'apikey': settings.supabase_publishable_key,
        'Authorization': f'Bearer {token}',
        'Content-Type': 'application/json',
    }
    payload = {
        'p_business_id': str(business_id),
        'p_product_id': str(product_id),
        'p_inventory_item_id': str(request.inventory_item_id),
        'p_reason': request.reason,
        'p_idempotency_key': request.idempotency_key,
    }
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.post(
                f'{settings.supabase_url.rstrip("/")}/rest/v1/rpc/aamaz_link_business_product_inventory_item',
                headers=headers,
                json=payload,
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail='Inventory item service unavailable') from exc
    if response.status_code >= 400:
        try:
            body = response.json()
            code = body.get('code', '') if isinstance(body, dict) else ''
        except ValueError:
            code = ''
        status = {'42501': 403, 'P0002': 404, '23514': 422, '22023': 422, '23505': 409}.get(code, 503)
        raise HTTPException(status_code=status, detail='Physical item link rejected')
    try:
        result = response.json()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail='Invalid inventory item service response') from exc
    if not isinstance(result, dict) or result.get('product_id') != str(product_id):
        raise HTTPException(status_code=503, detail='Invalid inventory item service response')
    return result


def require_stocktake_role(
    business_id: UUID,
    business: dict,
    *,
    admin_only: bool = False,
    allowed_roles: set[str] | None = None,
) -> dict:
    roles = allowed_roles if allowed_roles is not None else ({'admin'} if admin_only else {'owner', 'admin'})
    return require_business_role(str(business_id), roles, business)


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
        'select': 'product_id,inventory_item_id,quantity_on_hand,stock_unit,updated_at,stock_revision',
        'business_id': f'eq.{business_id}',
        'order': 'inventory_item_id.asc',
        'limit': '1000',
    })
    products = await query_rows('business_products', user['access_token'], {
        'select': 'id,sku,product_name,base_unit,track_stock,inventory_item_id,is_active',
        'business_id': f'eq.{business_id}',
        'limit': '1000',
    })
    by_id = {product['id']: product for product in products}
    by_item: dict[str, list[dict]] = {}
    for product in products:
        item_id = product.get('inventory_item_id')
        if item_id:
            by_item.setdefault(item_id, []).append(product)
    stock = [
        {'product': by_id.get(row['product_id']), 'products': by_item.get(row['inventory_item_id'], []), **row}
        for row in balances
    ]
    return {'stock': stock, 'limit': 1000}


@router.get('/items')
async def list_physical_inventory_items(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'inventory_products')
    token = user['access_token']
    items = await query_rows('business_inventory_items', token, {
        'select': 'id,business_id,item_class,base_unit,is_active,created_by,created_at,updated_at',
        'business_id': f'eq.{business_id}',
        'is_active': 'eq.true',
        'order': 'created_at.asc,id.asc',
        'limit': '1000',
    })
    products = await query_rows('business_products', token, {
        'select': 'id,sku,product_name,base_unit,track_stock,inventory_item_id,is_active',
        'business_id': f'eq.{business_id}',
        'track_stock': 'eq.true',
        'is_active': 'eq.true',
        'limit': '1000',
    })
    by_item: dict[str, list[dict]] = {}
    for product in products:
        item_id = product.get('inventory_item_id')
        if item_id:
            by_item.setdefault(item_id, []).append(product)
    return {'items': [{**item, 'products': by_item.get(item['id'], [])} for item in items], 'limit': 1000}


@router.post('/products/{product_id}/physical-item')
async def link_product_physical_item(
    business_id: UUID,
    product_id: UUID,
    request: PhysicalItemLink,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_business_role(str(business_id), {'owner', 'admin'}, business)
    await require_module_view(business_id, user, business, 'inventory_products')
    await require_module_action(business_id, user, business, 'inventory_products', 'edit')
    return await link_physical_item(business_id, product_id, user['access_token'], request)


@router.get('/movements')
async def list_stock_movements(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'inventory_products')
    rows = await query_rows('business_stock_movements', user['access_token'], {
        'select': 'id,product_id,inventory_item_id,movement_type,quantity_delta,quantity_before,quantity_after,stock_unit,reason,idempotency_key,reverses_movement_id,actor_user_id,created_at',
        'business_id': f'eq.{business_id}',
        'order': 'created_at.desc,id.desc',
        'limit': '100',
    })
    return {'movements': rows, 'limit': 100}


@router.get('/products')
async def list_stocktake_products(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'inventory_products')
    products = await query_rows('business_products', user['access_token'], {
        'select': 'id,sku,product_name,track_stock,inventory_item_id,is_active',
        'business_id': f'eq.{business_id}',
        'is_active': 'eq.true',
        'track_stock': 'eq.true',
        'order': 'sku.asc,id.asc',
        'limit': '500',
    })
    return {'products': products, 'limit': 500}


@router.get('/stocktakes')
async def list_stocktakes(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'inventory_products')
    token = user['access_token']
    headers = await query_rows('business_stocktakes', token, {
        'select': 'id,status,created_by,created_at,reviewed_by,reviewed_at,posted_by,posted_at,closed_at,cancelled_at',
        'business_id': f'eq.{business_id}',
        'order': 'created_at.desc,id.desc',
        'limit': '20',
    })
    active = next((row for row in headers if row['status'] in {'draft', 'reviewed', 'posted'}), None)
    lines = []
    if active:
        lines = await query_rows('business_stocktake_lines', token, {
            'select': 'id,stocktake_id,product_id,inventory_item_id,opening_quantity,stock_unit,counted_quantity,baseline_quantity,baseline_revision,count_recorded_at,is_selected',
            'business_id': f'eq.{business_id}',
            'stocktake_id': f'eq.{active["id"]}',
            'order': 'product_id.asc',
            'limit': '500',
        })
        product_ids = [row['product_id'] for row in lines]
        item_ids = [row['inventory_item_id'] for row in lines]
        if product_ids and item_ids:
            product_filter = 'in.(' + ','.join(product_ids) + ')'
            item_filter = 'in.(' + ','.join(item_ids) + ')'
            products = await query_rows('business_products', token, {
                'select': 'id,sku,product_name,base_unit,inventory_item_id,is_active',
                'business_id': f'eq.{business_id}',
                'id': product_filter,
                'limit': '500',
            })
            stocks = await query_rows('business_stock_control', token, {
                'select': 'inventory_item_id,quantity_on_hand,stock_unit,stock_revision',
                'business_id': f'eq.{business_id}',
                'inventory_item_id': item_filter,
                'limit': '500',
            })
            products_by_id = {row['id']: row for row in products}
            stock_by_item = {row['inventory_item_id']: row for row in stocks}
            for line in lines:
                line['product'] = products_by_id.get(line['product_id'])
                current = stock_by_item.get(line['inventory_item_id'], {})
                current_revision = int(current.get('stock_revision', 0))
                baseline_revision = line.get('baseline_revision')
                line['current_quantity'] = current.get('quantity_on_hand', '0.000')
                line['current_revision'] = current_revision
                line['stock_changed_after_count'] = (
                    baseline_revision is not None and current_revision != int(baseline_revision)
                )
                line['movement_count_since_count'] = (
                    max(0, current_revision - int(baseline_revision))
                    if baseline_revision is not None else 0
                )
                line['variance'] = (
                    str(Decimal(line['counted_quantity']) - Decimal(line['baseline_quantity']))
                    if line.get('counted_quantity') is not None else None
                )
    return {
        'active': ({**active, 'lines': lines} if active else None),
        'history': headers,
        'limit': 20,
    }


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


@router.post('/stocktakes', status_code=201)
async def create_stocktake(
    business_id: UUID,
    request: StocktakeCreate,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_stocktake_role(business_id, business)
    await require_module_view(business_id, user, business, 'inventory_products')
    await require_module_action(business_id, user, business, 'inventory_products', 'create')
    if request.workflow_version == 2:
        return await stocktake_rpc('aamaz_create_stocktake_v2', user['access_token'], {
            'p_business_id': str(business_id),
            'p_stocktake_type': request.workflow_type,
            'p_template_revision_id': (
                str(request.template_revision_id) if request.template_revision_id else None
            ),
            'p_product_ids': [str(item) for item in request.product_ids] if request.product_ids else None,
            'p_location_ids': [str(item) for item in request.location_ids] if request.location_ids else None,
            'p_idempotency_key': request.idempotency_key,
        })
    return await stocktake_rpc('aamaz_create_stocktake', user['access_token'], {
        'p_business_id': str(business_id),
        'p_product_ids': [str(item) for item in request.product_ids or []],
        'p_idempotency_key': request.idempotency_key,
    })


@router.post('/stocktakes/{stocktake_id}/lines/{line_id}/count')
async def save_stocktake_count(
    business_id: UUID,
    stocktake_id: UUID,
    line_id: UUID,
    request: StocktakeCount,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'inventory_products')
    await require_module_action(business_id, user, business, 'inventory_products', 'create')
    if request.workflow_version == 2:
        return await stocktake_rpc('aamaz_save_stocktake_count_v2', user['access_token'], {
            'p_business_id': str(business_id),
            'p_stocktake_id': str(stocktake_id),
            'p_line_id': str(line_id),
            'p_observation_id': None,
            'p_counted_quantity': (
                str(request.counted_quantity) if request.counted_quantity is not None else None
            ),
            'p_idempotency_key': request.idempotency_key,
        })
    require_stocktake_role(business_id, business)
    return await stocktake_rpc('aamaz_save_stocktake_count', user['access_token'], {
        'p_business_id': str(business_id),
        'p_stocktake_id': str(stocktake_id),
        'p_line_id': str(line_id),
        'p_counted_quantity': (
            str(request.counted_quantity) if request.counted_quantity is not None else None
        ),
        'p_idempotency_key': request.idempotency_key,
    })


@router.post('/stocktakes/{stocktake_id}/observations/{observation_id}/count')
async def save_stocktake_observation_count(
    business_id: UUID,
    stocktake_id: UUID,
    observation_id: UUID,
    request: StocktakeCount,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    if request.workflow_version != 2:
        raise HTTPException(status_code=422, detail='Aggregate observations require workflow_version 2')
    await require_module_view(business_id, user, business, 'inventory_products')
    await require_module_action(business_id, user, business, 'inventory_products', 'create')
    return await stocktake_rpc('aamaz_save_stocktake_count_v2', user['access_token'], {
        'p_business_id': str(business_id),
        'p_stocktake_id': str(stocktake_id),
        'p_line_id': None,
        'p_observation_id': str(observation_id),
        'p_counted_quantity': (
            str(request.counted_quantity) if request.counted_quantity is not None else None
        ),
        'p_idempotency_key': request.idempotency_key,
    })


@router.post('/stocktakes/{stocktake_id}/submit')
async def submit_stocktake(
    business_id: UUID,
    stocktake_id: UUID,
    request: StocktakeAction,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'inventory_products')
    await require_module_action(business_id, user, business, 'inventory_products', 'create')
    return await stocktake_rpc('aamaz_submit_stocktake_v2', user['access_token'], {
        'p_business_id': str(business_id),
        'p_stocktake_id': str(stocktake_id),
        'p_idempotency_key': request.idempotency_key,
    })


@router.post('/stocktakes/{stocktake_id}/review')
async def review_stocktake(
    business_id: UUID,
    stocktake_id: UUID,
    request: StocktakeReview,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    if request.workflow_version == 2:
        require_stocktake_role(business_id, business, allowed_roles={'owner', 'admin'})
    else:
        require_stocktake_role(business_id, business, admin_only=True)
    await require_module_view(business_id, user, business, 'inventory_products')
    await require_module_action(business_id, user, business, 'inventory_products', 'approve')
    if request.workflow_version == 2:
        return await stocktake_rpc('aamaz_review_stocktake_v2', user['access_token'], {
            'p_business_id': str(business_id),
            'p_stocktake_id': str(stocktake_id),
            'p_decision': request.decision,
            'p_comment': request.comment or '',
            'p_classifications': request.classifications,
            'p_idempotency_key': request.idempotency_key,
        })
    return await stocktake_rpc('aamaz_review_stocktake', user['access_token'], {
        'p_business_id': str(business_id),
        'p_stocktake_id': str(stocktake_id),
        'p_selected_line_ids': [str(item) for item in request.selected_line_ids or []],
        'p_idempotency_key': request.idempotency_key,
    })


@router.post('/stocktakes/{stocktake_id}/post')
async def post_stocktake(
    business_id: UUID,
    stocktake_id: UUID,
    request: StocktakeAction,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    if request.workflow_version == 2:
        require_stocktake_role(business_id, business, allowed_roles={'owner', 'admin'})
    else:
        require_stocktake_role(business_id, business, admin_only=True)
    await require_module_view(business_id, user, business, 'inventory_products')
    await require_module_action(business_id, user, business, 'inventory_products', 'approve')
    if request.workflow_version == 2:
        return await stocktake_rpc('aamaz_post_stocktake_v2', user['access_token'], {
            'p_business_id': str(business_id),
            'p_stocktake_id': str(stocktake_id),
            'p_idempotency_key': request.idempotency_key,
        })
    return await stocktake_rpc('aamaz_post_stocktake', user['access_token'], {
        'p_business_id': str(business_id),
        'p_stocktake_id': str(stocktake_id),
        'p_idempotency_key': request.idempotency_key,
    })


@router.post('/stocktakes/{stocktake_id}/corrections', status_code=201)
async def create_stocktake_correction(
    business_id: UUID,
    stocktake_id: UUID,
    request: StocktakeCorrection,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_stocktake_role(business_id, business, allowed_roles={'owner', 'admin'})
    await require_module_view(business_id, user, business, 'inventory_products')
    await require_module_action(business_id, user, business, 'inventory_products', 'approve')
    return await stocktake_rpc('aamaz_create_stocktake_correction', user['access_token'], {
        'p_business_id': str(business_id),
        'p_original_stocktake_id': str(stocktake_id),
        'p_reason': request.reason,
        'p_idempotency_key': request.idempotency_key,
    })


@router.post('/stocktakes/{stocktake_id}/close')
async def close_stocktake(
    business_id: UUID,
    stocktake_id: UUID,
    request: StocktakeAction,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_stocktake_role(business_id, business, admin_only=True)
    await require_module_view(business_id, user, business, 'inventory_products')
    await require_module_action(business_id, user, business, 'inventory_products', 'approve')
    return await stocktake_rpc('aamaz_close_stocktake', user['access_token'], {
        'p_business_id': str(business_id),
        'p_stocktake_id': str(stocktake_id),
        'p_idempotency_key': request.idempotency_key,
    })


@router.post('/stocktakes/{stocktake_id}/cancel')
async def cancel_stocktake(
    business_id: UUID,
    stocktake_id: UUID,
    request: StocktakeCancel,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_stocktake_role(business_id, business, admin_only=True)
    await require_module_view(business_id, user, business, 'inventory_products')
    await require_module_action(business_id, user, business, 'inventory_products', 'approve')
    return await stocktake_rpc('aamaz_cancel_stocktake', user['access_token'], {
        'p_business_id': str(business_id),
        'p_stocktake_id': str(stocktake_id),
        'p_reason': request.reason,
        'p_idempotency_key': request.idempotency_key,
    })
