"""Owner-managed, business-scoped supplier identity and contact API."""
import re
from typing import Annotated
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from auth import get_current_business, get_current_user, get_settings, require_business_role
from users import query_rows

router = APIRouter(prefix='/api/business/{business_id}', tags=['Suppliers'])
SUPPLIER_COLUMNS = (
    'id,business_id,source_supplier_id,legacy_supplier_id,supplier_name,website,'
    'contact_name,email,phone,is_active,created_at,updated_at'
)


def clean_optional_text(value):
    if isinstance(value, str):
        return value.strip() or None
    return value


def clean_required_text(value):
    if isinstance(value, str):
        return value.strip()
    return value


class SupplierCreate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    source_supplier_id: str | None = Field(default=None, max_length=64)
    legacy_supplier_id: str | None = Field(default=None, max_length=64)
    supplier_name: str = Field(min_length=1, max_length=160)
    website: str | None = Field(default=None, max_length=500)
    contact_name: str | None = Field(default=None, max_length=160)
    email: EmailStr | None = Field(default=None, max_length=254)
    phone: str | None = Field(default=None, max_length=40)

    _clean_required = field_validator('supplier_name', mode='before')(clean_required_text)
    _clean_optional = field_validator(
        'source_supplier_id', 'legacy_supplier_id', 'website', 'contact_name', 'email', 'phone', mode='before'
    )(clean_optional_text)


class SupplierUpdate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    source_supplier_id: str | None = Field(default=None, max_length=64)
    legacy_supplier_id: str | None = Field(default=None, max_length=64)
    supplier_name: str | None = Field(default=None, min_length=1, max_length=160)
    website: str | None = Field(default=None, max_length=500)
    contact_name: str | None = Field(default=None, max_length=160)
    email: EmailStr | None = Field(default=None, max_length=254)
    phone: str | None = Field(default=None, max_length=40)
    is_active: bool | None = None

    _clean_required = field_validator('supplier_name', mode='before')(clean_required_text)
    _clean_optional = field_validator(
        'source_supplier_id', 'legacy_supplier_id', 'website', 'contact_name', 'email', 'phone', mode='before'
    )(clean_optional_text)


def require_supplier_owner(business_id: UUID, business: dict) -> None:
    # Supplier contact fields are private and no supplier-specific permission
    # model has been approved. Keep the directory owner-only for this slice.
    require_business_role(str(business_id), {'owner'}, business)


async def supplier_request(
    method: str,
    business_id: UUID,
    token: str,
    *,
    supplier_id: UUID | None = None,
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
    query.setdefault('select', SUPPLIER_COLUMNS)
    query['business_id'] = f'eq.{business_id}'
    if supplier_id is not None:
        query['id'] = f'eq.{supplier_id}'
    if method in {'POST', 'PATCH'}:
        headers['Prefer'] = 'return=representation'
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.request(
                method,
                f'{settings.supabase_url.rstrip("/")}/rest/v1/business_suppliers',
                headers=headers,
                params=query,
                json=payload,
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail='Supplier service unavailable') from exc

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
        raise HTTPException(status_code=status, detail='Supplier request rejected')
    try:
        rows = response.json()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail='Invalid supplier service response') from exc
    if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
        raise HTTPException(status_code=503, detail='Invalid supplier service response')
    return rows


@router.get('/suppliers')
async def list_suppliers(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
    q: Annotated[str | None, Query(max_length=80)] = None,
    include_inactive: bool = False,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    require_supplier_owner(business_id, business)
    params = {'order': 'supplier_name.asc,id.asc', 'limit': str(limit + 1), 'offset': str(offset)}
    if not include_inactive:
        params['is_active'] = 'eq.true'
    if q and q.strip():
        term = re.sub(r'[^\w -]', '', q.strip(), flags=re.UNICODE)[:80]
        if term:
            params['or'] = (
                f'(supplier_name.ilike.*{term}*,source_supplier_id.ilike.*{term}*,'
                f'legacy_supplier_id.ilike.*{term}*)'
            )
    rows = await supplier_request('GET', business_id, user['access_token'], params=params)
    return {
        'suppliers': rows[:limit],
        'limit': limit,
        'offset': offset,
        'has_more': len(rows) > limit,
    }


@router.post('/suppliers', status_code=201)
async def create_supplier(
    business_id: UUID,
    request: SupplierCreate,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_supplier_owner(business_id, business)
    payload = request.model_dump()
    payload['business_id'] = str(business_id)
    rows = await supplier_request('POST', business_id, user['access_token'], payload=payload)
    if len(rows) != 1:
        raise HTTPException(status_code=503, detail='Supplier service did not create one supplier')
    return {'supplier': rows[0]}


@router.get('/suppliers/{supplier_id}')
async def get_supplier(
    business_id: UUID,
    supplier_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_supplier_owner(business_id, business)
    rows = await supplier_request(
        'GET', business_id, user['access_token'], supplier_id=supplier_id,
    )
    if len(rows) != 1:
        raise HTTPException(status_code=404, detail='Supplier not found')
    return {'supplier': rows[0]}


@router.patch('/suppliers/{supplier_id}')
async def update_supplier(
    business_id: UUID,
    supplier_id: UUID,
    request: SupplierUpdate,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_supplier_owner(business_id, business)
    payload = request.model_dump(exclude_unset=True)
    if not payload:
        raise HTTPException(status_code=400, detail='No supplier changes supplied')
    if any(field in payload and payload[field] is None for field in ('supplier_name', 'is_active')):
        raise HTTPException(status_code=422, detail='Supplier fields cannot be null')
    rows = await supplier_request(
        'PATCH', business_id, user['access_token'], supplier_id=supplier_id, payload=payload,
    )
    if len(rows) != 1:
        raise HTTPException(status_code=404, detail='Supplier not found')
    return {'supplier': rows[0]}


@router.get('/suppliers/{supplier_id}/audit')
async def list_supplier_audit(
    business_id: UUID,
    supplier_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_supplier_owner(business_id, business)
    rows = await query_rows('business_audit_events', user['access_token'], {
        'select': 'id,actor_user_id,entity_id,action,details,created_at',
        'business_id': f'eq.{business_id}',
        'entity_type': 'eq.supplier',
        'entity_id': f'eq.{supplier_id}',
        'order': 'created_at.desc',
        'limit': '100',
    })
    return {'events': rows, 'limit': 100}
