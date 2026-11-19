"""Synthetic separation checks for opportunity, booking and POS cart records.

These fixtures exercise only the existing strict market sale request model. They
do not call an API route or market RPC and perform no persistence.
"""
from uuid import UUID

import pytest
from pydantic import ValidationError

import market_events


PRODUCT_ID = UUID('00000000-0000-4000-8000-000000000101')


@pytest.fixture
def synthetic_operational_records():
    """Operational planning records have their own identifiers and fields."""
    return {
        'opportunity': {
            'opportunity_id': 'opp-synthetic-01',
            'title': 'Synthetic market opportunity',
            'status': 'research',
        },
        'application': {
            'application_id': 'app-synthetic-01',
            'opportunity_id': 'opp-synthetic-01',
            'status': 'submitted',
        },
        'booking': {
            'booking_id': 'booking-synthetic-01',
            'event_id': 'event-synthetic-01',
            'status': 'confirmed',
        },
    }


@pytest.mark.parametrize('record_type', ['opportunity', 'application', 'booking'])
def test_operational_fixture_records_are_not_pos_sale_cart_lines(
    synthetic_operational_records, record_type,
):
    record = synthetic_operational_records[record_type]

    with pytest.raises(ValidationError):
        market_events.MarketItem.model_validate(record)


def test_product_cart_line_matches_only_the_existing_pos_sale_shape():
    cart_line = {'product_id': PRODUCT_ID, 'quantity': '2'}

    parsed = market_events.MarketItem.model_validate(cart_line)

    assert parsed.model_dump() == {'product_id': PRODUCT_ID, 'quantity': parsed.quantity}
    assert parsed.quantity == 2


@pytest.mark.parametrize('record_type', ['opportunity', 'application', 'booking'])
def test_operational_metadata_cannot_be_smuggled_into_sale_cart_line(
    synthetic_operational_records, record_type,
):
    record = {
        'product_id': PRODUCT_ID,
        'quantity': '1',
        **synthetic_operational_records[record_type],
    }

    with pytest.raises(ValidationError):
        market_events.MarketItem.model_validate(record)


def test_synthetic_record_classification_invokes_no_market_write(monkeypatch):
    calls = []

    async def forbidden_rpc(*args, **kwargs):
        calls.append((args, kwargs))
        raise AssertionError('fixture classification must not call a market RPC')

    monkeypatch.setattr(market_events, 'market_rpc', forbidden_rpc)

    # Pure model validation is the entire exercise: no TestClient, route or RPC.
    with pytest.raises(ValidationError):
        market_events.MarketItem.model_validate({'booking_id': 'booking-synthetic-02'})

    assert calls == []


def test_pos_sale_request_remains_product_only_and_rejects_booking_input():
    with pytest.raises(ValidationError):
        market_events.MarketItemsRequest.model_validate({
            'items': [{'booking_id': 'booking-synthetic-03', 'status': 'confirmed'}],
            'idempotency_key': 'synthetic-only',
        })

