import json
from pathlib import Path

from fastapi import HTTPException

import customers
import main
from test_security import BUSINESS, OTHER, TestClient, set_context


def test_owner_creates_customer_from_synthetic_source_headers(monkeypatch):
    set_context('owner')
    fixture = json.loads(
        (Path(__file__).parent / 'fixtures' / 'customer_master_reconciliation.json').read_text()
    )
    source = fixture['synthetic_source_row']
    captured = {}

    async def request(method, business_id, token, **kwargs):
        captured.update(method=method, business_id=str(business_id), token=token, **kwargs)
        return [{'id': OTHER, **kwargs['payload']}]

    monkeypatch.setattr(customers, 'customer_request', request)
    payload = {
        'source_customer_id': source['Customer ID'],
        'legacy_customer_id': source['Legacy Customer ID'],
        'customer_type': source['Customer Type'],
        'customer_name': '  ' + source['Customer Name'] + '  ',
        'business_name': source['Business Name'],
        # The fixture stays on the reserved .invalid domain; EmailStr rejects reserved domains, so the API-format test uses documentation-only example.com.
        'email': source['Email'].replace('@example.invalid', '@example.com'),
        'phone': source['Phone'],
        'address_line_1': source['Address Line 1'],
        'address_line_2': source['Address Line 2'],
        'suburb': source['Suburb'],
        'state': source['State'],
        'postcode': source['Postcode'],
        'country': source['Country'],
    }
    with TestClient(main.app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/customers', json=payload)

    assert response.status_code == 201
    assert response.json()['customer']['customer_name'] == source['Customer Name']
    assert captured['method'] == 'POST'
    assert captured['business_id'] == BUSINESS
    assert captured['token'] == 'test-token'
    expected = dict(fixture['expected_api_payload'], business_id=BUSINESS)
    expected['email'] = expected['email'].replace('@example.invalid', '@example.com')
    assert captured['payload'] == expected


def test_customer_accounts_are_owner_only_and_non_owner_is_blocked_before_query(monkeypatch):
    for role in ('staff', 'admin', 'viewer'):
        set_context(role)

        async def unexpected(*args, **kwargs):
            raise AssertionError('Customer data must not be queried for a non-owner')

        monkeypatch.setattr(customers, 'customer_request', unexpected)
        with TestClient(main.app) as client:
            response = client.get(f'/api/business/{BUSINESS}/customers')
        assert response.status_code == 403


def test_owner_customer_search_is_business_scoped_and_hides_inactive_by_default(monkeypatch):
    set_context('owner')
    captured = {}

    async def request(method, business_id, token, **kwargs):
        captured.update(method=method, business_id=str(business_id), token=token, **kwargs)
        return []

    monkeypatch.setattr(customers, 'customer_request', request)
    with TestClient(main.app) as client:
        response = client.get(f'/api/business/{BUSINESS}/customers?q=SYN-00')
    assert response.status_code == 200
    assert response.json() == {'customers': [], 'limit': 100, 'offset': 0, 'has_more': False}
    assert captured['business_id'] == BUSINESS
    assert captured['params']['is_active'] == 'eq.true'
    assert captured['params']['or'] == (
        '(customer_name.ilike.*SYN-00*,business_name.ilike.*SYN-00*,'
        'source_customer_id.ilike.*SYN-00*,legacy_customer_id.ilike.*SYN-00*)'
    )
    assert captured['params']['order'] == 'customer_name.asc,id.asc'
    assert captured['params']['limit'] == '101'
    assert captured['params']['offset'] == '0'


def test_customer_list_paginates_with_lookahead(monkeypatch):
    set_context('owner')
    captured = {}

    async def request(method, business_id, token, **kwargs):
        captured.update(kwargs)
        return [{'id': str(index)} for index in range(3)]

    monkeypatch.setattr(customers, 'customer_request', request)
    with TestClient(main.app) as client:
        response = client.get(f'/api/business/{BUSINESS}/customers?limit=2&offset=2')

    assert response.status_code == 200
    assert response.json() == {
        'customers': [{'id': '0'}, {'id': '1'}], 'limit': 2, 'offset': 2, 'has_more': True,
    }
    assert captured['params']['limit'] == '3'
    assert captured['params']['offset'] == '2'


def test_customer_duplicate_names_do_not_repeat_or_skip_at_page_boundary(monkeypatch):
    set_context('owner')
    rows = [
        {'id': '00000000-0000-4000-8000-000000000003', 'customer_name': 'Twin'},
        {'id': '00000000-0000-4000-8000-000000000001', 'customer_name': 'Twin'},
        {'id': '00000000-0000-4000-8000-000000000004', 'customer_name': 'Zulu'},
        {'id': '00000000-0000-4000-8000-000000000002', 'customer_name': 'Twin'},
    ]
    requests = []

    async def request(method, business_id, token, **kwargs):
        params = kwargs['params']
        requests.append(params.copy())
        ordered = sorted(rows, key=lambda row: (row['customer_name'], row['id']))
        start = int(params['offset'])
        return ordered[start:start + int(params['limit'])]

    monkeypatch.setattr(customers, 'customer_request', request)
    with TestClient(main.app) as client:
        first = client.get(f'/api/business/{BUSINESS}/customers?limit=2&offset=0')
        second = client.get(f'/api/business/{BUSINESS}/customers?limit=2&offset=2')

    combined_ids = [row['id'] for row in first.json()['customers'] + second.json()['customers']]
    assert first.status_code == second.status_code == 200
    assert first.json()['has_more'] is True
    assert second.json()['has_more'] is False
    assert combined_ids == [
        '00000000-0000-4000-8000-000000000001',
        '00000000-0000-4000-8000-000000000002',
        '00000000-0000-4000-8000-000000000003',
        '00000000-0000-4000-8000-000000000004',
    ]
    assert len(set(combined_ids)) == len(rows)
    assert [params['order'] for params in requests] == ['customer_name.asc,id.asc'] * 2


def test_customer_list_rejects_invalid_pagination(monkeypatch):
    set_context('owner')

    async def unexpected(*args, **kwargs):
        raise AssertionError('Invalid pagination must not reach the database')

    monkeypatch.setattr(customers, 'customer_request', unexpected)
    with TestClient(main.app) as client:
        zero_limit = client.get(f'/api/business/{BUSINESS}/customers?limit=0')
        large_limit = client.get(f'/api/business/{BUSINESS}/customers?limit=501')
        negative_offset = client.get(f'/api/business/{BUSINESS}/customers?offset=-1')

    assert zero_limit.status_code == 422
    assert large_limit.status_code == 422
    assert negative_offset.status_code == 422


def test_inactive_customers_can_be_included_and_detail_is_scoped(monkeypatch):
    set_context('owner')
    requests = []

    async def request(method, business_id, token, **kwargs):
        requests.append((method, str(business_id), str(kwargs.get('customer_id')), kwargs.get('params')))
        return [{'id': OTHER, 'customer_name': 'Synthetic Customer'}]

    monkeypatch.setattr(customers, 'customer_request', request)
    with TestClient(main.app) as client:
        included = client.get(f'/api/business/{BUSINESS}/customers?include_inactive=true')
        detail = client.get(f'/api/business/{BUSINESS}/customers/{OTHER}')
    assert included.status_code == 200
    assert 'is_active' not in (requests[0][3] or {})
    assert detail.status_code == 200
    assert requests[1][:3] == ('GET', BUSINESS, OTHER)


def test_owner_updates_and_deactivates_without_delete(monkeypatch):
    set_context('owner')
    requests = []

    async def request(method, business_id, token, **kwargs):
        requests.append((method, kwargs.get('payload')))
        return [{'id': OTHER, 'is_active': kwargs['payload'].get('is_active', True)}]

    monkeypatch.setattr(customers, 'customer_request', request)
    with TestClient(main.app) as client:
        updated = client.patch(
            f'/api/business/{BUSINESS}/customers/{OTHER}',
            json={'customer_name': '  Synthetic Customer  ', 'email': '  customer@example.com  '},
        )
        inactive = client.patch(f'/api/business/{BUSINESS}/customers/{OTHER}', json={'is_active': False})
    assert updated.status_code == 200
    assert requests[0][1] == {'customer_name': 'Synthetic Customer', 'email': 'customer@example.com'}
    assert inactive.status_code == 200
    assert requests[1] == ('PATCH', {'is_active': False})


def test_customer_rejects_empty_patch_null_required_and_unapproved_fields(monkeypatch):
    set_context('owner')

    async def unexpected(*args, **kwargs):
        raise AssertionError('Invalid customer requests must not reach the database')

    monkeypatch.setattr(customers, 'customer_request', unexpected)
    with TestClient(main.app) as client:
        empty = client.patch(f'/api/business/{BUSINESS}/customers/{OTHER}', json={})
        null_name = client.patch(f'/api/business/{BUSINESS}/customers/{OTHER}', json={'customer_name': None})
        invalid_type = client.request('POST', f'/api/business/{BUSINESS}/customers', json={
            'customer_type': 'Consumer', 'customer_name': 'Synthetic Customer',
        })
        trusted_flag = client.request('POST', f'/api/business/{BUSINESS}/customers', json={
            'customer_type': 'Individual', 'customer_name': 'Synthetic Customer', 'trusted_customer': True,
        })
        notes = client.request('POST', f'/api/business/{BUSINESS}/customers', json={
            'customer_type': 'Individual', 'customer_name': 'Synthetic Customer', 'notes': 'Synthetic note',
        })
    assert empty.status_code == 400
    assert null_name.status_code == 422
    assert invalid_type.status_code == 422
    assert trusted_flag.status_code == 422
    assert notes.status_code == 422


def test_customer_create_and_patch_reject_blank_or_whitespace_names(monkeypatch):
    set_context('owner')

    async def unexpected(*args, **kwargs):
        raise AssertionError('Blank customer names must not reach the database')

    monkeypatch.setattr(customers, 'customer_request', unexpected)
    with TestClient(main.app) as client:
        responses = []
        for name in ('', '   ', '\t\n'):
            responses.append(client.request('POST',
                f'/api/business/{BUSINESS}/customers',
                json={'customer_type': 'Individual', 'customer_name': name},
            ))
            responses.append(client.request('PATCH',
                f'/api/business/{BUSINESS}/customers/{OTHER}', json={'customer_name': name},
            ))

    assert [response.status_code for response in responses] == [422] * 6


def test_customer_email_must_be_valid_before_database_request(monkeypatch):
    set_context('owner')

    async def unexpected(*args, **kwargs):
        raise AssertionError('Invalid customer email must not reach the database')

    monkeypatch.setattr(customers, 'customer_request', unexpected)
    with TestClient(main.app) as client:
        created = client.request('POST', f'/api/business/{BUSINESS}/customers', json={
            'customer_type': 'Individual', 'customer_name': 'Synthetic Customer', 'email': 'not-an-email',
        })
        updated = client.patch(f'/api/business/{BUSINESS}/customers/{OTHER}', json={'email': 'not-an-email'})

    assert created.status_code == 422
    assert updated.status_code == 422


def test_customer_duplicate_response_is_sanitized(monkeypatch):
    set_context('owner')

    async def duplicate(*args, **kwargs):
        raise HTTPException(status_code=409, detail='Customer request rejected')

    monkeypatch.setattr(customers, 'customer_request', duplicate)
    with TestClient(main.app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/customers', json={
            'source_customer_id': 'CUS-TEST-001',
            'customer_type': 'Business',
            'customer_name': 'Synthetic Customer',
        })
    assert response.status_code == 409
    assert response.json()['detail'] == 'Customer request rejected'


def test_owner_audit_query_is_limited_to_customer_and_business(monkeypatch):
    set_context('owner')
    captured = {}

    async def rows(table, token, params):
        captured.update(table=table, token=token, params=params)
        return []

    monkeypatch.setattr(customers, 'query_rows', rows)
    with TestClient(main.app) as client:
        response = client.get(f'/api/business/{BUSINESS}/customers/{OTHER}/audit')
    assert response.status_code == 200
    assert captured['table'] == 'business_audit_events'
    assert captured['params']['business_id'] == f'eq.{BUSINESS}'
    assert captured['params']['entity_type'] == 'eq.customer'
    assert captured['params']['entity_id'] == f'eq.{OTHER}'


def test_non_owner_cannot_read_customer_audit(monkeypatch):
    set_context('admin')

    async def unexpected(*args, **kwargs):
        raise AssertionError('Customer audit must be owner-only')

    monkeypatch.setattr(customers, 'query_rows', unexpected)
    with TestClient(main.app) as client:
        response = client.get(f'/api/business/{BUSINESS}/customers/{OTHER}/audit')
    assert response.status_code == 403
