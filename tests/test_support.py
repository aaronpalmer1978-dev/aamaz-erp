"""Synthetic Support MVP: real local PGlite adapter + ASGI, no remote sockets."""
import asyncio
import socket
import time
from uuid import uuid4

import httpx
import jwt
import pytest

import support_app as support

A = '10000000-0000-4000-8000-000000000001'
B = '10000000-0000-4000-8000-000000000002'
OWNER = '20000000-0000-4000-8000-000000000001'
STAFF = '20000000-0000-4000-8000-000000000002'
ADMIN = '20000000-0000-4000-8000-000000000003'
OTHER = '20000000-0000-4000-8000-000000000004'
LEAD = '30000000-0000-4000-8000-000000000001'
AGENT = '30000000-0000-4000-8000-000000000002'
UNASSIGNED = '30000000-0000-4000-8000-000000000003'


@pytest.fixture
def local(monkeypatch, tmp_path):
    monkeypatch.setenv('SUPPORT_LOCAL_ENABLED', '1')
    monkeypatch.setenv('SUPPORT_LOCAL_DATA', str(tmp_path / 'marketnexa-support-synthetic-db'))
    monkeypatch.setenv('SUPPORT_LOCAL_TENANT_KEY', 't' * 40)
    monkeypatch.setenv('SUPPORT_LOCAL_OPERATOR_KEY', 'o' * 40)


def signed(kind='tenant', actor=STAFF, **changes):
    now = int(time.time())
    claims = {'sub': actor, 'iss': support.ISSUER, 'aud': f'support-{kind}', 'iat': now, 'exp': now + 60}
    claims.update(changes)
    return jwt.encode(claims, ('t' if kind == 'tenant' else 'o') * 40, algorithm='HS256')


def request(method, path, actor=STAFF, kind='tenant', payload=None, key=None, token=None, headers=None):
    async def run():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=support.app), base_url='http://test') as client:
            return await client.request(method, path, json=payload, headers={
                'Authorization': f'Bearer {token or signed(kind, actor)}',
                **({'Idempotency-Key': key or str(uuid4())} if method == 'POST' else {}), **(headers or {})})
    return asyncio.run(run())


@pytest.mark.parametrize('claims', [{'exp': 1}, {'aud': 'authenticated'}, {'iss': 'wrong'}, {'sub': 'not-a-uuid'}])
def test_invalid_identity_denied(local, claims):
    assert request('GET', f'/api/business/{A}/support/tickets', token=signed(**claims)).status_code == 401


def test_local_disabled_proxy_and_separate_audiences(local, monkeypatch):
    path = '/api/operator/support/queue'
    assert request('GET', path).status_code == 401
    assert request('GET', path, headers={'X-Forwarded-For': '127.0.0.1'}).status_code == 503
    monkeypatch.setenv('SUPPORT_LOCAL_OPERATOR_KEY', 't' * 40)
    assert request('GET', path, kind='operator', actor=LEAD).status_code == 503
    monkeypatch.setenv('SUPPORT_LOCAL_ENABLED', '0')
    assert request('GET', path).status_code == 503


def test_real_store_tenant_and_operator_workflow(local):
    base = f'/api/business/{A}/support/tickets'
    data = {'subject': 'Synthetic support', 'category': 'bug', 'body': 'Synthetic reproduction'}
    created = request('POST', base, payload=data, key='create')
    assert created.status_code == 201, created.text
    ticket = created.json(); path = f'{base}/{ticket["id"]}'
    assert request('POST', base, payload=data, key='create').json()['id'] == ticket['id']
    assert request('POST', base, payload={**data, 'body': 'changed'}, key='create').status_code == 409
    assert request('GET', path, actor=OWNER).status_code == 200
    assert request('GET', path, actor=ADMIN).status_code == 404
    assert request('GET', path, actor=OTHER).status_code == 404
    assert request('GET', path.replace(A, B), actor=OTHER).status_code == 404
    assert request('POST', base.replace(A, B), payload=data).status_code == 403
    assert request('POST', base, payload={**data, 'requester_id': OWNER}).status_code == 422
    op = f'/api/operator/support/business/{A}/tickets/{ticket["id"]}'
    assert request('GET', op, kind='operator', actor=AGENT).status_code == 404
    assigned = request('POST', op+'/assignments', kind='operator', actor=LEAD,
                       payload={'operator_id': AGENT, 'version': ticket['version']})
    assert assigned.status_code == 200, assigned.text
    ticket = assigned.json()
    assert len(request('GET', '/api/operator/support/queue', kind='operator', actor=AGENT).json()['tickets']) == 1
    assert request('GET', '/api/operator/support/queue', kind='operator', actor=UNASSIGNED).json()['tickets'] == []
    noted = request('POST', op+'/notes', kind='operator', actor=AGENT, payload={'body': 'PRIVATE NOTE', 'version': ticket['version']})
    assert noted.status_code == 200, noted.text
    assert 'PRIVATE NOTE' in noted.text
    visible = request('GET', path, actor=OWNER)
    assert 'PRIVATE NOTE' not in visible.text and 'noted' not in visible.text
    assert visible.json()['version'] == ticket['version']
    assert request('POST', path+'/messages', payload={'body': 'Reply', 'version': 1}).status_code == 409
    for status in ('triaged', 'in_progress', 'waiting_customer'):
        result = request('POST', op+'/transitions', kind='operator', actor=AGENT,
                         payload={'status': status, 'reason': 'Synthetic update', 'version': ticket['version']})
        assert result.status_code == 200, result.text
        ticket = result.json()
    ticket = request('POST', path+'/messages', payload={'body': 'Customer reply', 'version': ticket['version']}).json()
    assert ticket['status'] == 'in_progress'
    ticket = request('POST', op+'/transitions', kind='operator', actor=AGENT,
                     payload={'status': 'resolved', 'reason': 'Synthetic fix verified', 'version': ticket['version']}).json()
    ticket = request('POST', path+'/transitions', actor=OWNER,
                     payload={'status': 'closed', 'reason': 'Synthetic acceptance', 'version': ticket['version']}).json()
    assert ticket['status'] == 'closed'
    assert any(e['action'] == 'replied' for e in ticket['events'])
    assert len({e['id'] for e in ticket['events']}) == len(ticket['events'])


