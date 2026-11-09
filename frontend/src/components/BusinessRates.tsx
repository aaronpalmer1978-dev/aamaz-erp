import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Clock3, RefreshCw, Save, ShieldAlert } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { listDemoRates, saveDemoRate } from '../lib/demoStore'
import type { BusinessContext } from './AuthGate'
import './BusinessRates.css'

type RateKey =
  | 'gst.taxable'
  | 'material.pla'
  | 'material.petg'
  | 'material.tpu'
  | 'material.abs'
  | 'electricity.tariff'
  | 'printer.power'
  | 'labour.hourly'

type RateVersion = {
  id: string
  business_id: string
  rate_key: RateKey
  rate_value: string
  rate_unit: string
  effective_on: string
  reason: string
  supersedes_rate_id: string | null
  created_by: string | null
  created_at: string
}

type RateDefinition = { key: RateKey; label: string; unit: string; description: string }

const RATE_DEFINITIONS: RateDefinition[] = [
  { key: 'gst.taxable', label: 'GST on taxable supplies', unit: '%', description: 'Stored as a fraction for applicable taxable supplies only.' },
  { key: 'material.pla', label: 'PLA filament estimate', unit: 'AUD/kg', description: 'Estimated material cost; not a purchase price or stock valuation.' },
  { key: 'material.petg', label: 'PETG filament estimate', unit: 'AUD/kg', description: 'Estimated material cost; not a purchase price or stock valuation.' },
  { key: 'material.tpu', label: 'TPU filament estimate', unit: 'AUD/kg', description: 'Estimated material cost; not a purchase price or stock valuation.' },
  { key: 'material.abs', label: 'ABS filament estimate', unit: 'AUD/kg', description: 'Estimated material cost; not a purchase price or stock valuation.' },
  { key: 'electricity.tariff', label: 'Electricity estimate', unit: 'AUD/kWh', description: 'Estimated tariff; it does not create an expense or journal.' },
  { key: 'printer.power', label: 'Printer power estimate', unit: 'kW', description: 'Estimated printer draw used only by future cost estimates.' },
  { key: 'labour.hourly', label: 'Optional labour estimate', unit: 'AUD/hour', description: 'Optional labour rate; straight printing may exclude labour.' },
]

const API_BASE = 'http://127.0.0.1:8000'
const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true'
const PAGE_SIZE = 500
const DECIMAL_INPUT = /^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/
const GST_PERCENT_INPUT = /^(?:0|[1-9][0-9]{0,2})(?:\.[0-9]{1,4})?$/

function localToday() {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

function cleanDecimal(value: string) {
  const [wholePart, fractionPart = ''] = value.split('.')
  const whole = wholePart.replace(/^0+(?=\d)/, '') || '0'
  const fraction = fractionPart.replace(/0+$/, '')
  return fraction ? `${whole}.${fraction}` : whole
}

function decimalAtMost(value: string, maximum: string) {
  const [valueWhole, valueFraction = ''] = value.split('.')
  const [maximumWhole, maximumFraction = ''] = maximum.split('.')
  if (valueWhole.length !== maximumWhole.length) return valueWhole.length < maximumWhole.length
  if (valueWhole !== maximumWhole) return valueWhole < maximumWhole
  const digits = Math.max(valueFraction.length, maximumFraction.length)
  return valueFraction.padEnd(digits, '0') <= maximumFraction.padEnd(digits, '0')
}

function shiftDecimal(value: string, places: number) {
  const [whole, fraction = ''] = value.split('.')
  const digits = `${whole}${fraction}`
  const index = whole.length + places
  if (index <= 0) return cleanDecimal(`0.${'0'.repeat(-index)}${digits}`)
  if (index >= digits.length) return cleanDecimal(`${digits}${'0'.repeat(index - digits.length)}`)
  return cleanDecimal(`${digits.slice(0, index)}.${digits.slice(index)}`)
}

function displayedValue(rate: RateVersion) {
  return rate.rate_key === 'gst.taxable' ? shiftDecimal(rate.rate_value, 2) : rate.rate_value
}

function apiValue(rateKey: RateKey, value: string) {
  return rateKey === 'gst.taxable' ? shiftDecimal(value, -2) : cleanDecimal(value)
}

function findDefinition(rateKey: RateKey) {
  return RATE_DEFINITIONS.find(definition => definition.key === rateKey)!
}

async function accessToken() {
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session?.access_token) throw new Error('Session expired. Sign in again.')
  return data.session.access_token
}

