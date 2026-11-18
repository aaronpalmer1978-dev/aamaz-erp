import json
from pathlib import Path

from fastapi import HTTPException

import main
import suppliers
from test_security import BUSINESS, OTHER, TestClient, set_context


def test_owner_creates_supplier_from_synthetic_source_headers(monkeypatch):
    set_context('owner')
    fixture = json.loads(
        (Path(__file__).parent / 'fixtures' / 'supplier_master_reconciliation.json').read_text()
    )
    source = fixture['synthetic_source_row']
    captured = {}

    async def request(method, business_id, token, **kwargs):
        captured.update(method=method, business_id=str(business_id), token=token, **kwargs)
        return [{'id': OTHER, **kwargs['payload']}]

    monkeypatch.setattr(suppliers, 'supplier_request', request)
    with TestClient(main.app) as client:
        response = client.request('POST',
            f'/api/business/{BUSINESS}/suppliers',
            json={
                'source_supplier_id': source['Supplier ID'],
                'legacy_supplier_id': source['Legacy Supplier ID'],
                'supplier_name': '  ' + source['Supplier Name'] + '  ',
                'website': source['Website'],
                'contact_name': source['Contact Name'],
                # The fixture stays on the reserved .invalid domain; EmailStr rejects reserved domains, so the API-format test uses documentation-only example.com.
                'email': source['Email'].replace('@example.invalid', '@example.com'),
                'phone': source['Phone'],
            },
        )
    assert response.status_code == 201
    assert response.json()['supplier']['supplier_name'] == source['Supplier Name']
    assert captured['method'] == 'POST'
    assert captured['business_id'] == BUSINESS
    assert captured['token'] == 'test-token'
    expected = dict(fixture['expected_api_payload'], business_id=BUSINESS)
    expected['email'] = expected['email'].replace('@example.invalid', '@example.com')
    assert captured['payload'] == expected


def test_supplier_accounts_are_owner_only_and_non_owner_is_blocked_before_query(monkeypatch):
    for role in ('staff', 'admin', 'viewer'):
        set_context(role)

        async def unexpected(*args, **kwargs):
            raise AssertionError('Supplier data must not be queried for a non-owner')

        monkeypatch.setattr(suppliers, 'supplier_request', unexpected)
        with TestClient(main.app) as client:
            response = client.get(f'/api/business/{BUSINESS}/suppliers')
        assert response.status_code == 403


def test_owner_supplier_search_is_business_scoped_and_hides_inactive_by_default(monkeypatch):
    set_context('owner')
    captured = {}

    async def request(method, business_id, token, **kwargs):
        captured.update(method=method, business_id=str(business_id), token=token, **kwargs)
        return []

    monkeypatch.setattr(suppliers, 'supplier_request', request)
    with TestClient(main.app) as client:
        response = client.get(f'/api/business/{BUSINESS}/suppliers?q=SYN-00')
    assert response.status_code == 200
    assert response.json() == {'suppliers': [], 'limit': 100, 'offset': 0, 'has_more': False}
    assert captured['business_id'] == BUSINESS
    assert captured['params']['is_active'] == 'eq.true'
    assert captured['params']['or'] == (
        '(supplier_name.ilike.*SYN-00*,source_supplier_id.ilike.*SYN-00*,'
        'legacy_supplier_id.ilike.*SYN-00*)'
    )
    assert captured['params']['order'] == 'supplier_name.asc,id.asc'
    assert captured['params']['limit'] == '101'
    assert captured['params']['offset'] == '0'


def test_supplier_list_paginates_with_lookahead(monkeypatch):
    set_context('owner')
    captured = {}

    async def request(method, business_id, token, **kwargs):
        captured.update(kwargs)
        return [{'id': str(index)} for index in range(3)]

    monkeypatch.setattr(suppliers, 'supplier_request', request)
    with TestClient(main.app) as client:
        response = client.get(f'/api/business/{BUSINESS}/suppliers?limit=2&offset=5')

    assert response.status_code == 200
    assert response.json() == {
        'suppliers': [{'id': '0'}, {'id': '1'}], 'limit': 2, 'offset': 5, 'has_more': True,
    }
    assert captured['params']['limit'] == '3'
    assert captured['params']['offset'] == '5'


