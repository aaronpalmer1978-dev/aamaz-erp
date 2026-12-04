"""Business-scoped stock reads and default-off inventory adjustments."""
import math
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from auth import get_current_business, get_current_user, get_settings, require_business_role
from users import query_rows, require_module_action, require_module_view

router = APIRouter(prefix='/api/business/{business_id}/inventory', tags=['Inventory'])

STOCKTAKE_RPC_REQUIRED_FIELDS = {
    'aamaz_create_stocktake_v2': ('stocktake_id', 'status', 'line_count', 'replayed'),
    # The SQL count RPC intentionally returns the target IDs and replay marker,
    # but no status. The workflow's status transition is observed on the next read.
    'aamaz_save_stocktake_count_v2': ('stocktake_id', 'line_id', 'observation_id', 'replayed'),
    'aamaz_submit_stocktake_v2': ('stocktake_id', 'status', 'replayed'),
    'aamaz_review_stocktake_v2': ('stocktake_id', 'status', 'replayed'),
    'aamaz_post_stocktake_v2': ('stocktake_id', 'status', 'posted_lines', 'replayed'),
    'aamaz_create_stocktake_correction': ('stocktake_id', 'status', 'replayed'),
    'aamaz_create_stocktake': ('stocktake_id', 'status', 'line_count', 'replayed'),
    'aamaz_save_stocktake_count': (
        'stocktake_id', 'line_id', 'counted_quantity', 'baseline_quantity', 'replayed',
    ),
    'aamaz_review_stocktake': ('stocktake_id', 'status', 'selected_count', 'replayed'),
    'aamaz_post_stocktake': ('stocktake_id', 'status', 'posted_lines', 'replayed'),
    'aamaz_close_stocktake': ('stocktake_id', 'status', 'replayed'),
    'aamaz_cancel_stocktake': ('stocktake_id', 'status', 'replayed'),
}

STOCKTAKE_RPC_UUID_FIELDS = {
    'aamaz_create_stocktake_v2': ('stocktake_id',),
    'aamaz_save_stocktake_count_v2': ('stocktake_id', 'line_id', 'observation_id'),
    'aamaz_submit_stocktake_v2': ('stocktake_id',),
    'aamaz_review_stocktake_v2': ('stocktake_id',),
    'aamaz_post_stocktake_v2': ('stocktake_id',),
    'aamaz_create_stocktake_correction': ('stocktake_id',),
    'aamaz_create_stocktake': ('stocktake_id',),
    'aamaz_save_stocktake_count': ('stocktake_id', 'line_id'),
    'aamaz_review_stocktake': ('stocktake_id',),
    'aamaz_post_stocktake': ('stocktake_id',),
    'aamaz_close_stocktake': ('stocktake_id',),
    'aamaz_cancel_stocktake': ('stocktake_id',),
}
STOCKTAKE_RPC_NULLABLE_UUID_FIELDS = {
    'aamaz_save_stocktake_count_v2': frozenset({'line_id', 'observation_id'}),
}
STOCKTAKE_RPC_NONNEGATIVE_INTEGER_FIELDS = {
    'aamaz_create_stocktake_v2': ('line_count',),
    'aamaz_review_stocktake_v2': ('selected_count',),
    'aamaz_post_stocktake_v2': ('posted_lines',),
    'aamaz_create_stocktake': ('line_count',),
    'aamaz_review_stocktake': ('selected_count',),
    'aamaz_post_stocktake': ('posted_lines',),
}
STOCKTAKE_RPC_NULLABLE_NUMBER_FIELDS = {
    'aamaz_save_stocktake_count': ('counted_quantity', 'baseline_quantity'),
}


def _is_uuid_response(value: object) -> bool:
    if not isinstance(value, str) or len(value) != 36:
        return False
    try:
        return str(UUID(value)) == value.lower()
    except ValueError:
        return False


