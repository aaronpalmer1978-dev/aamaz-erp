"""Owner-only, value-redacted business activity history."""
import re
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from auth import get_current_business, get_current_user, require_business_role
from users import query_rows, require_module_view

router = APIRouter(prefix='/api/business/{business_id}', tags=['Audit'])
EntityType = Literal[
    'product', 'supplier', 'customer', 'stock_movement', 'sales_order', 'stocktake', 'product_recipe', 'production_plan',
    'accounting_account', 'journal_draft', 'supplier_product', 'procurement_plan'
]
FIELD_NAME = re.compile(r'^[a-z][a-z0-9_]{0,79}$')


def changed_field_names(details: object) -> list[str]:
    if not isinstance(details, dict):
        return []
    fields = details.get('changed_fields')
    if not isinstance(fields, list):
        return []
    return [
        value for value in fields
        if isinstance(value, str) and FIELD_NAME.fullmatch(value)
    ][:80]


@router.get('/audit-log')
async def list_business_audit_events(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
    entity_type: EntityType | None = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0, le=10000)] = 0,
):
    """List recent operational changes without returning audit snapshots."""
    require_business_role(str(business_id), {'owner'}, business)
    await require_module_view(business_id, user, business, 'administration')

    params = {
        'select': 'id,actor_user_id,entity_type,entity_id,action,details,created_at',
        'business_id': f'eq.{business_id}',
        'order': 'created_at.desc,id.desc',
        'limit': str(limit + 1),
        'offset': str(offset),
    }
    if entity_type is not None:
        params['entity_type'] = f'eq.{entity_type}'

    rows = await query_rows('business_audit_events', user['access_token'], params)
    events = [
        {
            'id': row.get('id'),
            'actor_user_id': row.get('actor_user_id'),
            'entity_type': row.get('entity_type'),
            'entity_id': row.get('entity_id'),
            'action': row.get('action'),
            'changed_fields': changed_field_names(row.get('details')),
            'created_at': row.get('created_at'),
        }
        for row in rows[:limit]
    ]
    return {
        'events': events,
        'limit': limit,
        'offset': offset,
        'has_more': len(rows) > limit,
    }
