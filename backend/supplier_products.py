"""Owner-managed supplier item references with explicit unit conversions.

These records are master data only. They do not create purchase orders,
receipts, stock movements, prices, tax data, or accounting entries.
"""
import re
from decimal import Decimal
from typing import Annotated
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, field_validator

from auth import get_current_business, get_current_user, get_settings, require_business_role
from users import query_rows

router = APIRouter(prefix='/api/business/{business_id}', tags=['Supplier Products'])
SUPPLIER_PRODUCT_COLUMNS = (
    'id,business_id,supplier_id,product_id,supplier_item_code,supplier_product_name,'
    'purchase_unit,inventory_unit,units_per_purchase_unit,notes,is_active,created_at,updated_at'
)
UNIT_PATTERN = re.compile(r'^[a-z0-9][a-z0-9._/-]{0,23}$')


def clean_optional_text(value):
    if isinstance(value, str):
        return value.strip() or None
    return value


def clean_unit(value):
    if isinstance(value, str):
        return value.strip().lower()
    return value


class SupplierProductCreate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    supplier_id: UUID
    product_id: UUID
    supplier_item_code: str | None = Field(default=None, max_length=80)
    supplier_product_name: str | None = Field(default=None, max_length=160)
    purchase_unit: str = Field(min_length=1, max_length=24)
    inventory_unit: str = Field(min_length=1, max_length=24)
    units_per_purchase_unit: Decimal = Field(gt=0, max_digits=18, decimal_places=9)
    notes: str | None = Field(default=None, max_length=1000)

    _clean_optional = field_validator(
        'supplier_item_code', 'supplier_product_name', 'notes', mode='before'
    )(clean_optional_text)
    _clean_units = field_validator('purchase_unit', 'inventory_unit', mode='before')(clean_unit)

    @field_validator('purchase_unit', 'inventory_unit')
    @classmethod
    def validate_unit(cls, value: str) -> str:
        if not UNIT_PATTERN.fullmatch(value):
            raise ValueError('Unit labels must use lowercase letters, numbers, dots, slashes, or hyphens')
        return value

    @field_validator('units_per_purchase_unit')
    @classmethod
    def validate_conversion(cls, value: Decimal) -> Decimal:
        if not value.is_finite() or value <= 0:
            raise ValueError('Conversion quantity must be finite and greater than zero')
        return value


class SupplierProductUpdate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    supplier_item_code: str | None = Field(default=None, max_length=80)
    supplier_product_name: str | None = Field(default=None, max_length=160)
    purchase_unit: str | None = Field(default=None, min_length=1, max_length=24)
    inventory_unit: str | None = Field(default=None, min_length=1, max_length=24)
    units_per_purchase_unit: Decimal | None = Field(default=None, gt=0, max_digits=18, decimal_places=9)
    notes: str | None = Field(default=None, max_length=1000)
    is_active: bool | None = None

    _clean_optional = field_validator(
        'supplier_item_code', 'supplier_product_name', 'notes', mode='before'
    )(clean_optional_text)

    @field_validator('purchase_unit', 'inventory_unit', mode='before')
    @classmethod
    def normalize_units(cls, value):
        return clean_unit(value)

    @field_validator('purchase_unit', 'inventory_unit')
    @classmethod
    def validate_unit(cls, value: str | None) -> str | None:
        if value is not None and not UNIT_PATTERN.fullmatch(value):
            raise ValueError('Unit labels must use lowercase letters, numbers, dots, slashes, or hyphens')
        return value

    @field_validator('units_per_purchase_unit')
    @classmethod
    def validate_conversion(cls, value: Decimal | None) -> Decimal | None:
        if value is not None and (not value.is_finite() or value <= 0):
            raise ValueError('Conversion quantity must be finite and greater than zero')
        return value


def require_supplier_catalog_owner(business_id: UUID, business: dict) -> None:
    # Supplier contact and catalogue data share the existing owner-only
    # supplier boundary until a supplier-specific role policy is approved.
    require_business_role(str(business_id), {'owner'}, business)


async def supplier_product_request(
    method: str,
    business_id: UUID,
    token: str,
    *,
    supplier_product_id: UUID | None = None,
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
    query.setdefault('select', SUPPLIER_PRODUCT_COLUMNS)
    query['business_id'] = f'eq.{business_id}'
    if supplier_product_id is not None:
        query['id'] = f'eq.{supplier_product_id}'
    if method in {'POST', 'PATCH'}:
        headers['Prefer'] = 'return=representation'
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.request(
                method,
                f'{settings.supabase_url.rstrip("/")}/rest/v1/business_supplier_products',
                headers=headers,
                params=query,
                json=payload,
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail='Supplier product service unavailable') from exc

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
        raise HTTPException(status_code=status, detail='Supplier product request rejected')
    try:
        rows = response.json()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail='Invalid supplier product service response') from exc
    if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
        raise HTTPException(status_code=503, detail='Invalid supplier product service response')
    return rows


@router.get('/supplier-products')
async def list_supplier_products(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
    include_inactive: bool = False,
    limit: Annotated[int, Query(ge=1, le=500)] = 200,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    require_supplier_catalog_owner(business_id, business)
    params = {
        'order': 'supplier_id.asc,product_id.asc,purchase_unit.asc,id.asc',
        'limit': str(limit + 1),
        'offset': str(offset),
    }
    if not include_inactive:
        params['is_active'] = 'eq.true'
    rows = await supplier_product_request('GET', business_id, user['access_token'], params=params)
    return {
        'supplier_products': rows[:limit],
        'limit': limit,
        'offset': offset,
        'has_more': len(rows) > limit,
    }


@router.post('/supplier-products', status_code=201)
async def create_supplier_product(
    business_id: UUID,
    request: SupplierProductCreate,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_supplier_catalog_owner(business_id, business)
    payload = request.model_dump(mode='json')
    rows = await supplier_product_request(
        'POST', business_id, user['access_token'], payload=payload,
    )
    if len(rows) != 1:
        raise HTTPException(status_code=503, detail='Supplier product service did not create one reference')
    return {'supplier_product': rows[0]}


@router.patch('/supplier-products/{supplier_product_id}')
async def update_supplier_product(
    business_id: UUID,
    supplier_product_id: UUID,
    request: SupplierProductUpdate,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_supplier_catalog_owner(business_id, business)
    payload = request.model_dump(exclude_unset=True, mode='json')
    if not payload:
        raise HTTPException(status_code=400, detail='No supplier product changes supplied')
    if any(field in payload and payload[field] is None for field in (
        'purchase_unit', 'inventory_unit', 'units_per_purchase_unit', 'is_active'
    )):
        raise HTTPException(status_code=422, detail='Required supplier product fields cannot be null')
    rows = await supplier_product_request(
        'PATCH', business_id, user['access_token'],
        supplier_product_id=supplier_product_id, payload=payload,
    )
    if len(rows) != 1:
        raise HTTPException(status_code=404, detail='Supplier product reference not found')
    return {'supplier_product': rows[0]}


