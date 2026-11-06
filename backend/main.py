
from typing import Annotated

from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware

from auth import get_current_user, get_current_business


app = FastAPI(
    title="AAMAZ ERP API",
    version="0.1.5",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=False,
    allow_methods=["GET"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "application": "AAMAZ ERP",
        "version": "0.1.5",
    }


@app.get("/api/auth/me")
async def authenticated_user(
    user: Annotated[dict, Depends(get_current_user)],
):
    return {
        "authenticated": True,
        "user_id": user["user_id"],
        "email": user["email"],
    }


@app.get("/api/business/current")
async def current_business(
    business: Annotated[
        dict,
        Depends(get_current_business),
    ],
):
    return {
        "verified": True,
        "user_id": business["user_id"],
        "memberships": business["memberships"],
    }
