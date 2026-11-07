from datetime import date
from decimal import Decimal
from uuid import UUID

import pytest
from pydantic import ValidationError

import accounting
import main
import users
from test_security import BUSINESS, OTHER, TestClient, set_context


def permission_rows(monkeypatch, overrides=None):
    async def rows(table, token, params, **kwargs):
        if table == 'business_memberships':
            return [{'id': OTHER}]
        if table == 'business_member_permissions':
            return overrides or []
        raise AssertionError(table)
    monkeypatch.setattr(users, 'query_rows', rows)


def valid_payload(**overrides):
    lines = [
        {'account_id': str(UUID(int=1)), 'description': 'Debit', 'debit_amount': '125.30', 'credit_amount': '0.00'},
        {'account_id': str(UUID(int=2)), 'description': 'Credit', 'debit_amount': '0.00', 'credit_amount': '125.30'},
    ]
    return {
        'idempotency_key': 'journal-api-001',
        'journal_date': '2026-11-07',
        'memo': 'Synthetic draft',
        'external_reference': 'SRC-SYN-001',
        'lines': lines,
        **overrides,
    }


def test_account_create_normalizes_user_configured_code_and_rejects_extra_fields():
    request = accounting.AccountCreate(
        account_code='  ab-100  ', account_name=' Cash ', account_type='asset', idempotency_key=' key-1 '
    )
    assert request.account_code == 'AB-100'
    assert request.account_name == 'Cash'
    assert request.idempotency_key == 'key-1'
    with pytest.raises(ValidationError):
        accounting.AccountCreate(account_code='100 1', account_name='Cash', account_type='asset', idempotency_key='k')
    with pytest.raises(ValidationError):
        accounting.AccountCreate(account_code='A1', account_name='Cash', account_type='bank', idempotency_key='k')
    with pytest.raises(ValidationError):
        accounting.AccountCreate(account_code='A1', account_name='Cash', account_type='asset', idempotency_key='k', gst_code='GST')


def test_journal_amounts_require_decimal_strings_and_balanced_lines():
    request = accounting.JournalDraftSave(**valid_payload())
    assert request.journal_date == date(2026, 11, 7)
    assert request.lines[0].debit_amount == Decimal('125.30')
    assert accounting.journal_payload(request)[0]['debit_amount'] == '125.30'
    with pytest.raises(ValidationError, match='decimal strings'):
        accounting.JournalDraftSave(**valid_payload(lines=[
            {'account_id': str(UUID(int=1)), 'debit_amount': 125.3, 'credit_amount': 0},
            {'account_id': str(UUID(int=2)), 'debit_amount': 0, 'credit_amount': 125.3},
        ]))
    with pytest.raises(ValidationError, match='exactly one'):
        accounting.JournalDraftSave(**valid_payload(lines=[
            {'account_id': str(UUID(int=1)), 'debit_amount': '1.00', 'credit_amount': '1.00'},
            {'account_id': str(UUID(int=2)), 'debit_amount': '0.00', 'credit_amount': '0.00'},
        ]))
    with pytest.raises(ValidationError, match='balance exactly'):
        accounting.JournalDraftSave(**valid_payload(lines=[
            {'account_id': str(UUID(int=1)), 'debit_amount': '10.00', 'credit_amount': '0.00'},
            {'account_id': str(UUID(int=2)), 'debit_amount': '0.00', 'credit_amount': '9.99'},
        ]))


