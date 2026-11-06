"""Tenant-aware user profile reads and edits; never changes Auth email or roles."""
from typing import Annotated
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from auth import get_current_business, get_current_user, get_settings, require_business_role

router = APIRouter(prefix='/api/business/{business_id}', tags=['User Profiles'])


class ProfileUpdate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    first_name: str = Field(default='', max_length=100)
    last_name: str = Field(default='', max_length=100)
    display_name: str = Field(default='', max_length=150)
    phone: str = Field(default='', max_length=40)


def headers(token: str, privileged: bool = False) -> dict[str, str]:
    settings = get_settings()
    if privileged and not settings.supabase_secret_key:
        raise HTTPException(status_code=503, detail='Profile management not configured')
    return {
        'apikey': settings.supabase_secret_key if privileged else settings.supabase_publishable_key,
        'Authorization': f'Bearer {settings.supabase_secret_key if privileged else token}',
        'Content-Type': 'application/json',
        'Prefer': 'return=representation',
    }


async def request_profiles(method: str, token: str, *, privileged: bool = False,
                           params: dict | None = None, payload: dict | None = None) -> list[dict]:
    settings = get_settings()
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.request(
                method, f'{settings.supabase_url.rstrip("/")}/rest/v1/aamaz_user_profiles',
                headers=headers(token, privileged), params=params, json=payload,
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail='User profiles unavailable') from exc
    if response.status_code >= 400:
        raise HTTPException(status_code=503, detail='User profiles request failed')
    try:
        data = response.json()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail='Invalid profiles response') from exc
    if not isinstance(data, list):
        raise HTTPException(status_code=503, detail='Invalid profiles response')
    return data


@router.get('/profiles')
async def list_profiles(business_id: UUID,
                        user: Annotated[dict, Depends(get_current_user)],
                        business: Annotated[dict, Depends(get_current_business)]):
    membership = require_business_role(str(business_id),
                                       {'owner', 'admin', 'manager', 'staff', 'accountant', 'read_only'}, business)
    if membership['role'] in {'owner', 'admin'}:
        # Owner/Admin may view profiles for this business only; IDs are obtained from memberships.
        from users import query_rows
        members = await query_rows('business_memberships', user['access_token'], {
            'select': 'user_id', 'business_id': f'eq.{business_id}',
        }, privileged=True)
        ids = {m['user_id'] for m in members if m.get('user_id')}
    else:
        ids = {user['user_id']}
    if not ids:
        return {'profiles': []}
    rows = await request_profiles('GET', user['access_token'], privileged=True, params={
        'select': 'user_id,email,first_name,last_name,display_name,phone',
        'user_id': f'in.({",".join(sorted(ids))})',
    })
    return {'profiles': [r for r in rows if r.get('user_id') in ids]}


@router.patch('/profiles/{target_user_id}')
async def update_profile(business_id: UUID, target_user_id: UUID, request: ProfileUpdate,
                         user: Annotated[dict, Depends(get_current_user)],
                         business: Annotated[dict, Depends(get_current_business)]):
    membership = require_business_role(str(business_id),
                                       {'owner', 'admin', 'manager', 'staff', 'accountant', 'read_only'}, business)
    payload = request.model_dump(exclude_unset=True)
    if not payload:
        raise HTTPException(status_code=400, detail='No profile changes supplied')
    is_self = str(target_user_id) == user['user_id']
    if not is_self and membership['role'] != 'owner':
        raise HTTPException(status_code=403, detail='Only Owner can edit another user profile')
    if not is_self:
        from users import query_rows
        rows = await query_rows('business_memberships', user['access_token'], {
            'select': 'id', 'business_id': f'eq.{business_id}',
            'user_id': f'eq.{target_user_id}', 'limit': '1',
        }, privileged=True)
        if len(rows) != 1:
            raise HTTPException(status_code=404, detail='Business user not found')
    # Authorization is verified above for both self-edit and Owner edits.
    # Use the server-side credential for the write because user-token RLS may
    # silently filter PATCH results. Never expose the credential to the client.
    rows = await request_profiles('PATCH', user['access_token'], privileged=True,
                                  params={'user_id': f'eq.{target_user_id}',
                                          'select': 'user_id,email,first_name,last_name,display_name,phone'},
                                  payload=payload)
    if len(rows) != 1:
        raise HTTPException(status_code=404, detail='User profile not found')
    return {'profile': rows[0]}
