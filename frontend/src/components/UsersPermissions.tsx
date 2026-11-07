import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, RefreshCw, Shield, UserPlus, Users } from 'lucide-react'
import type { BusinessContext } from './AuthGate'
import { supabase } from '../lib/supabase'
import './UsersPermissions.css'

type Role = 'owner' | 'admin' | 'manager' | 'staff' | 'accountant' | 'read_only'
type AssignableRole = Exclude<Role, 'owner'>
type PermissionFlags = { can_view: boolean; can_create: boolean; can_edit: boolean; can_delete: boolean; can_approve: boolean; can_receive?: boolean }
type ModuleKey = 'dashboard' | 'sales_markets' | 'production' | 'inventory_products' | 'finance_accounting' | 'business_intelligence' | 'administration' | 'roster' | 'business_configuration' | 'purchasing'
type UserProfile = { user_id: string; email: string; first_name: string; last_name: string; display_name: string; phone: string }
type ProfilesResponse = { profiles: UserProfile[] }
type Membership = { id: string; business_id: string; user_id: string; role: Role; is_active: boolean; created_at?: string; updated_at?: string }
type TemporaryGrant = {
  id: string; membership_id: string; grant_kind: 'role' | 'permission'; temporary_role: AssignableRole | null;
  module_key: ModuleKey | null; starts_at: string; expires_at: string; reason: string;
  revoked_at: string | null; revoked_by: string | null
}
type PermissionsResponse = { role: Role; permissions: Record<ModuleKey, PermissionFlags>; temporary_access_enabled: boolean }
type UsersResponse = { users: Membership[] }
type CurrentBusinessResponse = { memberships: { business_id: string; role: Role; is_active: boolean }[] }
type InvitationResponse = { invitation_id: string; status: string }
type Invitation = { id: string; email: string; proposed_role: AssignableRole; status: 'pending' | 'accepted' | 'revoked' | 'expired'; created_at: string; expires_at: string; accepted_at: string | null }
type InvitationsResponse = { invitations: Invitation[]; limit: number }
type TemporaryAccessResponse = { grants: TemporaryGrant[]; limit: number }
type PurchasingPermissions = { membership_id: string; can_create: boolean; can_approve: boolean; can_receive: boolean }

const BASE = 'http://127.0.0.1:8000'
const roles: AssignableRole[] = ['admin', 'manager', 'staff', 'accountant', 'read_only']
const modules: { key: ModuleKey; label: string }[] = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'sales_markets', label: 'Sales & Markets' },
  { key: 'production', label: 'Production' },
  { key: 'inventory_products', label: 'Inventory & Products' },
  { key: 'finance_accounting', label: 'Finance & Accounting' },
  { key: 'business_intelligence', label: 'Business Intelligence' },
  { key: 'administration', label: 'Administration' },
  { key: 'roster', label: 'Roster' },
]
const temporaryModules: { key: ModuleKey; label: string }[] = [
  ...modules,
  { key: 'business_configuration', label: 'Business Configuration' },
]
const emptyFlags = (): PermissionFlags => ({ can_view: false, can_create: false, can_edit: false, can_delete: false, can_approve: false })
const localDateTime = (value: Date) => new Date(value.getTime() - value.getTimezoneOffset() * 60000).toISOString().slice(0, 16)

async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session) throw new Error('Your session has expired. Please sign in again.')
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${data.session.access_token}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  if (!response.ok) {
    let message = `Request failed (HTTP ${response.status})`
    try {
      const result: { detail?: string | { msg?: string }[] } = await response.json()
      if (typeof result.detail === 'string') message = result.detail
      else if (Array.isArray(result.detail)) message = result.detail.map(d => d.msg ?? 'Invalid input').join('; ')
    } catch { /* use status message */ }
    throw new Error(message)
  }
  return await response.json() as T
}

