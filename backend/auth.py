"""AAMAZ ERP authentication and tenant-aware authorization."""
from functools import lru_cache
from typing import Annotated
from uuid import UUID

import httpx
import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient, PyJWKClientError
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    supabase_url: str
    supabase_publishable_key: str
    supabase_secret_key: str | None = None
    business_creation_enabled: bool = False
    temporary_access_enabled: bool = False
    market_pos_enabled: bool = False
    model_config = SettingsConfigDict(env_file='.env', extra='ignore')


@lru_cache
def get_settings() -> Settings:
    return Settings()


@lru_cache
def get_jwks_client(url: str) -> PyJWKClient:
    return PyJWKClient(f'{url.rstrip("/")}/auth/v1/.well-known/jwks.json')


security = HTTPBearer(auto_error=False)


async def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(security)],
) -> dict:
    if credentials is None:
        raise HTTPException(status_code=401, detail='Authentication required')

    token = credentials.credentials
    base_url = get_settings().supabase_url.rstrip('/')
    try:
        signing_key = get_jwks_client(base_url).get_signing_key_from_jwt(token)
        claims = jwt.decode(
            token,
            signing_key.key,
            algorithms=['RS256', 'ES256'],
            audience='authenticated',
            issuer=f'{base_url}/auth/v1',
            options={'require': ['exp', 'iat', 'sub', 'iss', 'aud']},
        )
        user_id = str(UUID(claims['sub']))
    except (jwt.PyJWTError, PyJWKClientError, ValueError, KeyError) as exc:
        raise HTTPException(status_code=401, detail='Invalid or expired access token') from exc

    if claims.get('role') != 'authenticated':
        raise HTTPException(status_code=403, detail='Authenticated user required')
    return {'user_id': user_id, 'email': claims.get('email'), 'access_token': token}


async def get_current_business(
    user: Annotated[dict, Depends(get_current_user)],
) -> dict:
    """Only return memberships belonging to active, RLS-visible businesses."""
    settings = get_settings()
    base_url = settings.supabase_url.rstrip('/')
    headers = {
        'apikey': settings.supabase_publishable_key,
        'Authorization': f'Bearer {user["access_token"]}',
    }
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            memberships_response = await client.get(
                f'{base_url}/rest/v1/business_memberships',
                headers=headers,
                params={
                    'select': 'business_id,role,is_active',
                    'user_id': f'eq.{user["user_id"]}',
                    'is_active': 'eq.true',
                },
            )
            memberships_response.raise_for_status()
            memberships = memberships_response.json()
            if not isinstance(memberships, list):
                raise ValueError('Unexpected memberships response')
            if not memberships:
                raise HTTPException(status_code=403, detail='No active business membership')

            businesses_response = await client.get(
                f'{base_url}/rest/v1/businesses',
                headers=headers,
                params={'select': 'id', 'is_active': 'eq.true'},
            )
            businesses_response.raise_for_status()
            businesses = businesses_response.json()
            if not isinstance(businesses, list):
                raise ValueError('Unexpected businesses response')
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail='Business verification unavailable') from exc
    except ValueError as exc:
        raise HTTPException(status_code=503, detail='Invalid business verification response') from exc

    active_ids = {b['id'] for b in businesses if isinstance(b, dict) and 'id' in b}
    verified = [
        {'business_id': m['business_id'], 'role': m['role'], 'is_active': True}
        for m in memberships
        if isinstance(m, dict)
        and m.get('business_id') in active_ids
        and m.get('role') in {'owner', 'admin', 'manager', 'staff', 'accountant', 'read_only'}
        and m.get('is_active') is True
    ]
    if not verified:
        raise HTTPException(status_code=403, detail='No access to an active business')
    return {'user_id': user['user_id'], 'memberships': verified}


def require_business_role(business_id: str, roles: set[str], context: dict) -> dict:
    """For future resource endpoints: verify tenant and role before querying data."""
    try:
        normalized_id = str(UUID(business_id))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail='Invalid business ID') from exc

    membership = next(
        (m for m in context['memberships'] if m['business_id'] == normalized_id),
        None,
    )
    if membership is None:
        raise HTTPException(status_code=403, detail='Business access denied')
    if membership['role'] not in roles:
        raise HTTPException(status_code=403, detail='Insufficient business permissions')
    return membership
