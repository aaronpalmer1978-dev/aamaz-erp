"""Non-sellable, auditable TPL viability records."""
import re
from decimal import Decimal
from typing import Annotated
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from auth import get_current_business, get_current_user, get_settings
from users import require_module_action, require_module_view

router = APIRouter(prefix='/api/business/{business_id}', tags=['Product templates'])
MONEY_TEXT = re.compile(r'^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,2})?$')
TEMPLATE_COLUMNS = (
    'id,business_id,template_number,template_code,template_name,description,category,'
    'viability_notes,lifecycle_status,expected_rrp_text,costing_snapshot,last_change_reason,'
    'created_by,created_at,updated_at'
)


def clean_text(value):
    return value.strip() if isinstance(value, str) else value


def decimal_text(value):
    if not isinstance(value, str) or not MONEY_TEXT.fullmatch(value):
        raise ValueError('Enter a non-negative money amount with at most two decimal places')
    return Decimal(value)


class ProductTemplateCreate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    template_name: str = Field(min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=2000)
    category: str | None = Field(default=None, max_length=100)
    viability_notes: str | None = Field(default=None, max_length=2000)
    expected_rrp: Decimal
    costing_snapshot: dict = Field(min_length=1)
    idempotency_key: str = Field(min_length=1, max_length=120)

    _clean = field_validator(
        'template_name', 'description', 'category', 'viability_notes', 'idempotency_key', mode='before'
    )(clean_text)
    _money = field_validator('expected_rrp', mode='before')(decimal_text)

    @field_validator('template_name')
    @classmethod
    def require_name(cls, value):
        if not value:
            raise ValueError('Working product name is required')
        return value

    @field_validator('expected_rrp')
    @classmethod
    def positive_rrp(cls, value):
        if value <= 0:
            raise ValueError('Expected RRP must be greater than zero')
        return value

    @field_validator('idempotency_key')
    @classmethod
    def require_key(cls, value):
        if not value:
            raise ValueError('An idempotency key is required')
        return value

    @model_validator(mode='after')
    def limit_snapshot(self):
        if len(str(self.costing_snapshot).encode('utf-8')) > 12000:
            raise ValueError('Costing snapshot is too large')
        return self


class ProductTemplateUpdate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    template_name: str = Field(min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=2000)
    category: str | None = Field(default=None, max_length=100)
    viability_notes: str | None = Field(default=None, max_length=2000)
    expected_rrp: Decimal
    costing_snapshot: dict = Field(min_length=1)
    reason: str = Field(min_length=3, max_length=500)

    _clean = field_validator(
        'template_name', 'description', 'category', 'viability_notes', 'reason', mode='before'
    )(clean_text)
    _money = field_validator('expected_rrp', mode='before')(decimal_text)

    @field_validator('template_name')
    @classmethod
    def require_name(cls, value):
        if not value:
            raise ValueError('Working product name is required')
        return value

    @field_validator('expected_rrp')
    @classmethod
    def positive_rrp(cls, value):
        if value <= 0:
            raise ValueError('Expected RRP must be greater than zero')
        return value

    @field_validator('reason')
    @classmethod
    def require_reason(cls, value):
        if len(value) < 3:
            raise ValueError('A reason of at least three characters is required')
        return value

    @model_validator(mode='after')
    def limit_snapshot(self):
        if len(str(self.costing_snapshot).encode('utf-8')) > 12000:
            raise ValueError('Costing snapshot is too large')
        return self


class ProductTemplateArchive(BaseModel):
    model_config = ConfigDict(extra='forbid')
    reason: str = Field(min_length=3, max_length=500)

    _clean = field_validator('reason', mode='before')(clean_text)

    @field_validator('reason')
    @classmethod
    def require_reason(cls, value):
        if len(value) < 3:
            raise ValueError('A reason of at least three characters is required')
        return value


def template_error(status_code: int, body: object) -> HTTPException:
    code = body.get('code', '') if isinstance(body, dict) else ''
    status = {
        '42501': 403, 'P0002': 404, '23505': 409, '23503': 409,
        '23514': 422, '22023': 422, '22003': 422, '22P02': 400,
    }.get(code, 503 if status_code >= 500 else 422)
    return HTTPException(status_code=status, detail='Product template request rejected')


