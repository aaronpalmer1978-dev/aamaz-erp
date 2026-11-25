import { useEffect, useRef, useState } from 'react'

type Summary = { id: string; business_id: string; subject: string; category: string; priority: string; status: string; version: number }
type Ticket = Summary & { assigned_id?: string; messages: { id: string; visibility: string; author_kind: string; body: string }[]; events: { id: string; action: string; visibility: string; created_at: string }[] }
type Article = { slug: string; title: string; summary: string; body: string; category: string }
type Announcement = { id: string; title: string; body: string; status: string; version: number; published_at: string | null }
type ContentLoadState = 'loading' | 'ready' | 'failed'
type Props = { token: string; businessId: string; operator?: boolean }
const root = 'http://127.0.0.1:8013'

// Parent must key this component by identity/business so changing context clears all state.
export default function SupportPanel({ token, businessId, operator = false }: Props) {
  const [tickets, setTickets] = useState<Summary[]>([])
  const [ticket, setTicket] = useState<Ticket | null>(null)
  const [articles, setArticles] = useState<Article[]>([])
  const [articlesLoadState, setArticlesLoadState] = useState<ContentLoadState>('loading')
  const [notices, setNotices] = useState<Announcement[]>([])
  const [noticesLoadState, setNoticesLoadState] = useState<ContentLoadState>('loading')
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [announcementsLoadState, setAnnouncementsLoadState] = useState<ContentLoadState>('loading')
  const [canManageAnnouncements, setCanManageAnnouncements] = useState(false)
  const [announcementTitle, setAnnouncementTitle] = useState('')
  const [announcementBody, setAnnouncementBody] = useState('')
  const [announcementPreviewOpen, setAnnouncementPreviewOpen] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [subject, setSubject] = useState('')
  const [category, setCategory] = useState('help')
  const [body, setBody] = useState('')
  const [reply, setReply] = useState('')
  const [note, setNote] = useState('')
  const [assignee, setAssignee] = useState('')
  const [status, setStatus] = useState('triaged')
  const [reason, setReason] = useState('')
  const [loading, setLoading] = useState(true)
  const [initialLoadFailed, setInitialLoadFailed] = useState(false)
  const [statusMessage, setStatusMessage] = useState('Loading support…')
  const [articleQuery, setArticleQuery] = useState('')
  const articleSearchRef = useRef<HTMLInputElement>(null)
  const alive = useRef(true)
  const requestSequence = useRef(0)
  // Keep the exact key/payload across uncertain network failures. Editing the payload starts a new command.
  const retry = useRef<{ signature: string; key: string } | null>(null)

  const listPath = operator ? '/api/operator/support/queue' : `/api/business/${businessId}/support/tickets`
  const ticketPath = (item: Summary) => operator
    ? `/api/operator/support/business/${item.business_id}/tickets/${item.id}`
    : `/api/business/${businessId}/support/tickets/${item.id}`
  const normalizedArticleQuery = articleQuery.trim().toLowerCase()
  const visibleArticles = articles.filter(article => !normalizedArticleQuery ||
    [article.title, article.category, article.summary, article.body]
      .some(value => value.toLowerCase().includes(normalizedArticleQuery)))

  async function request(path: string, payload?: object) {
    const signature = JSON.stringify([path, payload])
    if (payload && retry.current?.signature !== signature) retry.current = { signature, key: crypto.randomUUID() }
    const response = await fetch(root + path, {
      method: payload ? 'POST' : 'GET', cache: 'no-store',
      headers: { Authorization: `Bearer ${token}`, ...(payload ? { 'Content-Type': 'application/json', 'Idempotency-Key': retry.current!.key } : {}) },
      body: payload ? JSON.stringify(payload) : undefined,
    })
    if (!response.ok) {
      if ([401, 403, 404].includes(response.status) && alive.current) {
        setTickets([]); setTicket(null); setArticles([]); setNotices([]); setAnnouncements([]); setCanManageAnnouncements(false)
      }
      if (response.status !== 503) retry.current = null
      throw new Error(response.status === 409 ? 'Support item changed or the request conflicts. Refresh before continuing.' : `Support request rejected (${response.status}).`)
    }
    if (payload) retry.current = null
    return response.json()
  }
  async function refresh() {
    try {
      const data = await request(listPath)
      if (alive.current) { setTickets(data.tickets); setInitialLoadFailed(false) }
    } catch (e) {
      if (alive.current) setInitialLoadFailed(true)
      throw e
    }
  }
  async function refreshContent() {
    if (operator) {
      setAnnouncementsLoadState('loading')
      try {
        const data = await request('/api/operator/support/announcements')
        if (alive.current) { setAnnouncements(data.announcements); setCanManageAnnouncements(data.can_manage); setAnnouncementsLoadState('ready') }
      } catch (e) {
        if (alive.current) setAnnouncementsLoadState('failed')
        throw e
      }
    } else {
      setArticlesLoadState('loading'); setNoticesLoadState('loading')
      const articleRequest = request(`/api/business/${businessId}/support/articles`).then(data => {
        if (alive.current) { setArticles(data.articles); setArticlesLoadState('ready') }
      }).catch(e => { if (alive.current) setArticlesLoadState('failed'); throw e })
      const noticeRequest = request(`/api/business/${businessId}/support/notices`).then(data => {
        if (alive.current) { setNotices(data.announcements); setNoticesLoadState('ready') }
      }).catch(e => { if (alive.current) setNoticesLoadState('failed'); throw e })
      await Promise.all([articleRequest, noticeRequest])
    }
  }
  useEffect(() => {
    alive.current = true
    const controller = new AbortController()
    const load = (path: string) => fetch(root + path, { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal, cache: 'no-store' })
      .then(async r => { if (!r.ok) throw new Error(`Support request rejected (${r.status}).`); return r.json() })
    const ticketRequest = load(listPath).then(data => { if (alive.current) setTickets(data.tickets) })
    const contentRequests = operator ? [
      load('/api/operator/support/announcements').then(data => {
        if (alive.current) { setAnnouncements(data.announcements); setCanManageAnnouncements(data.can_manage); setAnnouncementsLoadState('ready') }
      }).catch(e => { if (alive.current && e.name !== 'AbortError') setAnnouncementsLoadState('failed'); throw e }),
    ] : [
      load(`/api/business/${businessId}/support/articles`).then(data => {
        if (alive.current) { setArticles(data.articles); setArticlesLoadState('ready') }
      }).catch(e => { if (alive.current && e.name !== 'AbortError') setArticlesLoadState('failed'); throw e }),
      load(`/api/business/${businessId}/support/notices`).then(data => {
        if (alive.current) { setNotices(data.announcements); setNoticesLoadState('ready') }
      }).catch(e => { if (alive.current && e.name !== 'AbortError') setNoticesLoadState('failed'); throw e }),
    ]
    void Promise.all([ticketRequest, ...contentRequests])
      .then(() => {
        if (!alive.current) return
        setInitialLoadFailed(false)
        setLoading(false)
        setStatusMessage('Support loaded.')
      })
      .catch(e => {
        if (alive.current && e.name !== 'AbortError') {
          setError('Unable to load support. Check local identity and API.')
          setInitialLoadFailed(true)
          setLoading(false)
          setStatusMessage('Support could not be loaded. Use Refresh to try again.')
        }
      })
    return () => { alive.current = false; controller.abort() }
  }, [listPath, token, businessId, operator])

  async function run(action: () => Promise<void>) {
    setBusy(true); setError(''); setStatusMessage('Working…')
    try {
      await action()
      if (alive.current) { setInitialLoadFailed(false); setStatusMessage('Support updated.') }
    } catch (e) {
      if (alive.current) {
        setError(e instanceof Error ? e.message : 'Support unavailable')
        setStatusMessage('Update failed. Review the alert above.')
      }
    }
    finally { if (alive.current) setBusy(false) }
  }
  async function open(item: Summary, preserveCurrent = false) {
    const sequence = ++requestSequence.current
    if (!preserveCurrent) { setTicket(null); setReply(''); setNote(''); setReason(''); setAssignee(''); retry.current = null }
    const data = await request(ticketPath(item))
    if (alive.current && sequence === requestSequence.current) setTicket(data)
  }
  async function mutate(suffix: string, payload: object) {
    if (!ticket) return
    const data = await request(ticketPath(ticket) + suffix, { ...payload, version: ticket.version })
    if (alive.current) { setTicket(data); setReply(''); setNote(''); setReason('') }
    await refresh()
  }
  async function announcementAction(id: string, action: 'publish' | 'retract') {
    const data = await request(`/api/operator/support/announcements/${id}/${action}`, {})
    if (alive.current) setAnnouncements(current => current.map(item => item.id === data.id ? data : item))
    await refreshContent()
  }
  return <section aria-label={operator ? 'Assigned operator support' : 'Tenant support'}>
    {error && <p role="alert" className="support-error">{error}</p>}
    <p role="status" aria-live="polite" aria-atomic="true" className="support-status">
      {loading ? 'Loading support…' : busy ? 'Working…' : statusMessage}
    </p>
    <div className="support-columns">
      <aside className="support-card"><div className="support-row"><h2>{operator ? 'Operator queue' : 'Ticket history'}</h2><button disabled={busy} onClick={() => void run(async () => { await refresh(); await refreshContent() })}>Refresh</button></div>
        <p>{operator ? 'Agents see assigned tickets. Leads manage the synthetic support queue.' : 'Your tickets and, for Owners, customer-visible tenant history.'}</p>
        {!loading && !initialLoadFailed && tickets.length === 0 && <p>No visible tickets.</p>}
        <ul className="support-list">{tickets.map(item => <li key={item.id}><button disabled={busy} onClick={() => void run(() => open(item))}><strong>{item.subject}</strong><span>{item.category} · {item.status} · {item.priority}</span></button></li>)}</ul>
      </aside>
      <div>
        {!operator && <>
          <section className="support-card" aria-labelledby="support-articles-heading"><h2 id="support-articles-heading">Knowledge base</h2>
            {articlesLoadState === 'loading' && <p>Loading help articles…</p>}
            {articlesLoadState === 'failed' && <p>Help articles could not be loaded. Use Refresh to try again.</p>}
            {articlesLoadState === 'ready' && <>
              <label htmlFor="support-article-search">Search help articles<input ref={articleSearchRef} id="support-article-search" type="search" value={articleQuery} onChange={e => setArticleQuery(e.target.value)} placeholder="Title, topic or keyword" autoComplete="off" aria-describedby="support-article-search-status" /></label>
              <p id="support-article-search-status" aria-live="polite" aria-atomic="true">
                {normalizedArticleQuery ? `${visibleArticles.length} of ${articles.length} help articles match.` : `${articles.length} help articles available.`}
              </p>
              {articleQuery && <button type="button" onClick={() => { setArticleQuery(''); articleSearchRef.current?.focus() }}>Clear search</button>}
              {visibleArticles.map(article => <article key={article.slug} className="support-content-item"><small>{article.category}</small><h3>{article.title}</h3><p>{article.summary}</p>
                <details><summary>Read full article</summary><p>{article.body}</p></details>
              </article>)}
              {!articles.length && <p>No help articles are currently available.</p>}
              {!!articles.length && !visibleArticles.length && <p>No help articles match this search. Try another term or clear the search.</p>}
            </>}
          </section>
          <section className="support-card" aria-labelledby="support-notices-heading"><h2 id="support-notices-heading">Support announcements</h2>
            {noticesLoadState === 'loading' && <p>Loading announcements…</p>}
            {noticesLoadState === 'failed' && <p>Announcements could not be loaded. Use Refresh to try again.</p>}
            {noticesLoadState === 'ready' && notices.map(notice => <article key={notice.id} className="support-content-item"><h3>{notice.title}</h3><p>{notice.body}</p></article>)}
            {noticesLoadState === 'ready' && !notices.length && <p>No current announcements.</p>}
          </section>
        </>}
        {operator && <section className="support-card" aria-labelledby="operator-announcements-heading"><h2 id="operator-announcements-heading">Support announcements</h2>
          {announcementsLoadState === 'loading' && <p>Loading announcements…</p>}
          {announcementsLoadState === 'failed' && <p>Announcements could not be loaded. Use Refresh to try again.</p>}
          {announcementsLoadState === 'ready' && announcements.map(item => <article key={item.id} className="support-content-item"><h3>{item.title} <small>({item.status})</small></h3><p>{item.body}</p>
            {canManageAnnouncements && item.status === 'draft' && <button disabled={busy} onClick={() => void run(() => announcementAction(item.id, 'publish'))}>Publish announcement</button>}
            {canManageAnnouncements && item.status === 'published' && <button disabled={busy} onClick={() => void run(() => announcementAction(item.id, 'retract'))}>Retract announcement</button>}
          </article>)}
          {announcementsLoadState === 'ready' && !announcements.length && <p>No published announcements.</p>}
          {canManageAnnouncements && <form onSubmit={e => { e.preventDefault(); void run(async () => {
            await request('/api/operator/support/announcements', { title: announcementTitle, body: announcementBody })
            setAnnouncementTitle(''); setAnnouncementBody(''); setAnnouncementPreviewOpen(false); await refreshContent()
          }) }}><h3>Draft an announcement</h3><p>Drafts stay internal until a lead publishes them. No customer notification is sent.</p>
            <label>Announcement title<input required maxLength={160} value={announcementTitle} onChange={e => setAnnouncementTitle(e.target.value)} /></label>
            <label>Announcement message<textarea required maxLength={4000} value={announcementBody} onChange={e => setAnnouncementBody(e.target.value)} /></label>
            <button type="button" disabled={busy || !announcementTitle.trim() || !announcementBody.trim()} aria-expanded={announcementPreviewOpen} aria-controls="support-announcement-preview" onClick={() => setAnnouncementPreviewOpen(open => !open)}>{announcementPreviewOpen ? 'Hide announcement preview' : 'Preview announcement'}</button>
            {announcementPreviewOpen && <section id="support-announcement-preview" role="region" aria-label="Announcement preview"><h4>{announcementTitle}</h4><p>{announcementBody}</p><p>Draft preview. Only an authorized support lead can publish.</p></section>}
            <button disabled={busy}>Save announcement draft</button>
          </form>}
        </section>}
        {!operator && <form className="support-card" onSubmit={e => { e.preventDefault(); void run(async () => {
          const data = await request(listPath, { subject, category, body })
          if (alive.current) { setTicket(data); setSubject(''); setBody('') }; await refresh()
        }) }}><h2>Submit a support request</h2><p>Use synthetic examples. Do not paste passwords or customer records.</p>
          <label>Subject<input required maxLength={160} value={subject} onChange={e => setSubject(e.target.value)} /></label>
          <label>Category<select value={category} onChange={e => setCategory(e.target.value)}>{['help','bug','feature','access'].map(v => <option key={v}>{v}</option>)}</select></label>
          <label>Description<textarea required maxLength={20000} value={body} onChange={e => setBody(e.target.value)} /></label><button disabled={busy}>Submit ticket</button>
        </form>}
        {ticket && <article className="support-card"><h2>{ticket.subject}</h2><p className="support-badge">{ticket.status} · {ticket.category} · {ticket.priority}</p>
          <button disabled={busy} onClick={() => void run(() => open(ticket, true))}>Refresh ticket</button>
          <h3>Conversation</h3>{ticket.messages.map(m => <div key={m.id} className={m.visibility === 'internal' ? 'support-note' : 'support-message'}><small>{m.visibility === 'internal' ? 'PRIVATE OPERATOR NOTE' : m.author_kind}</small><p>{m.body}</p></div>)}
          {!['closed','resolved'].includes(ticket.status) && <form onSubmit={e => { e.preventDefault(); void run(() => mutate('/messages', { body: reply })) }}>
            <label>Customer-visible reply<textarea required maxLength={20000} value={reply} onChange={e => setReply(e.target.value)} /></label><button disabled={busy}>Send customer-visible reply</button></form>}
          {operator && <>
            {!['closed','resolved'].includes(ticket.status) && <form className="support-note" onSubmit={e => { e.preventDefault(); void run(() => mutate('/notes', { body: note })) }}><label>Private operator note<textarea required value={note} maxLength={20000} onChange={e => setNote(e.target.value)} /></label><button disabled={busy}>Save private note</button></form>}
            <form onSubmit={e => { e.preventDefault(); void run(() => mutate('/assignments', { operator_id: assignee })) }}><label>Assign operator UUID (lead only)<input required value={assignee} onChange={e => setAssignee(e.target.value)} placeholder="Synthetic operator UUID" /></label><button disabled={busy}>Assign ticket</button></form>
          </>}
          <form onSubmit={e => { e.preventDefault(); void run(() => mutate('/transitions', { status, reason })) }}>
            <label>Next status<select value={status} onChange={e => setStatus(e.target.value)}>{(operator ? ['triaged','in_progress','waiting_customer','resolved','closed'] : ['triaged','closed']).map(v => <option value={v} key={v}>{v === 'triaged' && !operator ? 'Reopen' : v}</option>)}</select></label>
            <label>Customer-visible reason<textarea required minLength={3} maxLength={2000} value={reason} onChange={e => setReason(e.target.value)} /></label><button disabled={busy}>Update status</button><p>Only permitted lifecycle transitions are accepted by the server.</p>
          </form>
          <details><summary>Support audit history</summary><ul>{ticket.events.map(e => <li key={e.id}>{e.action} · {e.visibility} · {new Date(e.created_at).toLocaleString()}</li>)}</ul></details>
        </article>}
      </div>
    </div>
  </section>
}
