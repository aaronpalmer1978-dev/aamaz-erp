
from functools import lru_cache
from typing import Annotated

import httpx
import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient, PyJWKClientError
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    supabase_url: str
    supabase_publishable_key: str

    model_config = SettingsConfigDict(
        env_file=".env",
        extra="ignore",
    )


@lru_cache
def get_settings():
    return Settings()


@lru_cache
def get_jwks_client(url: str):
    return PyJWKClient(
        f"{url.rstrip('/')}/auth/v1/.well-known/jwks.json"
    )


security = HTTPBearer(auto_error=False)


async def get_current_user(
    credentials: Annotated[
        HTTPAuthorizationCredentials | None,
        Depends(security),
    ],
):
    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="Authentication required",
        )

    token = credentials.credentials
    settings = get_settings()
    base_url = settings.supabase_url.rstrip("/")

    try:
        signing_key = get_jwks_client(
            base_url
        ).get_signing_key_from_jwt(token)

        claims = jwt.decode(
            token,
            signing_key.key,
            algorithms=["RS256", "ES256"],
            audience="authenticated",
            issuer=f"{base_url}/auth/v1",
            options={
                "require": [
                    "exp",
                    "iat",
                    "sub",
                    "iss",
                    "aud",
                ]
            },
        )

    except (jwt.PyJWTError, PyJWKClientError, ValueError):
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired access token",
        )

    if claims.get("role") != "authenticated":
        raise HTTPException(
            status_code=403,
            detail="Authenticated user required",
        )

    return {
        "user_id": claims["sub"],
        "email": claims.get("email"),
        "access_token": token,
    }


async def get_current_business(
    user: Annotated[dict, Depends(get_current_user)],
):
    settings = get_settings()
    base_url = settings.supabase_url.rstrip("/")

    headers = {
        "apikey": settings.supabase_publishable_key,
        "Authorization": f"Bearer {user['access_token']}",
    }

    params = {
        "select": "business_id,role,is_active",
        "user_id": f"eq.{user['user_id']}",
        "is_active": "eq.true",
    }

    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(
                f"{base_url}/rest/v1/business_memberships",
                headers=headers,
                params=params,
            )

            response.raise_for_status()

    except httpx.HTTPError:
        raise HTTPException(
            status_code=503,
            detail="Business verification unavailable",
        )

    memberships = response.json()

    if not memberships:
        raise HTTPException(
            status_code=403,
            detail="No active business membership",
        )

    return {
        "user_id": user["user_id"],
        "memberships": memberships,
    }
