"""Business-scoped product master API backed by Supabase RLS."""
import re
from typing import Annotated
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from auth import get_current_business, get_current_user, get_settings, require_business_role
from users import query_rows, require_module_action, require_module_view

router = APIRouter(prefix='/api/business/{business_id}', tags=['Products'])
PRODUCT_COLUMNS = (
    'id,business_id,sku,legacy_sku,product_name,description,category,sub_category,base_unit,track_stock,inventory_item_id,is_active,'
    'created_at,updated_at'
)
UNIT_PATTERN = re.compile(r'^[a-z0-9][a-z0-9._/-]{0,23}$')


def clean_sku(value):
    if isinstance(value, str):
        return value.strip().upper()
    return value


def clean_optional_text(value):
    if isinstance(value, str):
        return value.strip() or None
    return value


def clean_required_text(value):
    if isinstance(value, str):
        return value.strip()
    return value


def clean_unit(value):
    if isinstance(value, str):
        return value.strip().lower() or None
    return value


def validate_unit(value):
    if value is not None and not UNIT_PATTERN.fullmatch(value):
        raise ValueError('Base unit must use lowercase letters, numbers, dots, slashes, or hyphens')
    return value


class ProductCreate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    sku: str = Field(min_length=1, max_length=64)
    legacy_sku: str | None = Field(default=None, max_length=64)
    product_name: str = Field(min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=2000)
    category: str | None = Field(default=None, max_length=100)
    sub_category: str | None = Field(default=None, max_length=100)
    base_unit: str | None = Field(default=None, max_length=24)
    track_stock: bool = False

    _clean_sku = field_validator('sku', mode='before')(clean_sku)
    _clean_name = field_validator('product_name', mode='before')(clean_required_text)
    _clean_optional = field_validator('legacy_sku', 'description', 'category', 'sub_category', mode='before')(clean_optional_text)
    _clean_unit = field_validator('base_unit', mode='before')(clean_unit)
    _validate_unit = field_validator('base_unit')(validate_unit)

    @model_validator(mode='after')
    def tracked_products_need_a_unit(self):
        if self.track_stock and self.base_unit is None:
            raise ValueError('Set the inventory base unit before tracking stock for this product')
        return self


class ProductUpdate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    sku: str | None = Field(default=None, min_length=1, max_length=64)
    legacy_sku: str | None = Field(default=None, max_length=64)
    product_name: str | None = Field(default=None, min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=2000)
    category: str | None = Field(default=None, max_length=100)
    sub_category: str | None = Field(default=None, max_length=100)
    base_unit: str | None = Field(default=None, max_length=24)
    track_stock: bool | None = None
    is_active: bool | None = None

    _clean_sku = field_validator('sku', mode='before')(clean_sku)
    _clean_name = field_validator('product_name', mode='before')(clean_required_text)
    _clean_optional = field_validator('legacy_sku', 'description', 'category', 'sub_category', mode='before')(clean_optional_text)
    _clean_unit = field_validator('base_unit', mode='before')(clean_unit)
    _validate_unit = field_validator('base_unit')(validate_unit)

    @model_validator(mode='after')
    def tracked_products_need_a_unit_when_supplied(self):
        if self.track_stock is True and 'base_unit' in self.model_fields_set and self.base_unit is None:
            raise ValueError('Set the inventory base unit before tracking stock for this product')
        return self


