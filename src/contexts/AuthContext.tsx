'use client'

import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { User } from '@supabase/supabase-js'
import { usePostHog } from 'posthog-js/react'
import { fullPageLoad } from '@/lib/full-page-load'
import { createClient } from '@/lib/supabase/client'

const supabase = createClient()

import { signOut as serverSignOut } from '@/app/auth/actions'

interface AuthContextType {
  user: User | null
  loading: boolean
  /**
   * True when a signed-in member lost the session without asking to log out:
   * the session expired or was revoked, and the browser could not renew it.
   * A log out in a different tab sends no event to this tab, because log out
   * runs on the server. It is found when the member returns to this tab.
   */
  sessionEnded: boolean
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [sessionEnded, setSessionEnded] = useState(false)
  // Refs, so the auth listener reads the latest value without a new subscription.
  const hadUserRef = useRef(false)
  const signingOutRef = useRef(false)
  const posthog = usePostHog()

  useEffect(() => {
    const ALLOWED_DOMAIN = 'youngmuslims.com'

    // Domain validation is now handled server-side by middleware
    // We keep this client-side check for immediate UI feedback

    // Check active sessions and validate domain
    supabase.auth.getSession().then(({ data: { session } }) => {
      const user = session?.user

      // Validate domain for existing sessions
      if (user && !user.email?.endsWith(`@${ALLOWED_DOMAIN}`)) {
        if (process.env.NODE_ENV === 'development') {
          console.warn('User with invalid domain detected, signing out')
        }
        supabase.auth.signOut()
        posthog?.reset()
        posthog?.capture('auth_domain_validation_failed', { trigger: 'session_restore', email_domain: user.email?.split('@')[1] ?? 'unknown' })
        setUser(null)
      } else {
        if (user) {
          posthog?.identify(user.id, { email: user.email ?? undefined })
          hadUserRef.current = true
        }
        setUser(user ?? null)
      }
      setLoading(false)
    })

    // Listen for changes on auth state (sign in, sign out, etc.)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      const user = session?.user

      // Validate domain for new sessions
      if (user && !user.email?.endsWith(`@${ALLOWED_DOMAIN}`)) {
        if (process.env.NODE_ENV === 'development') {
          console.warn('User with invalid domain attempted login, signing out')
        }
        supabase.auth.signOut()
        posthog?.reset()
        posthog?.capture('auth_domain_validation_failed', { trigger: 'auth_state_change', email_domain: user.email?.split('@')[1] ?? 'unknown' })
        setUser(null)
      } else {
        if (user) {
          posthog?.identify(user.id, { email: user.email ?? undefined })
          hadUserRef.current = true
          setSessionEnded(false)
        } else {
          posthog?.reset()
          // A sign-out that the member did not start on this page.
          if (event === 'SIGNED_OUT' && hadUserRef.current && !signingOutRef.current) {
            setSessionEnded(true)
          }
        }
        setUser(user ?? null)
      }
      setLoading(false)
    })

    // A log out in a different tab clears the cookie, and sends no event to
    // this tab. Look again when the member comes back to this tab.
    const checkOnReturn = () => {
      if (document.visibilityState !== 'visible') return
      if (!hadUserRef.current || signingOutRef.current) return
      supabase.auth
        .getSession()
        .then(({ data: { session }, error }) => {
          // An error (offline, a failed token refresh) also gives no session.
          // It is not proof of a log out, so do nothing.
          if (error) return
          if (!session && hadUserRef.current && !signingOutRef.current) {
            setSessionEnded(true)
            setUser(null)
          }
        })
        .catch(() => {
          /* offline or a failed refresh: not proof that the session ended */
        })
    }
    document.addEventListener('visibilitychange', checkOnReturn)

    // Back after a log out can bring this page from the browser's page cache,
    // frozen on "Logging out". Load it again, so the server decides.
    const reloadFromCache = (event: PageTransitionEvent) => {
      if (event.persisted && signingOutRef.current) window.location.reload()
    }
    window.addEventListener('pageshow', reloadFromCache)

    return () => {
      subscription.unsubscribe()
      document.removeEventListener('visibilitychange', checkOnReturn)
      window.removeEventListener('pageshow', reloadFromCache)
    }
  }, [posthog])

  const signOut = async () => {
    signingOutRef.current = true
    let result: { success: boolean; error?: string }
    try {
      result = await serverSignOut()
    } catch {
      result = { success: false, error: 'No answer from the server' }
    }
    if (!result.success) {
      // A session that is already dead cannot reach the server action. If the
      // browser reads no session, and that read had no error, the member is
      // out: go to Login. An error (offline) is not proof, so it stays a failure.
      const gone = await supabase.auth
        .getSession()
        .then(({ data, error }) => !error && !data.session)
        .catch(() => false)
      if (gone) result = { success: true }
    }
    if (!result.success) {
      // The session is still there. The caller tells the member.
      signingOutRef.current = false
      throw new Error(result.error ?? 'Log out did not work')
    }
    posthog?.reset()
    // A full page load, so nothing of the member stays in this tab. The
    // promise stays open: the caller keeps its "Logging out" state until the
    // page goes, and the screen does not show the app again for a moment.
    fullPageLoad('/login/')
    await new Promise<never>(() => {})
  }

  return (
    <AuthContext.Provider value={{ user, loading, sessionEnded, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}