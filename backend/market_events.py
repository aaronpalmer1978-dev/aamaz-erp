"""Market event stock reservations and separately approved stock-only sales."""
from datetime import date
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from auth import get_current_business, get_current_user, get_settings, require_business_role
from users import query_rows, require_module_view

router = APIRouter(prefix='/api/business/{business_id}/market', tags=['Market Events'])


def require_market_feature() -> None:
    if not get_settings().market_pos_enabled:
        raise HTTPException(status_code=503, detail='Market stock workflow is not enabled')


class MarketEventCreate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    event_name: str = Field(min_length=1, max_length=160)
    event_date: date
    venue: str | None = Field(default=None, max_length=200)
    idempotency_key: str = Field(min_length=1, max_length=100)

    @field_validator('event_name', 'idempotency_key', mode='before')
    @classmethod
    def trim_required(cls, value):
        return value.strip() if isinstance(value, str) else value

    @field_validator('venue', mode='before')
    @classmethod
    def trim_venue(cls, value):
        return value.strip() or None if isinstance(value, str) else value


class MarketItem(BaseModel):
    model_config = ConfigDict(extra='forbid')
    product_id: UUID
    quantity: Decimal = Field(gt=0, max_digits=18, decimal_places=3)

    @field_validator('quantity')
    @classmethod
    def finite_quantity(cls, value: Decimal) -> Decimal:
        if not value.is_finite() or value <= 0:
            raise ValueError('Quantity must be finite and greater than zero')
        return value


class MarketItemsRequest(BaseModel):
    model_config = ConfigDict(extra='forbid')
    items: list[MarketItem] = Field(min_length=1, max_length=100)
    idempotency_key: str = Field(min_length=1, max_length=120)

    @field_validator('idempotency_key', mode='before')
    @classmethod
    def trim_key(cls, value):
        return value.strip() if isinstance(value, str) else value

    @field_validator('items')
    @classmethod
    def unique_products(cls, value: list[MarketItem]) -> list[MarketItem]:
        product_ids = [item.product_id for item in value]
        if len(product_ids) != len(set(product_ids)):
            raise ValueError('Each product may appear once per request')
        return value


class MarketSaleReview(BaseModel):
    model_config = ConfigDict(extra='forbid')
    decision: Literal['approve', 'reject']
    reason: str | None = Field(default=None, max_length=500)
    idempotency_key: str = Field(min_length=1, max_length=120)

    @field_validator('reason', 'idempotency_key', mode='before')
    @classmethod
    def trim_optional_text(cls, value):
        if isinstance(value, str):
            return value.strip() or None
        return value

    @field_validator('idempotency_key')
    @classmethod
    def require_key(cls, value: str) -> str:
        if not value:
            raise ValueError('Idempotency key is required')
        return value

    @model_validator(mode='after')
    def require_rejection_reason(self):
        if self.decision == 'reject' and (self.reason is None or len(self.reason) < 3):
            raise ValueError('A rejection reason of at least three characters is required')
        return self


class MarketEventAccessChange(BaseModel):
    model_config = ConfigDict(extra='forbid')
    membership_id: UUID
    reason: str = Field(min_length=3, max_length=500)

    @field_validator('reason', mode='before')
    @classmethod
    def trim_reason(cls, value):
        return value.strip() if isinstance(value, str) else value


class MarketCloseoutRequest(BaseModel):
    model_config = ConfigDict(extra='forbid')
    reported_sales: Decimal = Field(ge=0, max_digits=14, decimal_places=2)
    cash_takings: Decimal = Field(ge=0, max_digits=14, decimal_places=2)
    eftpos_takings: Decimal = Field(ge=0, max_digits=14, decimal_places=2)
    eftpos_fees: Decimal = Field(ge=0, max_digits=14, decimal_places=2)
    variance_reason: str | None = Field(default=None, max_length=500)
    close_reason: str = Field(min_length=3, max_length=500)
    idempotency_key: str = Field(min_length=1, max_length=100)

    @field_validator('variance_reason', 'close_reason', 'idempotency_key', mode='before')
    @classmethod
    def trim_closeout_text(cls, value):
        if isinstance(value, str):
            return value.strip() or None
        return value

    @model_validator(mode='after')
    def validate_closeout(self):
        if self.eftpos_fees > self.eftpos_takings:
            raise ValueError('EFTPOS fees cannot exceed gross EFTPOS takings')
        if self.reported_sales - self.cash_takings - self.eftpos_takings != 0:
            if self.variance_reason is None or len(self.variance_reason) < 3:
                raise ValueError('Explain a non-zero market takings variance')
        if len(self.close_reason) < 3:
            raise ValueError('Enter a closeout reason')
        if not self.idempotency_key:
            raise ValueError('Idempotency key is required')
        return self


