"""Purchase orders and partial goods receipts with default-off stock posting."""
import re
from decimal import Decimal
from typing import Annotated
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from auth import get_current_business, get_current_user, get_settings
from users import query_rows, require_module_action, require_module_view

router = APIRouter(prefix='/api/business/{business_id}/purchasing', tags=['Purchasing'])
QUANTITY_TEXT = re.compile(r'^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$')


class PurchaseOrderLineRequest(BaseModel):
    model_config = ConfigDict(extra='forbid')
    supplier_product_id: UUID
    purchase_quantity: str

    @field_validator('purchase_quantity', mode='before')
    @classmethod
    def exact_quantity_text(cls, value):
        if not isinstance(value, str) or not QUANTITY_TEXT.fullmatch(value):
            raise ValueError('Purchase quantity must be an exact decimal string with up to six places')
        return value

    @field_validator('purchase_quantity')
    @classmethod
    def positive_quantity(cls, value: str) -> str:
        if Decimal(value) <= 0:
            raise ValueError('Purchase quantity must be greater than zero')
        return value


class PurchaseOrderCreate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    lines: list[PurchaseOrderLineRequest] = Field(min_length=1, max_length=100)
    idempotency_key: str = Field(min_length=1, max_length=80)

    @field_validator('idempotency_key', mode='before')
    @classmethod
    def trim_key(cls, value):
        return value.strip() if isinstance(value, str) else value

    @model_validator(mode='after')
    def unique_supplier_items(self):
        supplier_items = [line.supplier_product_id for line in self.lines]
        if len(supplier_items) != len(set(supplier_items)):
            raise ValueError('A supplier item may appear only once per purchase order')
        if not self.idempotency_key:
            raise ValueError('An idempotency key is required')
        return self


class PurchaseReceiptLineRequest(BaseModel):
    model_config = ConfigDict(extra='forbid')
    purchase_order_line_id: UUID
    purchase_quantity: str

    @field_validator('purchase_quantity', mode='before')
    @classmethod
    def exact_quantity_text(cls, value):
        if not isinstance(value, str) or not QUANTITY_TEXT.fullmatch(value):
            raise ValueError('Received quantity must be an exact decimal string with up to six places')
        return value

    @field_validator('purchase_quantity')
    @classmethod
    def positive_quantity(cls, value: str) -> str:
        if Decimal(value) <= 0:
            raise ValueError('Received quantity must be greater than zero')
        return value


class PurchaseReceiptCreate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    lines: list[PurchaseReceiptLineRequest] = Field(min_length=1, max_length=100)
    idempotency_key: str = Field(min_length=1, max_length=80)

    @field_validator('idempotency_key', mode='before')
    @classmethod
    def trim_key(cls, value):
        return value.strip() if isinstance(value, str) else value

    @model_validator(mode='after')
    def unique_order_lines(self):
        order_lines = [line.purchase_order_line_id for line in self.lines]
        if len(order_lines) != len(set(order_lines)):
            raise ValueError('A purchase order line may appear only once per receipt')
        if not self.idempotency_key:
            raise ValueError('An idempotency key is required')
        return self


class PurchaseOrderAction(BaseModel):
    model_config = ConfigDict(extra='forbid')
    idempotency_key: str = Field(min_length=1, max_length=80)

    @field_validator('idempotency_key', mode='before')
    @classmethod
    def trim_key(cls, value):
        return value.strip() if isinstance(value, str) else value


def purchase_order_error(code: str) -> HTTPException:
    status = {
        '42501': 403,
        'P0002': 404,
        '23505': 409,
        '23503': 409,
        '23514': 422,
        '22023': 422,
        '22003': 422,
        '22P02': 422,
        '55000': 409,
    }.get(code, 503)
    detail = 'Purchase order action rejected'
    if code == '55000':
        detail = 'Purchase order state or inventory posting gate does not allow this action'
    elif code == '23514':
        detail = 'Receipt exceeds the remaining quantity or inventory unit precision'
    return HTTPException(status_code=status, detail=detail)


async def purchase_rpc(name: str, business_id: UUID, token: str, payload: dict) -> dict | list[dict]:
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
                json={'p_business_id': str(business_id), **payload},
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail='Purchasing service unavailable') from exc
    if response.status_code >= 400:
        try:
            body = response.json()
            code = body.get('code', '') if isinstance(body, dict) else ''
        except ValueError:
            code = ''
        raise purchase_order_error(code)
    try:
        result = response.json()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail='Invalid purchasing service response') from exc
    if not isinstance(result, (dict, list)):
        raise HTTPException(status_code=503, detail='Invalid purchasing service response')
    return result


@router.get('/order-supplier-items')
async def list_purchasing_supplier_items(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'purchasing')
    result = await purchase_rpc('aamaz_list_purchasing_supplier_items', business_id,
                                user['access_token'], {})
    if not isinstance(result, list) or any(not isinstance(row, dict) for row in result):
        raise HTTPException(status_code=503, detail='Invalid supplier item response')
    return {'supplier_items': result}


