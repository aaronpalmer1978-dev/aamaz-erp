"""Tenant-scoped Core calendar layer and private saved-view configuration.

Module event records remain owned and authorized by their source modules. This
module only persists display preferences; those preferences never grant access.
"""
import re
from datetime import date, datetime
from typing import Annotated, Callable, Literal
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator, model_validator

from auth import get_current_business, get_current_user, get_settings
from users import require_module_action, require_module_view

router = APIRouter(prefix='/api/business/{business_id}/calendar', tags=['Business calendar'])

CalendarSourceModule = Literal[
    'sales_markets', 'production', 'inventory_products', 'finance_accounting',
    'business_intelligence', 'roster', 'business_configuration', 'purchasing',
]
LAYER_KEY = re.compile(r'^[a-z][a-z0-9_-]*\.[a-z][a-z0-9_.-]{0,78}$')
CALENDAR_COLUMNS = (
    'id,business_id,layer_key,source_module,display_label,is_enabled,created_at,updated_at'
)
SAVED_VIEW_COLUMNS = 'id,business_id,user_id,view_name,filters,created_at,updated_at'
SOURCE_MODULES = frozenset(CalendarSourceModule.__args__)
CalendarBoundary = date | datetime
CalendarSourceAdapter = Callable[..., object]
CALENDAR_SOURCE_ADAPTERS: dict[str, CalendarSourceAdapter] = {}


def register_calendar_source(module_key: str, adapter: CalendarSourceAdapter) -> None:
    """Register trusted module code; registration never grants source permission."""
    if module_key not in SOURCE_MODULES or module_key in CALENDAR_SOURCE_ADAPTERS:
        raise ValueError('Calendar source module is unsupported or already registered')
    CALENDAR_SOURCE_ADAPTERS[module_key] = adapter


def parse_calendar_boundary(value: str) -> CalendarBoundary:
    """Parse date-only boundaries without converting them to instants."""
    try:
        if 'T' not in value and ' ' not in value:
            return date.fromisoformat(value)
        parsed = datetime.fromisoformat(value.replace('Z', '+00:00'))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail='Calendar range boundary is invalid') from exc
    if parsed.tzinfo is None or parsed.utcoffset() is None:
        raise HTTPException(status_code=422, detail='Timed calendar boundaries require an explicit offset')
    return parsed


def parse_calendar_range(start_value: str, end_value: str) -> tuple[CalendarBoundary, CalendarBoundary]:
    start = parse_calendar_boundary(start_value)
    end = parse_calendar_boundary(end_value)
    if type(start) is not type(end) or end <= start:
        raise HTTPException(status_code=422, detail='Calendar range must use matching increasing date or instant boundaries')
    return start, end


def calendar_error(status_code: int, body: object) -> HTTPException:
    code = body.get('code', '') if isinstance(body, dict) else ''
    mapped = {
        '42501': 403, '23505': 409, '23503': 409, '23514': 422,
        '22023': 422, '22P02': 422,
    }.get(code, 503 if status_code >= 500 else 422)
    return HTTPException(status_code=mapped, detail='Calendar configuration request rejected')


async def calendar_request(
    table: str,
    method: str,
    business_id: UUID,
    token: str,
    *,
    params: dict | None = None,
    payload: dict | None = None,
):
    settings = get_settings()
    headers = {
        'apikey': settings.supabase_publishable_key,
        'Authorization': f'Bearer {token}',
        'Content-Type': 'application/json',
    }
    query = dict(params or {})
    query['business_id'] = f'eq.{business_id}'
    headers['Prefer'] = 'return=representation'
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.request(
                method,
                f'{settings.supabase_url.rstrip("/")}/rest/v1/{table}',
                headers=headers,
                params=query,
                json=payload,
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail='Calendar configuration service unavailable') from exc
    if response.status_code >= 400:
        try:
            body = response.json()
        except ValueError:
            body = {}
        raise calendar_error(response.status_code, body)
    if response.status_code == 204 or not response.content:
        return []
    try:
        rows = response.json()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail='Invalid calendar configuration response') from exc
    if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
        raise HTTPException(status_code=503, detail='Invalid calendar configuration response')
    if any(row.get('business_id') != str(business_id) for row in rows):
        raise HTTPException(status_code=503, detail='Invalid calendar configuration response')
    return rows


def clean_text(value):
    return value.strip() if isinstance(value, str) else value


class CalendarLayerCreate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    layer_key: str = Field(min_length=3, max_length=80)
    source_module: CalendarSourceModule
    display_label: str = Field(min_length=1, max_length=100)

    _clean = field_validator('layer_key', 'display_label', mode='before')(clean_text)

    @field_validator('layer_key')
    @classmethod
    def valid_key(cls, value: str) -> str:
        if not LAYER_KEY.fullmatch(value):
            raise ValueError('Layer keys must be namespaced, lowercase identifiers')
        return value

    @field_validator('display_label')
    @classmethod
    def nonblank_label(cls, value: str) -> str:
        if not value:
            raise ValueError('Display label is required')
        return value


