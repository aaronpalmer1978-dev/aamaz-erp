"""Secure first-business provisioning and tenant-scoped business profile APIs."""
from datetime import date
from typing import Annotated, Literal
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from auth import get_current_business, get_current_user, get_settings
from users import require_module_action, require_module_view

router = APIRouter(tags=['Business Setup'])

AU_STATES_AND_TERRITORIES = {'ACT', 'NSW', 'NT', 'QLD', 'SA', 'TAS', 'VIC', 'WA'}
GSTRegistrationStatus = Literal[
    'unknown', 'not_registered', 'application_pending', 'registered', 'cancelled',
]


def is_valid_abn(value: str) -> bool:
    """Validate an Australian Business Number checksum without persisting it."""
    if len(value) != 11 or not value.isascii() or not value.isdigit():
        return False
    weights = (10, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19)
    total = 0
    for index, (digit, weight) in enumerate(zip(value, weights, strict=True)):
        total += (int(digit) - (1 if index == 0 else 0)) * weight
    return total % 89 == 0


def normalize_optional_text(value: str | None) -> str | None:
    return value.strip() or None if value is not None else None


def validate_timezone(value: str) -> str:
    try:
        ZoneInfo(value)
    except (ZoneInfoNotFoundError, ValueError) as exc:
        raise ValueError('Select a valid timezone.') from exc
    return value


class StrictModel(BaseModel):
    model_config = ConfigDict(extra='forbid')