export default function UsersPermissions({ business }: { business: BusinessContext }) {
  const [members, setMembers] = useState<Membership[]>([])
  const [profiles, setProfiles] = useState<UserProfile[]>([])
  const [editingUserId, setEditingUserId] = useState<string | null>(null)
  const [profileDraft, setProfileDraft] = useState({ first_name: '', last_name: '', display_name: '', phone: '' })
  const [membershipCount, setMembershipCount] = useState<number | null>(null)
  const [mine, setMine] = useState<PermissionsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [email, setEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<AssignableRole>('staff')
  const [invitations, setInvitations] = useState<Invitation[]>([])
  const [temporaryGrants, setTemporaryGrants] = useState<TemporaryGrant[]>([])
  const [temporaryAccessError, setTemporaryAccessError] = useState('')
  const [createdInvitation, setCreatedInvitation] = useState<InvitationResponse | null>(null)
  const [selectedId, setSelectedIdState] = useState('')
  const purchasingLoadVersion = useRef(0)
  const [purchasingPermissions, setPurchasingPermissions] = useState<PurchasingPermissions | null>(null)
  const [purchasingReason, setPurchasingReason] = useState('')
  const [purchasingPermissionError, setPurchasingPermissionError] = useState('')
  const [selectedModule, setSelectedModule] = useState<ModuleKey>('dashboard')
  const [viewAllowed, setViewAllowed] = useState(true)
  const [roleChoice, setRoleChoice] = useState<AssignableRole>('staff')
  const [temporaryKind, setTemporaryKind] = useState<'role' | 'permission'>('permission')
  const [temporaryRole, setTemporaryRole] = useState<AssignableRole>('read_only')
  const [temporaryModule, setTemporaryModule] = useState<ModuleKey>('business_configuration')
  const [temporaryStart, setTemporaryStart] = useState(() => localDateTime(new Date()))
  const [temporaryExpiry, setTemporaryExpiry] = useState(() => localDateTime(new Date(Date.now() + 24 * 60 * 60 * 1000)))
  const [temporaryReason, setTemporaryReason] = useState('')
  const owner = mine?.role === 'owner' && business.role === 'owner'
  const canViewUserList = mine?.role === 'owner' || mine?.role === 'admin'
  const displayedMembershipCount = canViewUserList
    ? members.filter(member => member.is_active).length
    : membershipCount
  const selected = members.find(m => m.id === selectedId)
  const selectedTemporaryGrants = temporaryGrants.filter(grant => grant.membership_id === selectedId)
  const manageable = owner && !!selected && selected.role !== 'owner'
  const root = `/api/business/${business.id}`

  const fetchPurchasingPermissions = useCallback((membershipId: string) =>
    api<PurchasingPermissions>(`${root}/users/${membershipId}/purchasing-permissions`), [root])

  const reload = useCallback(async () => {
    setLoading(true)
    setCurrentTime(Date.now())
    setError('')
    try {
      const [permissions, currentBusiness] = await Promise.all([
        api<PermissionsResponse>(`${root}/permissions/me`),
        api<CurrentBusinessResponse>('/api/business/current'),
      ])
      setMine(permissions)
      const profileResult = await api<ProfilesResponse>(`${root}/profiles`)
      setProfiles(profileResult.profiles)
      setMembershipCount(currentBusiness.memberships.filter(m => m.business_id === business.id && m.is_active).length)
      if (permissions.role === 'owner' || permissions.role === 'admin') {
        const result = await api<UsersResponse>(`${root}/users`)
        setMembers(result.users)
        if (permissions.role === 'owner') {
          const listed = await api<InvitationsResponse>(`${root}/invitations`)
          setInvitations(listed.invitations)
        } else {
          setInvitations([])
        }
        if (permissions.role === 'owner' && permissions.temporary_access_enabled) {
          try {
            const temporary = await api<TemporaryAccessResponse>(`${root}/temporary-access`)
            setTemporaryGrants(temporary.grants)
            setTemporaryAccessError('')
          } catch (caught) {
            setTemporaryGrants([])
            setTemporaryAccessError(caught instanceof Error ? caught.message : 'Unable to load temporary access')
          }
        } else {
          setTemporaryGrants([])
          setTemporaryAccessError('')
        }
      } else {
        setMembers([])
        setInvitations([])
        setTemporaryGrants([])
        setTemporaryAccessError('')
      }
    } catch (caught) {
      setMembershipCount(null)
      setError(caught instanceof Error ? caught.message : 'Unable to load users')
    } finally {
      setLoading(false)
    }
  }, [root, business.id])

  useEffect(() => { void reload() }, [reload])
  function setSelectedId(membershipId: string) {
    const member = members.find(candidate => candidate.id === membershipId)
    setSelectedIdState(membershipId)
    setPurchasingPermissions(null)
    setPurchasingPermissionError('')
    setPurchasingReason('')
    const requestVersion = ++purchasingLoadVersion.current
    if (!owner || !member || member.role === 'owner') return
    void fetchPurchasingPermissions(member.id).then(result => {
      if (requestVersion === purchasingLoadVersion.current) setPurchasingPermissions(result)
    }).catch(caught => {
      if (requestVersion === purchasingLoadVersion.current) {
        setPurchasingPermissionError(caught instanceof Error ? caught.message : 'Unable to load purchasing permissions.')
      }
    })
  }
  useEffect(() => {
    if (!selected) return
    if (selected.role !== 'owner') setRoleChoice(selected.role)
  }, [selected?.id, selected?.role])

  async function run(action: () => Promise<void>, message: string) {
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      await action()
      setSuccess(message)
      await reload()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Operation failed')
    } finally {
      setBusy(false)
    }
  }

  function openProfile(userId: string) {
    const profile = profiles.find(p => p.user_id === userId)
    setProfileDraft({
      first_name: profile?.first_name ?? '', last_name: profile?.last_name ?? '',
      display_name: profile?.display_name ?? '', phone: profile?.phone ?? '',
    })
    setEditingUserId(userId)
  }

  function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editingUserId) return
    const target = editingUserId
    void run(async () => {
      await api(`${root}/profiles/${target}`, 'PATCH', profileDraft)
      setEditingUserId(null)
    }, 'User profile updated.')
  }

  const [myUserId, setMyUserId] = useState('')
  useEffect(() => { void supabase.auth.getUser().then(({ data }) => setMyUserId(data.user?.id ?? '')) }, [])

  function invite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!owner) return
    void run(async () => {
      const result = await api<InvitationResponse>(`${root}/invitations`, 'POST', { email: email.trim(), role: inviteRole })
      setCreatedInvitation(result)
      setEmail('')
    }, 'Pending invitation record created. No email has been sent.')
  }

  function revoke(invitation: Invitation) {
    if (!owner || invitation.status !== 'pending' ||
        !window.confirm(`Revoke the pending invitation for ${invitation.email}?`)) return
    void run(async () => {
      await api(`${root}/invitations/${invitation.id}/revoke`, 'POST')
      if (createdInvitation?.invitation_id === invitation.id) setCreatedInvitation(null)
    }, 'Invitation revoked.')
  }

  function changeRole() {
    if (!manageable || !window.confirm(`Change this user's role to ${roleChoice}?`)) return
    void run(() => api(`${root}/users/${selectedId}/role`, 'PATCH', { role: roleChoice }).then(() => {}), 'User role updated.')
  }

  function changeActive() {
    if (!manageable || !selected || !window.confirm(`${selected.is_active ? 'Suspend' : 'Reactivate'} this membership?`)) return
    void run(() => api(`${root}/users/${selectedId}/active`, 'PATCH', { is_active: !selected.is_active }).then(() => {}), 'Membership status updated.')
  }

  function saveViewPermission() {
    if (!manageable || !window.confirm(`Set ${selectedModule} view access to ${viewAllowed ? 'allowed' : 'denied'}?`)) return
    const permissions = { ...emptyFlags(), can_view: viewAllowed }
    void run(() => api(`${root}/users/${selectedId}/permissions`, 'PATCH', { module_key: selectedModule, permissions }).then(() => {}), 'Module view permission updated.')
  }

  function savePurchasingPermissions() {
    if (!manageable || !selected || !selected.is_active || !purchasingPermissions) return
    if (purchasingPermissions.can_approve && selected.role !== 'admin') return
    void run(async () => {
      await api(`${root}/users/${selected.id}/purchasing-permissions`, 'PUT', {
        can_create: purchasingPermissions.can_create,
        can_approve: purchasingPermissions.can_approve,
        can_receive: purchasingPermissions.can_receive,
        reason: purchasingReason.trim(),
      })
      setPurchasingReason('')
      setPurchasingPermissions(await fetchPurchasingPermissions(selected.id))
    }, 'Additional purchasing access updated.')
  }

  function createTemporaryAccess(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!owner || !selected || !selected.is_active || !mine?.temporary_access_enabled) return
    void run(async () => {
      await api(`${root}/temporary-access`, 'POST', {
        membership_id: selected.id,
        grant_kind: temporaryKind,
        temporary_role: temporaryKind === 'role' ? temporaryRole : null,
        module_key: temporaryKind === 'permission' ? temporaryModule : null,
        starts_at: new Date(temporaryStart).toISOString(),
        expires_at: new Date(temporaryExpiry).toISOString(),
        reason: temporaryReason.trim(),
      })
      setTemporaryReason('')
    }, 'Temporary view access created.')
  }

  function revokeTemporaryAccess(grant: TemporaryGrant) {
    if (!owner || grant.revoked_at || !window.confirm('Revoke this temporary view grant now?')) return
    void run(() => api(`${root}/temporary-access/${grant.id}/revoke`, 'POST').then(() => {}), 'Temporary view access revoked.')
  }

  return (
    <div className="up-root">
      <div className="up-heading">
        <div><h2><Shield size={22} /> Users & Permissions</h2><p>Manage access to {business.name}. Only the Owner can change accounts or permissions.</p></div>
        <button type="button" className="up-button up-secondary" onClick={() => void reload()} disabled={busy || loading}><RefreshCw size={16} /> Reload</button>
      </div>
      {error && <div className="up-notice up-error" role="alert"><AlertCircle size={18} /> {error}</div>}
      {success && <div className="up-notice up-success" role="status"><CheckCircle2 size={18} /> {success}</div>}
      {loading ? <p>Loading business access...</p> : (
        <>
          <div className="up-summary"><span>Signed-in role: <strong>{mine?.role ?? 'Unknown'}</strong></span><span>{canViewUserList ? 'Active business memberships' : 'Your active business memberships'}: <strong>{displayedMembershipCount ?? 'Unavailable'}</strong></span></div>
          {mine?.role !== 'owner' && mine?.role !== 'admin' && <div className="up-notice">You do not have permission to view the user list.</div>}
          {(mine?.role === 'owner' || mine?.role === 'admin') && <section className="up-panel">
            <h3><Users size={18} /> Business users</h3>
            <p className="up-muted">Select a user to manage their profile. Membership IDs are retained internally.</p>
            <div className="up-table-wrap"><table className="up-table"><thead><tr><th>User</th><th>Role</th><th>Status</th><th>Manage</th></tr></thead><tbody>
              {members.map(member => <tr key={member.id}><td>{(() => { const profile = profiles.find(p => p.user_id === member.user_id); const name = profile?.display_name || [profile?.first_name, profile?.last_name].filter(Boolean).join(' ') || profile?.email || 'Unnamed user'; return <><strong>{name}</strong>{profile?.email && name !== profile.email && <div className="up-muted up-email">{profile.email}</div>}</> })()}</td><td>{member.role}</td><td>{member.is_active ? 'Active' : 'Suspended'}</td><td><button className="up-button up-secondary" type="button" onClick={() => setSelectedId(member.id)} disabled={!owner || member.role === 'owner'}>{member.role === 'owner' ? 'Protected' : 'Select'}</button> {(owner || member.user_id === myUserId) && <button className="up-button up-secondary" type="button" onClick={() => openProfile(member.user_id)} disabled={busy}>Edit details</button>}</td></tr>)}
              {members.length === 0 && <tr><td colSpan={4}>No memberships found.</td></tr>}
            </tbody></table></div>
          </section>}
          {myUserId && !canViewUserList && <section className="up-panel"><h3>My profile</h3><button className="up-button up-secondary" type="button" onClick={() => openProfile(myUserId)}>Edit my details</button></section>}
          {editingUserId && <section className="up-panel">
            <h3>Edit user details</h3>
            <p className="up-muted">Login email: {profiles.find(p => p.user_id === editingUserId)?.email || 'Unavailable'} (managed by Supabase Auth)</p>
            <form className="up-form" onSubmit={saveProfile}>
              <div className="up-grid">
                {(['first_name', 'last_name', 'display_name', 'phone'] as const).map(field => <label key={field}>{({ first_name: 'First name', last_name: 'Last name', display_name: 'Display name', phone: 'Phone number' })[field]}<input value={profileDraft[field]} maxLength={field === 'phone' ? 40 : field === 'display_name' ? 150 : 100} onChange={event => setProfileDraft(previous => ({ ...previous, [field]: event.target.value }))} /></label>)}
              </div>
              <div className="up-controls"><button className="up-button up-primary" disabled={busy} type="submit">Save details</button><button className="up-button up-secondary" disabled={busy} type="button" onClick={() => setEditingUserId(null)}>Cancel</button></div>
            </form>
          </section>}
          {owner && <div className="up-grid">
            <section className="up-panel">
              <h3><UserPlus size={18} /> Create pending invitation</h3>
              <p className="up-muted">This stores an invitation record only. It does not email the person or create a login.</p>
              <form className="up-form" onSubmit={invite}>
                <label>Email address<input type="email" required maxLength={254} value={email} onChange={event => setEmail(event.target.value)} placeholder="person@example.com" /></label>
                <label>Initial role<select value={inviteRole} onChange={event => setInviteRole(event.target.value as AssignableRole)}>{roles.map(role => <option key={role} value={role}>{role}</option>)}</select></label>
                <button className="up-button up-primary" disabled={busy} type="submit">Create pending invitation</button>
              </form>
              {createdInvitation && <div className="up-invitation"><strong>Last created invitation:</strong><code>{createdInvitation.invitation_id}</code><span>Status: {createdInvitation.status}</span></div>}
            </section>
            <section className="up-panel">
              <h3>Invitations</h3>
              <p className="up-muted">Invitation records only — no invitation emails are sent yet. Expired dates are shown even if a record has not yet been marked expired.</p>
              <div className="up-table-wrap"><table className="up-table"><thead><tr><th>Email</th><th>Role</th><th>Status</th><th>Expires</th><th>Action</th></tr></thead><tbody>
                {invitations.map(invitation => {
                  const elapsed = invitation.status === 'pending' && currentTime > 0 && Date.parse(invitation.expires_at) <= currentTime
                  return <tr key={invitation.id}>
                    <td>{invitation.email}</td><td>{invitation.proposed_role}</td>
                    <td>{elapsed ? 'Expired (pending record)' : invitation.status}</td>
                    <td>{new Date(invitation.expires_at).toLocaleDateString()}</td>
                    <td><button type="button" className="up-button up-danger" disabled={busy || invitation.status !== 'pending'} onClick={() => revoke(invitation)}>Revoke</button></td>
                  </tr>
                })}
                {invitations.length === 0 && <tr><td colSpan={5}>No invitation records found.</td></tr>}
              </tbody></table></div>
              {invitations.length >= 200 && <p className="up-muted">Showing the latest 200 invitations.</p>}
            </section>
          </div>}
          {owner && <section className="up-panel">
            <h3>Manage selected membership</h3>
            {!selected ? <p className="up-muted">Select a non-Owner membership from the table above.</p> : selected.role === 'owner' ? <p>Owner membership is protected and cannot be modified.</p> : <>
              <p className="up-mono">{selected.id}</p>
              <div className="up-controls"><label>Role<select value={roleChoice} onChange={event => setRoleChoice(event.target.value as AssignableRole)}>{roles.map(role => <option key={role} value={role}>{role}</option>)}</select></label><button type="button" className="up-button up-primary" disabled={busy} onClick={changeRole}>Save role</button><button type="button" className="up-button up-secondary" disabled={busy} onClick={changeActive}>{selected.is_active ? 'Suspend membership' : 'Reactivate membership'}</button></div>
              <div className="up-divider" />
              <h4>Additional purchasing access</h4>
              <p className="up-muted">This adds individual permissions on top of the selected member’s role-group defaults. It never changes their role or grants Owner access. Purchase orders stay internal and non-posting; the receive grant does not post stock. Supplier payments and accounting remain disabled.</p>
              {purchasingPermissionError && <div className="up-notice up-error" role="alert"><AlertCircle size={18} /> {purchasingPermissionError}</div>}
              {!purchasingPermissions ? <p className="up-muted">Loading purchasing permissions…</p> : <div className="up-form up-purchasing-permissions">
                <label className="up-checkbox"><input type="checkbox" checked={purchasingPermissions.can_create} onChange={event => setPurchasingPermissions({ ...purchasingPermissions, can_create: event.target.checked })} /> Allow creating purchase order drafts</label>
                <label className="up-checkbox"><input type="checkbox" checked={purchasingPermissions.can_approve} disabled={selected.role !== 'admin'} onChange={event => setPurchasingPermissions({ ...purchasingPermissions, can_approve: event.target.checked })} /> Allow approving purchase orders (Admin role and explicit grant required)</label>
                <label className="up-checkbox"><input type="checkbox" checked={purchasingPermissions.can_receive} onChange={event => setPurchasingPermissions({ ...purchasingPermissions, can_receive: event.target.checked })} /> Allow recording delivered quantities (Owner or specifically granted receiver)</label>
                {selected.role !== 'admin' && <p className="up-muted">Approval access is available only to members in the Admin group. Changing this member’s role clears their individual access grants.</p>}
                <label>Reason<input required minLength={3} maxLength={500} value={purchasingReason} onChange={event => setPurchasingReason(event.target.value)} placeholder="Why is this extra purchasing access needed?" /></label>
                <button type="button" className="up-button up-primary" disabled={busy || !selected.is_active || !purchasingReason.trim() || purchasingReason.trim().length < 3} onClick={savePurchasingPermissions}>Save additional access</button>
                {!selected.is_active && <p className="up-muted">Reactivate this membership before changing its permissions.</p>}
              </div>}
              <div className="up-divider" />
              <h4>Module view access</h4><p className="up-muted">These controls change view access only. Purchasing actions are managed separately above and will be usable when purchase-order actions are implemented.</p>
              <div className="up-controls"><label>Module<select value={selectedModule} onChange={event => setSelectedModule(event.target.value as ModuleKey)}>{modules.map(module => <option key={module.key} value={module.key}>{module.label}</option>)}</select></label><label className="up-checkbox"><input type="checkbox" checked={viewAllowed} onChange={event => setViewAllowed(event.target.checked)} /> Allow viewing</label><button type="button" className="up-button up-primary" disabled={busy} onClick={saveViewPermission}>Save view permission</button></div>
              <div className="up-divider" />
              <h4>Temporary view access</h4>
              {!mine?.temporary_access_enabled ? <p className="up-muted">Disabled by the backend feature flag. The API and database checks must remain enabled only in an isolated test environment until release review.</p> : <>
                {temporaryAccessError && <div className="up-notice up-error" role="alert"><AlertCircle size={18} /> {temporaryAccessError}</div>}
                <p className="up-muted">A temporary role or module grant adds view access only. It never grants write or approval actions. A saved explicit view denial remains in force. The currently implemented settings endpoint enforces Business Configuration; other module screens are placeholders.</p>
                <form className="up-form up-temporary-form" onSubmit={createTemporaryAccess}>
                  <div className="up-grid">
                    <label>Grant type<select value={temporaryKind} onChange={event => setTemporaryKind(event.target.value as 'role' | 'permission')}><option value="permission">One module</option><option value="role">View modules for a role</option></select></label>
                    {temporaryKind === 'role' ? <label>Temporary role<select value={temporaryRole} onChange={event => setTemporaryRole(event.target.value as AssignableRole)}>{roles.map(role => <option key={role} value={role}>{role}</option>)}</select></label> : <label>Module<select value={temporaryModule} onChange={event => setTemporaryModule(event.target.value as ModuleKey)}>{temporaryModules.map(module => <option key={module.key} value={module.key}>{module.label}</option>)}</select></label>}
                    <label>Starts (your local time)<input type="datetime-local" required value={temporaryStart} onChange={event => setTemporaryStart(event.target.value)} /></label>
                    <label>Expires (your local time)<input type="datetime-local" required value={temporaryExpiry} onChange={event => setTemporaryExpiry(event.target.value)} /></label>
                  </div>
                  <label>Reason<input required minLength={3} maxLength={500} value={temporaryReason} onChange={event => setTemporaryReason(event.target.value)} placeholder="Why is temporary view access needed?" /></label>
                  <button className="up-button up-primary" type="submit" disabled={busy || !selected.is_active}>Grant temporary view access</button>
                  {!selected.is_active && <p className="up-muted">Reactivate this membership before granting access. Existing grants can still be revoked below.</p>}
                </form>
                <div className="up-table-wrap up-temporary-list"><table className="up-table"><thead><tr><th>Grant</th><th>Window</th><th>Reason</th><th>State</th><th>Action</th></tr></thead><tbody>
                  {selectedTemporaryGrants.map(grant => {
                    const status = grant.revoked_at ? 'Revoked' : Date.parse(grant.starts_at) > currentTime ? 'Scheduled' : Date.parse(grant.expires_at) <= currentTime ? 'Expired' : 'Active'
                    const scope = grant.grant_kind === 'role' ? `View modules: ${grant.temporary_role}` : `View module: ${temporaryModules.find(module => module.key === grant.module_key)?.label ?? grant.module_key}`
                    return <tr key={grant.id}><td>{scope}</td><td>{new Date(grant.starts_at).toLocaleString()} – {new Date(grant.expires_at).toLocaleString()}</td><td>{grant.reason}</td><td>{status}</td><td><button type="button" className="up-button up-danger" disabled={busy || !!grant.revoked_at} onClick={() => revokeTemporaryAccess(grant)}>Revoke</button></td></tr>
                  })}
                  {selectedTemporaryGrants.length === 0 && <tr><td colSpan={5}>No temporary grants for this membership.</td></tr>}
                </tbody></table></div>
                {temporaryGrants.length >= 200 && <p className="up-muted">Showing the latest 200 grants.</p>}
                <p className="up-muted">The backend checks the grant's UTC start, exact expiry, revocation and active membership on every request. This list is refreshed when you reload the page.</p>
              </>}
            </>}
          </section>}
          <div className="up-notice">Security note: these controls use the authenticated backend. Actual access to each ERP module must be enforced by its API; a visible permission setting alone does not grant or deny backend access.</div>
        </>
      )}
    </div>
  )
}
