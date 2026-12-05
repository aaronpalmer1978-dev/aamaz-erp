
import { useEffect, useState, type FormEvent } from 'react'
import { Save, RefreshCw, ShieldAlert } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { BusinessContext } from './AuthGate'
import './BusinessSettings.css'

type SettingsRecord = {
  business_id: string
  legal_name: string
  trading_name: string | null
  country_code: string
  currency_code: string
  timezone: string
  abn: string | null
  contact_email: string | null
  contact_phone: string | null
  website: string | null
  address_line_1: string | null
  address_line_2: string | null
  suburb: string | null
  state_region: string | null
  postcode: string | null
  gst_registered: boolean
  registration_status: string | null
  registration_effective_from: string | null
  tax_collection_enabled: boolean
  invoice_prefix: string
  invoice_due_days: number
  invoice_notes: string | null
}

type EditableKey = Exclude<keyof SettingsRecord, 'business_id'>

const textFields: {
  key: EditableKey
  label: string
  placeholder?: string
}[] = [
  { key: 'abn', label: 'ABN', placeholder: '11 digits' },
  { key: 'contact_email', label: 'Business email' },
  { key: 'contact_phone', label: 'Phone' },
  { key: 'website', label: 'Website' },
  { key: 'address_line_1', label: 'Address line 1' },
  { key: 'address_line_2', label: 'Address line 2' },
  { key: 'suburb', label: 'Suburb' },
  { key: 'state_region', label: 'State / region' },
  { key: 'postcode', label: 'Postcode' }
]

const API_BASE = import.meta.env.VITE_API_BASE_URL?.trim() || 'http://127.0.0.1:8000'

async function apiRequest(
  businessId: string,
  method: 'GET' | 'PATCH',
  payload?: object
): Promise<SettingsRecord> {
  const { data, error } = await supabase.auth.getSession()

  if (error || !data.session?.access_token) {
    throw new Error('Session expired. Sign in again.')
  }

  const response = await fetch(
    `${API_BASE}/api/business/${encodeURIComponent(businessId)}/profile`,
    {
      method,
      headers: {
        Authorization: `Bearer ${data.session.access_token}`,
        ...(payload
          ? { 'Content-Type': 'application/json' }
          : {})
      },
      ...(payload
        ? { body: JSON.stringify(payload) }
        : {})
    }
  )

  if (!response.ok) {
    let detail = `Request failed (HTTP ${response.status}).`

    try {
      const body = await response.json()
      if (typeof body.detail === 'string') {
        detail = body.detail
      }
    } catch {
      // Retain HTTP status message
    }

    throw new Error(detail)
  }

  return (await response.json()) as SettingsRecord
}

