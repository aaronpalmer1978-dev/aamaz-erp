"""AAMAZ ERP temporary view-access grants. Permanent roles are never changed."""
from datetime import datetime, timedelta
from typing import Annotated, Literal
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, model_validator

from auth import get_current_business, get_current_user, get_settings, require_business_role
from users import is_temporary_access_enabled, query_rows

async def require_temporary_access_enabled(
    user: Annotated[dict, Depends(get_current_user)],
) -> None:
    if not await is_temporary_access_enabled(user.get('access_token')):
        raise HTTPException(503, 'Temporary access is not enabled')


router = APIRouter(
    prefix='/api/business/{business_id}', tags=['Temporary Access'],
)
Role = Literal['admin', 'manager', 'staff', 'accountant', 'read_only']
Module = Literal['dashboard', 'sales_markets', 'production', 'inventory_products',
                 'finance_accounting', 'business_intelligence', 'administration', 'roster',
                 'business_configuration']


class TemporaryGrant(BaseModel):
    model_config = ConfigDict(extra='forbid')
    membership_id: UUID
    grant_kind: Literal['role', 'permission']
    temporary_role: Role | None = None
    module_key: Module | None = None
    starts_at: datetime
    expires_at: datetime
    reason: str = Field(min_length=3, max_length=500)

    @model_validator(mode='after')
    def validate_grant(self):
        if (self.grant_kind == 'role' and (self.temporary_role is None or self.module_key is not None)) or (
            self.grant_kind == 'permission' and (self.module_key is None or self.temporary_role is not None)
        ):
            raise ValueError('Supply exactly the selected role or module')
        if self.starts_at.tzinfo is None or self.expires_at.tzinfo is None:
            raise ValueError('Timezone offsets are required')
        if self.expires_at <= self.starts_at:
            raise ValueError('Expiry must be after start')
        if self.expires_at - self.starts_at > timedelta(days=30):
            raise ValueError('Temporary access cannot exceed 30 days')
        self.reason = self.reason.strip()
        if len(self.reason) < 3:
            raise ValueError('Reason must contain at least three non-padding characters')
        return self


def require_owner(business_id: UUID, business: dict) -> None:
    require_business_role(str(business_id), {'owner'}, business)


async def temporary_rpc(business_id: UUID, actor_id: str, operation: str, payload: dict) -> dict:
    settings = get_settings()
    if not settings.supabase_secret_key:
        raise HTTPException(503, 'Privileged backend is not configured')
    headers = {'apikey': settings.supabase_secret_key,
               'Authorization': f'Bearer {settings.supabase_secret_key}',
               'Content-Type': 'application/json'}
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.post(
                f'{settings.supabase_url.rstrip("/")}/rest/v1/rpc/aamaz_manage_temporary_access',
                headers=headers,
                json={'p_business_id': str(business_id), 'p_actor_user_id': actor_id,
                      'p_operation': operation, 'p_payload': payload},
            )
    except httpx.HTTPError as exc:
        raise HTTPException(503, 'Temporary access service unavailable') from exc
    if response.status_code >= 400:
        try:
            error = response.json()
            code = error.get('code', '') if isinstance(error, dict) else ''
        except ValueError:
            code = ''
        raise HTTPException({
            '42501': 403, 'P0002': 404, '23505': 409, '23503': 409,
            '22P02': 400, '22007': 400, '22023': 400,
        }.get(code, 503),
                            'Temporary access request rejected')
    try:
        result = response.json()
    except ValueError as exc:
        raise HTTPException(503, 'Invalid temporary access response') from exc
    if not isinstance(result, dict):
        raise HTTPException(503, 'Invalid temporary access response')
    return result


@router.post('/temporary-access', status_code=201, dependencies=[Depends(require_temporary_access_enabled)])
async def create_temporary_access(
    business_id: UUID, request: TemporaryGrant,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_owner(business_id, business)
    payload = request.model_dump(mode='json')
    payload['reason'] = payload['reason'].strip()
    return await temporary_rpc(business_id, user['user_id'], 'grant', payload)


@router.post('/temporary-access/{grant_id}/revoke')
async def revoke_temporary_access(
    business_id: UUID, grant_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_owner(business_id, business)
    return await temporary_rpc(business_id, user['user_id'], 'revoke', {'grant_id': str(grant_id)})


@router.get('/temporary-access', dependencies=[Depends(require_temporary_access_enabled)])
async def list_temporary_access(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    require_owner(business_id, business)
    rows = await query_rows('business_temporary_access', user['access_token'], {
        'select': 'id,business_id,membership_id,grant_kind,temporary_role,module_key,starts_at,expires_at,reason,granted_by,revoked_at,revoked_by,created_at',
        'business_id': f'eq.{business_id}', 'order': 'created_at.desc', 'limit': '200',
    })
    return {'grants': rows, 'limit': 200}
