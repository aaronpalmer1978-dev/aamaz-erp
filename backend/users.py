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
    'business_configuration', 'purchasing',
)
ACTIONS = ('view', 'create', 'edit', 'delete', 'approve')
ROLE_DEFAULTS = {
    'owner': set(MODULE_KEYS),
    'admin': set(MODULE_KEYS),
    'manager': {'dashboard', 'sales_markets', 'production', 'inventory_products', 'business_intelligence', 'roster'},
    'staff': {'dashboard', 'sales_markets', 'production', 'inventory_products', 'roster', 'business_configuration'},
    'accountant': {'dashboard', 'finance_accounting', 'sales_markets', 'business_configuration'},
    'read_only': {'dashboard'},
}


def default_permissions(role: str) -> dict:
    """Report the existing settings editor boundary and keep other writes owner-only."""
    visible = ROLE_DEFAULTS.get(role, set())
    permissions = {}
    for module in MODULE_KEYS:
        actions = ACTIONS + (('receive',) if module == 'purchasing' else ())
        permissions[module] = {
            f'can_{action}': module in visible and (
                role == 'owner'
                or action == 'view'
                or (role == 'admin' and module == 'business_configuration' and action == 'edit')
            )
            for action in actions
        }
    return permissions


def apply_temporary_view_grants(
    permissions: dict,
    grants: list[dict],
    now: datetime,
    denied_modules: set[str] | frozenset[str] = frozenset(),
) -> list[dict]:
    """Apply active view grants without overriding explicit permanent denials."""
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
        for granted_module in modules:
            if granted_module not in denied_modules:
                permissions[granted_module]['can_view'] = True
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


async def is_temporary_access_enabled(access_token: str | None) -> bool:
    """Read the same database switch used by RLS with the caller's JWT."""
    settings = get_settings()
    if not access_token:
        return False
    headers = {
        'apikey': settings.supabase_publishable_key,
        'Authorization': f'Bearer {access_token}',
        'Content-Type': 'application/json',
    }
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.post(
                f'{settings.supabase_url.rstrip("/")}/rest/v1/rpc/aamaz_temporary_access_is_enabled',
                headers=headers,
                json={},
            )
            response.raise_for_status()
            return response.json() is True
    except (httpx.HTTPError, ValueError):
        # A missing, inaccessible or malformed flag must never grant access.
        return False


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
    temporary_access_enabled = await is_temporary_access_enabled(user.get('access_token'))
    permissions, active_grants = await resolve_effective_permissions(
        str(business_id), user, membership, rows[0]['id'],
        temporary_access_enabled=temporary_access_enabled,
    )
    return {
        'business_id': str(business_id),
        'user_id': user['user_id'],
        'role': membership['role'],
        'permissions': permissions,
        'temporary_grants': active_grants,
        'temporary_access_scope': 'view_only',
        'temporary_access_enabled': temporary_access_enabled,
    }


async def resolve_effective_permissions(
    business_id: str,
    user: dict,
    membership: dict,
    membership_id: str,
    *,
    temporary_access_enabled: bool | None = None,
) -> tuple[dict, list[dict]]:
    overrides = await query_rows('business_member_permissions', user['access_token'], {
        'select': 'module_key,can_view,can_create,can_edit,can_delete,can_approve,can_receive',
        'business_id': f'eq.{business_id}',
        'membership_id': f'eq.{membership_id}',
    })
    permissions = default_permissions(membership['role'])
    explicitly_denied: set[str] = set()
    for override in overrides:
        module = override.get('module_key')
        if module in permissions:
            if module == 'purchasing':
                # Purchasing overrides add per-member actions to the role group's
                # defaults. They do not remove baseline role access.
                permissions[module] = {
                    f'can_{action}': permissions[module][f'can_{action}']
                    or override.get(f'can_{action}') is True
                    for action in ACTIONS
                }
                permissions[module]['can_receive'] = (
                    membership['role'] == 'owner' or override.get('can_receive') is True
                )
                if membership['role'] not in {'owner', 'admin'}:
                    permissions[module]['can_approve'] = False
            else:
                permissions[module] = {
                    f'can_{action}': override.get(f'can_{action}') is True
                    for action in ACTIONS
                }
            if override.get('can_view') is False:
                explicitly_denied.add(module)

    active_grants: list[dict] = []
    if temporary_access_enabled is None:
        temporary_access_enabled = await is_temporary_access_enabled(user.get('access_token'))
    if temporary_access_enabled:
        grants = await query_rows('business_temporary_access', user['access_token'], {
            'select': 'id,grant_kind,temporary_role,module_key,starts_at,expires_at,revoked_at',
            'business_id': f'eq.{business_id}',
            'membership_id': f'eq.{membership_id}',
            'revoked_at': 'is.null',
        })
        active_grants = apply_temporary_view_grants(
            permissions, grants, datetime.now(timezone.utc), explicitly_denied,
        )
    if get_settings().market_pos_enabled:
        market_grants = await query_rows('business_market_event_access_grants', user['access_token'], {
            'select': 'id', 'business_id': f'eq.{business_id}',
            'membership_id': f'eq.{membership_id}', 'revoked_at': 'is.null', 'limit': '1',
        })
        if market_grants:
            for module in ('sales_markets', 'inventory_products'):
                if module not in explicitly_denied:
                    permissions[module]['can_view'] = True
    # Owner cannot be locked out by a permission override or temporary grant.
    if membership['role'] == 'owner':
        permissions = default_permissions('owner')
    return permissions, active_grants


async def require_module_view(
    business_id: UUID,
    user: dict,
    business: dict,
    module_key: str,
) -> dict:
    """Enforce a module view grant before an API resource query is made."""
    membership = require_business_role(str(business_id), set(ROLE_DEFAULTS), business)
    rows = await query_rows('business_memberships', user['access_token'], {
        'select': 'id',
        'business_id': f'eq.{business_id}',
        'user_id': f'eq.{user["user_id"]}',
        'is_active': 'eq.true',
        'limit': '1',
    })
    if len(rows) != 1 or not rows[0].get('id'):
        raise HTTPException(status_code=403, detail='Active membership not found')
    permissions, _ = await resolve_effective_permissions(
        str(business_id), user, membership, rows[0]['id'],
    )
    if module_key not in permissions or permissions[module_key]['can_view'] is not True:
        raise HTTPException(status_code=403, detail='Insufficient module permissions')
    return membership


async def require_module_action(
    business_id: UUID,
    user: dict,
    business: dict,
    module_key: str,
    action: str,
) -> dict:
    """Enforce an effective action permission before a resource mutation."""
    if (action not in ACTIONS and not (module_key == 'purchasing' and action == 'receive')) or action == 'view':
        raise HTTPException(status_code=400, detail='Invalid module action')
    membership = require_business_role(str(business_id), set(ROLE_DEFAULTS), business)
    rows = await query_rows('business_memberships', user['access_token'], {
        'select': 'id',
        'business_id': f'eq.{business_id}',
        'user_id': f'eq.{user["user_id"]}',
        'is_active': 'eq.true',
        'limit': '1',
    })
    if len(rows) != 1 or not rows[0].get('id'):
        raise HTTPException(status_code=403, detail='Active membership not found')
    permissions, _ = await resolve_effective_permissions(
        str(business_id), user, membership, rows[0]['id'],
    )
    if module_key not in permissions or permissions[module_key][f'can_{action}'] is not True:
        raise HTTPException(status_code=403, detail='Insufficient module permissions')
    return membership