def test_validation_and_deferred_routes(local):
    path = f'/api/business/{A}/support/tickets'
    for data in ({'subject': ' ', 'category': 'bug', 'body': 'x'}, {'subject': 'x', 'category': 'unknown', 'body': 'x'}):
        assert request('POST', path, payload=data).status_code == 422
    assert request('POST', path, payload={'subject': 'x', 'category': 'bug', 'body': 'x'}, headers={'Idempotency-Key': ''}).status_code == 422
    assert request('GET', path.replace(A, 'bad')).status_code == 422
    for deferred in ('attachments', 'diagnostics', 'notifications'):
        assert request('POST', f'/api/operator/support/{deferred}', kind='operator', actor=LEAD).status_code == 404
    for path in (f'/api/business/{A}/support/diagnostic-requests', '/api/operator/support/diagnostic-grants'):
        assert request('GET', path, actor=OWNER if path.startswith('/api/business') else LEAD,
                       kind='tenant' if path.startswith('/api/business') else 'operator').status_code == 404


def test_knowledge_base_and_announcement_permissions(local):
    articles = request('GET', f'/api/business/{A}/support/articles', actor=OWNER)
    assert articles.status_code == 200
    assert len(articles.json()['articles']) == 2
    assert 'draft-example' not in articles.text
    assert request('GET', f'/api/business/{B}/support/articles', actor=STAFF).status_code == 403
    notices = request('GET', f'/api/business/{A}/support/notices', actor=OWNER)
    assert notices.status_code == 200 and len(notices.json()['announcements']) == 1
    assert 'draft notice' not in notices.text

    operator_path = '/api/operator/support/announcements'
    agent_view = request('GET', operator_path, kind='operator', actor=AGENT)
    assert agent_view.status_code == 200 and agent_view.json()['can_manage'] is False
    assert 'draft notice' not in agent_view.text
    draft_payload = {'title': 'Synthetic release note', 'body': 'Visible after lead publication.'}
    assert request('POST', operator_path, kind='operator', actor=AGENT, payload=draft_payload).status_code == 403
    created = request('POST', operator_path, kind='operator', actor=LEAD, payload=draft_payload, key='notice-create')
    assert created.status_code == 201 and created.json()['status'] == 'draft'
    assert request('POST', operator_path, kind='operator', actor=LEAD, payload=draft_payload,
                   key='notice-create').json()['id'] == created.json()['id']
    announcement_id = created.json()['id']
    assert announcement_id not in request('GET', f'/api/business/{A}/support/notices', actor=OWNER).text
    action = f'{operator_path}/{announcement_id}/publish'
    published = request('POST', action, kind='operator', actor=LEAD, key='notice-publish')
    assert published.status_code == 200 and published.json()['status'] == 'published'
    assert announcement_id in request('GET', f'/api/business/{A}/support/notices', actor=OWNER).text
    assert request('POST', f'{operator_path}/{announcement_id}/retract', kind='operator', actor=LEAD,
                   key='notice-retract').json()['status'] == 'retracted'
    assert announcement_id not in request('GET', f'/api/business/{A}/support/notices', actor=OWNER).text


def test_missing_identity(local):
    async def run():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=support.app), base_url='http://test') as client:
            return await client.get(f'/api/business/{A}/support/tickets')
    assert asyncio.run(run()).status_code == 401


def test_socketpair_exception_is_narrow(local):
    # The asyncio helper remains functional, but ordinary internet and loopback
    # client sockets stay blocked by the autouse offline fixture.
    left, right = socket.socketpair()
    left.close(); right.close()
    for address in (('example.invalid', 443), ('127.0.0.1', 8013), ('::1', 8013)):
        with pytest.raises(AssertionError, match='Network access is forbidden'):
            socket.socket().connect(address)


def test_tenant_and_operator_audiences_are_mutually_exclusive(local):
    assert request('GET', f'/api/business/{A}/support/tickets', token=signed('operator', LEAD)).status_code == 401
    assert request('GET', '/api/operator/support/queue', kind='operator', token=signed('tenant', STAFF)).status_code == 401
