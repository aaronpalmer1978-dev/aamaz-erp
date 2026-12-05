import { useRef, useState, type FormEvent } from 'react'
import { Building2, Save } from 'lucide-react'
import { supabase } from '../lib/supabase'

const API_BASE = import.meta.env.VITE_API_BASE_URL?.trim() || 'http://127.0.0.1:8000'
const AU_STATES = ['ACT', 'NSW', 'NT', 'QLD', 'SA', 'TAS', 'VIC', 'WA']

type SetupForm = {
  legal_name: string
  trading_name: string
  abn: string
  contact_email: string
  contact_phone: string
  website: string
  address_line_1: string
  address_line_2: string
  suburb: string
  state_region: string
  postcode: string
  country_code: string
  currency_code: string
  timezone: string
  registration_status: string
  registration_effective_from: string
}

const initialForm: SetupForm = {
  legal_name: '', trading_name: '', abn: '', contact_email: '', contact_phone: '',
  website: '', address_line_1: '', address_line_2: '', suburb: '', state_region: '',
  postcode: '', country_code: 'AU', currency_code: 'AUD', timezone: 'Australia/Perth',
  registration_status: '', registration_effective_from: '',
}

type CreatedBusiness = { id: string; name: string; role: string; email: string }

export default function BusinessSetup({
  email,
  onCreated,
}: {
  email: string
  onCreated: (business: CreatedBusiness) => void
}) {
  const [form, setForm] = useState(initialForm)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const idempotencyKey = useRef(crypto.randomUUID())

  function change(key: keyof SetupForm, value: string) {
    setForm(current => ({
      ...current,
      [key]: key === 'country_code' || key === 'currency_code' ? value.toUpperCase() : value,
      ...(key === 'country_code' && value.toUpperCase() !== 'AU'
        ? { registration_status: '', registration_effective_from: '', abn: '' }
        : {}),
    }))
    setError('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    setError('')
    try {
      const { data, error: sessionError } = await supabase.auth.getSession()
      const token = data.session?.access_token
      if (sessionError || !token) throw new Error('Your sign-in session has expired. Sign in again.')

      const response = await fetch(`${API_BASE}/api/onboarding/business`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          idempotency_key: idempotencyKey.current,
          trading_name: form.trading_name || null,
          abn: form.abn || null,
          contact_email: form.contact_email || null,
          contact_phone: form.contact_phone || null,
          website: form.website || null,
          address_line_1: form.address_line_1 || null,
          address_line_2: form.address_line_2 || null,
          suburb: form.suburb || null,
          state_region: form.state_region || null,
          postcode: form.postcode || null,
          registration_status: form.country_code === 'AU' ? form.registration_status || null : null,
          registration_effective_from: form.registration_status === 'registered'
            ? form.registration_effective_from || null
            : null,
        }),
      })
      if (!response.ok) {
        let detail = `Business setup failed (HTTP ${response.status}).`
        try {
          const body = await response.json()
          if (typeof body.detail === 'string') detail = body.detail
        } catch { /* Keep generic response. */ }
        throw new Error(detail)
      }
      const result = await response.json()
      if (typeof result.business_id !== 'string' || result.role !== 'owner') {
        throw new Error('The business setup response could not be verified.')
      }
      onCreated({
        id: result.business_id,
        name: typeof result.business_name === 'string' ? result.business_name : form.legal_name,
        role: result.role,
        email,
      })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to save business setup.')
    } finally {
      setSaving(false)
    }
  }

  const isAustralia = form.country_code === 'AU'

  return (
    <div className="auth-screen">
      <form className="auth-card setup-card" onSubmit={event => void submit(event)}>
        <div className="auth-logo">A</div>
        <h1>AAMAZ ERP</h1>
        <p className="auth-subtitle">Local first-business setup</p>
        <div className="auth-divider" />
        <div className="auth-heading"><Building2 size={21} /><h2>Business details</h2></div>
        <p className="auth-message">
          This creates the first business for the signed-in account. Details are sent to the local MarketNexa API and are not saved in the browser.
        </p>
        <div className="setup-grid">
          <label>Legal business name<input required maxLength={200} value={form.legal_name} onChange={e => change('legal_name', e.target.value)} /></label>
          <label>Trading name<input maxLength={200} value={form.trading_name} onChange={e => change('trading_name', e.target.value)} /></label>
          <label>Country code<input required maxLength={2} pattern="[A-Z]{2}" value={form.country_code} onChange={e => change('country_code', e.target.value)} /></label>
          <label>Currency code<input required maxLength={3} pattern="[A-Z]{3}" value={form.currency_code} onChange={e => change('currency_code', e.target.value)} /></label>
          <label>Timezone<input required maxLength={100} value={form.timezone} onChange={e => change('timezone', e.target.value)} /></label>
          <label>ABN (Australian businesses)<input inputMode="numeric" maxLength={11} value={form.abn} onChange={e => change('abn', e.target.value.replace(/\D/g, ''))} /></label>
          <label>Business email<input type="email" maxLength={254} value={form.contact_email} onChange={e => change('contact_email', e.target.value)} /></label>
          <label>Phone<input maxLength={40} value={form.contact_phone} onChange={e => change('contact_phone', e.target.value)} /></label>
          <label>Website<input type="url" maxLength={500} value={form.website} onChange={e => change('website', e.target.value)} /></label>
          <label>Address line 1<input maxLength={200} value={form.address_line_1} onChange={e => change('address_line_1', e.target.value)} /></label>
          <label>Address line 2<input maxLength={200} value={form.address_line_2} onChange={e => change('address_line_2', e.target.value)} /></label>
          <label>Suburb<input maxLength={100} value={form.suburb} onChange={e => change('suburb', e.target.value)} /></label>
          <label>{isAustralia ? 'State / territory' : 'State / region'}
            {isAustralia ? (
              <select value={form.state_region} onChange={e => change('state_region', e.target.value)}>
                <option value="">Select…</option>
                {AU_STATES.map(state => <option key={state} value={state}>{state}</option>)}
              </select>
            ) : <input maxLength={100} value={form.state_region} onChange={e => change('state_region', e.target.value)} />}
          </label>
          <label>Postcode<input maxLength={12} value={form.postcode} onChange={e => change('postcode', e.target.value)} /></label>
          {isAustralia && <>
            <label>GST registration status
              <select required value={form.registration_status} onChange={e => change('registration_status', e.target.value)}>
                <option value="">Confirm status…</option>
                <option value="not_registered">Not registered</option>
                <option value="registered">Registered</option>
                <option value="application_pending">Application pending</option>
                <option value="unknown">Unknown</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </label>
            {form.registration_status === 'registered' && <label>Confirmed effective date<input required type="date" value={form.registration_effective_from} onChange={e => change('registration_effective_from', e.target.value)} /></label>}
            <p className="auth-message setup-note">
              Recording a registration status does not verify it or enable GST collection. Tax activation remains separately controlled.
            </p>
          </>}
        </div>
        {error && <div className="auth-error" role="alert">{error}</div>}
        <button className="auth-button" type="submit" disabled={saving}>
          <Save size={17} />{saving ? 'Saving business…' : 'Save business and continue'}
        </button>
        <small className="auth-version">Owner setup · Local development environment</small>
      </form>
    </div>
  )
}
