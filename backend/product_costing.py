"""Non-posting, batch-aware product cost and price estimates."""
import re
from datetime import date
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Annotated, Literal
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from auth import get_current_business, get_current_user, get_settings
from business_rates import business_rate_request
from products import product_request
from users import require_module_action, require_module_view

router = APIRouter(prefix='/api/business/{business_id}', tags=['Product costing'])

TaxClass = Literal['taxable', 'gst_free', 'input_taxed', 'out_of_scope']
PriceMethod = Literal['target_margin', 'markup', 'manual']
MaterialKey = Literal['material.pla', 'material.petg', 'material.tpu', 'material.abs']
OtherCostBasis = Literal['per_batch', 'per_unit']
DECIMAL_TEXT = re.compile(r'^(?:0|[1-9][0-9]{0,8})(?:\.[0-9]{1,6})?$')
PRICE_TEXT = re.compile(r'^(?:0|[1-9][0-9]{0,8})(?:\.[0-9]{1,2})?$')
Q6 = Decimal('0.000001')
Q2 = Decimal('0.01')
MAX_INPUT = Decimal('1000000000')


def require_decimal_text(value, *, allow_none=False, price=False):
    if allow_none and value is None:
        return value
    pattern = PRICE_TEXT if price else DECIMAL_TEXT
    if not isinstance(value, str) or not pattern.fullmatch(value):
        places = 'two' if price else 'six'
        raise ValueError(f'Enter a non-negative decimal string with at most {places} decimal places')
    try:
        number = Decimal(value)
    except InvalidOperation as exc:
        raise ValueError('Enter a valid decimal number') from exc
    if not number.is_finite() or number > MAX_INPUT:
        raise ValueError('Enter a finite amount within the supported range')
    return number


class CostMaterialLine(BaseModel):
    model_config = ConfigDict(extra='forbid')
    rate_key: MaterialKey
    grams_per_batch: Decimal

    @field_validator('grams_per_batch', mode='before')
    @classmethod
    def require_grams_text(cls, value):
        return require_decimal_text(value)

    @field_validator('grams_per_batch')
    @classmethod
    def require_positive_grams(cls, value):
        if value <= 0:
            raise ValueError('Material grams per batch must be greater than zero')
        return value


class OtherCostLine(BaseModel):
    model_config = ConfigDict(extra='forbid')
    description: str = Field(min_length=1, max_length=100)
    amount: Decimal
    basis: OtherCostBasis

    @field_validator('description', mode='before')
    @classmethod
    def clean_description(cls, value):
        return value.strip() if isinstance(value, str) else value

    @field_validator('amount', mode='before')
    @classmethod
    def require_amount_text(cls, value):
        return require_decimal_text(value, price=True)

    @field_validator('amount')
    @classmethod
    def require_positive_amount(cls, value):
        if value <= 0:
            raise ValueError('Other cost amount must be greater than zero')
        return value


class ProductCostingPreview(BaseModel):
    model_config = ConfigDict(extra='forbid')
    estimate_date: date
    units_per_batch: int = Field(ge=1, le=1_000_000)
    material_lines: list[CostMaterialLine] = Field(default_factory=list, max_length=4)
    print_minutes_per_batch: Decimal = Decimal('0')
    setup_labour_minutes_per_batch: Decimal = Decimal('0')
    labour_minutes_per_unit: Decimal = Decimal('0')
    other_cost_lines: list[OtherCostLine] = Field(default_factory=list, max_length=25)
    tax_class: TaxClass
    pricing_method: PriceMethod
    pricing_percentage: Decimal | None = None
    manual_price_inclusive: Decimal | None = None

    @field_validator(
        'print_minutes_per_batch', 'setup_labour_minutes_per_batch',
        'labour_minutes_per_unit', 'pricing_percentage', mode='before',
    )
    @classmethod
    def require_time_and_percentage_text(cls, value, info):
        return require_decimal_text(value, allow_none=info.field_name == 'pricing_percentage')

    @field_validator('manual_price_inclusive', mode='before')
    @classmethod
    def require_price_text(cls, value):
        return require_decimal_text(value, allow_none=True, price=True)

    @model_validator(mode='after')
    def validate_estimate_inputs(self):
        keys = [line.rate_key for line in self.material_lines]
        if len(keys) != len(set(keys)):
            raise ValueError('Use one material line per material type')
        if not self.material_lines and self.print_minutes_per_batch == 0 and self.setup_labour_minutes_per_batch == 0 and self.labour_minutes_per_unit == 0 and not self.other_cost_lines:
            raise ValueError('Enter material, print time, labour or an optional batch cost')
        if self.pricing_method == 'manual':
            if self.pricing_percentage is not None or self.manual_price_inclusive is None:
                raise ValueError('Manual pricing needs an inclusive price and no percentage')
            if self.manual_price_inclusive <= 0:
                raise ValueError('Manual inclusive price must be greater than zero')
        else:
            if self.pricing_percentage is None or self.manual_price_inclusive is not None:
                raise ValueError('Choose a pricing percentage or a manual price')
            if self.pricing_method == 'target_margin' and not Decimal('0') <= self.pricing_percentage < Decimal('100'):
                raise ValueError('Target gross margin must be at least 0% and less than 100%')
            if self.pricing_method == 'markup' and not Decimal('0') <= self.pricing_percentage <= Decimal('100000'):
                raise ValueError('Markup must be between 0% and 100000%')
        return self