export default function BusinessSettings({
  business
}: {
  business: BusinessContext
}) {
  const [form, setForm] = useState<SettingsRecord | null>(null)
  const [original, setOriginal] = useState<SettingsRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const canEdit = ['owner', 'admin'].includes(
    business.role.toLowerCase()
  )

  async function load() {
    setLoading(true)
    setError('')
    setSuccess('')

    try {
      const data = await apiRequest(business.id, 'GET')
      setForm(data)
      setOriginal(data)
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Unable to load business settings.'
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let mounted = true

    setLoading(true)
    setForm(null)
    setOriginal(null)

    void apiRequest(business.id, 'GET')
      .then(data => {
        if (mounted) {
          setForm(data)
          setOriginal(data)
        }
      })
      .catch(caught => {
        if (mounted) {
          setError(
            caught instanceof Error
              ? caught.message
              : 'Unable to load settings.'
          )
        }
      })
      .finally(() => {
        if (mounted) setLoading(false)
      })

    return () => {
      mounted = false
    }
  }, [business.id])

  function change(
    key: EditableKey,
    value: string | boolean | number | null
  ) {
    setForm(current =>
      current
        ? { ...current, [key]: value }
        : current
    )
    setSuccess('')
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!form || !original || !canEdit || saving) {
      return
    }

    setError('')
    setSuccess('')

    const changes: Record<string, unknown> = {}

    for (const key of Object.keys(form) as (keyof SettingsRecord)[]) {
      if (
        key !== 'business_id' &&
        form[key] !== original[key]
      ) {
        changes[key] = form[key]
      }
    }

    if (Object.keys(changes).length === 0) {
      setSuccess('No changes to save.')
      return
    }

    setSaving(true)

    try {
      await apiRequest(business.id, 'PATCH', changes)

      const updated = await apiRequest(business.id, 'GET')

      setForm(updated)
      setOriginal(updated)
      setSuccess('Business settings saved successfully.')
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Unable to save settings.'
      )
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="bs-card" role="status">
        Loading business settings…
      </div>
    )
  }

  if (!form) {
    return (
      <div className="bs-card">
        <p role="alert" className="bs-error">
          {error || 'Business settings unavailable.'}
        </p>
        <button
          type="button"
          onClick={() => void load()}
        >
          Try again
        </button>
      </div>
    )
  }

  return (
    <form
      className="bs-layout"
      onSubmit={event => void save(event)}
    >
      <div className="bs-header">
        <div>
          <h2>Business Settings</h2>
          <p>
            Configuration for {business.name}.
            Currency: {form.currency_code} · Timezone: {form.timezone}
          </p>
        </div>

        <button
          type="button"
          className="bs-secondary"
          onClick={() => void load()}
          disabled={saving}
        >
          <RefreshCw size={16} />
          Reload
        </button>
      </div>

      {!canEdit && (
        <p className="bs-info">
          <ShieldAlert size={17} />
          Your {business.role} role has read-only access.
          Only owners and admins can save changes.
        </p>
      )}

      {error && (
        <p className="bs-error" role="alert">
          {error}
        </p>
      )}

      {success && (
        <p className="bs-success" role="status">
          {success}
        </p>
      )}

      <section className="bs-card">
        <h3>Business identity</h3>

        <div className="bs-grid">
          <label className="bs-field">
            <span>Legal name</span>
            <input value={form.legal_name} required maxLength={200} disabled={!canEdit || saving}
              onChange={event => change('legal_name', event.target.value)} />
          </label>
          <label className="bs-field">
            <span>Trading name</span>
            <input value={form.trading_name ?? ''} maxLength={200} disabled={!canEdit || saving}
              onChange={event => change('trading_name', event.target.value || null)} />
          </label>
          <label className="bs-field">
            <span>Country</span>
            <input value={form.country_code} disabled readOnly />
          </label>
          <label className="bs-field">
            <span>Currency</span>
            <input value={form.currency_code} disabled readOnly />
          </label>
          <label className="bs-field bs-wide">
            <span>Timezone</span>
            <input value={form.timezone} maxLength={100} disabled={!canEdit || saving}
              onChange={event => change('timezone', event.target.value)} />
          </label>
        </div>
      </section>

      <section className="bs-card">
        <h3>Business contact & address</h3>

        <div className="bs-grid">
          {textFields.map(({ key, label, placeholder }) => (
            <label key={key} className="bs-field">
              <span>{label}</span>

              <input
                type={
                  key === 'contact_email'
                    ? 'email'
                    : key === 'website'
                      ? 'url'
                      : 'text'
                }
                placeholder={placeholder || ''}
                value={String(form[key] ?? '')}
                disabled={!canEdit || saving}
                onChange={event =>
                  change(
                    key,
                    event.target.value.trim() === ''
                      ? null
                      : event.target.value
                  )
                }
              />
            </label>
          ))}
        </div>
      </section>

      <section className="bs-card">
        <h3>GST & invoicing</h3>

        <div className="bs-grid">
          <div className="bs-field">
            <span>GST registration status</span>
            <input value={form.registration_status?.replaceAll('_', ' ') || 'Not configured'} disabled readOnly />
          </div>
          <div className="bs-field">
            <span>GST registration effective date</span>
            <input value={form.registration_effective_from || 'Not recorded'} disabled readOnly />
          </div>
          <p className="bs-info bs-wide">
            Tax collection is {form.tax_collection_enabled ? 'enabled by an authorised tax workflow' : 'not enabled'}. A registration status alone never activates tax collection.
          </p>
          <p className="bs-info bs-wide">
            GST registration details and activation are controlled by the tax compliance workflow. These profile fields do not calculate GST or post accounting.
          </p>

          <label className="bs-field">
            <span>Invoice prefix</span>
            <input
              value={form.invoice_prefix ?? ''}
              maxLength={20}
              required
              disabled={!canEdit || saving}
              onChange={event =>
                change('invoice_prefix', event.target.value)
              }
            />
          </label>

          <label className="bs-field">
            <span>Invoice payment terms (days)</span>
            <input
              type="number"
              min="0"
            max="365"
              step="1"
              value={form.invoice_due_days}
              disabled={!canEdit || saving}
              onChange={event =>
                change(
                  'invoice_due_days',
                  Number(event.target.value)
                )
              }
            />
          </label>

          <label className="bs-field bs-wide">
            <span>Default invoice notes</span>
            <textarea
              rows={3}
              value={form.invoice_notes ?? ''}
              disabled={!canEdit || saving}
              onChange={event =>
                change('invoice_notes', event.target.value || null)
              }
            />
          </label>
        </div>
      </section>

      {canEdit && (
        <div className="bs-actions">
          <button
            type="submit"
            className="bs-save"
            disabled={saving}
          >
            <Save size={17} />
            {saving
              ? 'Saving…'
              : 'Save business settings'}
          </button>
        </div>
      )}
    </form>
  )
}
