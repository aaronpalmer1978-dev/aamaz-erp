"""AAMAZ ERP verified invitation acceptance.

Both new and existing users authenticate through Supabase before calling this API.
No service-role credential or invitation management privilege is exposed to clients.
Email delivery is deliberately not part of this stage.
"""
from typing import Annotated
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict

from auth import get_current_user, get_settings

router = APIRouter(prefix='/api/onboarding', tags=['Invitation Onboarding'])


class AcceptInvitation(BaseModel):
    model_config = ConfigDict(extra='forbid')
    invitation_id: UUID


@router.post('/accept')
async def accept_invitation(
    request: AcceptInvitation,
    user: Annotated[dict, Depends(get_current_user)],
):
    """Accept only for the verified JWT subject and matching confirmed Auth email."""
    settings = get_settings()
    if not settings.supabase_secret_key:
        raise HTTPException(status_code=503, detail='Onboarding service is not configured')

    headers = {
        'apikey': settings.supabase_secret_key,
        'Authorization': f'Bearer {settings.supabase_secret_key}',
        'Content-Type': 'application/json',
    }
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.post(
                f'{settings.supabase_url.rstrip("/")}/rest/v1/rpc/aamaz_accept_invitation',
                headers=headers,
                json={
                    'p_invitation_id': str(request.invitation_id),
                    'p_actor_user_id': user['user_id'],
                },
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail='Onboarding service unavailable') from exc

    if response.status_code >= 400:
        try:
            code = response.json().get('code', '')
        except (ValueError, AttributeError):
            code = ''
        status = {'42501': 403, 'P0002': 404, '23505': 409, '22023': 400}.get(code, 503)
        raise HTTPException(status_code=status, detail='Invitation acceptance rejected')
    try:
        result = response.json()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail='Invalid onboarding response') from exc
    if not isinstance(result, dict) or result.get('status') != 'accepted':
        raise HTTPException(status_code=503, detail='Invalid onboarding response')
    return result