def test_supplier_duplicate_names_do_not_repeat_or_skip_at_page_boundary(monkeypatch):
    set_context('owner')
    rows = [
        {'id': '00000000-0000-4000-8000-000000000003', 'supplier_name': 'Twin'},
        {'id': '00000000-0000-4000-8000-000000000001', 'supplier_name': 'Twin'},
        {'id': '00000000-0000-4000-8000-000000000004', 'supplier_name': 'Zulu'},
        {'id': '00000000-0000-4000-8000-000000000002', 'supplier_name': 'Twin'},
    ]
    requests = []

    async def request(method, business_id, token, **kwargs):
        params = kwargs['params']
        requests.append(params.copy())
        ordered = sorted(rows, key=lambda row: (row['supplier_name'], row['id']))
        start = int(params['offset'])
        return ordered[start:start + int(params['limit'])]

    monkeypatch.setattr(suppliers, 'supplier_request', request)
    with TestClient(main.app) as client:
        first = client.get(f'/api/business/{BUSINESS}/suppliers?limit=2&offset=0')
        second = client.get(f'/api/business/{BUSINESS}/suppliers?limit=2&offset=2')

    combined_ids = [row['id'] for row in first.json()['suppliers'] + second.json()['suppliers']]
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
    assert [params['order'] for params in requests] == ['supplier_name.asc,id.asc'] * 2


def test_supplier_list_rejects_invalid_pagination(monkeypatch):
    set_context('owner')

    async def unexpected(*args, **kwargs):
        raise AssertionError('Invalid pagination must not reach the database')

    monkeypatch.setattr(suppliers, 'supplier_request', unexpected)
    with TestClient(main.app) as client:
        zero_limit = client.get(f'/api/business/{BUSINESS}/suppliers?limit=0')
        large_limit = client.get(f'/api/business/{BUSINESS}/suppliers?limit=501')
        negative_offset = client.get(f'/api/business/{BUSINESS}/suppliers?offset=-1')

    assert zero_limit.status_code == 422
    assert large_limit.status_code == 422
    assert negative_offset.status_code == 422


def test_inactive_suppliers_can_be_included_and_detail_is_scoped(monkeypatch):
    set_context('owner')
    requests = []

    async def request(method, business_id, token, **kwargs):
        requests.append((method, str(business_id), str(kwargs.get('supplier_id')), kwargs.get('params')))
        return [{'id': OTHER, 'supplier_name': 'Synthetic Supplier'}]

    monkeypatch.setattr(suppliers, 'supplier_request', request)
    with TestClient(main.app) as client:
        included = client.get(f'/api/business/{BUSINESS}/suppliers?include_inactive=true')
        detail = client.get(f'/api/business/{BUSINESS}/suppliers/{OTHER}')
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

    monkeypatch.setattr(suppliers, 'supplier_request', request)
    with TestClient(main.app) as client:
        updated = client.patch(
            f'/api/business/{BUSINESS}/suppliers/{OTHER}',
            json={'supplier_name': '  Synthetic Supplier  ', 'email': '  dev@example.com  '},
        )
        inactive = client.patch(f'/api/business/{BUSINESS}/suppliers/{OTHER}', json={'is_active': False})
    assert updated.status_code == 200
    assert requests[0][1] == {'supplier_name': 'Synthetic Supplier', 'email': 'dev@example.com'}
    assert inactive.status_code == 200
    assert requests[1] == ('PATCH', {'is_active': False})