async def template_request(
    method: str,
    business_id: UUID,
    token: str,
    *,
    params: dict | None = None,
    payload: dict | None = None,
    rpc: str | None = None,
):
    settings = get_settings()
    headers = {
        'apikey': settings.supabase_publishable_key,
        'Authorization': f'Bearer {token}',
        'Content-Type': 'application/json',
    }
    path = f'rpc/{rpc}' if rpc else 'business_product_templates'
    query = dict(params or {})
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.request(
                method, f'{settings.supabase_url.rstrip("/")}/rest/v1/{path}',
                headers=headers, params=query, json=payload,
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail='Product template service unavailable') from exc
    if response.status_code >= 400:
        try:
            body = response.json()
        except ValueError:
            body = {}
        raise template_error(response.status_code, body)
    try:
        return response.json()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail='Invalid product template service response') from exc


@router.get('/product-templates')
async def list_product_templates(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
    include_archived: bool = False,
    q: Annotated[str | None, Query(max_length=80)] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 100,
):
    await require_module_view(business_id, user, business, 'inventory_products')
    params = {
        'select': TEMPLATE_COLUMNS,
        'business_id': f'eq.{business_id}',
        'order': 'template_number.desc',
        'limit': str(limit),
    }
    if not include_archived:
        params['lifecycle_status'] = 'neq.archived'
    if q and q.strip():
        term = re.sub(r'[^\w -]', '', q.strip(), flags=re.UNICODE)[:80]
        if term:
            params['or'] = f'(template_code.ilike.*{term}*,template_name.ilike.*{term}*)'
    rows = await template_request('GET', business_id, user['access_token'], params=params)
    if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
        raise HTTPException(status_code=503, detail='Invalid product template response')
    for row in rows:
        exact_rrp = row.pop('expected_rrp_text', None)
        if not isinstance(exact_rrp, str):
            raise HTTPException(status_code=503, detail='Invalid product template amount')
        row['expected_rrp'] = exact_rrp
    return {'templates': rows, 'limit': limit}


@router.post('/product-templates', status_code=201)
async def create_product_template(
    business_id: UUID,
    request: ProductTemplateCreate,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'inventory_products')
    await require_module_action(business_id, user, business, 'inventory_products', 'create')
    result = await template_request('POST', business_id, user['access_token'], rpc='aamaz_create_business_product_template', payload={
        'p_business_id': str(business_id), 'p_template_name': request.template_name,
        'p_description': request.description, 'p_category': request.category,
        'p_viability_notes': request.viability_notes,
        'p_expected_rrp': format(request.expected_rrp, '.2f'),
        'p_costing_snapshot': request.costing_snapshot,
        'p_idempotency_key': request.idempotency_key,
    })
    if not isinstance(result, dict) or not isinstance(result.get('template'), dict):
        raise HTTPException(status_code=503, detail='Invalid product template response')
    return result


@router.patch('/product-templates/{template_id}')
async def update_product_template(
    business_id: UUID,
    template_id: UUID,
    request: ProductTemplateUpdate,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'inventory_products')
    await require_module_action(business_id, user, business, 'inventory_products', 'edit')
    result = await template_request('POST', business_id, user['access_token'], rpc='aamaz_update_business_product_template', payload={
        'p_business_id': str(business_id), 'p_template_id': str(template_id),
        'p_template_name': request.template_name, 'p_description': request.description,
        'p_category': request.category, 'p_viability_notes': request.viability_notes,
        'p_expected_rrp': format(request.expected_rrp, '.2f'),
        'p_costing_snapshot': request.costing_snapshot, 'p_reason': request.reason,
    })
    if not isinstance(result, dict) or not isinstance(result.get('template'), dict):
        raise HTTPException(status_code=503, detail='Invalid product template response')
    return result


@router.post('/product-templates/{template_id}/archive')
async def archive_product_template(
    business_id: UUID,
    template_id: UUID,
    request: ProductTemplateArchive,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'inventory_products')
    await require_module_action(business_id, user, business, 'inventory_products', 'edit')
    result = await template_request('POST', business_id, user['access_token'], rpc='aamaz_archive_business_product_template', payload={
        'p_business_id': str(business_id), 'p_template_id': str(template_id), 'p_reason': request.reason,
    })
    if not isinstance(result, dict) or not isinstance(result.get('template'), dict):
        raise HTTPException(status_code=503, detail='Invalid product template response')
    return result
