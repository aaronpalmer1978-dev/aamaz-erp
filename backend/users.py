"""AAMAZ ERP tenant-scoped user and permission reads with expiring view grants."""
from datetime import datetime, timedelta, timezone
from typing import Annotated
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException

from auth import get_current_business, get_current_user, get_settings, require_business_role

router = APIRouter(prefix='/api/business/{business_id}', tags=['Users & Permissions'])

MODULE_KEYS = (
    'dashboard', 'sales_markets', 'production', 'inventory_products',
    'finance_accounting', 'business_intelligence', 'administration', 'roster',
)
ACTIONS = ('view', 'create', 'edit', 'delete', 'approve')
ROLE_DEFAULTS = {
    'owner': set(MODULE_KEYS),
    'admin': set(MODULE_KEYS),
    'manager': {'dashboard', 'sales_markets', 'production', 'inventory_products', 'business_intelligence', 'roster'},
    'staff': {'dashboard', 'sales_markets', 'production', 'inventory_products', 'roster'},
    'accountant': {'dashboard', 'finance_accounting', 'sales_markets'},
    'read_only': {'dashboard'},
}


def default_permissions(role: str) -> dict:
    """Owner has full rights; other roles default to view-only until action guards exist."""
    visible = ROLE_DEFAULTS.get(role, set())
    return {
        module: {
            f'can_{action}': module in visible and (role == 'owner' or action == 'view')
            for action in ACTIONS
        }
        for module in MODULE_KEYS
    }


def apply_temporary_view_grants(permissions: dict, grants: list[dict], now: datetime) -> list[dict]:
    """Report additive view access only; this does not authorize resource routes.

    Check time/revocation on every resolution. Invalid records never add access.
    Explicit permanent view denials are overridden by a valid temporary grant,
    matching the uploaded prototype; this policy still needs review.
    """
    active = []
    for grant in grants:
        if not isinstance(grant, dict) or grant.get('revoked_at') is not None:
            continue
        try:
            start = datetime.fromisoformat(grant['starts_at'].replace('Z', '+00:00'))
            end = datetime.fromisoformat(grant['expires_at'].replace('Z', '+00:00'))
            if (start.tzinfo is None or end.tzinfo is None or not start <= now < end
                    or end <= start or end - start > timedelta(days=30)):
                continue
        except (ValueError, TypeError, KeyError, AttributeError):
            continue
        role = grant.get('temporary_role')
        module = grant.get('module_key')
        if (grant.get('grant_kind') == 'role' and isinstance(role, str)
                and role in ROLE_DEFAULTS and role != 'owner' and module is None):
            modules = ROLE_DEFAULTS[role]
        elif (grant.get('grant_kind') == 'permission' and isinstance(module, str)
                and module in MODULE_KEYS and role is None):
            modules = {module}
        else:
            continue
        active.append(grant)
        for module in modules:
            permissions[module]['can_view'] = True
    return active


async def query_rows(table: str, token: str, params: dict, *, privileged: bool = False) -> list[dict]:
    settings = get_settings()
    if privileged and not settings.supabase_secret_key:
        raise HTTPException(status_code=503, detail='User management backend not configured')
    key = settings.supabase_secret_key if privileged else settings.supabase_publishable_key
    headers = {
        'apikey': key,
        'Authorization': f'Bearer {key if privileged else token}',
    }
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(
                f'{settings.supabase_url.rstrip("/")}/rest/v1/{table}',
                headers=headers,
                params=params,
            )
            response.raise_for_status()
            rows = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(status_code=503, detail='User management data unavailable') from exc
    if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
        raise HTTPException(status_code=503, detail='Invalid user management response')
    return rows


@router.get('/users')
async def list_business_users(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    """Return memberships, not personal details from Supabase Auth admin APIs."""
    require_business_role(str(business_id), {'owner', 'admin'}, business)
    rows = await query_rows('business_memberships', user['access_token'], {
        'select': 'id,business_id,user_id,role,is_active,created_at,updated_at',
        'business_id': f'eq.{business_id}',
        'order': 'created_at.asc',
    }, privileged=True)
    return {'business_id': str(business_id), 'users': rows}


@router.get('/permissions/me')
async def my_permissions(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    membership = require_business_role(
        str(business_id), set(ROLE_DEFAULTS), business,
    )
    rows = await query_rows('business_memberships', user['access_token'], {
        'select': 'id',
        'business_id': f'eq.{business_id}',
        'user_id': f'eq.{user["user_id"]}',
        'is_active': 'eq.true',
        'limit': '1',
    })
    if len(rows) != 1:
        raise HTTPException(status_code=403, detail='Active membership not found')
    overrides = await query_rows('business_member_permissions', user['access_token'], {
        'select': 'module_key,can_view,can_create,can_edit,can_delete,can_approve',
        'business_id': f'eq.{business_id}',
        'membership_id': f'eq.{rows[0]["id"]}',
    })
    permissions = default_permissions(membership['role'])
    for override in overrides:
        module = override.get('module_key')
        if module in permissions:
            permissions[module] = {
                f'can_{action}': override.get(f'can_{action}') is True
                for action in ACTIONS
            }
    active_grants = []
    # Disabled by default: do not query a schema that has not been installed.
    if get_settings().temporary_access_enabled:
        grants = await query_rows('business_temporary_access', user['access_token'], {
            'select': 'id,grant_kind,temporary_role,module_key,starts_at,expires_at,revoked_at',
            'business_id': f'eq.{business_id}',
            'membership_id': f'eq.{rows[0]["id"]}',
            'revoked_at': 'is.null',
        })
        active_grants = apply_temporary_view_grants(permissions, grants, datetime.now(timezone.utc))
    # Owner cannot be locked out by an override; enforce this server-side.
    if membership['role'] == 'owner':
        permissions = default_permissions('owner')
    return {
        'business_id': str(business_id),
        'user_id': user['user_id'],
        'role': membership['role'],
        'permissions': permissions,
        'temporary_grants': active_grants,
        'temporary_access_scope': 'view_only',
    }