class CalendarLayerPatch(BaseModel):
    model_config = ConfigDict(extra='forbid')
    display_label: str | None = Field(default=None, min_length=1, max_length=100)
    is_enabled: bool | None = None

    _clean = field_validator('display_label', mode='before')(clean_text)

    @model_validator(mode='after')
    def require_change(self):
        if not self.model_fields_set or all(getattr(self, field) is None for field in self.model_fields_set):
            raise ValueError('At least one calendar layer change is required')
        if 'display_label' in self.model_fields_set and not self.display_label:
            raise ValueError('Display label is required')
        return self


class CalendarViewFilters(BaseModel):
    model_config = ConfigDict(extra='forbid')
    selected_layer_keys: list[str] = Field(default_factory=list, max_length=100)
    location_ids: list[UUID] = Field(default_factory=list, max_length=100)

    @field_validator('selected_layer_keys')
    @classmethod
    def valid_unique_layer_keys(cls, values: list[str]) -> list[str]:
        if any(not LAYER_KEY.fullmatch(value) for value in values) or len(set(values)) != len(values):
            raise ValueError('Layer filters must contain unique namespaced layer keys')
        return values

    @field_validator('location_ids')
    @classmethod
    def unique_locations(cls, values: list[UUID]) -> list[UUID]:
        if len(set(values)) != len(values):
            raise ValueError('Location filters must not contain duplicate IDs')
        return values


class CalendarSavedViewCreate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    view_name: str = Field(min_length=1, max_length=80)
    filters: CalendarViewFilters = Field(default_factory=CalendarViewFilters)

    _clean = field_validator('view_name', mode='before')(clean_text)

    @field_validator('view_name')
    @classmethod
    def nonblank_name(cls, value: str) -> str:
        if not value:
            raise ValueError('View name is required')
        return value


class CalendarSavedViewPatch(BaseModel):
    model_config = ConfigDict(extra='forbid')
    view_name: str | None = Field(default=None, min_length=1, max_length=80)
    filters: CalendarViewFilters | None = None

    _clean = field_validator('view_name', mode='before')(clean_text)

    @model_validator(mode='after')
    def require_change(self):
        if not self.model_fields_set or all(getattr(self, field) is None for field in self.model_fields_set):
            raise ValueError('At least one saved view change is required')
        if 'view_name' in self.model_fields_set and not self.view_name:
            raise ValueError('View name is required')
        return self


class CalendarSourceReference(BaseModel):
    model_config = ConfigDict(extra='forbid')
    source_module: CalendarSourceModule
    source_record_type: str = Field(min_length=1, max_length=100)
    source_record_id: str = Field(min_length=1, max_length=200)
    source_event_key: str | None = Field(default=None, max_length=100)


class CalendarEventV1(BaseModel):
    model_config = ConfigDict(extra='forbid')
    layer_key: str = Field(min_length=3, max_length=80)
    source_module: CalendarSourceModule
    source_record_type: str = Field(min_length=1, max_length=100)
    source_record_id: str = Field(min_length=1, max_length=200)
    source_event_key: str = Field(min_length=1, max_length=100)
    source_revision: str = Field(min_length=1, max_length=200)
    event_type: str = Field(min_length=1, max_length=100)
    title: str = Field(min_length=1, max_length=200)
    time_kind: Literal['all_day', 'instant']
    start_date: date | None = None
    end_date_exclusive: date | None = None
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    source_timezone: str | None = Field(default=None, max_length=100)
    location_id: UUID | None = None
    blocks_availability: bool
    related_source_refs: list[CalendarSourceReference] = Field(default_factory=list, max_length=20)
    href: str | None = Field(default=None, max_length=500)

    @field_validator('layer_key')
    @classmethod
    def valid_event_layer(cls, value: str) -> str:
        if not LAYER_KEY.fullmatch(value):
            raise ValueError('Calendar event layer key is invalid')
        return value

    @field_validator('source_timezone')
    @classmethod
    def valid_source_timezone(cls, value: str | None) -> str | None:
        if value is not None:
            try:
                ZoneInfo(value)
            except (ZoneInfoNotFoundError, ValueError) as exc:
                raise ValueError('Calendar event source timezone must be a valid IANA zone') from exc
        return value

    @field_validator('starts_at', 'ends_at')
    @classmethod
    def aware_instants(cls, value: datetime | None) -> datetime | None:
        if value is not None and (value.tzinfo is None or value.utcoffset() is None):
            raise ValueError('Calendar event instants require an explicit offset')
        return value

    @field_validator('href')
    @classmethod
    def safe_relative_href(cls, value: str | None) -> str | None:
        if value is not None and (not value.startswith('/') or value.startswith('//') or '\\' in value):
            raise ValueError('Calendar event links must be same-application paths')
        return value

    @model_validator(mode='after')
    def consistent_time_fields(self):
        if self.time_kind == 'all_day':
            if self.start_date is None or self.end_date_exclusive is None or self.end_date_exclusive <= self.start_date:
                raise ValueError('All-day calendar events require an increasing exclusive date range')
            if self.starts_at is not None or self.ends_at is not None:
                raise ValueError('All-day events cannot include instant fields')
        else:
            if self.starts_at is None or self.ends_at is None or self.ends_at <= self.starts_at:
                raise ValueError('Timed calendar events require increasing offset-aware instants')
            if self.start_date is not None or self.end_date_exclusive is not None:
                raise ValueError('Timed events cannot include all-day date fields')
        return self


