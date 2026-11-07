"""AAMAZ ERP privileged access management. Owner-only, atomic, audited RPCs.

Invitation creation stores metadata; it DOES NOT send email or create an Auth user.
Acceptance/onboarding is intentionally disabled until separately implemented.
"""
from typing import Annotated, Literal
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, EmailStr, Field, StrictBool, field_validator

from auth import get_current_business, get_current_user, get_settings, require_business_role
from users import query_rows

router = APIRouter(prefix='/api/business/{business_id}', tags=['Users & Permissions'])

Role = Literal['admin', 'manager', 'staff', 'accountant', 'read_only']
Module = Literal['dashboard', 'sales_markets', 'production', 'inventory_products',
                 'finance_accounting', 'business_intelligence', 'administration', 'roster']


class StrictModel(BaseModel):
    model_config = ConfigDict(extra='forbid')


class InvitationCreate(StrictModel):
    email: EmailStr
    role: Role


class RoleChange(StrictModel):
    role: Role


class ActiveChange(StrictModel):
    is_active: bool


class PermissionFlags(StrictModel):
    can_view: bool
    can_create: bool
    can_edit: bool
    can_delete: bool
    can_approve: bool


class PermissionChange(StrictModel):
    module_key: Module
    permissions: PermissionFlags


class PurchasingPermissionChange(StrictModel):
    can_create: StrictBool
    can_approve: StrictBool
    can_receive: StrictBool
    reason: str = Field(min_length=3, max_length=500)

    @field_validator('reason')
    @classmethod
    def normalize_reason(cls, value: str) -> str:
        normalized = value.strip()
        if len(normalized) < 3:
            raise ValueError('Reason must contain at least three non-space characters')
        return normalized


async def privileged_rpc(business_id: UUID, actor_id: str, operation: str, payload: dict):
    settings = get_settings()
    if not settings.supabase_secret_key:
        raise HTTPException(status_code=503, detail='Privileged backend is not configured')
    headers = {
        'apikey': settings.supabase_secret_key,
        'Authorization': f'Bearer {settings.supabase_secret_key}',
        'Content-Type': 'application/json',
    }
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.post(
                f'{settings.supabase_url.rstrip("/")}/rest/v1/rpc/aamaz_manage_access',
                headers=headers,
                json={'p_business_id': str(business_id), 'p_actor_user_id': actor_id,
                      'p_operation': operation, 'p_payload': payload},
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail='Access management service unavailable') from exc
    if response.status_code >= 400:
        # Do not expose database internals or privileged credentials.
        try:
            error = response.json()
            code = error.get('code', '') if isinstance(error, dict) else ''
        except ValueError:
            code = ''
        status = 403 if code == '42501' else 404 if code == 'P0002' else 409 if code == '23505' else 400 if code == '22023' else 503
        raise HTTPException(status_code=status, detail='Access management request rejected')
    try:
        result = response.json()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail='Invalid access management response') from exc
    if not isinstance(result, dict):
        raise HTTPException(status_code=503, detail='Invalid access management response')
    return result


async def privileged_purchasing_permission_rpc(
    business_id: UUID, actor_id: str, membership_id: UUID, request: PurchasingPermissionChange,
) -> dict:
    settings = get_settings()
    if not settings.supabase_secret_key:
        raise HTTPException(status_code=503, detail='Privileged backend is not configured')
    headers = {
        'apikey': settings.supabase_secret_key,
        'Authorization': f'Bearer {settings.supabase_secret_key}',
        'Content-Type': 'application/json',
    }
    payload = request.model_dump()
    body = {
        'p_business_id': str(business_id),
        'p_actor_user_id': actor_id,
        'p_membership_id': str(membership_id),
        'p_can_create': payload['can_create'],
        'p_can_approve': payload['can_approve'],
        'p_can_receive': payload['can_receive'],
        'p_reason': payload['reason'],
    }
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.post(
                f'{settings.supabase_url.rstrip("/")}/rest/v1/rpc/aamaz_manage_purchasing_permissions',
                headers=headers,
                json=body,
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail='Purchasing permission service unavailable') from exc
    if response.status_code >= 400:
        try:
            error = response.json()
            code = error.get('code', '') if isinstance(error, dict) else ''
        except ValueError:
            code = ''
        status = 403 if code == '42501' else 404 if code == 'P0002' else 400 if code == '22023' else 503
        raise HTTPException(status_code=status, detail='Purchasing permission update rejected')
    try:
        result = response.json()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail='Invalid purchasing permission response') from exc
    if not isinstance(result, dict):
        raise HTTPException(status_code=503, detail='Invalid purchasing permission response')
    return result