class ProductPriceSave(BaseModel):
    model_config = ConfigDict(extra='forbid')
    effective_on: date
    price_inclusive: Decimal
    tax_class: TaxClass
    pricing_method: PriceMethod
    pricing_percentage: Decimal | None = None
    unit_cost_estimate: Decimal | None = None
    rate_snapshot: dict = Field(default_factory=dict)
    reason: str = Field(min_length=3, max_length=500)
    idempotency_key: str = Field(min_length=1, max_length=120)

    @field_validator('price_inclusive', mode='before')
    @classmethod
    def require_price_text(cls, value):
        return require_decimal_text(value, price=True)

    @field_validator('unit_cost_estimate', 'pricing_percentage', mode='before')
    @classmethod
    def require_optional_decimal_text(cls, value):
        return require_decimal_text(value, allow_none=True)

    @field_validator('reason', 'idempotency_key', mode='before')
    @classmethod
    def clean_text(cls, value):
        return value.strip() if isinstance(value, str) else value

    @field_validator('price_inclusive')
    @classmethod
    def require_positive_price(cls, value: Decimal):
        if value <= 0:
            raise ValueError('Selling price must be greater than zero')
        return value

    @model_validator(mode='after')
    def validate_price_snapshot(self):
        if self.effective_on < date.today():
            raise ValueError('Selling price cannot be backdated')
        if self.pricing_method == 'manual' and self.pricing_percentage is not None:
            raise ValueError('Manual pricing cannot have a margin or markup percentage')
        if self.pricing_method != 'manual' and self.pricing_percentage is None:
            raise ValueError('Suggested pricing must retain the selected margin or markup percentage')
        if self.pricing_method == 'target_margin' and not Decimal('0') <= self.pricing_percentage < Decimal('100'):
            raise ValueError('Target gross margin must be at least 0% and less than 100%')
        if self.pricing_method == 'markup' and not Decimal('0') <= self.pricing_percentage <= Decimal('100000'):
            raise ValueError('Markup must be between 0% and 100000%')
        if self.pricing_percentage is not None and self.pricing_percentage.as_tuple().exponent < -4:
            raise ValueError('Pricing percentage supports at most four decimal places')
        if self.unit_cost_estimate is not None and self.unit_cost_estimate < 0:
            raise ValueError('Estimated unit cost cannot be negative')
        if len(str(self.rate_snapshot).encode('utf-8')) > 12000:
            raise ValueError('Rate snapshot is too large')
        return self


def quantize(value: Decimal, places: Decimal) -> Decimal:
    try:
        return value.quantize(places, rounding=ROUND_HALF_UP)
    except InvalidOperation as exc:
        raise HTTPException(status_code=422, detail='Calculated amount exceeds the supported range') from exc


def decimal_string(value: Decimal) -> str:
    return format(value, 'f')