async def market_rpc(name: str, token: str, payload: dict) -> dict:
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
        raise HTTPException(status_code=503, detail='Market event service unavailable') from exc
    if response.status_code >= 400:
        try:
            body = response.json()
            code = body.get('code', '') if isinstance(body, dict) else ''
        except ValueError:
            code = ''
        status = {
            '42501': 403, 'P0002': 404, '23514': 422,
            '22023': 422, '23505': 409, '55000': 503,
        }.get(code, 503)
        detail = {
            '23514': 'Insufficient available stock or allocation changed before approval',
            '55000': 'Market or inventory posting is disabled',
        }.get(code, 'Market event request rejected')
        raise HTTPException(status_code=status, detail=detail)
    try:
        result = response.json()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail='Invalid market event response') from exc
    if not isinstance(result, dict):
        raise HTTPException(status_code=503, detail='Invalid market event response')
    return result


async def require_market_views(business_id: UUID, user: dict, business: dict) -> None:
    await require_module_view(business_id, user, business, 'sales_markets')
    await require_module_view(business_id, user, business, 'inventory_products')


async def require_event_manager(business_id: UUID, user: dict, business: dict) -> None:
    membership = require_business_role(str(business_id), set({'owner', 'admin', 'manager', 'staff', 'accountant', 'read_only'}), business)
    if membership['role'] not in {'owner', 'admin'}:
        rows = await query_rows('business_memberships', user['access_token'], {
            'select': 'id', 'business_id': f'eq.{business_id}',
            'user_id': f'eq.{user["user_id"]}', 'is_active': 'eq.true', 'limit': '1',
        })
        if len(rows) != 1:
            raise HTTPException(status_code=403, detail='Active membership not found')
        grants = await query_rows('business_market_event_access_grants', user['access_token'], {
            'select': 'id', 'business_id': f'eq.{business_id}',
            'membership_id': f'eq.{rows[0]["id"]}', 'revoked_at': 'is.null', 'limit': '1',
        })
        if not grants:
            raise HTTPException(status_code=403, detail='Market event setup grant required')
    await require_market_views(business_id, user, business)


async def require_sale_entry(business_id: UUID, user: dict, business: dict) -> None:
    require_business_role(str(business_id), {'owner', 'admin', 'manager', 'staff'}, business)
    await require_market_views(business_id, user, business)


async def require_sale_reviewer(business_id: UUID, user: dict, business: dict) -> None:
    require_business_role(str(business_id), {'owner', 'admin'}, business)
    await require_market_views(business_id, user, business)