async function readRatePage(businessId: string, token: string, offset: number) {
  const response = await fetch(
    `${API_BASE}/api/business/${encodeURIComponent(businessId)}/rates?limit=${PAGE_SIZE}&offset=${offset}`,
    { headers: { Authorization: `Bearer ${token}` } },
  )
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { detail?: string } | null
    throw new Error(body?.detail || `Unable to load rates (HTTP ${response.status}).`)
  }
  return await response.json() as { rate_versions: RateVersion[] }
}

async function readAllRates(businessId: string) {
  if (DEMO_MODE) return listDemoRates()
  const token = await accessToken()
  const result: RateVersion[] = []
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const page = await readRatePage(businessId, token, offset)
    if (!Array.isArray(page.rate_versions)) throw new Error('Rate service returned an invalid response.')
    result.push(...page.rate_versions)
    if (page.rate_versions.length < PAGE_SIZE) return result
  }
}

export default function BusinessRates({ business }: { business: BusinessContext }) {
  const [versions, setVersions] = useState<RateVersion[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [rateKey, setRateKey] = useState<RateKey>('gst.taxable')
  const [rateInput, setRateInput] = useState('')
  const [effectiveOn, setEffectiveOn] = useState(localToday())
  const [reason, setReason] = useState('')
  const [correctionId, setCorrectionId] = useState<string | null>(null)
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null)

  const canEdit = ['owner', 'admin'].includes(business.role.toLowerCase())
  const today = localToday()
  const supersededIds = useMemo(
    () => new Set(versions.flatMap(version => version.supersedes_rate_id ? [version.supersedes_rate_id] : [])),
    [versions],
  )
  const latestEffective = useMemo(() => {
    const current = new Map<RateKey, RateVersion>()
    for (const version of versions) {
      if (version.effective_on > today || supersededIds.has(version.id)) continue
      const previous = current.get(version.rate_key)
      if (!previous || version.effective_on > previous.effective_on
        || (version.effective_on === previous.effective_on && version.created_at > previous.created_at)) {
        current.set(version.rate_key, version)
      }
    }
    return current
  }, [supersededIds, today, versions])

  async function refresh() {
    setVersions(await readAllRates(business.id))
  }

  useEffect(() => {
    let active = true
    void readAllRates(business.id)
      .then(rows => { if (active) setVersions(rows) })
      .catch(caught => {
        if (active) setError(caught instanceof Error ? caught.message : 'Unable to load rate history.')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [business.id])

  function changeForm(change: () => void) {
    change()
    setIdempotencyKey(null)
    setError('')
    setSuccess('')
  }

  function startCorrection(version: RateVersion) {
    setRateKey(version.rate_key)
    setRateInput(displayedValue(version))
    setEffectiveOn(version.effective_on)
    setReason(`Correction: ${version.reason}`.slice(0, 500))
    setCorrectionId(version.id)
    setIdempotencyKey(null)
    setError('')
    setSuccess('')
    document.getElementById('business-rate-editor')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canEdit || saving) return
    const valueValid = rateKey === 'gst.taxable'
      ? GST_PERCENT_INPUT.test(rateInput) && decimalAtMost(rateInput, '100')
      : DECIMAL_INPUT.test(rateInput)
    if (!valueValid) {
      setError(rateKey === 'gst.taxable'
        ? 'Enter a GST percentage from 0 to 100 with up to four decimal places.'
        : 'Enter a non-negative decimal with up to six decimal places.')
      return
    }
    const requestKey = idempotencyKey ?? crypto.randomUUID()
    setIdempotencyKey(requestKey)
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const payload = {
          rate_key: rateKey,
          rate_value: apiValue(rateKey, rateInput),
          effective_on: effectiveOn,
          reason: reason.trim(),
          idempotency_key: requestKey,
          supersedes_rate_id: correctionId,
      }
      if (DEMO_MODE) {
        saveDemoRate(payload)
      } else {
        const token = await accessToken()
        const response = await fetch(`${API_BASE}/api/business/${encodeURIComponent(business.id)}/rates`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        if (!response.ok) {
          const body = await response.json().catch(() => null) as { detail?: string } | null
          throw new Error(body?.detail || `Unable to save rate (HTTP ${response.status}).`)
        }
      }
      setIdempotencyKey(null)
      setRateInput('')
      setReason('')
      setCorrectionId(null)
      setSuccess('Rate version saved. It will only affect future estimates after its effective date.')
      try {
        await refresh()
      } catch {
        setError('Rate saved, but the history could not be refreshed. Use Reload to verify the saved version.')
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to save rate version.')
    } finally {
      setSaving(false)
    }
  }

  const definition = findDefinition(rateKey)
  const inputValid = rateKey === 'gst.taxable'
    ? GST_PERCENT_INPUT.test(rateInput) && decimalAtMost(rateInput || '0', '100')
    : DECIMAL_INPUT.test(rateInput)

  return (
    <div className="rates-layout">
      <header className="rates-header">
        <div>
          <p className="rates-eyebrow">BUSINESS CONFIGURATION / NON-POSTING</p>
          <h2>Rates &amp; assumptions</h2>
          <p>Review the active assumptions and schedule new values for future dates.</p>
        </div>
        <button type="button" className="rates-secondary" onClick={() => void refresh().catch(caught => setError(caught instanceof Error ? caught.message : 'Unable to reload rates.'))} disabled={loading || saving}>
          <RefreshCw size={16} /> Reload
        </button>
      </header>

      {!canEdit && <p className="rates-notice"><ShieldAlert size={17} /> Your {business.role} role can view rate history. Only owners and admins can add versions.</p>}
      <div className="rates-notice" role="note">
        These values are versioned configuration only. GST classifications remain separate: taxable, GST-free, input-taxed and out-of-scope. The rate applies only to taxable supplies. No tax, invoice, inventory valuation, COGS or ledger posting uses these values yet.
      </div>
      {DEMO_MODE && <div className="rates-notice" role="status">Synthetic demo values only. Rate changes and history are saved in this browser, not in a business database.</div>}
      {error && <p className="rates-message rates-error" role="alert">{error}</p>}
      {success && <p className="rates-message rates-success" role="status">{success}</p>}

      <section className="rates-current" aria-labelledby="rates-current-title">
        <div className="rates-section-heading"><div><h3 id="rates-current-title">Effective today</h3><span>Based on versions effective {today}</span></div><Clock3 size={18} /></div>
        {loading ? <p className="rates-muted" role="status">Loading rate history…</p> : (
          <div className="rates-current-grid">
            {RATE_DEFINITIONS.map(item => {
              const version = latestEffective.get(item.key)
              return <article className="rates-current-card" key={item.key}>
                <span>{item.label}</span>
                <strong>{version ? `${displayedValue(version)} ${item.unit}` : 'Not configured'}</strong>
                {version && <small>Effective since {version.effective_on}</small>}
              </article>
            })}
          </div>
        )}
      </section>

      {canEdit && <form id="business-rate-editor" className="rates-editor" onSubmit={event => void submit(event)}>
        <div className="rates-section-heading"><div><h3>{correctionId ? 'Correct an existing version' : 'Add a rate version'}</h3><span>Previous records stay in history; changes are append-only.</span></div></div>
        <div className="rates-form-grid">
          <label className="rates-field rates-wide">
            <span>Rate to change</span>
            <select value={rateKey} disabled={saving || Boolean(correctionId)} onChange={event => changeForm(() => { setRateKey(event.target.value as RateKey); setRateInput(''); setCorrectionId(null) })}>
              {RATE_DEFINITIONS.map(item => <option value={item.key} key={item.key}>{item.label}</option>)}
            </select>
            <small>{definition.description}</small>
          </label>
          <label className="rates-field">
            <span>New value ({definition.unit})</span>
            <input type="text" inputMode="decimal" value={rateInput} placeholder={rateKey === 'gst.taxable' ? '10' : '0.00'} disabled={saving} aria-invalid={rateInput.length > 0 && !inputValid} onChange={event => changeForm(() => setRateInput(event.target.value.trim()))} />
            {rateKey === 'gst.taxable' && <small>Enter the percentage, for example 10 for 10%.</small>}
          </label>
          <label className="rates-field">
            <span>Effective from</span>
            <input type="date" min={today} value={effectiveOn} disabled={saving || Boolean(correctionId)} required onChange={event => changeForm(() => setEffectiveOn(event.target.value))} />
          </label>
          <label className="rates-field rates-wide">
            <span>Reason for change</span>
            <textarea value={reason} maxLength={500} rows={2} disabled={saving} required onChange={event => changeForm(() => setReason(event.target.value))} placeholder="For example: updated electricity plan from next billing cycle" />
          </label>
        </div>
        {correctionId && <p className="rates-correction-note">This new record corrects version {correctionId}. The original remains in the audit history.</p>}
        <div className="rates-editor-actions">
          {correctionId && <button type="button" className="rates-secondary" disabled={saving} onClick={() => { setCorrectionId(null); setRateInput(''); setReason(''); setEffectiveOn(today); setIdempotencyKey(null) }}>Cancel correction</button>}
          <button type="submit" className="rates-primary" disabled={saving || !rateInput || !effectiveOn || reason.trim().length < 3 || !inputValid}>
            <Save size={16} /> {saving ? 'Saving…' : correctionId ? 'Save correction' : 'Save new version'}
          </button>
        </div>
      </form>}

      <section className="rates-history" aria-labelledby="rates-history-title">
        <div className="rates-section-heading"><div><h3 id="rates-history-title">Version history</h3><span>{versions.length} records · changes are recorded in the business audit log</span></div></div>
        {loading ? <p className="rates-muted">Loading…</p> : versions.length === 0 ? <p className="rates-muted">No rate history was found for this business.</p> : (
          <div className="rates-table-scroll">
            <table className="rates-table">
              <thead><tr><th>Assumption</th><th>Value</th><th>Effective date</th><th>Status</th><th>Reason</th>{canEdit && <th>Action</th>}</tr></thead>
              <tbody>{versions.map(version => {
                const item = findDefinition(version.rate_key)
                const isSuperseded = supersededIds.has(version.id)
                const state = isSuperseded ? 'Superseded' : version.effective_on > today ? 'Scheduled' : latestEffective.get(version.rate_key)?.id === version.id ? 'Current' : 'Previous'
                const canCorrect = canEdit && !isSuperseded && version.effective_on >= today
                return <tr key={version.id}>
                  <td><strong>{item.label}</strong><small>{version.rate_key}</small></td>
                  <td>{displayedValue(version)} {item.unit}</td>
                  <td>{version.effective_on}</td>
                  <td><span className={`rates-status ${state.toLowerCase()}`}>{state}</span></td>
                  <td>{version.reason}</td>
                  {canEdit && <td>{canCorrect ? <button type="button" className="rates-correct" onClick={() => startCorrection(version)}>Correct</button> : '—'}</td>}
                </tr>
              })}</tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
