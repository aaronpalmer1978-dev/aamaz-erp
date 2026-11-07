"""Configurable accounts and balanced journal drafts; no financial posting."""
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

router = APIRouter(prefix='/api/business/{business_id}/accounting', tags=['Accounting drafts'])
AMOUNT_TEXT = re.compile(r'^(0|[1-9][0-9]{0,15})(\.[0-9]{1,2})?$')


def trim_required(value):
    return value.strip() if isinstance(value, str) else value


def trim_optional(value):
    return value.strip() or None if isinstance(value, str) else value


class AccountCreate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    account_code: str = Field(min_length=1, max_length=32, pattern=r'^[A-Z0-9][A-Z0-9._/-]{0,31}$')
    account_name: str = Field(min_length=1, max_length=120)
    account_type: Literal['asset', 'liability', 'equity', 'revenue', 'expense']
    idempotency_key: str = Field(min_length=1, max_length=120)

    @field_validator('account_code', mode='before')
    @classmethod
    def normalize_code(cls, value):
        return value.strip().upper() if isinstance(value, str) else value

    @field_validator('account_name', 'idempotency_key', mode='before')
    @classmethod
    def normalize_required(cls, value):
        return trim_required(value)


class JournalLine(BaseModel):
    model_config = ConfigDict(extra='forbid')
    account_id: UUID
    description: str | None = Field(default=None, max_length=200)
    debit_amount: Decimal = Field(ge=0, max_digits=18, decimal_places=2)
    credit_amount: Decimal = Field(ge=0, max_digits=18, decimal_places=2)

    @field_validator('description', mode='before')
    @classmethod
    def normalize_description(cls, value):
        return trim_optional(value)

    @field_validator('debit_amount', 'credit_amount', mode='before')
    @classmethod
    def require_decimal_text(cls, value):
        # JSON binary floats can lose cents before reaching Decimal. Require a
        # decimal string at the API boundary; the database repeats validation.
        if not isinstance(value, str) or not AMOUNT_TEXT.fullmatch(value):
            raise ValueError('Amounts must be decimal strings with at most two decimal places')
        return value

    @model_validator(mode='after')
    def require_one_side(self):
        if (self.debit_amount > 0) == (self.credit_amount > 0):
            raise ValueError('Each line requires exactly one positive debit or credit')
        return self


class JournalDraftSave(BaseModel):
    model_config = ConfigDict(extra='forbid')
    idempotency_key: str = Field(min_length=1, max_length=120)
    journal_date: date
    memo: str = Field(min_length=1, max_length=500)
    external_reference: str | None = Field(default=None, max_length=120)
    lines: list[JournalLine] = Field(min_length=2, max_length=100)

    @field_validator('idempotency_key', 'memo', mode='before')
    @classmethod
    def normalize_required(cls, value):
        return trim_required(value)

    @field_validator('external_reference', mode='before')
    @classmethod
    def normalize_reference(cls, value):
        return trim_optional(value)

    @model_validator(mode='after')
    def require_balanced_draft(self):
        debits = sum((line.debit_amount for line in self.lines), Decimal('0.00'))
        credits = sum((line.credit_amount for line in self.lines), Decimal('0.00'))
        if debits <= 0 or debits != credits:
            raise ValueError('Draft journal debits and credits must balance exactly')
        return self


class JournalDraftVoid(BaseModel):
    model_config = ConfigDict(extra='forbid')
    reason: str = Field(min_length=1, max_length=500)
    idempotency_key: str = Field(min_length=1, max_length=120)

    @field_validator('reason', 'idempotency_key', mode='before')
    @classmethod
    def normalize_required(cls, value):
        return trim_required(value)


def accounting_error(status_code: int, body: object) -> HTTPException:
    code = body.get('code', '') if isinstance(body, dict) else ''
    status = {
        '42501': 403,
        'P0002': 404,
        '23505': 409,
        '55000': 409,
        '22023': 422,
        '22003': 422,
        '23514': 422,
    }.get(code, 503 if status_code >= 500 else 422)
    return HTTPException(status_code=status, detail='Accounting draft request rejected')