class FirstBusinessCreate(StrictModel):
    idempotency_key: UUID
    legal_name: str = Field(min_length=1, max_length=200)
    trading_name: str | None = Field(default=None, max_length=200)
    country_code: str = Field(default='AU', pattern=r'^[A-Z]{2}$')
    currency_code: str = Field(default='AUD', pattern=r'^[A-Z]{3}$')
    timezone: str = Field(default='Australia/Perth', max_length=100)
    abn: str | None = Field(default=None, max_length=11)
    contact_email: str | None = Field(default=None, max_length=254, pattern=r'^[^\s@]+@[^\s@]+\.[^\s@]+$')
    contact_phone: str | None = Field(default=None, max_length=40)
    website: str | None = Field(default=None, max_length=500)
    address_line_1: str | None = Field(default=None, max_length=200)
    address_line_2: str | None = Field(default=None, max_length=200)
    suburb: str | None = Field(default=None, max_length=100)
    state_region: str | None = Field(default=None, max_length=100)
    postcode: str | None = Field(default=None, max_length=12)
    registration_status: GSTRegistrationStatus | None = None
    registration_effective_from: date | None = None

    @field_validator('legal_name', mode='before')
    @classmethod
    def clean_legal_name(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @field_validator('trading_name', 'contact_phone', 'website', 'address_line_1',
                     'address_line_2', 'suburb', 'state_region', 'postcode', mode='before')
    @classmethod
    def clean_optional_text(cls, value: object) -> object:
        return normalize_optional_text(value) if isinstance(value, str) else value

    @field_validator('abn', mode='before')
    @classmethod
    def clean_abn(cls, value: object) -> object:
        return normalize_optional_text(value) if isinstance(value, str) else value

    @field_validator('abn')
    @classmethod
    def validate_abn_checksum(cls, value: str | None) -> str | None:
        if value is not None and not is_valid_abn(value):
            raise ValueError('Enter a valid 11-digit Australian Business Number.')
        return value

    @field_validator('timezone')
    @classmethod
    def validate_timezone_value(cls, value: str) -> str:
        return validate_timezone(value)

    @model_validator(mode='after')
    def validate_country_specific_setup(self):
        if self.country_code == 'AU':
            if self.state_region is not None and self.state_region not in AU_STATES_AND_TERRITORIES:
                raise ValueError('Select a valid Australian state or territory.')
            if self.registration_status is None:
                raise ValueError('Confirm the Australian GST registration status.')
            if self.registration_status == 'registered' and self.registration_effective_from is None:
                raise ValueError('Enter the confirmed GST registration effective date.')
            if self.registration_status != 'registered' and self.registration_effective_from is not None:
                raise ValueError('An effective date is only accepted for registered status.')
        elif self.abn is not None:
            raise ValueError('An ABN can only be entered for an Australian business.')
        elif self.registration_status is not None or self.registration_effective_from is not None:
            raise ValueError('Australian GST details are only accepted for an Australian business.')
        return self


class BusinessProfilePatch(StrictModel):
    legal_name: str | None = Field(default=None, min_length=1, max_length=200)
    trading_name: str | None = Field(default=None, max_length=200)
    timezone: str | None = Field(default=None, max_length=100)
    abn: str | None = Field(default=None, max_length=11)
    contact_email: str | None = Field(default=None, max_length=254, pattern=r'^[^\s@]+@[^\s@]+\.[^\s@]+$')
    contact_phone: str | None = Field(default=None, max_length=40)
    website: str | None = Field(default=None, max_length=500)
    address_line_1: str | None = Field(default=None, max_length=200)
    address_line_2: str | None = Field(default=None, max_length=200)
    suburb: str | None = Field(default=None, max_length=100)
    state_region: str | None = Field(default=None, max_length=100)
    postcode: str | None = Field(default=None, max_length=12)
    invoice_prefix: str | None = Field(default=None, min_length=1, max_length=20)
    invoice_due_days: int | None = Field(default=None, ge=0, le=365)
    invoice_notes: str | None = Field(default=None, max_length=4000)

    @field_validator('legal_name', mode='before')
    @classmethod
    def clean_patch_legal_name(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @field_validator('legal_name', 'trading_name', 'contact_phone', 'website',
                     'address_line_1', 'address_line_2', 'suburb', 'state_region',
                     'postcode', 'invoice_prefix', 'invoice_notes', mode='before')
    @classmethod
    def clean_patch_text(cls, value: object) -> object:
        return normalize_optional_text(value) if isinstance(value, str) else value

    @field_validator('abn', mode='before')
    @classmethod
    def clean_patch_abn(cls, value: object) -> object:
        return normalize_optional_text(value) if isinstance(value, str) else value

    @field_validator('abn')
    @classmethod
    def validate_patch_abn(cls, value: str | None) -> str | None:
        if value is not None and not is_valid_abn(value):
            raise ValueError('Enter a valid 11-digit Australian Business Number.')
        return value

    @field_validator('timezone')
    @classmethod
    def validate_patch_timezone(cls, value: str | None) -> str | None:
        return validate_timezone(value) if value is not None else None


def _headers(*, token: str | None = None, privileged: bool = False) -> dict[str, str]:
    settings = get_settings()
    key = settings.supabase_secret_key if privileged else settings.supabase_publishable_key
    if not key:
        raise HTTPException(status_code=503, detail='Business setup service is not configured')
    return {
        'apikey': key,
        'Authorization': f'Bearer {key if privileged else token}',
        'Content-Type': 'application/json',
    }


async def call_business_rpc(name: str, payload: dict) -> dict:
    settings = get_settings()
    headers = _headers(privileged=True)
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.post(
                f'{settings.supabase_url.rstrip("/")}/rest/v1/rpc/{name}',
                headers=headers,
                json=payload,
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail='Business setup service unavailable') from exc
    if response.status_code >= 400:
        try:
            code = response.json().get('code', '')
        except (ValueError, AttributeError):
            code = ''
        status = {'42501': 403, '22023': 422, '23505': 409, 'P0002': 404}.get(code, 503)
        raise HTTPException(status_code=status, detail='Business setup request rejected')
    try:
        result = response.json()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail='Invalid business setup response') from exc
    if not isinstance(result, dict):
        raise HTTPException(status_code=503, detail='Invalid business setup response')
    return result


async def read_rows(table: str, token: str, params: dict) -> list[dict]:
    settings = get_settings()
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(
                f'{settings.supabase_url.rstrip("/")}/rest/v1/{table}',
                headers=_headers(token=token),
                params=params,
            )
            response.raise_for_status()
            result = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(status_code=503, detail='Business profile unavailable') from exc
    if not isinstance(result, list) or any(not isinstance(row, dict) for row in result):
        raise HTTPException(status_code=503, detail='Invalid business profile response')
    return result


@router.post('/api/onboarding/business', status_code=201)
async def create_first_business(
    request: FirstBusinessCreate,
    user: Annotated[dict, Depends(get_current_user)],
):
    """Create one initial tenant for a confirmed Auth user; no public signup bypass."""
    settings = get_settings()
    if not settings.business_creation_enabled:
        raise HTTPException(status_code=404, detail='Business setup is unavailable')
    if not settings.supabase_secret_key:
        raise HTTPException(status_code=503, detail='Business setup service is not configured')
    business_profile = {
        'legal_name': request.legal_name,
        'trading_name': request.trading_name,
        'country_code': request.country_code,
        'currency_code': request.currency_code,
        'timezone': request.timezone,
    }
    contact_profile = {
        key: getattr(request, key) for key in (
            'abn','contact_email','contact_phone','website','address_line_1',
            'address_line_2','suburb','state_region','postcode',
        )
    }
    gst_profile = {}
    if request.country_code == 'AU':
        gst_profile = {
            'registration_status': request.registration_status,
            'registration_effective_from': (
                request.registration_effective_from.isoformat()
                if request.registration_effective_from else None
            ),
        }
    result = await call_business_rpc('aamaz_create_first_business', {
        'p_actor_user_id': user['user_id'],
        'p_idempotency_key': str(request.idempotency_key),
        'p_business_profile': business_profile,
        'p_contact_profile': contact_profile,
        'p_gst_profile': gst_profile,
    })
    if result.get('status') not in {'created', 'replayed'} or not result.get('business_id'):
        raise HTTPException(status_code=503, detail='Invalid business setup response')
    return {
        'status': result['status'],
        'business_id': result['business_id'],
        'business_name': result.get('business_name', request.trading_name or request.legal_name),
        'role': 'owner',
    }


@router.get('/api/business/{business_id}/profile')
async def read_business_profile(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'business_configuration')
    business_rows, settings_rows = await _read_identity_and_settings(business_id, user['access_token'])
    if len(business_rows) != 1 or len(settings_rows) != 1:
        raise HTTPException(status_code=404, detail='Business profile unavailable')
    result = {**business_rows[0], **settings_rows[0]}
    # The legacy boolean is a derived compatibility field. Do not expose it as
    # the authoritative registration/collection state in the profile API.
    result.pop('gst_registered', None)
    result.update({
        'registration_status': None,
        'registration_effective_from': None,
        'tax_collection_enabled': False,
    })
    if result.get('country_code') == 'AU':
        profiles = await read_rows('business_tax_registration_profiles', user['access_token'], {
            'select': 'registration_status,registration_effective_from,tax_collection_enabled',
            'business_id': f'eq.{business_id}', 'jurisdiction_code': 'eq.AU',
            'tax_type': 'eq.GST', 'limit': '1',
        })
        if profiles:
            result.update(profiles[0])
    return result


async def _read_identity_and_settings(business_id: UUID, token: str) -> tuple[list[dict], list[dict]]:
    businesses = await read_rows('businesses', token, {
        'select': 'id,legal_name,trading_name,country_code,currency_code,timezone',
        'id': f'eq.{business_id}', 'limit': '1',
    })
    settings = await read_rows('business_settings', token, {
        'select': 'business_id,abn,contact_email,contact_phone,website,address_line_1,address_line_2,suburb,state_region,postcode,invoice_prefix,invoice_due_days,invoice_notes',
        'business_id': f'eq.{business_id}', 'limit': '1',
    })
    return businesses, settings


@router.patch('/api/business/{business_id}/profile')
async def update_business_profile(
    business_id: UUID,
    changes: BusinessProfilePatch,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_action(business_id, user, business, 'business_configuration', 'edit')
    patch = changes.model_dump(exclude_unset=True)
    if not patch:
        raise HTTPException(status_code=400, detail='No business profile changes supplied')
    if 'state_region' in patch and patch['state_region'] is not None:
        current = await read_rows('businesses', user['access_token'], {
            'select': 'country_code', 'id': f'eq.{business_id}', 'limit': '1',
        })
        if len(current) != 1:
            raise HTTPException(status_code=404, detail='Business profile unavailable')
        if current[0].get('country_code') == 'AU' and patch['state_region'] not in AU_STATES_AND_TERRITORIES:
            raise HTTPException(status_code=422, detail='Select a valid Australian state or territory.')
        if current[0].get('country_code') != 'AU' and 'abn' in patch and patch['abn'] is not None:
            raise HTTPException(status_code=422, detail='An ABN can only be entered for an Australian business.')
    if 'abn' in patch and patch['abn'] is not None:
        current = await read_rows('businesses', user['access_token'], {
            'select': 'country_code', 'id': f'eq.{business_id}', 'limit': '1',
        })
        if len(current) != 1:
            raise HTTPException(status_code=404, detail='Business profile unavailable')
        if current[0].get('country_code') != 'AU':
            raise HTTPException(status_code=422, detail='An ABN can only be entered for an Australian business.')
    business_keys = {'legal_name','trading_name','timezone'}
    business_patch = {key: patch[key] for key in business_keys if key in patch}
    contact_patch = {key: value for key, value in patch.items() if key not in business_keys}
    return await call_business_rpc('aamaz_update_business_profile', {
        'p_actor_user_id': user['user_id'],
        'p_business_id': str(business_id),
        'p_business_profile': business_patch,
        'p_contact_profile': contact_patch,
    })
