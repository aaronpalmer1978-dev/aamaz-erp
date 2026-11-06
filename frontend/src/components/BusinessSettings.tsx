
import { useEffect, useState, type FormEvent } from 'react'
import { Save, RefreshCw, ShieldAlert } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { BusinessContext } from './AuthGate'
import './BusinessSettings.css'

type SettingsRecord = {
  business_id: string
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
  gst_rate: number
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

const API_BASE = 'http://127.0.0.1:8000'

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
    `${API_BASE}/api/business/${encodeURIComponent(businessId)}/settings`,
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
            Currency: AUD · Timezone: Australia/Perth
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
          <label className="bs-field bs-check">
            <input
              type="checkbox"
              checked={form.gst_registered}
              disabled={!canEdit || saving}
              onChange={event =>
                change('gst_registered', event.target.checked)
              }
            />
            <span>Registered for GST</span>
          </label>

          <label className="bs-field">
            <span>GST rate (%)</span>
            <input
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={Number((form.gst_rate * 100).toFixed(4))}
              disabled={!canEdit || saving}
              onChange={event =>
                change('gst_rate', Number(event.target.value) / 100)
              }
            />
          </label>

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
              max="3650"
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