async def accounting_rpc(name: str, token: str, payload: dict) -> dict:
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
        raise HTTPException(status_code=503, detail='Accounting service unavailable') from exc
    if response.status_code >= 400:
        try:
            body = response.json()
        except ValueError:
            body = {}
        raise accounting_error(response.status_code, body)
    try:
        result = response.json()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail='Invalid accounting service response') from exc
    if not isinstance(result, dict):
        raise HTTPException(status_code=503, detail='Invalid accounting service response')
    return result


def journal_payload(request: JournalDraftSave) -> list[dict]:
    return [
        {
            'account_id': str(line.account_id),
            'description': line.description,
            'debit_amount': format(line.debit_amount, '.2f'),
            'credit_amount': format(line.credit_amount, '.2f'),
        }
        for line in request.lines
    ]


@router.get('/state')
async def list_accounting_state(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
):
    await require_module_view(business_id, user, business, 'finance_accounting')
    return await accounting_rpc('aamaz_list_accounting_drafts', user['access_token'], {
        'p_business_id': str(business_id), 'p_limit': limit,
    })


@router.get('/journal-drafts/{journal_draft_id}')
async def get_journal_draft(
    business_id: UUID,
    journal_draft_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'finance_accounting')
    return await accounting_rpc('aamaz_get_accounting_draft', user['access_token'], {
        'p_business_id': str(business_id), 'p_journal_draft_id': str(journal_draft_id),
    })


@router.post('/accounts', status_code=201)
async def create_account(
    business_id: UUID,
    request: AccountCreate,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_action(business_id, user, business, 'finance_accounting', 'create')
    result = await accounting_rpc('aamaz_create_accounting_account', user['access_token'], {
        'p_business_id': str(business_id),
        'p_account_code': request.account_code,
        'p_account_name': request.account_name,
        'p_account_type': request.account_type,
        'p_idempotency_key': request.idempotency_key,
    })
    if not isinstance(result.get('account'), dict):
        raise HTTPException(status_code=503, detail='Invalid accounting service response')
    return result


async def save_draft(
    business_id: UUID,
    journal_draft_id: UUID | None,
    request: JournalDraftSave,
    user: dict,
    business: dict,
):
    action = 'create' if journal_draft_id is None else 'edit'
    await require_module_action(business_id, user, business, 'finance_accounting', action)
    result = await accounting_rpc('aamaz_save_journal_draft', user['access_token'], {
        'p_business_id': str(business_id),
        'p_journal_draft_id': str(journal_draft_id) if journal_draft_id else None,
        'p_idempotency_key': request.idempotency_key,
        'p_journal_date': request.journal_date.isoformat(),
        'p_memo': request.memo,
        'p_external_reference': request.external_reference,
        'p_lines': journal_payload(request),
    })
    if not result.get('journal_draft_id') or not result.get('version_id'):
        raise HTTPException(status_code=503, detail='Invalid accounting service response')
    return result


@router.post('/journal-drafts', status_code=201)
async def create_journal_draft(
    business_id: UUID,
    request: JournalDraftSave,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    return await save_draft(business_id, None, request, user, business)


@router.post('/journal-drafts/{journal_draft_id}/revisions', status_code=201)
async def revise_journal_draft(
    business_id: UUID,
    journal_draft_id: UUID,
    request: JournalDraftSave,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    return await save_draft(business_id, journal_draft_id, request, user, business)


@router.post('/journal-drafts/{journal_draft_id}/void')
async def void_journal_draft(
    business_id: UUID,
    journal_draft_id: UUID,
    request: JournalDraftVoid,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_action(business_id, user, business, 'finance_accounting', 'delete')
    return await accounting_rpc('aamaz_void_journal_draft', user['access_token'], {
        'p_business_id': str(business_id),
        'p_journal_draft_id': str(journal_draft_id),
        'p_reason': request.reason,
        'p_idempotency_key': request.idempotency_key,
    })
