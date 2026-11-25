"""Loopback-only synthetic Support MVP. No Supabase/ERP or external transport."""
import json
import os
from pathlib import Path
import subprocess
import threading
from typing import Annotated, Literal
from uuid import UUID

import jwt
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, ConfigDict, Field, field_validator

ROOT = Path(__file__).resolve().parents[1]
ISSUER = 'marketnexa-synthetic-local'
security = HTTPBearer(auto_error=False)
store_lock = threading.Lock()
app = FastAPI(title='MarketNexa Synthetic Support MVP')
LOCAL_ORIGINS = [origin.strip() for origin in os.getenv(
    'SUPPORT_LOCAL_ORIGINS', 'http://localhost:5173,http://127.0.0.1:5173',
).split(',') if origin.strip()]
app.add_middleware(CORSMiddleware, allow_origins=LOCAL_ORIGINS,
                   allow_methods=['GET', 'POST'], allow_headers=['Authorization', 'Content-Type', 'Idempotency-Key'])


@app.middleware('http')
async def local_only(request: Request, call_next):
    from starlette.responses import JSONResponse
    # Explicit synthetic opt-in; reject proxy headers and remote clients.
    if (os.getenv('SUPPORT_LOCAL_ENABLED') != '1' or
        request.client is None or request.client.host not in {'127.0.0.1', '::1', 'testclient'} or
        any(h in request.headers for h in ('forwarded', 'x-forwarded-for'))):
        return JSONResponse({'detail': 'Local synthetic support is disabled'}, status_code=503)
    response = await call_next(request)
    response.headers['Cache-Control'] = 'no-store'
    response.headers['X-Content-Type-Options'] = 'nosniff'
    return response


def verify(kind: str, credentials: HTTPAuthorizationCredentials | None) -> dict:
    key = os.getenv(f'SUPPORT_LOCAL_{kind.upper()}_KEY', '')
    other = os.getenv(f'SUPPORT_LOCAL_{"OPERATOR" if kind == "tenant" else "TENANT"}_KEY', '')
    if len(key) < 32 or not other or key == other:
        raise HTTPException(503, 'Distinct local identity keys are required')
    if credentials is None:
        raise HTTPException(401, 'Authentication required')
    try:
        claims = jwt.decode(credentials.credentials, key, algorithms=['HS256'], audience=f'support-{kind}',
                            issuer=ISSUER, options={'require': ['sub', 'exp', 'iat', 'iss', 'aud']})
        actor = str(UUID(claims['sub']))
    except (jwt.PyJWTError, ValueError, TypeError, KeyError) as exc:
        raise HTTPException(401, 'Invalid synthetic identity') from exc
    return {'kind': kind, 'actor': actor}


def tenant(credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(security)]):
    return verify('tenant', credentials)


def operator(credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(security)]):
    return verify('operator', credentials)


def store(identity: dict, **request):
    path = os.getenv('SUPPORT_LOCAL_DATA', '')
    if not path or not Path(path).is_absolute() or '://' in path:
        raise HTTPException(503, 'Absolute disposable local data directory required')
    payload = {**identity, **request}
    try:
        # Process-local serialization: exactly one fixture owner. Multiple API workers are unsupported.
        with store_lock:
            result = subprocess.run(['node', str(ROOT / 'tools/support/store.mjs'), path],
                                    input=json.dumps(payload), capture_output=True, text=True, timeout=45,
                                    cwd=ROOT, check=False)
        response = json.loads(result.stdout)
    except (OSError, subprocess.TimeoutExpired, ValueError) as exc:
        raise HTTPException(503, 'Local support store unavailable') from exc
    if 'error' in response:
        code = response['error']
        status = {'42501': 403, 'P0002': 404, '23505': 409, '22023': 409,
                  '23503': 422, '23514': 422, '23502': 422, '22P02': 422}.get(code, 503)
        raise HTTPException(status, 'Support request rejected')
    if result.returncode or 'value' not in response:
        raise HTTPException(503, 'Local support store unavailable')
    return response['value']


class Strict(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)


class Create(Strict):
    subject: str = Field(min_length=1, max_length=160)
    category: Literal['help', 'bug', 'feature', 'access']
    body: str = Field(min_length=1, max_length=20000)


class Reply(Strict):
    body: str = Field(min_length=1, max_length=20000)
    version: int = Field(ge=1)


class Assignment(Strict):
    operator_id: UUID
    version: int = Field(ge=1)


class Transition(Strict):
    status: Literal['triaged', 'in_progress', 'waiting_customer', 'resolved', 'closed']
    reason: str = Field(min_length=3, max_length=2000)
    priority: Literal['p1', 'p2', 'p3', 'p4'] | None = None
    version: int = Field(ge=1)

    @field_validator('priority')
    @classmethod
    def no_null_priority(cls, value):
        if value is None:
            raise ValueError('Omit unchanged priority')
        return value