async def product_request(
    method: str,
    business_id: UUID,
    token: str,
    *,
    product_id: UUID | None = None,
    params: dict | None = None,
    payload: dict | None = None,
) -> list[dict]:
    settings = get_settings()
    headers = {
        'apikey': settings.supabase_publishable_key,
        'Authorization': f'Bearer {token}',
        'Content-Type': 'application/json',
    }
    query = dict(params or {})
    query.setdefault('select', PRODUCT_COLUMNS)
    query['business_id'] = f'eq.{business_id}'
    if product_id is not None:
        query['id'] = f'eq.{product_id}'
    if method in {'POST', 'PATCH'}:
        headers['Prefer'] = 'return=representation'
    path = 'business_products'
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.request(
                method,
                f'{settings.supabase_url.rstrip("/")}/rest/v1/{path}',
                headers=headers,
                params=query,
                json=payload,
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail='Product service unavailable') from exc

    if response.status_code >= 400:
        try:
            error = response.json()
            code = error.get('code', '') if isinstance(error, dict) else ''
        except ValueError:
            code = ''
        status = {
            '42501': 403,
            'P0002': 404,
            '23505': 409,
            '23503': 409,
            '23514': 422,
            '22P02': 400,
        }.get(code, 503)
        raise HTTPException(status_code=status, detail='Product request rejected')
    try:
        rows = response.json()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail='Invalid product service response') from exc
    if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
        raise HTTPException(status_code=503, detail='Invalid product service response')
    return rows


@router.get('/products')
async def list_products(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
    q: Annotated[str | None, Query(max_length=80)] = None,
    include_inactive: bool = False,
    stock_tracked_only: bool = False,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    await require_module_view(business_id, user, business, 'inventory_products')
    params = {'order': 'sku.asc', 'limit': str(limit + 1), 'offset': str(offset)}
    if not include_inactive:
        params['is_active'] = 'eq.true'
    if stock_tracked_only:
        params['track_stock'] = 'eq.true'
    if q and q.strip():
        term = re.sub(r'[^\w -]', '', q.strip(), flags=re.UNICODE)[:80]
        if term:
            params['or'] = f'(sku.ilike.*{term}*,product_name.ilike.*{term}*)'
    rows = await product_request('GET', business_id, user['access_token'], params=params)
    return {
        'products': rows[:limit],
        'limit': limit,
        'offset': offset,
        'has_more': len(rows) > limit,
    }


@router.post('/products', status_code=201)
async def create_product(
    business_id: UUID,
    request: ProductCreate,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_action(business_id, user, business, 'inventory_products', 'create')
    payload = request.model_dump()
    payload['business_id'] = str(business_id)
    rows = await product_request('POST', business_id, user['access_token'], payload=payload)
    if len(rows) != 1:
        raise HTTPException(status_code=503, detail='Product service did not create one product')
    return {'product': rows[0]}


@router.get('/products/{product_id}')
async def get_product(
    business_id: UUID,
    product_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'inventory_products')
    rows = await product_request(
        'GET', business_id, user['access_token'], product_id=product_id,
    )
    if len(rows) != 1:
        raise HTTPException(status_code=404, detail='Product not found')
    return {'product': rows[0]}


@router.patch('/products/{product_id}')
async def update_product(
    business_id: UUID,
    product_id: UUID,
    request: ProductUpdate,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_action(business_id, user, business, 'inventory_products', 'edit')
    payload = request.model_dump(exclude_unset=True)
    if not payload:
        raise HTTPException(status_code=400, detail='No product changes supplied')
    if any(field in payload and payload[field] is None for field in ('sku', 'product_name', 'is_active', 'track_stock')):
        raise HTTPException(status_code=422, detail='Product fields cannot be null')
    rows = await product_request(
        'PATCH', business_id, user['access_token'], product_id=product_id, payload=payload,
    )
    if len(rows) != 1:
        raise HTTPException(status_code=404, detail='Product not found')
    return {'product': rows[0]}


@router.get('/products/{product_id}/audit')
async def list_product_audit(
    business_id: UUID,
    product_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_business_role(str(business_id), {'owner', 'admin'}, business)
    await require_module_view(business_id, user, business, 'administration')
    rows = await query_rows('business_audit_events', user['access_token'], {
        'select': 'id,actor_user_id,entity_id,action,details,created_at',
        'business_id': f'eq.{business_id}',
        'entity_type': 'eq.product',
        'entity_id': f'eq.{product_id}',
        'order': 'created_at.desc',
        'limit': '100',
    })
    return {'events': rows, 'limit': 100}