def test_owner_can_create_draft_and_api_sends_decimal_strings(monkeypatch):
    set_context('owner')
    permission_rows(monkeypatch)
    captured = {}

    async def rpc(name, token, payload):
        captured.update({'name': name, 'token': token, 'payload': payload})
        return {'journal_draft_id': str(UUID(int=3)), 'version_id': str(UUID(int=4)), 'revision': 1}

    monkeypatch.setattr(accounting, 'accounting_rpc', rpc)
    with TestClient(main.app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/accounting/journal-drafts', json=valid_payload())
    assert response.status_code == 201
    assert captured['name'] == 'aamaz_save_journal_draft'
    assert captured['payload']['p_business_id'] == BUSINESS
    assert captured['payload']['p_lines'][0]['debit_amount'] == '125.30'
    assert captured['payload']['p_lines'][1]['credit_amount'] == '125.30'


def test_owner_can_create_account_through_api(monkeypatch):
    set_context('owner')
    permission_rows(monkeypatch)
    captured = {}

    async def rpc(name, token, payload):
        captured.update({'name': name, 'payload': payload})
        return {'account': {'id': str(UUID(int=5)), 'account_code': '1000'}, 'replayed': False}

    monkeypatch.setattr(accounting, 'accounting_rpc', rpc)
    with TestClient(main.app) as client:
        response = client.request('POST', f'/api/business/{BUSINESS}/accounting/accounts', json={
            'account_code': ' 1000 ', 'account_name': 'Cash', 'account_type': 'asset', 'idempotency_key': 'account-api-1',
        })
    assert response.status_code == 201
    assert captured['name'] == 'aamaz_create_accounting_account'
    assert captured['payload']['p_account_code'] == '1000'


def test_owner_can_revise_and_void_draft_through_api(monkeypatch):
    set_context('owner')
    permission_rows(monkeypatch)
    calls = []
    draft_id = str(UUID(int=6))

    async def rpc(name, token, payload):
        calls.append(name)
        if name == 'aamaz_save_journal_draft':
            return {'journal_draft_id': draft_id, 'version_id': str(UUID(int=7)), 'revision': 2}
        if name == 'aamaz_void_journal_draft':
            return {'journal_draft_id': draft_id, 'status': 'voided', 'replayed': False}
        raise AssertionError(name)

    monkeypatch.setattr(accounting, 'accounting_rpc', rpc)
    with TestClient(main.app) as client:
        revision = client.request('POST', f'/api/business/{BUSINESS}/accounting/journal-drafts/{draft_id}/revisions',
                                  json=valid_payload(idempotency_key='journal-api-revision'))
        void = client.request('POST', f'/api/business/{BUSINESS}/accounting/journal-drafts/{draft_id}/void', json={
            'reason': 'Synthetic correction', 'idempotency_key': 'journal-api-void',
        })
    assert revision.status_code == 201
    assert void.status_code == 200
    assert calls == ['aamaz_save_journal_draft', 'aamaz_void_journal_draft']


def test_accountant_can_view_but_cannot_create_account_or_draft(monkeypatch):
    set_context('accountant')
    permission_rows(monkeypatch)

    async def unexpected(*args, **kwargs):
        raise AssertionError('View-only accountant must be denied before an RPC call')

    monkeypatch.setattr(accounting, 'accounting_rpc', unexpected)
    with TestClient(main.app) as client:
        account = client.request('POST', f'/api/business/{BUSINESS}/accounting/accounts', json={
            'account_code': '1000', 'account_name': 'Cash', 'account_type': 'asset', 'idempotency_key': 'account-1',
        })
        draft = client.request('POST', f'/api/business/{BUSINESS}/accounting/journal-drafts', json=valid_payload())
    assert account.status_code == 403
    assert draft.status_code == 403


def test_foreign_business_owner_cannot_create_account_or_journal(monkeypatch):
    set_context('owner', tenant=OTHER)
    permission_rows(monkeypatch)

    async def unexpected(*args, **kwargs):
        raise AssertionError('Cross-business call must be denied before an RPC call')

    monkeypatch.setattr(accounting, 'accounting_rpc', unexpected)
    with TestClient(main.app) as client:
        account = client.request('POST', f'/api/business/{BUSINESS}/accounting/accounts', json={
            'account_code': '1000', 'account_name': 'Cash', 'account_type': 'asset', 'idempotency_key': 'account-2',
        })
        draft = client.request('POST', f'/api/business/{BUSINESS}/accounting/journal-drafts', json=valid_payload())
    assert account.status_code == 403
    assert draft.status_code == 403


def test_rpc_errors_are_sanitized_and_mapped():
    forbidden = accounting.accounting_error(400, {'code': '42501', 'message': 'sensitive SQL text'})
    assert forbidden.status_code == 403
    assert forbidden.detail == 'Accounting draft request rejected'
    invalid = accounting.accounting_error(400, {'code': '23514', 'message': 'database detail'})
    assert invalid.status_code == 422
    missing = accounting.accounting_error(404, {'code': 'P0002'})
    assert missing.status_code == 404
