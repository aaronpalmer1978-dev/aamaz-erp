"""Tenant-scoped Services Catalog API.

The router is module-owned. Shared application registration remains with C1.
All database calls use the caller's JWT so PostgREST RLS remains authoritative.
"""
from __future__ import annotations

import hashlib
import json
import re
from datetime import date
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Annotated, Literal
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, StrictStr, field_validator, model_validator

from auth import get_current_business, get_current_user, get_settings
from users import require_module_action, require_module_view

router = APIRouter(prefix='/api/business/{business_id}', tags=['Services'])

SERVICE_TABLE = 'business_services'
PRICE_TABLE = 'business_service_price_versions'
SERVICE_COLUMNS = (
    'id,business_id,service_code,service_name,description,category,sub_category,'
    'visibility,is_active,created_at,updated_at'
)
PRICE_COLUMNS = (
    'id,business_id,service_id,effective_on,amount,currency_code,currency_scale,'
    'price_basis,supersedes_price_id,reason,created_at'
)
MANIFEST_RELATIVE_PATH = Path('docs/reference/currencies/marketnexa-currency-manifest-v1.0.0.json')
MANIFEST_SHA256 = 'ce52b8358d1905949b354ba005caac320694e0c6878d76e1d0932d4d18414bdf'
MANIFEST_VERSION = '1.0.0'
SERVICE_TEXT_SEARCH = re.compile(r'[^\w -]', re.UNICODE)


def clean_required_text(value):
    return value.strip() if isinstance(value, str) else value


def clean_optional_text(value):
    if isinstance(value, str):
        return value.strip() or None
    return value


class ServiceCreate(BaseModel):
    model_config = ConfigDict(extra='forbid')

    service_code: str = Field(min_length=1, max_length=64)
    service_name: str = Field(min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=2000)
    category: str | None = Field(default=None, max_length=100)
    sub_category: str | None = Field(default=None, max_length=100)
    visibility: Literal['internal', 'point_of_sale'] = 'internal'
    is_active: bool = True

    _clean_required = field_validator('service_code', 'service_name', mode='before')(clean_required_text)
    _clean_optional = field_validator('description', 'category', 'sub_category', mode='before')(clean_optional_text)


class ServiceUpdate(BaseModel):
    model_config = ConfigDict(extra='forbid')

    service_code: str | None = Field(default=None, min_length=1, max_length=64)
    service_name: str | None = Field(default=None, min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=2000)
    category: str | None = Field(default=None, max_length=100)
    sub_category: str | None = Field(default=None, max_length=100)
    visibility: Literal['internal', 'point_of_sale'] | None = None
    is_active: bool | None = None

    _clean_required = field_validator('service_code', 'service_name', mode='before')(clean_required_text)
    _clean_optional = field_validator('description', 'category', 'sub_category', mode='before')(clean_optional_text)

    @model_validator(mode='after')
    def reject_null_required_fields(self):
        if any(getattr(self, name) is None for name in ('service_code', 'service_name', 'visibility', 'is_active')
               if name in self.model_fields_set):
            raise ValueError('Required service fields cannot be null')
        return self


class ServicePriceCreate(BaseModel):
    """Strict write request shape; currency and scale are server-derived."""
    model_config = ConfigDict(extra='forbid')

    effective_on: date
    amount: StrictStr = Field(min_length=1, max_length=19)
    reason: str = Field(min_length=3, max_length=500)
    idempotency_key: str = Field(min_length=1, max_length=120)

    _clean_reason = field_validator('reason', mode='before')(clean_required_text)
    _clean_key = field_validator('idempotency_key', mode='before')(clean_required_text)

    @field_validator('amount')
    @classmethod
    def exact_decimal_string(cls, value: str) -> str:
        if not re.fullmatch(r'(?:0|[1-9][0-9]*)(?:\.[0-9]{1,6})?', value):
            raise ValueError('Amount must be a non-negative decimal string with at most six fractional digits')
        try:
            amount = Decimal(value)
        except InvalidOperation as exc:
            raise ValueError('Invalid amount') from exc
        if not amount.is_finite() or amount > Decimal('999999999999.999999'):
            raise ValueError('Amount exceeds the supported numeric range')
        return value

    @model_validator(mode='after')
    def require_trimmed_reason_and_key(self):
        if self.reason != self.reason.strip() or len(self.reason) < 3:
            raise ValueError('Reason must be trimmed and at least three characters')
        if self.idempotency_key != self.idempotency_key.strip():
            raise ValueError('Idempotency key must be trimmed')
        return self