class AnnouncementDraft(Strict):
    title: str = Field(min_length=1, max_length=160)
    body: str = Field(min_length=1, max_length=4000)


Key = Annotated[str, Header(alias='Idempotency-Key', min_length=1, max_length=128, pattern=r'^\S+$')]
Tenant = Annotated[dict, Depends(tenant)]
Operator = Annotated[dict, Depends(operator)]
T = '/api/business/{business_id}/support/tickets'
O = '/api/operator/support'


@app.get(T)
def tickets(business_id: UUID, identity: Tenant):
    return store(identity, action='list', business=str(business_id))


@app.get('/api/business/{business_id}/support/articles')
def articles(business_id: UUID, identity: Tenant):
    return store(identity, action='content', content_type='articles', business=str(business_id))


@app.get('/api/business/{business_id}/support/notices')
def notices(business_id: UUID, identity: Tenant):
    return store(identity, action='content', content_type='announcements', business=str(business_id))


@app.post(T, status_code=201)
def create(business_id: UUID, body: Create, key: Key, identity: Tenant):
    return store(identity, action='command', operation='create', business=str(business_id), key=key, payload=body.model_dump())


@app.get(T+'/{ticket_id}')
def detail(business_id: UUID, ticket_id: UUID, identity: Tenant):
    return store(identity, action='detail', business=str(business_id), ticket=str(ticket_id))


@app.post(T+'/{ticket_id}/messages')
def reply(business_id: UUID, ticket_id: UUID, body: Reply, key: Key, identity: Tenant):
    return store(identity, action='command', operation='message', business=str(business_id), ticket=str(ticket_id), key=key, payload=body.model_dump())


@app.post(T+'/{ticket_id}/transitions')
def transition(business_id: UUID, ticket_id: UUID, body: Transition, key: Key, identity: Tenant):
    return store(identity, action='command', operation='transition', business=str(business_id), ticket=str(ticket_id), key=key, payload=body.model_dump(exclude_unset=True))


@app.get(O+'/queue')
def queue(identity: Operator):
    return store(identity, action='list')


@app.get(O+'/announcements')
def operator_announcements(identity: Operator):
    return store(identity, action='content', content_type='announcements')


@app.post(O+'/announcements', status_code=201)
def create_announcement(body: AnnouncementDraft, key: Key, identity: Operator):
    return store(identity, action='announcement_command', operation='create', announcement=None, key=key, payload=body.model_dump())


@app.post(O+'/announcements/{announcement_id}/publish')
def publish_announcement(announcement_id: UUID, key: Key, identity: Operator):
    return store(identity, action='announcement_command', operation='publish', announcement=str(announcement_id), key=key, payload={})


@app.post(O+'/announcements/{announcement_id}/retract')
def retract_announcement(announcement_id: UUID, key: Key, identity: Operator):
    return store(identity, action='announcement_command', operation='retract', announcement=str(announcement_id), key=key, payload={})


@app.get(O+'/business/{business_id}/tickets/{ticket_id}')
def operator_detail(business_id: UUID, ticket_id: UUID, identity: Operator):
    return store(identity, action='detail', business=str(business_id), ticket=str(ticket_id))


@app.post(O+'/business/{business_id}/tickets/{ticket_id}/messages')
def operator_reply(business_id: UUID, ticket_id: UUID, body: Reply, key: Key, identity: Operator):
    return store(identity, action='command', operation='message', business=str(business_id), ticket=str(ticket_id), key=key, payload=body.model_dump())


@app.post(O+'/business/{business_id}/tickets/{ticket_id}/notes')
def note(business_id: UUID, ticket_id: UUID, body: Reply, key: Key, identity: Operator):
    return store(identity, action='command', operation='note', business=str(business_id), ticket=str(ticket_id), key=key, payload=body.model_dump())


@app.post(O+'/business/{business_id}/tickets/{ticket_id}/assignments')
def assign(business_id: UUID, ticket_id: UUID, body: Assignment, key: Key, identity: Operator):
    return store(identity, action='command', operation='assign', business=str(business_id), ticket=str(ticket_id), key=key, payload=body.model_dump(mode='json'))


@app.post(O+'/business/{business_id}/tickets/{ticket_id}/transitions')
def operator_transition(business_id: UUID, ticket_id: UUID, body: Transition, key: Key, identity: Operator):
    return store(identity, action='command', operation='transition', business=str(business_id), ticket=str(ticket_id), key=key, payload=body.model_dump(exclude_unset=True))