def serialize_rows(rows: list[dict], user_id: str | None = None) -> list[dict]:
    for row in rows:
        if user_id is not None and row.get('user_id') != user_id:
            raise HTTPException(status_code=503, detail='Invalid calendar configuration response')
    return rows


@router.get('/layers')
async def list_calendar_layers(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'business_configuration')
    rows = await calendar_request('business_calendar_layers', 'GET', business_id, user['access_token'], params={
        'select': CALENDAR_COLUMNS, 'order': 'source_module.asc,layer_key.asc',
    })
    return {'layers': rows}


@router.post('/layers', status_code=201)
async def create_calendar_layer(
    business_id: UUID,
    request: CalendarLayerCreate,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'business_configuration')
    await require_module_action(business_id, user, business, 'business_configuration', 'edit')
    rows = await calendar_request('business_calendar_layers', 'POST', business_id, user['access_token'], payload={
        'business_id': str(business_id), **request.model_dump(),
    }, params={'select': CALENDAR_COLUMNS})
    if len(rows) != 1:
        raise HTTPException(status_code=503, detail='Calendar service did not create one layer')
    return {'layer': rows[0]}


@router.patch('/layers/{layer_id}')
async def update_calendar_layer(
    business_id: UUID,
    layer_id: UUID,
    changes: CalendarLayerPatch,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'business_configuration')
    await require_module_action(business_id, user, business, 'business_configuration', 'edit')
    rows = await calendar_request('business_calendar_layers', 'PATCH', business_id, user['access_token'],
        params={'id': f'eq.{layer_id}', 'select': CALENDAR_COLUMNS},
        payload=changes.model_dump(exclude_unset=True))
    if len(rows) != 1:
        raise HTTPException(status_code=404, detail='Calendar layer not found')
    return {'layer': rows[0]}


