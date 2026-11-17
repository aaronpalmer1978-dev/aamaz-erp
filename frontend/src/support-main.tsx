import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import SupportPanel from './components/support/SupportPanel'
import './components/support/Support.css'

export default function LocalSupport() {
  const operator = location.pathname === '/support-operator.html'
  const [token, setToken] = useState('')
  const [business, setBusiness] = useState('10000000-0000-4000-8000-000000000001')
  const [session, setSession] = useState<{ token: string; business: string } | null>(null)
  return <main className="support-shell">
    <header><span className="support-eyebrow">MARKETNEXA / LOCAL SYNTHETIC PILOT</span><h1>{operator ? 'Operator Console' : 'Help & Support'}</h1>
      <p>Text support only. No real businesses, attachments, ERP diagnostic access or notifications.</p></header>
    {session ? <><button onClick={() => { setSession(null); setToken('') }}>End local session</button>
      <SupportPanel key={`${session.business}:${session.token}`} token={session.token} businessId={session.business} operator={operator} /></> :
      <form className="support-card" onSubmit={e => { e.preventDefault(); setSession({ token, business }) }}>
        <h2>Connect a synthetic identity</h2><p>Use a short-lived local token from the fixture launcher. Tokens stay in memory.</p>
        {!operator && <label>Synthetic business<select value={business} onChange={e => setBusiness(e.target.value)}>
          <option value="10000000-0000-4000-8000-000000000001">SYNTHETIC AAMAZ</option>
          <option value="10000000-0000-4000-8000-000000000002">SYNTHETIC Smiddy's</option></select></label>}
        <label>Local {operator ? 'operator' : 'tenant'} token<input type="password" required autoComplete="off" value={token} onChange={e => setToken(e.target.value)} /></label>
        <button type="submit">Connect</button>
      </form>}
  </main>
}

createRoot(document.getElementById('root')!).render(<StrictMode><LocalSupport /></StrictMode>)