def select_effective_rates(rows: list[dict], request: ProductCostingPreview, gst_registered: bool) -> dict[str, dict]:
    required = {line.rate_key for line in request.material_lines}
    if request.print_minutes_per_batch > 0:
        required.update({'electricity.tariff', 'printer.power'})
    if request.setup_labour_minutes_per_batch > 0 or request.labour_minutes_per_unit > 0:
        required.add('labour.hourly')
    gst_applies = gst_registered and request.tax_class == 'taxable'
    if gst_applies:
        required.add('gst.taxable')

    eligible: dict[str, list[dict]] = {}
    for row in rows:
        key = row.get('rate_key')
        if key not in required or str(row.get('effective_on', ''))[:10] > request.estimate_date.isoformat():
            continue
        eligible.setdefault(key, []).append(row)

    selected: dict[str, dict] = {}
    for key in required:
        candidates = eligible.get(key, [])
        if not candidates:
            raise HTTPException(status_code=422, detail=f'No effective cost rate is configured for {key}')
        candidates.sort(
            key=lambda row: (str(row.get('effective_on', '')), str(row.get('created_at', ''))),
            reverse=True,
        )
        selected[key] = candidates[0]
    return selected


def calculate_product_costing(
    request: ProductCostingPreview,
    rate_rows: list[dict],
    gst_registered: bool,
) -> dict:
    selected = select_effective_rates(rate_rows, request, gst_registered)
    material_cost = sum(
        line.grams_per_batch / Decimal('1000') * Decimal(str(selected[line.rate_key]['rate_value']))
        for line in request.material_lines
    )
    electricity_cost = Decimal('0')
    if request.print_minutes_per_batch > 0:
        electricity_cost = (
            request.print_minutes_per_batch / Decimal('60')
            * Decimal(str(selected['printer.power']['rate_value']))
            * Decimal(str(selected['electricity.tariff']['rate_value']))
        )

    labour_minutes_batch = (
        request.setup_labour_minutes_per_batch
        + request.labour_minutes_per_unit * Decimal(request.units_per_batch)
    )
    labour_cost = Decimal('0')
    if labour_minutes_batch > 0:
        labour_cost = labour_minutes_batch / Decimal('60') * Decimal(str(selected['labour.hourly']['rate_value']))

    other_cost = sum(
        line.amount * (Decimal(request.units_per_batch) if line.basis == 'per_unit' else Decimal('1'))
        for line in request.other_cost_lines
    )
    material_batch = quantize(material_cost, Q6)
    electricity_batch = quantize(electricity_cost, Q6)
    labour_batch = quantize(labour_cost, Q6)
    other_batch = quantize(other_cost, Q6)
    batch_cost = quantize(material_batch + electricity_batch + labour_batch + other_batch, Q6)
    unit_cost = quantize(batch_cost / Decimal(request.units_per_batch), Q6)

    gst_applies = gst_registered and request.tax_class == 'taxable'
    gst_rate = Decimal(str(selected['gst.taxable']['rate_value'])) if gst_applies else Decimal('0')
    if request.pricing_method == 'target_margin':
        if unit_cost <= 0:
            raise HTTPException(status_code=422, detail='A positive estimated unit cost is required for a margin suggestion')
        price_ex_gst = quantize(unit_cost / (Decimal('1') - request.pricing_percentage / Decimal('100')), Q2)
    elif request.pricing_method == 'markup':
        if unit_cost <= 0:
            raise HTTPException(status_code=422, detail='A positive estimated unit cost is required for a markup suggestion')
        price_ex_gst = quantize(unit_cost * (Decimal('1') + request.pricing_percentage / Decimal('100')), Q2)
    else:
        price_inclusive = request.manual_price_inclusive
        if gst_applies:
            price_ex_gst = quantize(price_inclusive / (Decimal('1') + gst_rate), Q2)
            gst_amount = price_inclusive - price_ex_gst
        else:
            price_ex_gst = price_inclusive
            gst_amount = Decimal('0.00')
    if request.pricing_method != 'manual':
        gst_amount = quantize(price_ex_gst * gst_rate, Q2) if gst_applies else Decimal('0.00')
        price_inclusive = price_ex_gst + gst_amount

    rate_snapshot = {
        key: {
            'id': str(row['id']),
            'rate_value': decimal_string(Decimal(str(row['rate_value']))),
            'rate_unit': row['rate_unit'],
            'effective_on': str(row['effective_on'])[:10],
        }
        for key, row in selected.items()
    }
    return {
        'estimate_date': request.estimate_date.isoformat(),
        'units_per_batch': request.units_per_batch,
        'material_lines': [
            {'rate_key': line.rate_key, 'grams_per_batch': decimal_string(line.grams_per_batch)}
            for line in request.material_lines
        ],
        'print_minutes_per_batch': decimal_string(request.print_minutes_per_batch),
        'setup_labour_minutes_per_batch': decimal_string(request.setup_labour_minutes_per_batch),
        'labour_minutes_per_unit': decimal_string(request.labour_minutes_per_unit),
        'labour_minutes_per_batch': decimal_string(labour_minutes_batch),
        'other_cost_lines': [
            {'description': line.description, 'amount': decimal_string(line.amount), 'basis': line.basis}
            for line in request.other_cost_lines
        ],
        'tax_class': request.tax_class,
        'gst_registered': gst_registered,
        'rate_snapshot': rate_snapshot,
        'material_cost_batch': decimal_string(material_batch),
        'electricity_cost_batch': decimal_string(electricity_batch),
        'labour_cost_batch': decimal_string(labour_batch),
        'other_cost_batch': decimal_string(other_batch),
        'batch_cost': decimal_string(batch_cost),
        'unit_cost': decimal_string(unit_cost),
        'pricing_method': request.pricing_method,
        'pricing_percentage': decimal_string(request.pricing_percentage) if request.pricing_percentage is not None else None,
        'manual_price_inclusive': decimal_string(request.manual_price_inclusive) if request.manual_price_inclusive is not None else None,
        'gst_rate': decimal_string(gst_rate),
        'price_ex_gst': decimal_string(price_ex_gst),
        'gst_amount': decimal_string(gst_amount),
        'price_inclusive': decimal_string(price_inclusive),
    }


