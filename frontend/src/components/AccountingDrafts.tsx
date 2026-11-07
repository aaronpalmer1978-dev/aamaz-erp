import { useCallback, useEffect, useState } from 'react'
import { Ban, Plus, Save, X } from 'lucide-react'
import type { BusinessContext } from './AuthGate'
import { supabase } from '../lib/supabase'
import './AccountingDrafts.css'

type AccountType = 'asset' | 'liability' | 'equity' | 'revenue' | 'expense'
type Account = { id: string; account_code: string; account_name: string; account_type: AccountType; created_at: string }
type DraftSummary = {
  id: string; status: 'draft' | 'voided'; created_at: string; revision: number; version_id: string
  journal_date: string; memo: string; external_reference: string | null; currency_code: string
  line_count: number; total_debits: string; total_credits: string
}
type SavedLine = {
  line_number: number; account_id: string; account_code: string; account_name: string
  description: string | null; debit_amount: string; credit_amount: string
}
type Version = {
  id: string; revision: number; journal_date: string; memo: string; external_reference: string | null
  currency_code: string; total_debits: string; total_credits: string; created_at: string; lines: SavedLine[]
}
type DraftDetail = { id: string; status: 'draft' | 'voided'; voided_at: string | null; void_reason: string | null; versions: Version[] }
type StateResponse = { accounts: Account[]; drafts: DraftSummary[] }
type DraftLine = { account_id: string; description: string; debit_amount: string; credit_amount: string }

const BASE = 'http://127.0.0.1:8000'
const AMOUNT = /^(0|[1-9][0-9]{0,15})(\.[0-9]{1,2})?$/
const emptyLine = (): DraftLine => ({ account_id: '', description: '', debit_amount: '0.00', credit_amount: '0.00' })

async function api<T>(path: string, body?: unknown): Promise<T> {
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session) throw new Error('Your session has expired. Please sign in again.')
  const response = await fetch(BASE + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: 'Bearer ' + data.session.access_token,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  const result = await response.json().catch(() => ({})) as { detail?: string }
  if (!response.ok) throw new Error(result.detail ?? 'Request failed (' + response.status + ')')
  return result as T
}

function cents(value: string): bigint {
  if (!AMOUNT.test(value)) throw new Error('Enter amounts as decimal strings with no more than two decimal places.')
  const [whole, fraction = ''] = value.split('.')
  return BigInt(whole) * 100n + BigInt((fraction + '00').slice(0, 2))
}

