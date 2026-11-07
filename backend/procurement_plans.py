"""Owner-only purchasing plans that do not place orders or post stock/money."""
import re
from decimal import Decimal
from typing import Annotated
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from auth import get_current_business, get_current_user, get_settings, require_business_role
from users import query_rows

router = APIRouter(prefix='/api/business/{business_id}/purchasing', tags=['Procurement planning'])
QUANTITY_TEXT = re.compile(r'^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$')
MAX_QUANTITY = Decimal('999999999999.999999')
PLAN_COLUMNS = 'id,business_id,created_by,created_at'
LINE_COLUMNS = (
    'id,business_id,plan_draft_id,line_number,supplier_product_id,supplier_id,product_id,'
    'supplier_name_snapshot,product_sku_snapshot,product_name_snapshot,'
    'supplier_item_code_snapshot,supplier_product_name_snapshot,purchase_quantity,'
    'purchase_unit_snapshot,inventory_unit_snapshot,units_per_purchase_unit_snapshot,'
    'planned_inventory_quantity,created_at'
)
SUPPLIER_ITEM_COLUMNS = (
    'id,business_id,supplier_id,product_id,supplier_item_code,supplier_product_name,'
    'purchase_unit,inventory_unit,units_per_purchase_unit'
)


def require_procurement_owner(business_id: UUID, business: dict) -> None:
    # Purchase approval and receipt authority remain undecided. Keep even
    # non-posting purchasing plans within the existing owner-only supplier boundary.
    require_business_role(str(business_id), {'owner'}, business)


class ProcurementPlanLineRequest(BaseModel):
    model_config = ConfigDict(extra='forbid')
    supplier_product_id: UUID
    purchase_quantity: Decimal = Field(gt=0, max_digits=18, decimal_places=6)

    @field_validator('purchase_quantity', mode='before')
    @classmethod
    def require_exact_quantity_text(cls, value):
        if not isinstance(value, str) or not QUANTITY_TEXT.fullmatch(value):
            raise ValueError('Purchase quantity must be an exact decimal string with up to six places')
        return value

    @field_validator('purchase_quantity')
    @classmethod
    def validate_quantity(cls, value: Decimal) -> Decimal:
        if not value.is_finite() or value <= 0 or value > MAX_QUANTITY:
            raise ValueError('Purchase quantity is outside the supported range')
        return value


class ProcurementPlanDraftCreate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    lines: list[ProcurementPlanLineRequest] = Field(min_length=1, max_length=100)
    idempotency_key: str = Field(min_length=1, max_length=120)

    @field_validator('idempotency_key', mode='before')
    @classmethod
    def normalize_idempotency_key(cls, value):
        return value.strip() if isinstance(value, str) else value

    @model_validator(mode='after')
    def validate_request(self):
        if not self.idempotency_key:
            raise ValueError('An idempotency key is required')
        ids = [line.supplier_product_id for line in self.lines]
        if len(ids) != len(set(ids)):
            raise ValueError('A supplier item can appear only once per plan draft')
        return self


def procurement_plan_error(code: str) -> HTTPException:
    status = {
        '42501': 403,
        'P0002': 404,
        '23505': 409,
        '23503': 409,
        '23514': 422,
        '22023': 409,
        '22003': 422,
        '22P02': 422,
    }.get(code, 503)
    return HTTPException(status_code=status, detail='Procurement plan draft rejected')


async def procurement_rpc(business_id: UUID, token: str, request: ProcurementPlanDraftCreate) -> dict:
    settings = get_settings()
    headers = {
        'apikey': settings.supabase_publishable_key,
        'Authorization': f'Bearer {token}',
        'Content-Type': 'application/json',
    }
    payload = {
        'p_business_id': str(business_id),
        'p_idempotency_key': request.idempotency_key,
        'p_lines': [
            {
                'supplier_product_id': str(line.supplier_product_id),
                'purchase_quantity': str(line.purchase_quantity),
            }
            for line in request.lines
        ],
    }
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.post(
                f'{settings.supabase_url.rstrip("/")}/rest/v1/rpc/aamaz_create_procurement_plan_draft',
                headers=headers,
                json=payload,
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail='Procurement planning service unavailable') from exc
    if response.status_code >= 400:
        try:
            body = response.json()
            code = body.get('code', '') if isinstance(body, dict) else ''
        except ValueError:
            code = ''
        raise procurement_plan_error(code)
    try:
        result = response.json()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail='Invalid procurement planning response') from exc
    if not isinstance(result, dict) or not result.get('plan_draft_id'):
        raise HTTPException(status_code=503, detail='Invalid procurement planning response')
    return result