def canonical_manifest_bytes(raw: bytes) -> bytes:
    """Apply C1's byte contract without parsing or reserializing the artifact."""
    if raw.startswith(b'\xef\xbb\xbf'):
        raise ValueError('Currency manifest must not contain a UTF-8 BOM')
    try:
        raw.decode('utf-8', errors='strict')
    except UnicodeDecodeError as exc:
        raise ValueError('Currency manifest is not valid UTF-8') from exc
    if re.search(rb'\r(?!\n)', raw):
        raise ValueError('Currency manifest contains a bare carriage return')
    canonical = raw.replace(b'\r\n', b'\n')
    if not canonical.endswith(b'\n') or canonical.endswith(b'\n\n'):
        raise ValueError('Currency manifest must have exactly one final LF')
    return canonical


def parse_currency_manifest(raw: bytes, expected_sha256: str = MANIFEST_SHA256) -> dict[str, int]:
    canonical = canonical_manifest_bytes(raw)
    if hashlib.sha256(canonical).hexdigest() != expected_sha256:
        raise ValueError('Currency manifest checksum mismatch')
    try:
        manifest = json.loads(canonical.decode('utf-8'))
    except (ValueError, UnicodeDecodeError) as exc:
        raise ValueError('Currency manifest JSON is invalid') from exc
    if (not isinstance(manifest, dict)
            or manifest.get('manifest_schema_version') != 1
            or manifest.get('manifest_version') != MANIFEST_VERSION
            or manifest.get('unsupported_currency_behavior') != 'fail_closed'
            or manifest.get('scale_contract') != {
                'minimum': 0, 'maximum': 6, 'inclusive': True, 'type': 'integer'
            }):
        raise ValueError('Currency manifest contract is unsupported')
    supported = manifest.get('supported_currencies')
    if not isinstance(supported, list) or not supported:
        raise ValueError('Currency manifest has no supported currencies')
    result: dict[str, int] = {}
    for entry in supported:
        if not isinstance(entry, dict):
            raise ValueError('Currency manifest entry is invalid')
        code = entry.get('alphabetic_code')
        scale = entry.get('minor_unit_scale')
        if (not isinstance(code, str) or not re.fullmatch(r'[A-Z]{3}', code)
                or type(scale) is not int or not 0 <= scale <= 6 or code in result):
            raise ValueError('Currency manifest entry is invalid')
        result[code] = scale
    # The pinned v1.0.0 release is explicitly the initial AUD-only pilot allowlist.
    if result != {'AUD': 2}:
        raise ValueError('Pinned currency allowlist does not match manifest v1.0.0')
    return result


def load_currency_manifest(path: Path | None = None) -> dict[str, int]:
    manifest_path = path or (Path(__file__).resolve().parents[1] / MANIFEST_RELATIVE_PATH)
    try:
        raw = manifest_path.read_bytes()
        return parse_currency_manifest(raw)
    except (OSError, ValueError) as exc:
        raise HTTPException(status_code=503, detail='Currency configuration unavailable') from exc


def _status_for_postgrest(response: httpx.Response) -> int:
    try:
        error = response.json()
        code = error.get('code', '') if isinstance(error, dict) else ''
    except ValueError:
        code = ''
    return {
        '42501': 403,
        'P0002': 404,
        '23505': 409,
        '23503': 409,
        '55000': 409,
        '23514': 422,
        '22023': 422,
        '22003': 422,
        '22P02': 400,
    }.get(code, 503)


async def service_request(
    method: str,
    resource: Literal['business_services', 'business_service_price_versions', 'businesses'],
    business_id: UUID,
    token: str,
    *,
    record_id: UUID | None = None,
    params: dict | None = None,
    payload: dict | None = None,
) -> list[dict]:
    settings = get_settings()
    query = dict(params or {})
    if resource == 'businesses':
        query['id'] = f'eq.{business_id}'
    else:
        query['business_id'] = f'eq.{business_id}'
    if record_id is not None:
        query['id'] = f'eq.{record_id}'
    if 'select' not in query:
        query['select'] = SERVICE_COLUMNS if resource == SERVICE_TABLE else PRICE_COLUMNS
    headers = {
        'apikey': settings.supabase_publishable_key,
        'Authorization': f'Bearer {token}',
        'Content-Type': 'application/json',
    }
    if method in {'POST', 'PATCH'}:
        headers['Prefer'] = 'return=representation'
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.request(
                method,
                f'{settings.supabase_url.rstrip("/")}/rest/v1/{resource}',
                headers=headers,
                params=query,
                json=payload,
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail='Services data service unavailable') from exc
    if response.status_code >= 400:
        raise HTTPException(status_code=_status_for_postgrest(response), detail='Services request rejected')
    try:
        rows = json.loads(response.text, parse_float=Decimal)
    except (ValueError, TypeError) as exc:
        raise HTTPException(status_code=503, detail='Invalid Services data response') from exc
    if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
        raise HTTPException(status_code=503, detail='Invalid Services data response')
    return rows


