"""Append-only effective-dated GST and costing assumptions.

These records are configuration only. They do not calculate tax, inventory
valuation, invoices, production costs, or accounting entries.
"""
import re
from datetime import date
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from auth import get_current_business, get_current_user, get_settings
from users import require_module_action, require_module_view

router = APIRouter(prefix='/api/business/{business_id}', tags=['Business rates'])
RateKey = Literal[
    'gst.taxable',
    'material.pla', 'material.petg', 'material.tpu', 'material.abs',
    'electricity.tariff', 'printer.power', 'labour.hourly',
]
RATE_UNITS = {
    'gst.taxable': 'fraction',
    'material.pla': 'AUD/kg',
    'material.petg': 'AUD/kg',
    'material.tpu': 'AUD/kg',
    'material.abs': 'AUD/kg',
    'electricity.tariff': 'AUD/kWh',
    'printer.power': 'kW',
    'labour.hourly': 'AUD/hour',
}
RATE_VALUE_TEXT = re.compile(r'^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$')
RATE_COLUMNS = (
    'id,business_id,rate_key,rate_value,rate_unit,effective_on,reason,'
    'supersedes_rate_id,created_by,created_at,idempotency_key'
)


def clean_text(value):
    return value.strip() if isinstance(value, str) else value


class BusinessRateVersionCreate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    rate_key: RateKey
    rate_value: Decimal = Field(ge=0, max_digits=18, decimal_places=6)
    effective_on: date
    reason: str = Field(min_length=3, max_length=500)
    idempotency_key: str = Field(min_length=1, max_length=120)
    supersedes_rate_id: UUID | None = None

    @field_validator('rate_value', mode='before')
    @classmethod
    def require_decimal_text(cls, value):
        # Require decimal strings so JavaScript binary floats never enter the
        # exact-decimal configuration API.
        if not isinstance(value, str) or not RATE_VALUE_TEXT.fullmatch(value):
            raise ValueError('Rate values must be decimal strings with at most six decimal places')
        return value

    @field_validator('reason', 'idempotency_key', mode='before')
    @classmethod
    def normalize_text(cls, value):
        return clean_text(value)

    @field_validator('reason')
    @classmethod
    def require_nonblank_reason(cls, value: str) -> str:
        if len(value) < 3:
            raise ValueError('A reason of at least three characters is required')
        return value

    @field_validator('idempotency_key')
    @classmethod
    def require_nonblank_idempotency_key(cls, value: str) -> str:
        if not value:
            raise ValueError('An idempotency key is required')
        return value

    @model_validator(mode='after')
    def validate_rate_range(self):
        bounds = {
            'gst.taxable': Decimal('1'),
            'material.pla': Decimal('100000'),
            'material.petg': Decimal('100000'),
            'material.tpu': Decimal('100000'),
            'material.abs': Decimal('100000'),
            'electricity.tariff': Decimal('10000'),
            'printer.power': Decimal('1000'),
            'labour.hourly': Decimal('100000'),
        }
        if not self.rate_value.is_finite() or self.rate_value > bounds[self.rate_key]:
            raise ValueError('Rate value is outside the supported range for this rate type')
        return self


def business_rate_error(status_code: int, body: object) -> HTTPException:
    code = body.get('code', '') if isinstance(body, dict) else ''
    status = {
        '42501': 403,
        '23505': 409,
        '23503': 409,
        '55000': 409,
        '23514': 422,
        '22023': 422,
        '22003': 422,
        '22P02': 400,
    }.get(code, 503 if status_code >= 500 else 422)
    return HTTPException(status_code=status, detail='Business rate request rejected')


async def business_rate_request(
    method: str,
    business_id: UUID,
    token: str,
    *,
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
    query.setdefault('select', RATE_COLUMNS)
    query['business_id'] = f'eq.{business_id}'
    if method == 'POST':
        headers['Prefer'] = 'return=representation'
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.request(
                method,
                f'{settings.supabase_url.rstrip("/")}/rest/v1/business_rate_versions',
                headers=headers,
                params=query,
                json=payload,
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail='Business rate service unavailable') from exc

    if response.status_code >= 400:
        try:
            body = response.json()
        except ValueError:
            body = {}
        raise business_rate_error(response.status_code, body)
    try:
        rows = response.json()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail='Invalid business rate service response') from exc
    if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
        raise HTTPException(status_code=503, detail='Invalid business rate service response')
    return rows


def serialize_rate(row: dict) -> dict:
    result = {key: value for key, value in row.items() if key != 'idempotency_key'}
    try:
        result['rate_value'] = format(Decimal(str(row['rate_value'])), 'f')
    except (KeyError, ValueError, TypeError, ArithmeticError) as exc:
        raise HTTPException(status_code=503, detail='Invalid business rate service response') from exc
    return result


def same_idempotent_request(row: dict, request: BusinessRateVersionCreate) -> bool:
    try:
        return (
            row.get('rate_key') == request.rate_key
            and Decimal(str(row.get('rate_value'))) == request.rate_value
            and row.get('rate_unit') == RATE_UNITS[request.rate_key]
            and str(row.get('effective_on'))[:10] == request.effective_on.isoformat()
            and row.get('reason') == request.reason
            and row.get('supersedes_rate_id') == (
                str(request.supersedes_rate_id) if request.supersedes_rate_id else None
            )
        )
    except (ValueError, TypeError, ArithmeticError):
        return False


@router.get('/rates')
async def list_business_rate_versions(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    await require_module_view(business_id, user, business, 'business_configuration')
    rows = await business_rate_request('GET', business_id, user['access_token'], params={
        'order': 'effective_on.desc,created_at.desc',
        'limit': str(limit),
        'offset': str(offset),
    })
    return {'rate_versions': [serialize_rate(row) for row in rows], 'limit': limit, 'offset': offset}


@router.post('/rates', status_code=201)
async def create_business_rate_version(
    business_id: UUID,
    request: BusinessRateVersionCreate,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    # Read and edit are both required because callers must be able to review
    # the append-only history they are changing.
    await require_module_view(business_id, user, business, 'business_configuration')
    await require_module_action(business_id, user, business, 'business_configuration', 'edit')
    payload = request.model_dump(mode='json')
    payload['business_id'] = str(business_id)
    try:
        rows = await business_rate_request(
            'POST', business_id, user['access_token'], payload=payload,
        )
    except HTTPException as exc:
        if exc.status_code != 409:
            raise
        existing = await business_rate_request(
            'GET', business_id, user['access_token'], params={
                'idempotency_key': f'eq.{request.idempotency_key}',
                'limit': '2',
            },
        )
        if len(existing) == 1 and same_idempotent_request(existing[0], request):
            return {'rate_version': serialize_rate(existing[0]), 'replayed': True}
        if not existing:
            raise HTTPException(
                status_code=409,
                detail='A version already exists for this rate and effective date. Use its correction action to append a correction.',
            ) from exc
        raise HTTPException(status_code=409, detail='Idempotency key was already used for different rate data') from exc
    if len(rows) != 1:
        raise HTTPException(status_code=503, detail='Business rate service did not create one version')
    return {'rate_version': serialize_rate(rows[0]), 'replayed': False}