def test_supplier_rejects_empty_patch_null_name_and_financial_fields(monkeypatch):
    set_context('owner')

    async def unexpected(*args, **kwargs):
        raise AssertionError('Invalid supplier requests must not reach the database')

    monkeypatch.setattr(suppliers, 'supplier_request', unexpected)
    with TestClient(main.app) as client:
        empty = client.patch(f'/api/business/{BUSINESS}/suppliers/{OTHER}', json={})
        null_name = client.patch(f'/api/business/{BUSINESS}/suppliers/{OTHER}', json={'supplier_name': None})
        account_number = client.request('POST',
            f'/api/business/{BUSINESS}/suppliers',
            json={'supplier_name': 'Synthetic Supplier', 'account_number': '00000000'},
        )
    assert empty.status_code == 400
    assert null_name.status_code == 422
    assert account_number.status_code == 422


def test_supplier_create_and_patch_reject_blank_or_whitespace_names(monkeypatch):
    set_context('owner')

    async def unexpected(*args, **kwargs):
        raise AssertionError('Blank supplier names must not reach the database')

    monkeypatch.setattr(suppliers, 'supplier_request', unexpected)
    with TestClient(main.app) as client:
        responses = []
        for name in ('', '   ', '\t\n'):
            responses.append(client.request('POST',
                f'/api/business/{BUSINESS}/suppliers', json={'supplier_name': name},
            ))
            responses.append(client.request('PATCH',
                f'/api/business/{BUSINESS}/suppliers/{OTHER}', json={'supplier_name': name},
            ))

    assert [response.status_code for response in responses] == [422] * 6


def test_supplier_email_must_be_valid_before_database_request(monkeypatch):
    set_context('owner')

    async def unexpected(*args, **kwargs):
        raise AssertionError('Invalid supplier email must not reach the database')

    monkeypatch.setattr(suppliers, 'supplier_request', unexpected)
    with TestClient(main.app) as client:
        created = client.request('POST', f'/api/business/{BUSINESS}/suppliers', json={
            'supplier_name': 'Synthetic Supplier', 'email': 'not-an-email',
        })
        updated = client.patch(f'/api/business/{BUSINESS}/suppliers/{OTHER}', json={'email': 'not-an-email'})

    assert created.status_code == 422
    assert updated.status_code == 422


def test_supplier_duplicate_response_is_sanitized(monkeypatch):
    set_context('owner')

    async def duplicate(*args, **kwargs):
        raise HTTPException(status_code=409, detail='Supplier request rejected')

    monkeypatch.setattr(suppliers, 'supplier_request', duplicate)
    with TestClient(main.app) as client:
        response = client.request('POST',
            f'/api/business/{BUSINESS}/suppliers',
            json={'source_supplier_id': 'SUP-TEST-001', 'supplier_name': 'Synthetic Supplier'},
        )
    assert response.status_code == 409
    assert response.json()['detail'] == 'Supplier request rejected'


def test_owner_audit_query_is_limited_to_supplier_and_business(monkeypatch):
    set_context('owner')
    captured = {}

    async def rows(table, token, params):
        captured.update(table=table, token=token, params=params)
        return []

    monkeypatch.setattr(suppliers, 'query_rows', rows)
    with TestClient(main.app) as client:
        response = client.get(f'/api/business/{BUSINESS}/suppliers/{OTHER}/audit')
    assert response.status_code == 200
    assert captured['table'] == 'business_audit_events'
    assert captured['params']['business_id'] == f'eq.{BUSINESS}'
    assert captured['params']['entity_type'] == 'eq.supplier'
    assert captured['params']['entity_id'] == f'eq.{OTHER}'


def test_non_owner_cannot_read_supplier_audit(monkeypatch):
    set_context('admin')

    async def unexpected(*args, **kwargs):
        raise AssertionError('Supplier audit must be owner-only')

    monkeypatch.setattr(suppliers, 'query_rows', unexpected)
    with TestClient(main.app) as client:
        response = client.get(f'/api/business/{BUSINESS}/suppliers/{OTHER}/audit')
    assert response.status_code == 403