def require_owner(business_id: UUID, business: dict):
    require_business_role(str(business_id), {'owner'}, business)


@router.post('/invitations', status_code=201)
async def create_invitation(business_id: UUID, request: InvitationCreate,
                            user: Annotated[dict, Depends(get_current_user)],
                            business: Annotated[dict, Depends(get_current_business)]):
    """Create pending invitation metadata; does not send email."""
    require_owner(business_id, business)
    return await privileged_rpc(business_id, user['user_id'], 'invitation_create', request.model_dump())


@router.post('/invitations/{invitation_id}/revoke')
async def revoke_invitation(business_id: UUID, invitation_id: UUID,
                            user: Annotated[dict, Depends(get_current_user)],
                            business: Annotated[dict, Depends(get_current_business)]):
    require_owner(business_id, business)
    return await privileged_rpc(business_id, user['user_id'], 'invitation_revoke', {'invitation_id': str(invitation_id)})


@router.patch('/users/{membership_id}/role')
async def change_role(business_id: UUID, membership_id: UUID, request: RoleChange,
                      user: Annotated[dict, Depends(get_current_user)],
                      business: Annotated[dict, Depends(get_current_business)]):
    require_owner(business_id, business)
    return await privileged_rpc(business_id, user['user_id'], 'member_role',
                                {'membership_id': str(membership_id), 'role': request.role})


@router.patch('/users/{membership_id}/active')
async def change_active(business_id: UUID, membership_id: UUID, request: ActiveChange,
                        user: Annotated[dict, Depends(get_current_user)],
                        business: Annotated[dict, Depends(get_current_business)]):
    require_owner(business_id, business)
    return await privileged_rpc(business_id, user['user_id'], 'member_active',
                                {'membership_id': str(membership_id), 'is_active': request.is_active})


@router.patch('/users/{membership_id}/permissions')
async def change_permission(business_id: UUID, membership_id: UUID, request: PermissionChange,
                            user: Annotated[dict, Depends(get_current_user)],
                            business: Annotated[dict, Depends(get_current_business)]):
    require_owner(business_id, business)
    return await privileged_rpc(business_id, user['user_id'], 'permission_set',
                                {'membership_id': str(membership_id), **request.model_dump()})


@router.get('/users/{membership_id}/purchasing-permissions')
async def get_purchasing_permissions(
    business_id: UUID,
    membership_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_owner(business_id, business)
    rows = await query_rows('business_member_permissions', user['access_token'], {
        'select': 'can_create,can_approve,can_receive',
        'business_id': f'eq.{business_id}',
        'membership_id': f'eq.{membership_id}',
        'module_key': 'eq.purchasing',
        'limit': '1',
    })
    current = rows[0] if rows else {'can_create': False, 'can_approve': False, 'can_receive': False}
    return {
        'membership_id': str(membership_id),
        'can_create': current.get('can_create') is True,
        'can_approve': current.get('can_approve') is True,
        'can_receive': current.get('can_receive') is True,
    }


@router.put('/users/{membership_id}/purchasing-permissions')
async def set_purchasing_permissions(
    business_id: UUID,
    membership_id: UUID,
    request: PurchasingPermissionChange,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_owner(business_id, business)
    return await privileged_purchasing_permission_rpc(
        business_id, user['user_id'], membership_id, request,
    )


@router.get('/invitations')
async def list_invitations(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    """Read invitation metadata under the caller's own RLS-scoped JWT.

    No service-role credentials are used for this read.
    """
    require_owner(business_id, business)
    settings = get_settings()
    headers = {
        'apikey': settings.supabase_publishable_key,
        'Authorization': f"Bearer {user['access_token']}",
        'Accept': 'application/json',
    }
    params = {
        'business_id': f'eq.{business_id}',
        'select': 'id,business_id,email,proposed_role,status,invited_by,accepted_by,expires_at,accepted_at,created_at,updated_at',
        'order': 'created_at.desc',
        'limit': '200',
    }
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.get(
                f'{settings.supabase_url.rstrip("/")}/rest/v1/business_invitations',
                headers=headers, params=params,
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail='Invitation listing unavailable') from exc
    if response.status_code >= 400:
        raise HTTPException(status_code=503, detail='Invitation listing unavailable')
    try:
        result = response.json()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail='Invalid invitation listing response') from exc
    if not isinstance(result, list):
        raise HTTPException(status_code=503, detail='Invalid invitation listing response')
    return {'invitations': result, 'limit': 200}