@router.get('/orders')
async def list_purchase_orders(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    await require_module_view(business_id, user, business, 'purchasing')
    orders = await query_rows('business_purchase_orders', user['access_token'], {
        'select': 'id,business_id,supplier_id,supplier_name_snapshot,status,created_by,approved_by,approved_at,created_at,updated_at',
        'business_id': f'eq.{business_id}',
        'order': 'created_at.desc,id.desc',
        'limit': str(limit + 1),
        'offset': str(offset),
    })
    has_more = len(orders) > limit
    orders = orders[:limit]
    order_ids = [row['id'] for row in orders if row.get('id')]
    if not order_ids:
        return {'purchase_orders': [], 'limit': limit, 'offset': offset, 'has_more': False}
    lines = await query_rows('business_purchase_order_lines', user['access_token'], {
        'select': 'id,purchase_order_id,line_number,product_id,product_sku_snapshot,product_name_snapshot,supplier_item_code_snapshot,supplier_product_name_snapshot,purchase_unit_snapshot,inventory_unit_snapshot,units_per_purchase_unit_snapshot,ordered_purchase_quantity,ordered_inventory_quantity,received_purchase_quantity',
        'business_id': f'eq.{business_id}',
        'purchase_order_id': 'in.(' + ','.join(order_ids) + ')',
        'order': 'purchase_order_id.asc,line_number.asc',
        'limit': str(len(order_ids) * 100),
    })
    grouped: dict[str, list[dict]] = {order_id: [] for order_id in order_ids}
    for line in lines:
        for field in (
            'units_per_purchase_unit_snapshot', 'ordered_purchase_quantity',
            'ordered_inventory_quantity', 'received_purchase_quantity',
        ):
            if line.get(field) is not None:
                line[field] = str(line[field])
        grouped.setdefault(line['purchase_order_id'], []).append(line)
    receipts = await query_rows('business_purchase_receipts', user['access_token'], {
        'select': 'id,purchase_order_id,created_by,created_at',
        'business_id': f'eq.{business_id}',
        'purchase_order_id': 'in.(' + ','.join(order_ids) + ')',
        'order': 'created_at.asc,id.asc',
        'limit': str(len(order_ids) * 100),
    })
    receipt_ids = [row['id'] for row in receipts if row.get('id')]
    receipt_lines: list[dict] = []
    if receipt_ids:
        receipt_lines = await query_rows('business_purchase_receipt_lines', user['access_token'], {
            'select': 'id,receipt_id,purchase_order_line_id,product_id,purchase_quantity,purchase_unit_snapshot,inventory_quantity,inventory_unit_snapshot,units_per_purchase_unit_snapshot',
            'business_id': f'eq.{business_id}',
            'receipt_id': 'in.(' + ','.join(receipt_ids) + ')',
            'order': 'receipt_id.asc,id.asc',
            'limit': str(len(receipt_ids) * 100),
        })
    receipt_line_groups: dict[str, list[dict]] = {receipt_id: [] for receipt_id in receipt_ids}
    for line in receipt_lines:
        for field in ('purchase_quantity', 'inventory_quantity', 'units_per_purchase_unit_snapshot'):
            if line.get(field) is not None:
                line[field] = str(line[field])
        receipt_line_groups.setdefault(line['receipt_id'], []).append(line)
    receipt_groups: dict[str, list[dict]] = {order_id: [] for order_id in order_ids}
    for receipt in receipts:
        receipt['lines'] = receipt_line_groups.get(receipt['id'], [])
        receipt_groups.setdefault(receipt['purchase_order_id'], []).append(receipt)
    return {
        'purchase_orders': [
            {**order, 'lines': grouped.get(order['id'], []), 'receipts': receipt_groups.get(order['id'], [])}
            for order in orders
        ],
        'limit': limit,
        'offset': offset,
        'has_more': has_more,
    }


@router.post('/orders', status_code=201)
async def create_purchase_order(
    business_id: UUID,
    request: PurchaseOrderCreate,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'purchasing')
    await require_module_action(business_id, user, business, 'purchasing', 'create')
    result = await purchase_rpc('aamaz_create_purchase_order', business_id, user['access_token'], {
        'p_idempotency_key': request.idempotency_key,
        'p_lines': [line.model_dump(mode='json') for line in request.lines],
    })
    if not isinstance(result, dict) or not result.get('purchase_order_id'):
        raise HTTPException(status_code=503, detail='Invalid purchase order response')
    return {'purchase_order': result}


@router.post('/orders/{purchase_order_id}/approve')
async def approve_purchase_order(
    business_id: UUID,
    purchase_order_id: UUID,
    request: PurchaseOrderAction,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'purchasing')
    await require_module_action(business_id, user, business, 'purchasing', 'approve')
    result = await purchase_rpc('aamaz_approve_purchase_order', business_id, user['access_token'], {
        'p_purchase_order_id': str(purchase_order_id),
        'p_idempotency_key': request.idempotency_key,
    })
    if not isinstance(result, dict) or not result.get('purchase_order_id'):
        raise HTTPException(status_code=503, detail='Invalid purchase approval response')
    return {'purchase_order': result}


@router.post('/orders/{purchase_order_id}/receipts', status_code=201)
async def receive_purchase_order(
    business_id: UUID,
    purchase_order_id: UUID,
    request: PurchaseReceiptCreate,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'purchasing')
    await require_module_action(business_id, user, business, 'purchasing', 'receive')
    result = await purchase_rpc('aamaz_receive_purchase_order', business_id, user['access_token'], {
        'p_purchase_order_id': str(purchase_order_id),
        'p_idempotency_key': request.idempotency_key,
        'p_lines': [line.model_dump(mode='json') for line in request.lines],
    })
    if not isinstance(result, dict) or not result.get('receipt_id'):
        raise HTTPException(status_code=503, detail='Invalid receipt response')
    return {'receipt': result}