export default function AccountingDrafts({ business }: { business: BusinessContext }) {
  const root = `/api/business/${business.id}/accounting`
  const canManage = business.role === 'owner'
  const [accounts, setAccounts] = useState<Account[]>([])
  const [drafts, setDrafts] = useState<DraftSummary[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [detail, setDetail] = useState<DraftDetail | null>(null)
  const [lines, setLines] = useState<DraftLine[]>([emptyLine(), emptyLine()])
  const [memo, setMemo] = useState('')
  const [journalDate, setJournalDate] = useState('')
  const [reference, setReference] = useState('')
  const [accountCode, setAccountCode] = useState('')
  const [accountName, setAccountName] = useState('')
  const [accountType, setAccountType] = useState<AccountType>('asset')
  const [voidReason, setVoidReason] = useState('')
  const [debitTotal, setDebitTotal] = useState('0.00')
  const [creditTotal, setCreditTotal] = useState('0.00')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadState = useCallback(async () => {
    const result = await api<StateResponse>(root + '/state')
    setAccounts(result.accounts)
    setDrafts(result.drafts)
  }, [root])

  useEffect(() => {
    let active = true
    api<StateResponse>(root + '/state')
      .then(result => {
        if (active) { setAccounts(result.accounts); setDrafts(result.drafts); setError('') }
      })
      .catch(caught => { if (active) setError(caught instanceof Error ? caught.message : 'Unable to load accounting drafts') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [root])

  function startNewDraft() {
    setSelectedId('')
    setDetail(null)
    setMemo('')
    setReference('')
    setJournalDate('')
    setLines([emptyLine(), emptyLine()])
    setDebitTotal('0.00')
    setCreditTotal('0.00')
    setError('')
    setNotice('')
  }

  async function openDraft(id: string) {
    setSelectedId(id)
    setError('')
    setNotice('')
    setBusy(true)
    try {
      const result = await api<DraftDetail>(root + '/journal-drafts/' + id)
      setDetail(result)
      const latest = result.versions[0]
      if (latest) {
        setMemo(latest.memo)
        setJournalDate(latest.journal_date)
        setReference(latest.external_reference ?? '')
        setLines(latest.lines.map(line => ({
          account_id: line.account_id, description: line.description ?? '',
          debit_amount: line.debit_amount, credit_amount: line.credit_amount,
        })))
        setDebitTotal(latest.total_debits)
        setCreditTotal(latest.total_credits)
      }
    } catch (caught) {
      setDetail(null)
      setError(caught instanceof Error ? caught.message : 'Unable to load journal detail')
    } finally {
      setBusy(false)
    }
  }

  function updateLine(index: number, key: keyof DraftLine, value: string) {
    setLines(current => current.map((line, lineIndex) => lineIndex === index ? { ...line, [key]: value } : line))
  }

  async function createAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canManage || busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await api(root + '/accounts', {
        account_code: accountCode,
        account_name: accountName,
        account_type: accountType,
        idempotency_key: crypto.randomUUID(),
      })
      setAccountCode('')
      setAccountName('')
      await loadState()
      setNotice('Account added to this business chart. No journal or balance was posted.')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to add account')
    } finally {
      setBusy(false)
    }
  }

  async function saveDraft(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canManage || busy || accounts.length === 0) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const normalized = lines.map(line => ({
        ...line,
        account_id: line.account_id.trim(),
        description: line.description.trim() || null,
        debit_amount: line.debit_amount.trim(),
        credit_amount: line.credit_amount.trim(),
      }))
      if (normalized.some(line => !line.account_id)) throw new Error('Choose an account for every journal line.')
      if (normalized.some(line => !AMOUNT.test(line.debit_amount) || !AMOUNT.test(line.credit_amount))) {
        throw new Error('Enter each amount as a decimal string with no more than two decimal places.')
      }
      const debits = normalized.reduce((sum, line) => sum + cents(line.debit_amount), 0n)
      const credits = normalized.reduce((sum, line) => sum + cents(line.credit_amount), 0n)
      if (debits <= 0n || debits !== credits) throw new Error('Draft journal debits and credits must balance exactly.')
      const payload = {
        idempotency_key: crypto.randomUUID(),
        journal_date: journalDate,
        memo: memo.trim(),
        external_reference: reference.trim() || null,
        lines: normalized,
      }
      const path = selectedId && detail?.status === 'draft'
        ? `${root}/journal-drafts/${selectedId}/revisions`
        : `${root}/journal-drafts`
      const result = await api<{ journal_draft_id: string; total_debits: string; total_credits: string }>(path, payload)
      setDebitTotal(result.total_debits)
      setCreditTotal(result.total_credits)
      setNotice('Balanced draft version saved. It does not affect account balances, GST, stock or reports.')
      await loadState()
      await openDraft(result.journal_draft_id)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to save journal draft')
    } finally {
      setBusy(false)
    }
  }

  async function voidDraft() {
    if (!canManage || !selectedId || detail?.status !== 'draft' || busy || !voidReason.trim()) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await api(`${root}/journal-drafts/${selectedId}/void`, {
        reason: voidReason.trim(), idempotency_key: crypto.randomUUID(),
      })
      setVoidReason('')
      setNotice('Draft voided. Its history is retained; no accounting posting was made.')
      await loadState()
      await openDraft(selectedId)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to void draft')
    } finally {
      setBusy(false)
    }
  }

  const editable = canManage && (!detail || detail.status === 'draft')

  return (
    <section className="acct-root" aria-labelledby="acct-title">
      <header className="acct-heading">
        <div>
          <p className="acct-eyebrow">FINANCE &amp; ACCOUNTING</p>
          <h2 id="acct-title">Chart of accounts &amp; journal drafts</h2>
          <p className="acct-muted">Configure account names and prepare balanced journal drafts. Posting, GST calculations and account balances are not enabled.</p>
        </div>
        <span className="acct-chip">Draft only · posting disabled</span>
      </header>

      {error && <div className="acct-message acct-error" role="alert">{error}</div>}
      {notice && <div className="acct-message acct-success" role="status">{notice}</div>}

      <section className="acct-panel acct-policy">
        <strong>Accounting policy gate</strong>
        <p>Journals are saved as immutable, balanced-to-the-cent drafts. They do not change a balance or ledger. Account codes are business-configured; no account mappings or GST rules are assumed.</p>
      </section>

      <div className="acct-layout">
        <section className="acct-panel">
          <div className="acct-section-heading"><div><h3>Business chart</h3><p className="acct-muted">No default account codes are preloaded.</p></div></div>
          {loading ? <p className="acct-muted">Loading accounts…</p> : accounts.length === 0 ? <p className="acct-empty">No accounts configured yet.</p> : (
            <div className="acct-table-wrap"><table><thead><tr><th>Code</th><th>Account</th><th>Type</th></tr></thead><tbody>
              {accounts.map(account => <tr key={account.id}><td>{account.account_code}</td><td>{account.account_name}</td><td>{account.account_type}</td></tr>)}
            </tbody></table></div>
          )}
          {canManage && <form className="acct-account-form" onSubmit={createAccount}>
            <h4>Add account</h4>
            <label>Account code<input required maxLength={32} pattern="[A-Za-z0-9][A-Za-z0-9._/-]{0,31}" value={accountCode} onChange={event => setAccountCode(event.target.value.toUpperCase())} /></label>
            <label>Account name<input required maxLength={120} value={accountName} onChange={event => setAccountName(event.target.value)} /></label>
            <label>Type<select value={accountType} onChange={event => setAccountType(event.target.value as AccountType)}>
              <option value="asset">Asset</option><option value="liability">Liability</option><option value="equity">Equity</option><option value="revenue">Revenue</option><option value="expense">Expense</option>
            </select></label>
            <button className="acct-button acct-primary" disabled={busy} type="submit">{busy ? 'Saving…' : 'Add account'}</button>
          </form>}
          {!canManage && <p className="acct-muted acct-readonly">This role can view accounting drafts. Account setup and draft changes are owner-only under the current permission defaults.</p>}
        </section>

        <section className="acct-panel">
          <div className="acct-section-heading"><div><h3>Journal drafts</h3><p className="acct-muted">Corrections create a new version. Voided drafts remain in the history.</p></div>
            {canManage && <button className="acct-button acct-secondary" type="button" onClick={startNewDraft}><Plus size={16} /> New draft</button>}
          </div>
          {loading ? <p className="acct-muted">Loading journal drafts…</p> : drafts.length === 0 ? <p className="acct-empty">No journal drafts saved.</p> : (
            <div className="acct-drafts">{drafts.map(draft => <button type="button" key={draft.id} className={`acct-draft-row ${selectedId === draft.id ? 'selected' : ''}`} onClick={() => void openDraft(draft.id)}>
              <span><strong>{draft.memo}</strong><small>{draft.journal_date} · Revision {draft.revision} · {draft.currency_code}</small></span>
              <span className="acct-draft-total">{draft.total_debits} {draft.currency_code}<small>{draft.status}</small></span>
            </button>)}</div>
          )}
        </section>
      </div>

      {editable && canManage && (
        <form className="acct-panel acct-journal-form" onSubmit={saveDraft}>
          <div className="acct-section-heading"><div><h3>{selectedId ? `Revise draft · current revision ${detail?.versions[0]?.revision ?? ''}` : 'New balanced draft'}</h3><p className="acct-muted">Debits and credits use exact decimal strings and must balance before saving.</p></div></div>
          <div className="acct-header-fields">
            <label>Journal date<input required type="date" value={journalDate} onChange={event => setJournalDate(event.target.value)} /></label>
            <label>Memo<input required maxLength={500} value={memo} onChange={event => setMemo(event.target.value)} /></label>
            <label>Source reference (optional)<input maxLength={120} value={reference} onChange={event => setReference(event.target.value)} /></label>
          </div>
          <div className="acct-lines">
            {lines.map((line, index) => <fieldset className="acct-line" key={index}>
              <legend>Line {index + 1}</legend>
              <label>Account<select required value={line.account_id} onChange={event => updateLine(index, 'account_id', event.target.value)}>
                <option value="">Choose account</option>{accounts.map(account => <option key={account.id} value={account.id}>{account.account_code} — {account.account_name}</option>)}
              </select></label>
              <label>Description<input maxLength={200} value={line.description} onChange={event => updateLine(index, 'description', event.target.value)} /></label>
              <label>Debit<input required inputMode="decimal" pattern="(0|[1-9][0-9]{0,15})(\.[0-9]{1,2})?" value={line.debit_amount} onChange={event => updateLine(index, 'debit_amount', event.target.value)} /></label>
              <label>Credit<input required inputMode="decimal" pattern="(0|[1-9][0-9]{0,15})(\.[0-9]{1,2})?" value={line.credit_amount} onChange={event => updateLine(index, 'credit_amount', event.target.value)} /></label>
              {lines.length > 2 && <button type="button" className="acct-remove" onClick={() => setLines(current => current.filter((_, lineIndex) => lineIndex !== index))} aria-label={`Remove line ${index + 1}`}><X size={16} /> Remove</button>}
            </fieldset>)}
          </div>
          <div className="acct-actions acct-sum-row">
            <span>Last saved totals: Debit {debitTotal} · Credit {creditTotal}</span>
            <div>
              <button className="acct-button acct-secondary" type="button" disabled={lines.length >= 100} onClick={() => setLines(current => [...current, emptyLine()])}><Plus size={16} /> Add line</button>
              <button className="acct-button acct-primary" type="submit" disabled={busy || accounts.length === 0}>{busy ? 'Saving…' : <><Save size={16} /> Save draft version</>}</button>
            </div>
          </div>
        </form>
      )}

      {detail && <section className="acct-panel acct-history">
        <div className="acct-section-heading"><div><h3>Draft history · {detail.status}</h3><p className="acct-muted">Every saved version is retained. No version is posted to the general ledger.</p></div></div>
        {detail.versions.map(version => <article className="acct-version" key={version.id}>
          <header><strong>Revision {version.revision}</strong><span>{version.journal_date} · {version.currency_code}</span><span>Debit {version.total_debits} · Credit {version.total_credits}</span></header>
          <div className="acct-table-wrap"><table><thead><tr><th>Account</th><th>Description</th><th>Debit</th><th>Credit</th></tr></thead><tbody>
            {version.lines.map(line => <tr key={line.line_number}><td>{line.account_code} — {line.account_name}</td><td>{line.description ?? '—'}</td><td>{line.debit_amount}</td><td>{line.credit_amount}</td></tr>)}
          </tbody></table></div>
        </article>)}
        {detail.status === 'voided' && <p className="acct-muted">Voided: {detail.void_reason ?? 'No reason recorded'}</p>}
        {detail.status === 'draft' && canManage && <div className="acct-void-row">
          <label>Void reason<input required maxLength={500} value={voidReason} onChange={event => setVoidReason(event.target.value)} /></label>
          <button className="acct-button acct-danger" type="button" disabled={busy || !voidReason.trim()} onClick={() => void voidDraft()}><Ban size={16} /> Void draft</button>
        </div>}
      </section>}
    </section>
  )
}