async def read_gst_registration(business_id: UUID, token: str) -> bool:
    settings = get_settings()
    headers = {
        'apikey': settings.supabase_publishable_key,
        'Authorization': f'Bearer {token}',
    }
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.get(
                f'{settings.supabase_url.rstrip("/")}/rest/v1/business_settings',
                headers=headers,
                params={'select': 'gst_registered', 'business_id': f'eq.{business_id}', 'limit': '2'},
            )
            response.raise_for_status()
            rows = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(status_code=503, detail='Business tax settings unavailable') from exc
    if not isinstance(rows, list) or len(rows) != 1 or not isinstance(rows[0], dict):
        raise HTTPException(status_code=503, detail='Business tax registration setting is unavailable')
    if not isinstance(rows[0].get('gst_registered'), bool):
        raise HTTPException(status_code=503, detail='Business tax registration setting is invalid')
    return rows[0]['gst_registered']


async def read_effective_rates(
    business_id: UUID,
    token: str,
    request: ProductCostingPreview,
    gst_registered: bool,
) -> list[dict]:
    required = {line.rate_key for line in request.material_lines}
    if request.print_minutes_per_batch > 0:
        required.update({'electricity.tariff', 'printer.power'})
    if request.setup_labour_minutes_per_batch > 0 or request.labour_minutes_per_unit > 0:
        required.add('labour.hourly')
    if gst_registered and request.tax_class == 'taxable':
        required.add('gst.taxable')
    rows = []
    for key in sorted(required):
        versions = await business_rate_request(
            'GET', business_id, token, params={
                'rate_key': f'eq.{key}',
                'effective_on': f'lte.{request.estimate_date.isoformat()}',
                'order': 'effective_on.desc,created_at.desc',
                'limit': '1',
            },
        )
        rows.extend(versions)
    return rows


async def calculate_for_request(
    business_id: UUID,
    product_id: UUID,
    request: ProductCostingPreview,
    user: dict,
) -> dict:
    products = await product_request(
        'GET', business_id, user['access_token'], product_id=product_id,
        params={'is_active': 'eq.true', 'limit': '1'},
    )
    if len(products) != 1:
        raise HTTPException(status_code=404, detail='Active product not found')
    gst_registered = await read_gst_registration(business_id, user['access_token'])
    rates = await read_effective_rates(business_id, user['access_token'], request, gst_registered)
    estimate = calculate_product_costing(request, rates, gst_registered)
    estimate['product'] = {
        'id': products[0]['id'], 'sku': products[0]['sku'], 'product_name': products[0]['product_name'],
    }
    return estimate


async def calculate_business_costing(
    business_id: UUID,
    request: ProductCostingPreview,
    user: dict,
) -> dict:
    """Calculate viability before a sellable product/SKU exists."""
    gst_registered = await read_gst_registration(business_id, user['access_token'])
    rates = await read_effective_rates(business_id, user['access_token'], request, gst_registered)
    return calculate_product_costing(request, rates, gst_registered)