def _valid_stocktake_rpc_response(name: str, result: object) -> bool:
    required_fields = STOCKTAKE_RPC_REQUIRED_FIELDS.get(name)
    if (required_fields is None or not isinstance(result, dict)
            or not _is_uuid_response(result.get('stocktake_id'))
            or not isinstance(result.get('replayed'), bool)):
        return False

    # Idempotent replays may use the deliberately smaller common shape. Any
    # operation-specific values that are present still need to be well-formed.
    expected_fields = ('stocktake_id', 'replayed') if result['replayed'] else required_fields
    if any(field not in result for field in expected_fields):
        return False

    nullable_uuid_fields = STOCKTAKE_RPC_NULLABLE_UUID_FIELDS.get(name, frozenset())
    for field in STOCKTAKE_RPC_UUID_FIELDS[name]:
        if field not in result:
            continue
        value = result[field]
        if value is None and field in nullable_uuid_fields:
            continue
        if not _is_uuid_response(value):
            return False

    if name == 'aamaz_save_stocktake_count_v2' and 'line_id' in result and 'observation_id' in result:
        # Physical lines and aggregate observations are mutually exclusive.
        if (result['line_id'] is None) == (result['observation_id'] is None):
            return False

    for field in STOCKTAKE_RPC_NONNEGATIVE_INTEGER_FIELDS.get(name, ()):
        if field in result and (type(result[field]) is not int or result[field] < 0):
            return False
    for field in STOCKTAKE_RPC_NULLABLE_NUMBER_FIELDS.get(name, ()):
        value = result.get(field)
        if (value is not None and
                (isinstance(value, bool) or not isinstance(value, (int, float))
                 or not math.isfinite(value) or value < 0)):
            return False
    if 'status' in result and (
            not isinstance(result['status'], str) or not result['status'].strip()):
        return False
    return True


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
    if not _valid_stocktake_rpc_response(name, result):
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


