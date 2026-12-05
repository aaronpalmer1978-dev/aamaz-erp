
import { useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Building2, LoaderCircle, LockKeyhole, LogOut, ShieldCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'
import BusinessSetup from './BusinessSetup'
import './AuthGate.css'

type Membership = {
  business_id: string
  role: string
  businesses: {
    legal_name: string
    trading_name: string | null
    is_active: boolean
  } | null
}

export type BusinessContext = {
  id: string
  name: string
  role: string
  email: string
}

type Props = {
  children: (business: BusinessContext, logout: () => Promise<void>) => ReactNode
}

const demoMode = import.meta.env.VITE_DEMO_MODE === 'true'

export default function AuthGate({ children }: Props) {
  const [session, setSession] = useState<Session | null>(null)
  const [business, setBusiness] = useState<BusinessContext | null>(null)
  const [setupRequired, setSetupRequired] = useState(false)
  const [loading, setLoading] = useState(!demoMode)
  const [submitting, setSubmitting] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (demoMode) return
    let active = true
    let requestId = 0

    async function verifySession(nextSession: Session | null) {
      const currentRequest = ++requestId
      if (!active) return

      setLoading(true)
      setBusiness(null)
      setSetupRequired(false)
      setSession(nextSession)

      if (!nextSession) {
        setLoading(false)
        return
      }

      try {
        const { data: userData, error: userError } =
          await supabase.auth.getUser()

        if (userError || !userData.user ||
            userData.user.id !== nextSession.user.id) {
          throw new Error('Unable to verify your session.')
        }

        const { data, error: membershipError } = await supabase
          .from('business_memberships')
          .select(`
            business_id,
            role,
            businesses (
              legal_name,
              trading_name,
              is_active
            )
          `)
          .eq('user_id', userData.user.id)
          .eq('is_active', true)
          .limit(10)

        if (membershipError) throw membershipError

        const memberships = (data ?? []) as unknown as Membership[]

        const validMembership = memberships.find(
          (item) => item.businesses?.is_active === true
        )

        if (!validMembership?.businesses) {
          if (memberships.length === 0) {
            if (!active || currentRequest !== requestId) return
            setSetupRequired(true)
            setError('')
            return
          }
          throw new Error(
            'Your account does not have access to an active business.'
          )
        }

        if (!active || currentRequest !== requestId) return

        setBusiness({
          id: validMembership.business_id,
          name: validMembership.businesses.trading_name ||
            validMembership.businesses.legal_name,
          role: validMembership.role,
          email: userData.user.email ?? '',
        })
        setSetupRequired(false)
        setError('')
      } catch (caught) {
        if (!active || currentRequest !== requestId) return

        setBusiness(null)
        setSetupRequired(false)
        setError(
          caught instanceof Error
            ? caught.message
            : 'Unable to verify business access.'
        )
      } finally {
        if (active && currentRequest === requestId) {
          setLoading(false)
        }
      }
    }

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        // Defer Supabase queries outside the auth callback.
        setTimeout(() => {
          if (active) void verifySession(nextSession)
        }, 0)
      }
    )

    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return
      if (sessionError) {
        setError('Unable to restore your session.')
        setLoading(false)
      } else {
        void verifySession(data.session)
      }
    })

    return () => {
      active = false
      requestId++
      listener.subscription.unsubscribe()
    }
  }, [])

  if (demoMode) {
    return <>{children({
      id: '10000000-0000-0000-0000-000000000001',
      name: 'AAMAZ Synthetic Demo',
      role: 'owner',
      email: 'demo@example.invalid',
    }, async () => {})}</>
  }

  async function login(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    setError('')

    try {
      const { error: loginError } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })

      if (loginError) throw loginError
      setPassword('')
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : 'Sign in failed.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  async function logout() {
    const { error: logoutError } = await supabase.auth.signOut()

    if (logoutError) {
      setError('Unable to sign out. Please try again.')
      throw logoutError
    }

    setBusiness(null)
    setSession(null)
    setPassword('')
  }

  if (loading) {
    return (
      <div className="auth-screen">
        <div className="auth-loading">
          <LoaderCircle className="auth-spinner" size={34} />
          <p>Verifying AAMAZ ERP access...</p>
        </div>
      </div>
    )
  }

  if (business && session) {
    return <>{children(business, logout)}</>
  }

  if (session && setupRequired) {
    return <BusinessSetup
      email={session.user.email ?? ''}
      onCreated={created => {
        setBusiness(created)
        setSetupRequired(false)
        setError('')
      }}
    />
  }

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="auth-logo">A</div>
        <h1>AAMAZ ERP</h1>
        <p className="auth-subtitle">
          Business Management & Accounting Platform
        </p>

        <div className="auth-divider" />

        {session ? (
          <>
            <div className="auth-heading">
              <LockKeyhole size={21} />
              <h2>Access unavailable</h2>
            </div>
            <p className="auth-message">
              You are signed in, but your business access could not
              be verified.
            </p>
            {error && <div className="auth-error" role="alert">{error}</div>}
            <button className="auth-button" onClick={() => void logout()}>
              <LogOut size={17} /> Sign out
            </button>
            <button
              className="auth-secondary"
              onClick={() => {
                setError('')
                setLoading(true)
                void supabase.auth.refreshSession().then(({ error }) => {
                  if (error) {
                    setError(error.message)
                    setLoading(false)
                  }
                })
              }}
            >
              Retry verification
            </button>
          </>
        ) : (
          <>
            <div className="auth-heading">
              <Building2 size={22} />
              <h2>Business Login</h2>
            </div>

            <p className="auth-message">
              Sign in to access your business workspace.
            </p>

            <form onSubmit={(event) => void login(event)}>
              <label htmlFor="auth-email">Email address</label>
              <input
                id="auth-email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="Enter your business email"
              />

              <label htmlFor="auth-password">Password</label>
              <input
                id="auth-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Enter your password"
              />

              {error && (
                <div className="auth-error" role="alert">{error}</div>
              )}

              <button
                className="auth-button"
                type="submit"
                disabled={submitting}
              >
                <LockKeyhole size={17} />
                {submitting ? 'Signing in...' : 'Sign in to AAMAZ ERP'}
              </button>
            </form>
          </>
        )}

        <div className="auth-footer">
          <ShieldCheck size={15} />
          Secure business authentication
        </div>
        <small className="auth-version">
          AAMAZ ERP · Development Environment · v0.1.0
        </small>
      </div>
    </div>
  )
}
