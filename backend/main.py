"""AAMAZ ERP API — Milestone 1.7 business settings integration."""
from typing import Annotated
from uuid import UUID

import httpx
from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field

from auth import get_current_business, get_current_user, get_settings
from users import require_module_action, require_module_view, router as users_router
from access_management import router as access_management_router
from invitation_onboarding import router as invitation_onboarding_router
from user_profiles import router as user_profiles_router
from temporary_access import router as temporary_access_router
from products import router as products_router
from suppliers import router as suppliers_router
from customers import router as customers_router
from audit_logs import router as audit_logs_router
from inventory import router as inventory_router
from sales import router as sales_router
from recipes import router as recipes_router
from accounting import router as accounting_router
from supplier_products import router as supplier_products_router
from business_rates import router as business_rates_router
from production_plans import router as production_plans_router
from procurement_plans import router as procurement_plans_router
from product_costing import router as product_costing_router
from market_events import router as market_events_router
from product_templates import router as product_templates_router
from business_setup import is_valid_abn, read_rows as read_business_rows, router as business_setup_router
from business_calendar import router as business_calendar_router

app = FastAPI(title='AAMAZ ERP API', version='0.1.8.1')
app.include_router(users_router)
app.include_router(access_management_router)
app.include_router(invitation_onboarding_router)
app.include_router(user_profiles_router)
app.include_router(temporary_access_router)
app.include_router(products_router)
app.include_router(suppliers_router)
app.include_router(customers_router)
app.include_router(audit_logs_router)
app.include_router(inventory_router)
app.include_router(sales_router)
app.include_router(recipes_router)
app.include_router(accounting_router)
app.include_router(supplier_products_router)
app.include_router(business_rates_router)
app.include_router(production_plans_router)
app.include_router(procurement_plans_router)
app.include_router(product_costing_router)
app.include_router(market_events_router)
app.include_router(product_templates_router)
app.include_router(business_setup_router)
app.include_router(business_calendar_router)
app.add_middleware(
    CORSMiddleware,
    allow_origins=['http://localhost:5173'],
    allow_credentials=False,
    allow_methods=['GET', 'POST', 'PATCH', 'OPTIONS'],
    allow_headers=['Authorization', 'Content-Type'],
)

class BusinessSettingsUpdate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    abn: str | None = Field(default=None, max_length=11, pattern=r'^\d{11}$')
    contact_email: str | None = Field(default=None, max_length=254)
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


def supabase_headers(token: str) -> dict[str, str]:
    return {
        'apikey': get_settings().supabase_publishable_key,
        'Authorization': f'Bearer {token}',
        'Content-Type': 'application/json',
    }


async def settings_request(method: str, business_id: str, token: str, payload: dict | None = None) -> dict:
    url = f'{get_settings().supabase_url.rstrip("/")}/rest/v1/business_settings'
    params = {'business_id': f'eq.{business_id}', 'select': '*'}
    headers = supabase_headers(token)
    if method == 'PATCH':
        headers['Prefer'] = 'return=representation'
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.request(method, url, headers=headers, params=params, json=payload)
            response.raise_for_status()
            rows = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(status_code=503, detail='Business settings service unavailable') from exc
    if not isinstance(rows, list) or len(rows) != 1 or not isinstance(rows[0], dict):
        raise HTTPException(status_code=404 if method == 'GET' else 409, detail='Business settings record unavailable')
    return rows[0]


@app.get('/api/health')
def health_check():
    return {'status': 'ok', 'application': 'AAMAZ ERP', 'version': '0.1.8.1'}


@app.get('/api/auth/me')
async def authenticated_user(user: Annotated[dict, Depends(get_current_user)]):
    return {'authenticated': True, 'user_id': user['user_id'], 'email': user['email']}


@app.get('/api/business/current')
async def current_business(business: Annotated[dict, Depends(get_current_business)]):
    return {'verified': True, 'user_id': business['user_id'], 'memberships': business['memberships']}


@app.get('/api/business/{business_id}/settings')
async def read_business_settings(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'business_configuration')
    return await settings_request('GET', str(business_id), user['access_token'])


@app.patch('/api/business/{business_id}/settings')
async def update_business_settings(
    business_id: UUID,
    changes: BusinessSettingsUpdate,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_action(
        business_id, user, business, 'business_configuration', 'edit',
    )
    payload = changes.model_dump(exclude_unset=True)
    if not payload:
        raise HTTPException(status_code=400, detail='No settings changes supplied')
    if payload.get('abn') is not None:
        businesses = await read_business_rows('businesses', user['access_token'], {
            'select': 'country_code', 'id': f'eq.{business_id}', 'limit': '1',
        })
        if len(businesses) != 1:
            raise HTTPException(status_code=404, detail='Business profile unavailable')
        if businesses[0].get('country_code') != 'AU' or not is_valid_abn(payload['abn']):
            raise HTTPException(status_code=422, detail='Enter a valid Australian Business Number for an Australian business.')
    return await settings_request('PATCH', str(business_id), user['access_token'], payload)
