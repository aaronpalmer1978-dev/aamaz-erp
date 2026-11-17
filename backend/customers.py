"""Owner-managed, business-scoped customer identity and contact API."""
import re
from typing import Annotated, Literal
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from auth import get_current_business, get_current_user, get_settings, require_business_role
from users import query_rows

router = APIRouter(prefix='/api/business/{business_id}', tags=['Customers'])
CustomerType = Literal['Individual', 'Business', 'Internal', 'Personal']
CUSTOMER_COLUMNS = (
    'id,business_id,source_customer_id,legacy_customer_id,customer_type,customer_name,business_name,'
    'email,phone,address_line_1,address_line_2,suburb,state,postcode,country,is_active,created_at,updated_at'
)


def clean_optional_text(value):
    if isinstance(value, str):
        return value.strip() or None
    return value


def clean_required_text(value):
    if isinstance(value, str):
        return value.strip()
    return value


class CustomerCreate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    source_customer_id: str | None = Field(default=None, max_length=64)
    legacy_customer_id: str | None = Field(default=None, max_length=64)
    customer_type: CustomerType
    customer_name: str = Field(min_length=1, max_length=160)
    business_name: str | None = Field(default=None, max_length=160)
    email: EmailStr | None = Field(default=None, max_length=254)
    phone: str | None = Field(default=None, max_length=40)
    address_line_1: str | None = Field(default=None, max_length=200)
    address_line_2: str | None = Field(default=None, max_length=200)
    suburb: str | None = Field(default=None, max_length=100)
    state: str | None = Field(default=None, max_length=100)
    postcode: str | None = Field(default=None, max_length=24)
    country: str | None = Field(default=None, max_length=100)

    _clean_required = field_validator('customer_name', mode='before')(clean_required_text)
    _clean_optional = field_validator(
        'source_customer_id', 'legacy_customer_id', 'business_name', 'email', 'phone',
        'address_line_1', 'address_line_2', 'suburb', 'state', 'postcode', 'country', mode='before'
    )(clean_optional_text)


class CustomerUpdate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    source_customer_id: str | None = Field(default=None, max_length=64)
    legacy_customer_id: str | None = Field(default=None, max_length=64)
    customer_type: CustomerType | None = None
    customer_name: str | None = Field(default=None, min_length=1, max_length=160)
    business_name: str | None = Field(default=None, max_length=160)
    email: EmailStr | None = Field(default=None, max_length=254)
    phone: str | None = Field(default=None, max_length=40)
    address_line_1: str | None = Field(default=None, max_length=200)
    address_line_2: str | None = Field(default=None, max_length=200)
    suburb: str | None = Field(default=None, max_length=100)
    state: str | None = Field(default=None, max_length=100)
    postcode: str | None = Field(default=None, max_length=24)
    country: str | None = Field(default=None, max_length=100)
    is_active: bool | None = None

    _clean_required = field_validator('customer_name', mode='before')(clean_required_text)
    _clean_optional = field_validator(
        'source_customer_id', 'legacy_customer_id', 'business_name', 'email', 'phone',
        'address_line_1', 'address_line_2', 'suburb', 'state', 'postcode', 'country', mode='before'
    )(clean_optional_text)


def require_customer_owner(business_id: UUID, business: dict) -> None:
    # Customer contact and address fields are private. No customer-specific
    # permission model has been approved, so keep this directory owner-only.
    require_business_role(str(business_id), {'owner'}, business)


async def customer_request(
    method: str,
    business_id: UUID,
    token: str,
    *,
    customer_id: UUID | None = None,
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
    query.setdefault('select', CUSTOMER_COLUMNS)
    query['business_id'] = f'eq.{business_id}'
    if customer_id is not None:
        query['id'] = f'eq.{customer_id}'
    if method in {'POST', 'PATCH'}:
        headers['Prefer'] = 'return=representation'
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.request(
                method,
                f'{settings.supabase_url.rstrip("/")}/rest/v1/business_customers',
                headers=headers,
                params=query,
                json=payload,
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail='Customer service unavailable') from exc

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
        raise HTTPException(status_code=status, detail='Customer request rejected')
    try:
        rows = response.json()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail='Invalid customer service response') from exc
    if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
        raise HTTPException(status_code=503, detail='Invalid customer service response')
    return rows


@router.get('/customers')
async def list_customers(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
    q: Annotated[str | None, Query(max_length=80)] = None,
    include_inactive: bool = False,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    require_customer_owner(business_id, business)
    params = {'order': 'customer_name.asc,id.asc', 'limit': str(limit + 1), 'offset': str(offset)}
    if not include_inactive:
        params['is_active'] = 'eq.true'
    if q and q.strip():
        term = re.sub(r'[^\w -]', '', q.strip(), flags=re.UNICODE)[:80]
        if term:
            params['or'] = (
                f'(customer_name.ilike.*{term}*,business_name.ilike.*{term}*,'
                f'source_customer_id.ilike.*{term}*,legacy_customer_id.ilike.*{term}*)'
            )
    rows = await customer_request('GET', business_id, user['access_token'], params=params)
    return {
        'customers': rows[:limit],
        'limit': limit,
        'offset': offset,
        'has_more': len(rows) > limit,
    }


@router.post('/customers', status_code=201)
async def create_customer(
    business_id: UUID,
    request: CustomerCreate,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_customer_owner(business_id, business)
    payload = request.model_dump()
    payload['business_id'] = str(business_id)
    rows = await customer_request('POST', business_id, user['access_token'], payload=payload)
    if len(rows) != 1:
        raise HTTPException(status_code=503, detail='Customer service did not create one customer')
    return {'customer': rows[0]}


@router.get('/customers/{customer_id}')
async def get_customer(
    business_id: UUID,
    customer_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_customer_owner(business_id, business)
    rows = await customer_request('GET', business_id, user['access_token'], customer_id=customer_id)
    if len(rows) != 1:
        raise HTTPException(status_code=404, detail='Customer not found')
    return {'customer': rows[0]}


@router.patch('/customers/{customer_id}')
async def update_customer(
    business_id: UUID,
    customer_id: UUID,
    request: CustomerUpdate,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_customer_owner(business_id, business)
    payload = request.model_dump(exclude_unset=True)
    if not payload:
        raise HTTPException(status_code=400, detail='No customer changes supplied')
    if any(field in payload and payload[field] is None for field in ('customer_type', 'customer_name', 'is_active')):
        raise HTTPException(status_code=422, detail='Customer fields cannot be null')
    rows = await customer_request(
        'PATCH', business_id, user['access_token'], customer_id=customer_id, payload=payload,
    )
    if len(rows) != 1:
        raise HTTPException(status_code=404, detail='Customer not found')
    return {'customer': rows[0]}


@router.get('/customers/{customer_id}/audit')
async def list_customer_audit(
    business_id: UUID,
    customer_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_customer_owner(business_id, business)
    rows = await query_rows('business_audit_events', user['access_token'], {
        'select': 'id,actor_user_id,entity_id,action,details,created_at',
        'business_id': f'eq.{business_id}',
        'entity_type': 'eq.customer',
        'entity_id': f'eq.{customer_id}',
        'order': 'created_at.desc',
        'limit': '100',
    })
    return {'events': rows, 'limit': 100}