async def services_rpc(name: Literal[
    'aamaz_save_business_service_price', 'aamaz_list_business_services_for_pos',
    'aamaz_get_effective_business_service_price'
], token: str, payload: dict):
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
        raise HTTPException(status_code=503, detail='Services operation unavailable') from exc
    if response.status_code >= 400:
        raise HTTPException(status_code=_status_for_postgrest(response), detail='Services request rejected')
    try:
        return json.loads(response.text, parse_float=Decimal)
    except (ValueError, TypeError) as exc:
        raise HTTPException(status_code=503, detail='Invalid Services operation response') from exc


def _safe_search_term(query: str | None) -> str | None:
    if not query or not query.strip():
        return None
    term = SERVICE_TEXT_SEARCH.sub('', query.strip())[:80]
    return term or None


def validate_amount_at_scale(amount: str, scale: int) -> str:
    if type(scale) is not int or not 0 <= scale <= 6:
        raise ValueError('Invalid currency scale')
    fractional = amount.partition('.')[2]
    if len(fractional) > scale:
        raise ValueError('Amount has more fractional digits than the currency scale')
    value = Decimal(amount)
    if value != value.quantize(Decimal(1).scaleb(-scale)):
        raise ValueError('Amount is not exact at the currency scale')
    return format(value, f'.{scale}f')


async def _find_service(business_id: UUID, service_id: UUID, token: str) -> dict:
    rows = await service_request('GET', SERVICE_TABLE, business_id, token, record_id=service_id)
    if len(rows) != 1:
        raise HTTPException(status_code=404, detail='Service not found')
    return rows[0]