@router.get('/locations')
async def list_stock_locations(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    """List tenant locations through the existing read-only RLS surface."""
    await require_module_view(business_id, user, business, 'inventory_products')
    rows = await query_rows('business_stock_locations', user['access_token'], {
        'select': 'id,business_id,name,is_default,is_active,created_at,updated_at',
        'business_id': f'eq.{business_id}',
        'order': 'is_default.desc,name.asc,id.asc',
        'limit': '200',
    })
    return {'locations': rows, 'limit': 200}


@router.get('/stocktake-templates')
async def list_stocktake_templates(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    """List tenant templates and immutable revisions; this route never writes."""
    await require_module_view(business_id, user, business, 'inventory_products')
    templates = await query_rows('business_stocktake_templates', user['access_token'], {
        'select': 'id,business_id,name,description,current_revision,is_archived,created_at,updated_at',
        'business_id': f'eq.{business_id}',
        'order': 'updated_at.desc,id.desc',
        'limit': '200',
    })
    if not templates:
        return {'templates': [], 'limit': 200}

    ids = ','.join(row['id'] for row in templates)
    revisions = await query_rows('business_stocktake_template_revisions', user['access_token'], {
        'select': 'id,business_id,template_id,revision_no,scope,reason,created_by,created_at',
        'business_id': f'eq.{business_id}',
        'template_id': f'in.({ids})',
        'order': 'template_id.asc,revision_no.desc',
        'limit': '1000',
    })
    by_template: dict[str, list[dict]] = {}
    for revision in revisions:
        by_template.setdefault(revision['template_id'], []).append(revision)
    return {
        'templates': [{**template, 'revisions': by_template.get(template['id'], [])} for template in templates],
        'limit': 200,
    }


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
        'select': 'id,status,workflow_type,template_revision_id,scope_snapshot,location_scope_snapshot,correction_of_stocktake_id,submission_revision,created_by,created_at,submitted_by,submitted_at,reviewed_by,reviewed_at,review_comment,posted_by,posted_at,closed_at,cancelled_at',
        'business_id': f'eq.{business_id}',
        'order': 'created_at.desc,id.desc',
        'limit': '20',
    })
    active_statuses = {'draft', 'counting', 'submitted', 'under_review', 'reviewed', 'returned', 'approved', 'posted'}
    active = next((row for row in headers if row['status'] in active_statuses), None)

    header_ids = [row['id'] for row in headers]
    correction_by_id: dict[str, dict] = {}
    linked_corrections: dict[str, list[dict]] = {}
    if header_ids:
        correction_filter = 'in.(' + ','.join(header_ids) + ')'
        corrections = await query_rows('business_stocktake_corrections', token, {
            'select': 'correction_stocktake_id,original_stocktake_id,reason,requested_by,created_at',
            'business_id': f'eq.{business_id}',
            'correction_stocktake_id': correction_filter,
            'limit': '100',
        })
        for correction in corrections:
            correction_by_id[correction['correction_stocktake_id']] = correction
        linked = await query_rows('business_stocktake_corrections', token, {
            'select': 'correction_stocktake_id,original_stocktake_id,reason,requested_by,created_at',
            'business_id': f'eq.{business_id}',
            'original_stocktake_id': correction_filter,
            'order': 'created_at.asc,correction_stocktake_id.asc',
            'limit': '1000',
        })
        for correction in linked:
            linked_corrections.setdefault(correction['original_stocktake_id'], []).append(correction)
        for header in headers:
            header['correction'] = correction_by_id.get(header['id'])
            header['linked_corrections'] = linked_corrections.get(header['id'], [])

    lines = []
    observations = []
    reconciliation_cases = []
    if active:
        lines = await query_rows('business_stocktake_lines', token, {
            'select': 'id,stocktake_id,product_id,variant_id,inventory_item_id,location_id,opening_quantity,stock_unit,counted_quantity,baseline_quantity,baseline_revision,baseline_location_revision,baseline_reserved_quantity,count_recorded_at,counted_by,is_selected',
            'business_id': f'eq.{business_id}',
            'stocktake_id': f'eq.{active["id"]}',
            'order': 'location_id.asc,product_id.asc,inventory_item_id.asc,id.asc',
            'limit': '1000',
        })
        observations = await query_rows('business_stocktake_aggregate_observations', token, {
            'select': 'id,stocktake_id,product_id,location_id,unit,expected_quantity,counted_quantity,baseline_revision_snapshot,baseline_location_revision,baseline_reserved_quantity,counted_by,count_recorded_at,created_at,updated_at',
            'business_id': f'eq.{business_id}',
            'stocktake_id': f'eq.{active["id"]}',
            'order': 'location_id.asc,product_id.asc,id.asc',
            'limit': '1000',
        })

        review_lines: list[dict] = []
        if active.get('submission_revision'):
            review_lines = await query_rows('business_stocktake_review_lines', token, {
                'select': 'line_id,is_selected,variance_classification,review_comment,reviewed_by,reviewed_at',
                'business_id': f'eq.{business_id}',
                'stocktake_id': f'eq.{active["id"]}',
                'submission_revision': f'eq.{active["submission_revision"]}',
                'order': 'line_id.asc',
                'limit': '1000',
            })
        review_by_line = {row['line_id']: row for row in review_lines}

        if observations:
            reconciliation_cases = await query_rows('business_stocktake_reconciliation_cases', token, {
                'select': 'id,observation_id,case_status,observed_quantity,evidence,created_by,created_at,resolved_by,resolved_at',
                'business_id': f'eq.{business_id}',
                'stocktake_id': f'eq.{active["id"]}',
                'order': 'created_at.asc,id.asc',
                'limit': '1000',
            })
        cases_by_observation = {row['observation_id']: row for row in reconciliation_cases}

        product_ids = list(dict.fromkeys(
            [row['product_id'] for row in lines] + [row['product_id'] for row in observations]
        ))
        variants: list[dict] = []
        needs_variants = bool(observations) or any(row.get('variant_id') for row in lines)
        if product_ids and needs_variants:
            variants = await query_rows('business_product_variants', token, {
                'select': 'id,product_id,variant_number,variant_code,option_values,inventory_item_id,lifecycle_status',
                'business_id': f'eq.{business_id}',
                'product_id': 'in.(' + ','.join(product_ids) + ')',
                'lifecycle_status': 'eq.active',
                'order': 'product_id.asc,id.asc',
                'limit': '5000',
            })
        products = []
        if product_ids:
            products = await query_rows('business_products', token, {
                'select': 'id,sku,product_name,base_unit,inventory_tracking_mode,track_stock,inventory_item_id,is_active',
                'business_id': f'eq.{business_id}',
                'id': 'in.(' + ','.join(product_ids) + ')',
                'limit': '1000',
            })
        products_by_id = {row['id']: row for row in products}

        location_ids = list(dict.fromkeys(
            [row['location_id'] for row in lines if row.get('location_id')]
            + [row['location_id'] for row in observations if row.get('location_id')]
        ))
        items_by_location: dict[str, set[str]] = {}
        for row in lines:
            if row.get('location_id') and row.get('inventory_item_id'):
                items_by_location.setdefault(row['location_id'], set()).add(row['inventory_item_id'])
        for row in observations:
            if row.get('location_id'):
                for variant in variants:
                    if variant['product_id'] == row['product_id'] and variant.get('inventory_item_id'):
                        items_by_location.setdefault(row['location_id'], set()).add(variant['inventory_item_id'])

        location_balances: dict[tuple[str, str], dict] = {}
        for location_id, item_ids_at_location in items_by_location.items():
            if not item_ids_at_location:
                continue
            balances = await query_rows('business_stock_location_balances', token, {
                'select': 'location_id,inventory_item_id,quantity_on_hand,stock_revision',
                'business_id': f'eq.{business_id}',
                'location_id': f'eq.{location_id}',
                'inventory_item_id': 'in.(' + ','.join(sorted(item_ids_at_location)) + ')',
                'limit': str(len(item_ids_at_location)),
            })
            for balance in balances:
                location_balances[(balance['location_id'], balance['inventory_item_id'])] = balance

        item_ids = list(dict.fromkeys(
            [row['inventory_item_id'] for row in lines if row.get('inventory_item_id')]
            + [variant['inventory_item_id'] for variant in variants if variant.get('inventory_item_id')]
        ))
        global_revisions: dict[str, int] = {}
        if item_ids:
            stocks = await query_rows('business_stock_control', token, {
                'select': 'inventory_item_id,stock_revision',
                'business_id': f'eq.{business_id}',
                'inventory_item_id': 'in.(' + ','.join(dict.fromkeys(item_ids)) + ')',
                'limit': '1000',
            })
            global_revisions = {row['inventory_item_id']: int(row.get('stock_revision') or 0) for row in stocks}

        locations = []
        if location_ids:
            locations = await query_rows('business_stock_locations', token, {
                'select': 'id,name,is_default,is_active',
                'business_id': f'eq.{business_id}',
                'id': 'in.(' + ','.join(location_ids) + ')',
                'limit': '200',
            })
        locations_by_id = {row['id']: row for row in locations}
        variants_by_id = {row['id']: row for row in variants}

        for line in lines:
            line['product'] = products_by_id.get(line['product_id'])
            line['variant'] = variants_by_id.get(line.get('variant_id'))
            line['location'] = locations_by_id.get(line.get('location_id'))
            current = location_balances.get((line.get('location_id'), line['inventory_item_id']), {})
            current_location_revision = int(current.get('stock_revision') or 0)
            current_global_revision = global_revisions.get(line['inventory_item_id'], 0)
            baseline_location_revision = line.get('baseline_location_revision')
            baseline_global_revision = line.get('baseline_revision')
            line['current_quantity'] = current.get('quantity_on_hand', '0.000')
            line['current_location_revision'] = current_location_revision
            line['current_revision'] = current_global_revision
            line['stock_changed_after_count'] = (
                (baseline_global_revision is not None and current_global_revision != int(baseline_global_revision))
                or (baseline_location_revision is not None and current_location_revision != int(baseline_location_revision))
            )
            line['movement_count_since_count'] = (
                max(0, current_global_revision - int(baseline_global_revision))
                if baseline_global_revision is not None else 0
            )
            line['location_revision_delta'] = (
                max(0, current_location_revision - int(baseline_location_revision))
                if baseline_location_revision is not None else 0
            )
            line['variance'] = (
                str(Decimal(line['counted_quantity']) - Decimal(line['baseline_quantity']))
                if line.get('counted_quantity') is not None and line.get('baseline_quantity') is not None else None
            )
            line['review'] = review_by_line.get(line['id'])

        variants_by_product: dict[str, list[dict]] = {}
        for variant in variants:
            variants_by_product.setdefault(variant['product_id'], []).append(variant)
        for observation in observations:
            observation['product'] = products_by_id.get(observation['product_id'])
            observation['location'] = locations_by_id.get(observation.get('location_id'))
            observation['reconciliation_case'] = cases_by_observation.get(observation['id'])
            baseline_snapshot = observation.get('baseline_revision_snapshot') or {}
            current_variant_balances = []
            current_total = Decimal('0')
            revision_evidence_changed = False
            for variant in variants_by_product.get(observation['product_id'], []):
                item_id = variant.get('inventory_item_id')
                if not item_id:
                    continue
                current = location_balances.get((observation['location_id'], item_id), {})
                quantity = Decimal(current.get('quantity_on_hand') or '0')
                current_total += quantity
                current_location_revision = int(current.get('stock_revision') or 0)
                current_global_revision = global_revisions.get(item_id, 0)
                baseline = baseline_snapshot.get(variant['id'], {})
                if baseline and (
                    current_location_revision != int(baseline.get('location_revision', 0))
                    or current_global_revision != int(baseline.get('global_revision', 0))
                ):
                    revision_evidence_changed = True
                current_variant_balances.append({
                    'variant_id': variant['id'],
                    'variant_code': variant['variant_code'],
                    'inventory_item_id': item_id,
                    'location_id': observation['location_id'],
                    'quantity_on_hand': str(quantity),
                    'location_revision': current_location_revision,
                    'global_revision': current_global_revision,
                    'baseline': baseline or None,
                })
            observation['current_variant_balances'] = current_variant_balances
            observation['current_quantity'] = str(current_total)
            observation['revision_evidence_changed'] = revision_evidence_changed
            observation['variance'] = (
                str(Decimal(observation['counted_quantity']) - Decimal(observation['expected_quantity']))
                if observation.get('counted_quantity') is not None else None
            )

    return {
        'active': ({**active, 'lines': lines, 'observations': observations} if active else None),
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
