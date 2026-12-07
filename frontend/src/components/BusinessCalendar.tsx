import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { CalendarDays, Plus, RefreshCw, Save } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { BusinessContext } from './AuthGate'
import './BusinessCalendar.css'

type CalendarLayer = {
  id: string
  business_id: string
  layer_key: string
  source_module: string
  display_label: string
  is_enabled: boolean
}

type CalendarFilters = { selected_layer_keys: string[]; location_ids: string[] }
type CalendarSavedView = { id: string; view_name: string; filters: CalendarFilters }
type CalendarEvent = {
  layer_key: string
  source_module: string
  source_record_type: string
  source_record_id: string
  source_event_key: string
  source_revision: string
  event_type: string
  title: string
  time_kind: 'all_day' | 'instant'
  start_date?: string | null
  end_date_exclusive?: string | null
  starts_at?: string | null
  ends_at?: string | null
  location_id?: string | null
  blocks_availability: boolean
}

const API_BASE = import.meta.env.VITE_API_BASE_URL?.trim() || 'http://127.0.0.1:8000'
const SOURCE_MODULES = [
  ['sales_markets', 'Sales & Markets'],
  ['production', 'Production'],
  ['inventory_products', 'Inventory & Products'],
  ['finance_accounting', 'Finance & Accounting'],
  ['business_intelligence', 'Business Intelligence'],
  ['roster', 'Roster'],
  ['business_configuration', 'Business Configuration'],
  ['purchasing', 'Purchasing'],
] as const
const demoMode = import.meta.env.VITE_DEMO_MODE === 'true'

async function apiRequest<T>(businessId: string, path: string, method = 'GET', payload?: object): Promise<T> {
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session?.access_token) throw new Error('Session expired. Sign in again.')
  const response = await fetch(`${API_BASE}/api/business/${encodeURIComponent(businessId)}/calendar${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${data.session.access_token}`,
      ...(payload ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  })
  if (!response.ok) {
    let detail = `Calendar request failed (HTTP ${response.status}).`
    try {
      const body = await response.json()
      if (typeof body.detail === 'string') detail = body.detail
    } catch { /* Keep the HTTP status message. */ }
    throw new Error(detail)
  }
  return response.status === 204 ? (undefined as T) : await response.json() as T
}