@router.get('/services')
async def list_services(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
    q: Annotated[str | None, Query(max_length=80)] = None,
    include_inactive: bool = False,
    visibility: Literal['internal', 'point_of_sale'] | None = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    await require_module_view(business_id, user, business, 'inventory_products')
    params = {
        'order': 'service_name.asc,id.asc',
        'limit': str(limit + 1),
        'offset': str(offset),
    }
    if not include_inactive:
        params['is_active'] = 'eq.true'
    if visibility:
        params['visibility'] = f'eq.{visibility}'
    term = _safe_search_term(q)
    if term:
        params['or'] = f'(service_code.ilike.*{term}*,service_name.ilike.*{term}*,description.ilike.*{term}*)'
    rows = await service_request('GET', SERVICE_TABLE, business_id, user['access_token'], params=params)
    return {'services': rows[:limit], 'limit': limit, 'offset': offset, 'has_more': len(rows) > limit}


@router.post('/services', status_code=201)
async def create_service(
    business_id: UUID,
    request: ServiceCreate,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_action(business_id, user, business, 'inventory_products', 'create')
    payload = request.model_dump()
    payload['business_id'] = str(business_id)
    rows = await service_request('POST', SERVICE_TABLE, business_id, user['access_token'], payload=payload)
    if len(rows) != 1:
        raise HTTPException(status_code=503, detail='Services service did not create one record')
    return {'service': rows[0]}


@router.get('/services/pos')
async def list_pos_services(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    await require_module_view(business_id, user, business, 'sales_markets')
    # Fail closed until the exact owner-approved Core currency artifact is present.
    load_currency_manifest()
    result = await services_rpc('aamaz_list_business_services_for_pos', user['access_token'], {
        'p_business_id': str(business_id),
        'p_as_of': date.today().isoformat(),
        'p_limit': limit,
        'p_offset': offset,
    })
    if (not isinstance(result, dict) or not isinstance(result.get('services'), list)
            or result.get('limit') != limit or result.get('offset') != offset
            or not isinstance(result.get('has_more'), bool)):
        raise HTTPException(status_code=503, detail='Invalid Services discovery response')
    return result


@router.get('/services/{service_id}')
async def get_service(
    business_id: UUID,
    service_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'inventory_products')
    return {'service': await _find_service(business_id, service_id, user['access_token'])}


@router.patch('/services/{service_id}')
async def update_service(
    business_id: UUID,
    service_id: UUID,
    request: ServiceUpdate,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_action(business_id, user, business, 'inventory_products', 'edit')
    payload = request.model_dump(exclude_unset=True)
    if not payload:
        raise HTTPException(status_code=400, detail='No service changes supplied')
    rows = await service_request(
        'PATCH', SERVICE_TABLE, business_id, user['access_token'], record_id=service_id, payload=payload,
    )
    if len(rows) != 1:
        raise HTTPException(status_code=404, detail='Service not found')
    return {'service': rows[0]}


@router.post('/services/{service_id}/archive')
async def archive_service(
    business_id: UUID,
    service_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_action(business_id, user, business, 'inventory_products', 'edit')
    rows = await service_request(
        'PATCH', SERVICE_TABLE, business_id, user['access_token'], record_id=service_id,
        payload={'is_active': False},
    )
    if len(rows) != 1:
        raise HTTPException(status_code=404, detail='Service not found')
    return {'service': rows[0]}


@router.post('/services/{service_id}/pricing', status_code=201)
async def create_service_price(
    business_id: UUID,
    service_id: UUID,
    request: ServicePriceCreate,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'inventory_products')
    await require_module_action(business_id, user, business, 'inventory_products', 'edit')
    service = await _find_service(business_id, service_id, user['access_token'])
    if service.get('is_active') is not True:
        raise HTTPException(status_code=404, detail='Service not found')
    currency_code = await _read_business_currency(business_id, user['access_token'])
    currencies = load_currency_manifest()
    currency_scale = currencies.get(currency_code)
    if currency_scale is None:
        raise HTTPException(status_code=422, detail='Unsupported service currency')
    try:
        amount = validate_amount_at_scale(request.amount, currency_scale)
    except (ValueError, InvalidOperation) as exc:
        raise HTTPException(status_code=422, detail='Invalid service price amount') from exc
    result = await services_rpc('aamaz_save_business_service_price', user['access_token'], {
        'p_business_id': str(business_id),
        'p_service_id': str(service_id),
        'p_effective_on': request.effective_on.isoformat(),
        'p_amount': amount,
        'p_reason': request.reason,
        'p_idempotency_key': request.idempotency_key,
    })
    if (not isinstance(result, dict) or not isinstance(result.get('price'), dict)
            or not isinstance(result.get('replayed'), bool)):
        raise HTTPException(status_code=503, detail='Invalid service price response')
    return result


@router.get('/services/{service_id}/pricing/history')
async def service_price_history(
    business_id: UUID,
    service_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
):
    await require_module_view(business_id, user, business, 'inventory_products')
    await _find_service(business_id, service_id, user['access_token'])
    rows = await service_request(
        'GET', PRICE_TABLE, business_id, user['access_token'],
        params={
            'service_id': f'eq.{service_id}',
            'order': 'effective_on.desc,created_at.desc,id.desc',
            'limit': str(limit),
        },
    )
    return {'prices': rows, 'limit': limit}


async def _read_business_currency(business_id: UUID, token: str) -> str:
    rows = await service_request(
        'GET', 'businesses', business_id, token,
        params={'select': 'id,currency_code', 'limit': '2'},
    )
    if len(rows) != 1 or not isinstance(rows[0].get('currency_code'), str):
        raise HTTPException(status_code=503, detail='Business currency configuration unavailable')
    return rows[0]['currency_code']


@router.get('/services/{service_id}/pricing/current')
async def current_service_price(
    business_id: UUID,
    service_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
    as_of: Annotated[date, Query()],
):
    await require_module_view(business_id, user, business, 'inventory_products')
    await _find_service(business_id, service_id, user['access_token'])
    load_currency_manifest()
    result = await services_rpc('aamaz_get_effective_business_service_price', user['access_token'], {
        'p_business_id': str(business_id),
        'p_service_id': str(service_id),
        'p_as_of': as_of.isoformat(),
    })
    if (not isinstance(result, dict)
            or result.get('pricing_status') not in {'fixed_price', 'quote_required'}
            or (result.get('price') is not None and not isinstance(result.get('price'), dict))
            or result.get('as_of') != as_of.isoformat()
            or (result.get('pricing_status') == 'fixed_price') != (result.get('price') is not None)):
        raise HTTPException(status_code=503, detail='Invalid current service price response')
    return result
