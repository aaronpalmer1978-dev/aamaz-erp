"""Business-scoped product master API backed by Supabase RLS."""
import json
import re
from decimal import Decimal, InvalidOperation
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
    'default_production_lead_time_minutes,created_at,updated_at'
)
MAX_PRODUCT_LEAD_TIME_MINUTES = 2_147_483_647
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
    default_production_lead_time_minutes: int | None = Field(
        default=None, strict=True, ge=0, le=MAX_PRODUCT_LEAD_TIME_MINUTES,
    )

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
    default_production_lead_time_minutes: int | None = Field(
        default=None, strict=True, ge=0, le=MAX_PRODUCT_LEAD_TIME_MINUTES,
    )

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


class ProductManualGrossAmount(BaseModel):
    model_config = ConfigDict(extra='forbid')
    gross_amount_aud: str = Field(min_length=1, max_length=15)

    @field_validator('gross_amount_aud', mode='before')
    @classmethod
    def normalize_positive_aud_amount(cls, value):
        if not isinstance(value, str):
            raise ValueError('Enter the amount as a decimal string')
        amount_text = value.strip()
        if not re.fullmatch(r'(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,2})?', amount_text):
            raise ValueError('Enter an AUD amount with no more than two decimal places')
        try:
            amount = Decimal(amount_text)
        except InvalidOperation as exc:
            raise ValueError('Enter a valid AUD amount') from exc
        if amount <= 0:
            raise ValueError('The manual catalog amount must be greater than zero')
        return format(amount.quantize(Decimal('0.01')), '.2f')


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


async def manual_gross_price_request(
    method: str,
    business_id: UUID,
    product_id: UUID,
    token: str,
    *,
    gross_amount_aud: str | None = None,
) -> list[dict]:
    settings = get_settings()
    headers = {
        'apikey': settings.supabase_publishable_key,
        'Authorization': f'Bearer {token}',
        'Content-Type': 'application/json',
    }
    params = {
        'select': 'id,business_id,product_id,gross_amount_aud,currency_code,created_at,updated_at',
        'business_id': f'eq.{business_id}',
        'product_id': f'eq.{product_id}',
    }
    payload = None
    if method == 'POST':
        params['on_conflict'] = 'business_id,product_id'
        payload = {
            'business_id': str(business_id),
            'product_id': str(product_id),
            'gross_amount_aud': gross_amount_aud,
            'currency_code': 'AUD',
        }
        headers['Prefer'] = 'resolution=merge-duplicates,return=representation'
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.request(
                method,
                f'{settings.supabase_url.rstrip("/")}/rest/v1/business_product_manual_gross_prices',
                headers=headers,
                params=params,
                json=payload,
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail='Manual catalog amount service unavailable') from exc
    if response.status_code >= 400:
        try:
            error = response.json()
            code = error.get('code', '') if isinstance(error, dict) else ''
        except ValueError:
            code = ''
        status = {'42501': 403, 'P0002': 404, '23503': 409, '23514': 422, '22P02': 400}.get(code, 503)
        raise HTTPException(status_code=status, detail='Manual catalog amount request rejected')
    try:
        rows = json.loads(response.text, parse_float=Decimal)
    except ValueError as exc:
        raise HTTPException(status_code=503, detail='Invalid manual catalog amount response') from exc
    if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
        raise HTTPException(status_code=503, detail='Invalid manual catalog amount response')
    for row in rows:
        amount = row.get('gross_amount_aud')
        try:
            decimal_amount = Decimal(str(amount))
        except (InvalidOperation, ValueError, TypeError) as exc:
            raise HTTPException(status_code=503, detail='Invalid manual catalog amount response') from exc
        if (not decimal_amount.is_finite() or decimal_amount <= 0
                or decimal_amount != decimal_amount.quantize(Decimal('0.01'))):
            raise HTTPException(status_code=503, detail='Invalid manual catalog amount response')
        row['gross_amount_aud'] = format(decimal_amount, '.2f')
    return rows


async def require_aud_catalog_currency(business_id: UUID, token: str):
    rows = await query_rows('businesses', token, {
        'select': 'id,currency_code',
        'id': f'eq.{business_id}',
        'limit': '2',
    })
    if len(rows) != 1:
        raise HTTPException(status_code=404, detail='Business not found')
    if rows[0].get('currency_code') != 'AUD':
        raise HTTPException(status_code=409, detail='Manual AUD catalog amount is unavailable for this business currency')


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


@router.get('/products/{product_id}/manual-gross-amount')
async def get_manual_product_gross_amount(
    business_id: UUID,
    product_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_business_role(str(business_id), {'owner'}, business)
    await require_module_view(business_id, user, business, 'inventory_products')
    await require_aud_catalog_currency(business_id, user['access_token'])
    products = await product_request(
        'GET', business_id, user['access_token'], product_id=product_id,
        params={'select': 'id', 'limit': '2'},
    )
    if len(products) != 1:
        raise HTTPException(status_code=404, detail='Product not found')
    rows = await manual_gross_price_request(
        'GET', business_id, product_id, user['access_token'],
    )
    if len(rows) > 1:
        raise HTTPException(status_code=503, detail='Invalid manual catalog amount response')
    return {'amount': rows[0] if rows else None}


@router.put('/products/{product_id}/manual-gross-amount')
async def save_manual_product_gross_amount(
    business_id: UUID,
    product_id: UUID,
    request: ProductManualGrossAmount,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_business_role(str(business_id), {'owner'}, business)
    await require_module_action(business_id, user, business, 'inventory_products', 'edit')
    await require_aud_catalog_currency(business_id, user['access_token'])
    products = await product_request(
        'GET', business_id, user['access_token'], product_id=product_id,
        params={'select': 'id', 'limit': '2'},
    )
    if len(products) != 1:
        raise HTTPException(status_code=404, detail='Product not found')
    rows = await manual_gross_price_request(
        'POST', business_id, product_id, user['access_token'],
        gross_amount_aud=request.gross_amount_aud,
    )
    if len(rows) != 1:
        raise HTTPException(status_code=503, detail='Manual catalog amount was not saved')
    return {'amount': rows[0]}