@router.get('/events')
async def list_market_events(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_market_views(business_id, user, business)
    events = await query_rows('business_market_events', user['access_token'], {
        'select': 'id,business_id,event_name,event_date,venue,status,created_by,created_at,closed_at,closed_by',
        'business_id': f'eq.{business_id}', 'order': 'event_date.desc,created_at.desc', 'limit': '100',
    })
    if not events:
        return {'events': [], 'limit': 100}
    event_ids = [row['id'] for row in events]
    allocations = await query_rows('business_market_event_allocations', user['access_token'], {
        'select': 'id,event_id,product_id,inventory_item_id,stock_unit,reserved_quantity,sold_quantity,released_quantity',
        'business_id': f'eq.{business_id}', 'event_id': 'in.(' + ','.join(event_ids) + ')',
        'order': 'event_id.asc,product_id.asc', 'limit': '1000',
    })
    sales = await query_rows('business_market_sales', user['access_token'], {
        'select': 'id,event_id,status,created_by,reviewed_by,review_reason,created_at,reviewed_at',
        'business_id': f'eq.{business_id}', 'event_id': 'in.(' + ','.join(event_ids) + ')',
        'order': 'created_at.desc', 'limit': '1000',
    })
    sale_ids = [row['id'] for row in sales]
    lines = []
    if sale_ids:
        lines = await query_rows('business_market_sale_lines', user['access_token'], {
            'select': 'id,event_id,sale_id,product_id,inventory_item_id,stock_unit,quantity',
            'business_id': f'eq.{business_id}', 'sale_id': 'in.(' + ','.join(sale_ids) + ')',
            'order': 'sale_id.asc,product_id.asc', 'limit': '10000',
        })
    product_ids = sorted({row['product_id'] for row in [*allocations, *lines] if row.get('product_id')})
    products = []
    if product_ids:
        products = await query_rows('business_products', user['access_token'], {
            'select': 'id,sku,product_name,base_unit,inventory_item_id,is_active',
            'business_id': f'eq.{business_id}', 'id': 'in.(' + ','.join(product_ids) + ')', 'limit': '1000',
        })
    by_product = {row['id']: row for row in products}
    by_event_allocations: dict[str, list[dict]] = {row['id']: [] for row in events}
    for row in allocations:
        by_event_allocations.setdefault(row['event_id'], []).append({**row, 'product': by_product.get(row['product_id'])})
    by_sale_lines: dict[str, list[dict]] = {row['id']: [] for row in sales}
    for row in lines:
        by_sale_lines.setdefault(row['sale_id'], []).append({**row, 'product': by_product.get(row['product_id'])})
    by_event_sales: dict[str, list[dict]] = {row['id']: [] for row in events}
    for row in sales:
        by_event_sales.setdefault(row['event_id'], []).append({**row, 'lines': by_sale_lines.get(row['id'], [])})
    return {
        'events': [{**event, 'allocations': by_event_allocations.get(event['id'], []),
                    'sales': by_event_sales.get(event['id'], [])} for event in events],
        'limit': 100,
    }


@router.get('/reconciliations')
async def list_market_reconciliations(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_market_views(business_id, user, business)
    rows = await query_rows('business_market_reconciliations', user['access_token'], {
        'select': 'id,business_id,event_id,reported_sales,cash_takings,eftpos_takings,eftpos_fees,variance_amount,variance_reason,close_reason,created_by,created_at',
        'business_id': f'eq.{business_id}', 'order': 'created_at.desc', 'limit': '100',
    })
    event_ids = sorted({row['event_id'] for row in rows if row.get('event_id')})
    events = []
    if event_ids:
        events = await query_rows('business_market_events', user['access_token'], {
            'select': 'id,event_name,event_date', 'business_id': f'eq.{business_id}',
            'id': 'in.(' + ','.join(event_ids) + ')', 'limit': '100',
        })
    by_event = {row['id']: row for row in events}
    result = [{
        **row,
        'event_name': by_event.get(row['event_id'], {}).get('event_name', 'Market event'),
        'event_date': by_event.get(row['event_id'], {}).get('event_date', ''),
        'variance': row['variance_amount'],
        'closed_at': row['created_at'],
    } for row in rows]
    return {'reconciliations': result, 'limit': 100}


@router.post('/events/{event_id}/closeout')
async def close_market_event(
    business_id: UUID,
    event_id: UUID,
    request: MarketCloseoutRequest,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_market_feature()
    require_business_role(str(business_id), {'owner'}, business)
    await require_market_views(business_id, user, business)
    result = await market_rpc('aamaz_close_market_event', user['access_token'], {
        'p_business_id': str(business_id), 'p_event_id': str(event_id),
        'p_reported_sales': str(request.reported_sales), 'p_cash_takings': str(request.cash_takings),
        'p_eftpos_takings': str(request.eftpos_takings), 'p_eftpos_fees': str(request.eftpos_fees),
        'p_variance_reason': request.variance_reason, 'p_close_reason': request.close_reason,
        'p_idempotency_key': request.idempotency_key,
    })
    return result


@router.get('/status')
async def market_status(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_market_views(business_id, user, business)
    rows = await query_rows('business_inventory_settings', user['access_token'], {
        'select': 'posting_enabled,market_pos_enabled',
        'business_id': f'eq.{business_id}', 'limit': '1',
    })
    inventory_enabled = bool(rows and rows[0].get('posting_enabled') is True)
    database_market_enabled = bool(rows and rows[0].get('market_pos_enabled') is True)
    feature_enabled = get_settings().market_pos_enabled
    return {
        'business_id': str(business_id),
        'feature_enabled': feature_enabled,
        'inventory_posting_enabled': inventory_enabled,
        'database_market_enabled': database_market_enabled,
        'enabled': feature_enabled and inventory_enabled and database_market_enabled,
    }


@router.post('/events', status_code=201)
async def create_market_event(
    business_id: UUID, request: MarketEventCreate,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_market_feature()
    await require_event_manager(business_id, user, business)
    return await market_rpc('aamaz_create_market_event', user['access_token'], {
        'p_business_id': str(business_id), 'p_event_name': request.event_name,
        'p_event_date': request.event_date.isoformat(), 'p_venue': request.venue,
        'p_idempotency_key': request.idempotency_key,
    })


@router.post('/events/{event_id}/allocations')
async def reserve_market_stock(
    business_id: UUID, event_id: UUID, request: MarketItemsRequest,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_market_feature()
    await require_event_manager(business_id, user, business)
    return await market_rpc('aamaz_reserve_market_stock', user['access_token'], {
        'p_business_id': str(business_id), 'p_event_id': str(event_id),
        'p_items': [{'product_id': str(item.product_id), 'quantity': str(item.quantity)} for item in request.items],
        'p_idempotency_key': request.idempotency_key,
    })


@router.post('/events/{event_id}/sales', status_code=201)
async def record_market_sale(
    business_id: UUID, event_id: UUID, request: MarketItemsRequest,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_market_feature()
    await require_sale_entry(business_id, user, business)
    return await market_rpc('aamaz_record_market_sale', user['access_token'], {
        'p_business_id': str(business_id), 'p_event_id': str(event_id),
        'p_items': [{'product_id': str(item.product_id), 'quantity': str(item.quantity)} for item in request.items],
        'p_idempotency_key': request.idempotency_key,
    })


@router.post('/sales/{sale_id}/review')
async def review_market_sale(
    business_id: UUID, sale_id: UUID, request: MarketSaleReview,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_market_feature()
    await require_sale_reviewer(business_id, user, business)
    return await market_rpc('aamaz_review_market_sale', user['access_token'], {
        'p_business_id': str(business_id), 'p_sale_id': str(sale_id),
        'p_decision': request.decision, 'p_reason': request.reason,
        'p_idempotency_key': request.idempotency_key,
    })


@router.get('/event-access')
async def list_market_event_access(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_business_role(str(business_id), {'owner'}, business)
    rows = await query_rows('business_market_event_access_grants', user['access_token'], {
        'select': 'id,membership_id,reason,granted_by,revoked_at,revoked_by,created_at',
        'business_id': f'eq.{business_id}', 'order': 'created_at.desc', 'limit': '200',
    })
    return {'grants': rows, 'limit': 200}


@router.post('/event-access', status_code=201)
async def grant_market_event_access(
    business_id: UUID, request: MarketEventAccessChange,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_business_role(str(business_id), {'owner'}, business)
    return await market_rpc('aamaz_manage_market_event_access', user['access_token'], {
        'p_business_id': str(business_id), 'p_membership_id': str(request.membership_id),
        'p_operation': 'grant', 'p_reason': request.reason,
    })


@router.post('/event-access/{membership_id}/revoke')
async def revoke_market_event_access(
    business_id: UUID, membership_id: UUID, request: MarketEventAccessChange,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_business_role(str(business_id), {'owner'}, business)
    if request.membership_id != membership_id:
        raise HTTPException(status_code=422, detail='Membership ID does not match the route')
    return await market_rpc('aamaz_manage_market_event_access', user['access_token'], {
        'p_business_id': str(business_id), 'p_membership_id': str(membership_id),
        'p_operation': 'revoke', 'p_reason': request.reason,
    })


@router.get('/event-access/me')
async def my_market_event_access(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    membership = require_business_role(str(business_id), {'owner', 'admin', 'manager', 'staff', 'accountant', 'read_only'}, business)
    if membership['role'] in {'owner', 'admin'}:
        return {'can_manage_events': True}
    rows = await query_rows('business_memberships', user['access_token'], {
        'select': 'id', 'business_id': f'eq.{business_id}', 'user_id': f'eq.{user["user_id"]}',
        'is_active': 'eq.true', 'limit': '1',
    })
    grants = []
    if rows:
        grants = await query_rows('business_market_event_access_grants', user['access_token'], {
            'select': 'id', 'business_id': f'eq.{business_id}',
            'membership_id': f'eq.{rows[0]["id"]}', 'revoked_at': 'is.null', 'limit': '1',
        })
    return {'can_manage_events': bool(grants)}