@router.get('/supplier-items')
async def list_procurement_supplier_items(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    require_procurement_owner(business_id, business)
    mappings = await query_rows('business_supplier_products', user['access_token'], {
        'select': SUPPLIER_ITEM_COLUMNS,
        'business_id': f'eq.{business_id}',
        'is_active': 'eq.true',
        'order': 'supplier_id.asc,product_id.asc,id.asc',
        'limit': str(limit + 1),
        'offset': str(offset),
    })
    has_more = len(mappings) > limit
    page = mappings[:limit]
    if not page:
        return {'supplier_items': [], 'limit': limit, 'offset': offset, 'next_offset': offset, 'has_more': False}

    supplier_ids = sorted({str(UUID(row['supplier_id'])) for row in page})
    product_ids = sorted({str(UUID(row['product_id'])) for row in page})
    suppliers = await query_rows('business_suppliers', user['access_token'], {
        'select': 'id,supplier_name,is_active',
        'business_id': f'eq.{business_id}',
        'id': f'in.({",".join(supplier_ids)})',
        'limit': str(len(supplier_ids)),
    })
    products = await query_rows('business_products', user['access_token'], {
        'select': 'id,sku,product_name,is_active',
        'business_id': f'eq.{business_id}',
        'id': f'in.({",".join(product_ids)})',
        'limit': str(len(product_ids)),
    })
    supplier_by_id = {str(UUID(row['id'])): row for row in suppliers}
    product_by_id = {str(UUID(row['id'])): row for row in products}
    items = []
    for row in page:
        supplier = supplier_by_id.get(str(UUID(row['supplier_id'])))
        product = product_by_id.get(str(UUID(row['product_id'])))
        if not supplier or supplier.get('is_active') is not True or not product or product.get('is_active') is not True:
            continue
        items.append({
            **row,
            'supplier_name': supplier['supplier_name'],
            'sku': product['sku'],
            'product_name': product['product_name'],
        })
    return {
        'supplier_items': items,
        'limit': limit,
        'offset': offset,
        'next_offset': offset + len(page),
        'has_more': has_more,
    }


@router.get('/plans')
async def list_procurement_plan_drafts(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
    limit: Annotated[int, Query(ge=1, le=20)] = 10,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    require_procurement_owner(business_id, business)
    rows = await query_rows('business_procurement_plan_drafts', user['access_token'], {
        'select': PLAN_COLUMNS,
        'business_id': f'eq.{business_id}',
        'order': 'created_at.desc,id.desc',
        'limit': str(limit + 1),
        'offset': str(offset),
    })
    has_more = len(rows) > limit
    drafts = rows[:limit]
    if not drafts:
        return {'plan_drafts': [], 'limit': limit, 'offset': offset, 'has_more': False}
    draft_ids = sorted({str(UUID(row['id'])) for row in drafts})
    lines = await query_rows('business_procurement_plan_draft_lines', user['access_token'], {
        'select': LINE_COLUMNS,
        'business_id': f'eq.{business_id}',
        'plan_draft_id': f'in.({",".join(draft_ids)})',
        'order': 'plan_draft_id.asc,line_number.asc',
        'limit': str(len(draft_ids) * 100),
    })
    grouped: dict[str, list[dict]] = {draft_id: [] for draft_id in draft_ids}
    for line in lines:
        draft_id = str(UUID(line['plan_draft_id']))
        if draft_id in grouped:
            grouped[draft_id].append({
                **line,
                'purchase_quantity': str(line['purchase_quantity']),
                'units_per_purchase_unit_snapshot': str(line['units_per_purchase_unit_snapshot']),
                'planned_inventory_quantity': str(line['planned_inventory_quantity']),
            })
    return {
        'plan_drafts': [{**row, 'lines': grouped[str(UUID(row['id']))]} for row in drafts],
        'limit': limit,
        'offset': offset,
        'has_more': has_more,
    }


@router.post('/plans', status_code=201)
async def create_procurement_plan(
    business_id: UUID,
    request: ProcurementPlanDraftCreate,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_procurement_owner(business_id, business)
    result = await procurement_rpc(business_id, user['access_token'], request)
    return {'plan_draft': result}