export default function BusinessCalendar({ business }: { business: BusinessContext }) {
  const [layers, setLayers] = useState<CalendarLayer[]>([])
  const [views, setViews] = useState<CalendarSavedView[]>([])
  const [events, setEvents] = useState<CalendarEvent[]>([])
  const [selectedView, setSelectedView] = useState('')
  const [layerKey, setLayerKey] = useState('')
  const [layerLabel, setLayerLabel] = useState('')
  const [sourceModule, setSourceModule] = useState<string>('sales_markets')
  const [viewName, setViewName] = useState('')
  const [selectedLayers, setSelectedLayers] = useState<string[]>([])
  const [locationIdsText, setLocationIdsText] = useState('')
  const [rangeStart, setRangeStart] = useState('')
  const [rangeEnd, setRangeEnd] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const activeLayers = useMemo(() => layers.filter(layer => layer.is_enabled), [layers])

  const refresh = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [layerResult, viewResult] = await Promise.all([
        apiRequest<{ layers: CalendarLayer[] }>(business.id, '/layers'),
        apiRequest<{ views: CalendarSavedView[] }>(business.id, '/views'),
      ])
      setLayers(layerResult.layers)
      setViews(viewResult.views)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Calendar configuration is unavailable.')
    } finally {
      setLoading(false)
    }
  }, [business.id])

  useEffect(() => {
    if (demoMode) return
    let active = true
    Promise.all([
      apiRequest<{ layers: CalendarLayer[] }>(business.id, '/layers'),
      apiRequest<{ views: CalendarSavedView[] }>(business.id, '/views'),
    ]).then(([layerResult, viewResult]) => {
      if (!active) return
      setLayers(layerResult.layers)
      setViews(viewResult.views)
      setError('')
    }).catch(caught => {
      if (active) setError(caught instanceof Error ? caught.message : 'Calendar configuration is unavailable.')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [business.id])

  async function createLayer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    try {
      await apiRequest(business.id, '/layers', 'POST', {
        layer_key: layerKey.trim(), source_module: sourceModule, display_label: layerLabel.trim(),
      })
      setLayerKey('')
      setLayerLabel('')
      setNotice('Layer saved disabled. Enabling it requires an available, reviewed source adapter.')
      await refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to save calendar layer.')
    }
  }

  async function toggleLayer(layer: CalendarLayer) {
    setError('')
    setNotice('')
    try {
      await apiRequest(business.id, `/layers/${encodeURIComponent(layer.id)}`, 'PATCH', {
        is_enabled: !layer.is_enabled,
      })
      await refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to update calendar layer.')
    }
  }

  async function saveView(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    const locationIds = locationIdsText.split(/[\s,]+/).filter(Boolean)
    try {
      const result = await apiRequest<{ view: CalendarSavedView }>(business.id, '/views', 'POST', {
        view_name: viewName.trim(),
        filters: { selected_layer_keys: selectedLayers, location_ids: locationIds },
      })
      setSelectedView(result.view.id)
      setNotice('Your private calendar view was saved.')
      setViewName('')
      await refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to save calendar view.')
    }
  }

  async function openView() {
    if (!rangeStart || !rangeEnd) {
      setError('Enter a matching increasing date range or offset-aware timestamp range first.')
      return
    }
    setError('')
    setNotice('')
    setLoading(true)
    const params = new URLSearchParams({ from: rangeStart.trim(), to: rangeEnd.trim() })
    if (selectedView) params.set('saved_view_id', selectedView)
    try {
      const result = await apiRequest<{ events: CalendarEvent[]; complete: boolean }>(
        business.id, `/events?${params.toString()}`,
      )
      setEvents(result.events)
      setNotice(result.complete ? 'Calendar view loaded.' : 'Calendar response is incomplete.')
    } catch (caught) {
      setEvents([])
      setError(caught instanceof Error ? caught.message : 'Calendar events are unavailable.')
    } finally {
      setLoading(false)
    }
  }

  if (demoMode) {
    return <section className="cal-card" role="note">
      <h2>Calendar requires a connected local service</h2>
      <p>The browser-only demo does not simulate saved views, event sources, authentication, or database persistence.</p>
    </section>
  }

  return (
    <div className="cal-layout">
      <header className="cal-header">
        <div><h2>Business calendar</h2><p>Read-only projections from authorized modules. Calendar settings never grant access to source records.</p></div>
        <button className="cal-secondary" onClick={() => void refresh()} disabled={loading}><RefreshCw size={16} />Refresh</button>
      </header>
      {error && <p className="cal-alert error" role="alert">{error}</p>}
      {notice && <p className="cal-alert success" role="status">{notice}</p>}
      <section className="cal-card">
        <div className="cal-card-heading"><div><h3>Source layers</h3><p>Layers are display preferences. A hidden layer does not alter availability or its source record.</p></div></div>
        <form className="cal-layer-form" onSubmit={createLayer}>
          <label>Layer key<input value={layerKey} onChange={event => setLayerKey(event.target.value)} placeholder="market.deadlines" required maxLength={80} /></label>
          <label>Source module<select value={sourceModule} onChange={event => setSourceModule(event.target.value)}>{SOURCE_MODULES.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
          <label>Display name<input value={layerLabel} onChange={event => setLayerLabel(event.target.value)} placeholder="Market deadlines" required maxLength={100} /></label>
          <button className="cal-primary" type="submit" disabled={loading}><Plus size={16} />Add disabled layer</button>
        </form>
        {layers.length === 0 ? <p className="cal-muted">No layers are configured.</p> : <ul className="cal-layer-list">
          {layers.map(layer => <li key={layer.id}>
            <div><strong>{layer.display_label}</strong><small>{layer.layer_key} · {layer.source_module}</small></div>
            <label className="cal-toggle"><input type="checkbox" checked={layer.is_enabled} onChange={() => void toggleLayer(layer)} disabled={loading} /><span>{layer.is_enabled ? 'Enabled' : 'Disabled'}</span></label>
          </li>)}
        </ul>}
      </section>
      <section className="cal-card">
        <h3>Private saved views</h3>
        <p className="cal-muted">Views are visible only to the signed-in member. Location IDs are filters; source modules still enforce access.</p>
        <form className="cal-view-form" onSubmit={saveView}>
          <label>View name<input value={viewName} onChange={event => setViewName(event.target.value)} required maxLength={80} placeholder="My market deadlines" /></label>
          <label>Location IDs <span>(optional UUIDs, comma or line separated)</span><textarea value={locationIdsText} onChange={event => setLocationIdsText(event.target.value)} rows={2} placeholder="Canonical location UUIDs" /></label>
          <fieldset><legend>Included layers</legend>
            {activeLayers.length === 0 ? <span className="cal-muted">No enabled layers</span> : activeLayers.map(layer => <label key={layer.id} className="cal-check"><input type="checkbox" checked={selectedLayers.includes(layer.layer_key)} onChange={event => setSelectedLayers(current => event.target.checked ? [...current, layer.layer_key] : current.filter(key => key !== layer.layer_key))} />{layer.display_label}</label>)}
          </fieldset>
          <button className="cal-primary" type="submit" disabled={loading}><Save size={16} />Save private view</button>
        </form>
        <div className="cal-view-open">
          <label>Open saved view<select value={selectedView} onChange={event => {
            const nextId = event.target.value
            setSelectedView(nextId)
            const saved = views.find(view => view.id === nextId)
            setSelectedLayers(saved?.filters.selected_layer_keys ?? [])
            setLocationIdsText(saved?.filters.location_ids.join('\n') ?? '')
          }}><option value="">All enabled layers</option>{views.map(view => <option key={view.id} value={view.id}>{view.view_name}</option>)}</select></label>
          <label>From<input value={rangeStart} onChange={event => setRangeStart(event.target.value)} placeholder="YYYY-MM-DD or RFC 3339 timestamp" /></label>
          <label>To<input value={rangeEnd} onChange={event => setRangeEnd(event.target.value)} placeholder="YYYY-MM-DD or RFC 3339 timestamp" /></label>
          <button className="cal-primary" onClick={() => void openView()} disabled={loading}><CalendarDays size={16} />Load events</button>
        </div>
        <p className="cal-help">Date-only ranges stay as dates. Timed ranges need an explicit UTC offset. Times are shown as returned by the source; no display timezone conversion is applied here.</p>
      </section>
      <section className="cal-card">
        <h3>Events</h3>
        {events.length === 0 ? <p className="cal-muted">No authorized events in this view. An unavailable enabled source is reported as an error.</p> : <ul className="cal-events">
          {events.map(event => <li key={`${event.source_module}:${event.source_record_type}:${event.source_record_id}:${event.source_event_key}`}>
            <div><strong>{event.title}</strong><small>{event.event_type} · {event.layer_key} · {event.source_revision}</small><time>{event.time_kind === 'all_day' ? `${event.start_date} – ${event.end_date_exclusive} (end exclusive)` : `${event.starts_at} – ${event.ends_at}`}</time></div>
            {event.blocks_availability && <span className="cal-blocks">Blocks availability</span>}
          </li>)}
        </ul>}
      </section>
      <p className="cal-footnote">Signed in as {business.email} · {business.role}. Permissions are enforced by FastAPI and PostgreSQL, not by these controls.</p>
    </div>
  )
}