def product_price_error(status_code: int, body: dict) -> HTTPException:
    code = body.get('code', '') if isinstance(body, dict) else ''
    status = {
        '42501': 403,
        'P0002': 404,
        '23505': 409,
        '23503': 409,
        '23514': 422,
        '22023': 422,
        '22003': 422,
    }.get(code, 503 if status_code >= 500 else 422)
    return HTTPException(status_code=status, detail='Product price request rejected')


async def product_price_rpc(name: str, token: str, payload: dict):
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
        raise HTTPException(status_code=503, detail='Product pricing service unavailable') from exc
    if response.status_code >= 400:
        try:
            body = response.json()
        except ValueError:
            body = {}
        raise product_price_error(response.status_code, body)
    try:
        return response.json()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail='Invalid product pricing service response') from exc


@router.post('/products/{product_id}/pricing/preview')
async def preview_product_costing(
    business_id: UUID,
    product_id: UUID,
    request: ProductCostingPreview,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'inventory_products')
    return {'estimate': await calculate_for_request(business_id, product_id, request, user)}


@router.post('/product-costing/preview')
async def preview_product_viability_costing(
    business_id: UUID,
    request: ProductCostingPreview,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    """Preview product viability using current business rates, without a SKU."""
    await require_module_view(business_id, user, business, 'inventory_products')
    return {'estimate': await calculate_business_costing(business_id, request, user)}


@router.post('/products/{product_id}/pricing/save')
async def save_product_price(
    business_id: UUID,
    product_id: UUID,
    request: ProductPriceSave,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'inventory_products')
    await require_module_action(business_id, user, business, 'inventory_products', 'edit')
    products = await product_request(
        'GET', business_id, user['access_token'], product_id=product_id,
        params={'is_active': 'eq.true', 'limit': '2'},
    )
    if len(products) != 1:
        raise HTTPException(status_code=404, detail='Active product not found')
    result = await product_price_rpc('aamaz_save_business_product_price', user['access_token'], {
        'p_business_id': str(business_id),
        'p_product_id': str(product_id),
        'p_effective_on': request.effective_on.isoformat(),
        'p_price_inclusive': format(request.price_inclusive, '.2f'),
        'p_tax_class': request.tax_class,
        'p_pricing_method': request.pricing_method,
        'p_pricing_percentage': format(request.pricing_percentage, 'f') if request.pricing_percentage is not None else None,
        'p_unit_cost_estimate': format(request.unit_cost_estimate, 'f') if request.unit_cost_estimate is not None else None,
        'p_rate_snapshot': request.rate_snapshot,
        'p_reason': request.reason,
        'p_idempotency_key': request.idempotency_key,
    })
    if not isinstance(result, dict) or not isinstance(result.get('price'), dict):
        raise HTTPException(status_code=503, detail='Invalid product price response')
    return result


@router.get('/products/{product_id}/pricing/current')
async def get_current_product_price(
    business_id: UUID,
    product_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
    as_of: Annotated[date, Query()],
):
    await require_module_view(business_id, user, business, 'inventory_products')
    products = await product_request(
        'GET', business_id, user['access_token'], product_id=product_id,
        params={'is_active': 'eq.true', 'limit': '2'},
    )
    if len(products) != 1:
        raise HTTPException(status_code=404, detail='Active product not found')
    price = await product_price_rpc('aamaz_get_effective_business_product_price', user['access_token'], {
        'p_business_id': str(business_id),
        'p_product_id': str(product_id),
        'p_as_of': as_of.isoformat(),
    })
    if price is not None and not isinstance(price, dict):
        raise HTTPException(status_code=503, detail='Invalid current product price response')
    return {'price': price, 'as_of': as_of.isoformat()}


@router.get('/products/{product_id}/pricing/history')
async def get_product_price_history(
    business_id: UUID,
    product_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
):
    await require_module_view(business_id, user, business, 'inventory_products')
    products = await product_request(
        'GET', business_id, user['access_token'], product_id=product_id,
        params={'is_active': 'eq.true', 'limit': '2'},
    )
    if len(products) != 1:
        raise HTTPException(status_code=404, detail='Active product not found')
    result = await product_price_rpc('aamaz_list_business_product_price_history', user['access_token'], {
        'p_business_id': str(business_id),
        'p_product_id': str(product_id),
        'p_limit': limit,
    })
    if not isinstance(result, dict) or not isinstance(result.get('prices'), list):
        raise HTTPException(status_code=503, detail='Invalid product price history response')
    return result