@router.get('/events')
async def read_calendar_events(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
    range_start: Annotated[str, Query(alias='from', min_length=10, max_length=40)],
    range_end: Annotated[str, Query(alias='to', min_length=10, max_length=40)],
    location_id: UUID | None = None,
    layer_keys: Annotated[list[str] | None, Query(max_length=100)] = None,
    saved_view_id: UUID | None = None,
):
    """Project only events the caller can already read through each source module."""
    await require_module_view(business_id, user, business, 'business_configuration')
    start, end = parse_calendar_range(range_start, range_end)
    if layer_keys is not None and (any(not LAYER_KEY.fullmatch(key) for key in layer_keys)
                                   or len(set(layer_keys)) != len(layer_keys)):
        raise HTTPException(status_code=422, detail='Calendar layer filter is invalid')

    saved_filters: CalendarViewFilters | None = None
    if saved_view_id is not None:
        saved_rows = await calendar_request(
            'business_calendar_saved_views', 'GET', business_id, user['access_token'], params={
                'select': 'id,business_id,user_id,filters', 'id': f'eq.{saved_view_id}',
                'user_id': f'eq.{user["user_id"]}', 'limit': '1',
            },
        )
        if len(saved_rows) != 1 or saved_rows[0].get('user_id') != user['user_id']:
            raise HTTPException(status_code=404, detail='Calendar view not found')
        try:
            saved_filters = CalendarViewFilters.model_validate(saved_rows[0].get('filters'))
        except ValidationError as exc:
            raise HTTPException(status_code=503, detail='Saved calendar view is invalid') from exc

    selected_layer_keys = set(layer_keys) if layer_keys is not None else None
    selected_location_ids = (list(saved_filters.location_ids) or None) if saved_filters is not None else None
    if saved_filters is not None and saved_filters.selected_layer_keys:
        saved_layer_keys = set(saved_filters.selected_layer_keys)
        selected_layer_keys = saved_layer_keys if selected_layer_keys is None else selected_layer_keys & saved_layer_keys
    if location_id is not None:
        if selected_location_ids and location_id not in selected_location_ids:
            return {'events': [], 'complete': True}
        selected_location_ids = [location_id]

    layers = await calendar_request('business_calendar_layers', 'GET', business_id, user['access_token'], params={
        'select': 'layer_key,source_module,is_enabled', 'is_enabled': 'eq.true',
        'order': 'source_module.asc,layer_key.asc',
    })
    enabled = [row for row in layers if selected_layer_keys is None or row['layer_key'] in selected_layer_keys]
    if not enabled:
        return {'events': [], 'complete': True}

    events: list[dict] = []
    seen: set[tuple[str, str, str, str]] = set()
    for module_key in sorted({row['source_module'] for row in enabled}):
        module_layers = {row['layer_key'] for row in enabled if row['source_module'] == module_key}
        try:
            await require_module_view(business_id, user, business, module_key)
        except HTTPException as exc:
            if exc.status_code == 403:
                continue
            raise
        adapter = CALENDAR_SOURCE_ADAPTERS.get(module_key)
        if adapter is None:
            raise HTTPException(status_code=503, detail='Calendar event sources are incomplete')
        try:
            source_events = await adapter(
                business_id=business_id,
                actor_user_id=user['user_id'],
                caller_access_token=user['access_token'],
                range_start=start,
                range_end=end,
                location_ids=selected_location_ids,
                allowed_layer_keys=sorted(module_layers),
            )
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(status_code=503, detail='Calendar event source is unavailable') from exc
        if not isinstance(source_events, list):
            raise HTTPException(status_code=503, detail='Invalid calendar event source response')
        for source_event in source_events:
            try:
                event = CalendarEventV1.model_validate(source_event)
            except ValidationError as exc:
                raise HTTPException(status_code=503, detail='Invalid calendar event source response') from exc
            if event.source_module != module_key:
                raise HTTPException(status_code=503, detail='Invalid calendar event source response')
            if event.layer_key not in module_layers:
                continue
            if selected_location_ids and event.location_id is not None and event.location_id not in selected_location_ids:
                continue
            identity = (event.source_module, event.source_record_type, event.source_record_id, event.source_event_key)
            if identity in seen:
                raise HTTPException(status_code=503, detail='Calendar event source returned a duplicate event')
            seen.add(identity)
            events.append(event.model_dump(mode='json'))
    return {'events': events, 'complete': True}


@router.get('/views')
async def list_calendar_saved_views(
    business_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'business_configuration')
    rows = await calendar_request('business_calendar_saved_views', 'GET', business_id, user['access_token'], params={
        'select': SAVED_VIEW_COLUMNS, 'user_id': f'eq.{user["user_id"]}', 'order': 'updated_at.desc,id.asc',
    })
    return {'views': serialize_rows(rows, user['user_id'])}


@router.post('/views', status_code=201)
async def create_calendar_saved_view(
    business_id: UUID,
    request: CalendarSavedViewCreate,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'business_configuration')
    rows = await calendar_request('business_calendar_saved_views', 'POST', business_id, user['access_token'],
        params={'select': SAVED_VIEW_COLUMNS},
        payload={'business_id': str(business_id), 'view_name': request.view_name,
                 'filters': request.filters.model_dump(mode='json')})
    rows = serialize_rows(rows, user['user_id'])
    if len(rows) != 1:
        raise HTTPException(status_code=503, detail='Calendar service did not create one saved view')
    return {'view': rows[0]}


@router.patch('/views/{view_id}')
async def update_calendar_saved_view(
    business_id: UUID,
    view_id: UUID,
    changes: CalendarSavedViewPatch,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'business_configuration')
    payload = changes.model_dump(exclude_unset=True, mode='json')
    rows = await calendar_request('business_calendar_saved_views', 'PATCH', business_id, user['access_token'],
        params={'id': f'eq.{view_id}', 'user_id': f'eq.{user["user_id"]}', 'select': SAVED_VIEW_COLUMNS},
        payload=payload)
    rows = serialize_rows(rows, user['user_id'])
    if len(rows) != 1:
        raise HTTPException(status_code=404, detail='Calendar view not found')
    return {'view': rows[0]}


@router.delete('/views/{view_id}', status_code=204)
async def delete_calendar_saved_view(
    business_id: UUID,
    view_id: UUID,
    user: Annotated[dict, Depends(get_current_user)],
    business: Annotated[dict, Depends(get_current_business)],
):
    await require_module_view(business_id, user, business, 'business_configuration')
    rows = await calendar_request('business_calendar_saved_views', 'DELETE', business_id, user['access_token'],
        params={'id': f'eq.{view_id}', 'user_id': f'eq.{user["user_id"]}', 'select': 'id,business_id'})
    if len(rows) > 1:
        raise HTTPException(status_code=503, detail='Calendar service returned an invalid delete result')
    return None
