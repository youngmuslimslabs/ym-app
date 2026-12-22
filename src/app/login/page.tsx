'use client'

import { useAuth } from '@/contexts/AuthContext'
import { useState, useEffect, useRef, useCallback } from 'react'
import { YMLoginForm } from '@/components/auth/YMLoginForm'
import { PageLoader } from '@/components/ui/page-loader'
import { createClient } from '@/lib/supabase/client'
import { checkOnboardingComplete } from '@/lib/supabase/onboarding'
import { NEXT_PARAM, safeNextPath } from '@/lib/auth/next-path'

const supabase = createClient()
import { toUserMessage } from '@/lib/errors/userMessage'

// Where a signed-in, onboarded member goes next: the page middleware bounced
// them from (?next=), or Home. Read at call time rather than via
// useSearchParams, which would need a Suspense boundary around the page.
// Paths carry the trailing slash (next.config trailingSlash) so the browser
// doesn't spend a 308 hop on them.
function destinationAfterSignIn(isOnboarded: boolean): string {
  if (!isOnboarded) return '/onboarding/?step=1'
  const next = safeNextPath(new URLSearchParams(window.location.search).get(NEXT_PARAM))
  return next ?? '/home/'
}

// A full page load, not router.push. Right after sign-in the in-app router can
// stall on the login page (a stale cached response for the destination, or an
// RSC request racing the freshly written session cookie) until the page is
// refreshed. A real navigation sends the new cookie and skips every client cache,
// which is exactly what the refresh that "fixes" it does. The onboarding "Enter
// the app" button does the same for the same reason.
function goTo(path: string) {
  window.location.assign(path)
}

export default function LoginPage() {
  const { user, loading } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const [showLoader, setShowLoader] = useState(false)
  const isRedirecting = useRef(false)

  // Redirect if already logged in — check onboarding status first
  useEffect(() => {
    if (user && !loading && !isRedirecting.current) {
      isRedirecting.current = true
      checkOnboardingComplete(user.id).then(isComplete => {
        goTo(destinationAfterSignIn(isComplete))
      })
    }
  }, [user, loading])

  // Only show loader if auth check takes more than 150ms
  useEffect(() => {
    const timer = setTimeout(() => {
      if (loading) {
        setShowLoader(true)
      }
    }, 150)
    return () => clearTimeout(timer)
  }, [loading])

  // Memoized so GoogleSignInButton's render effect keeps a stable callback
  // identity — otherwise every LoginPage re-render (e.g. setError) would hand
  // the child new function props, re-run its effect, and re-init/flicker the
  // Google button. Returns whether it navigated so the button knows whether to
  // stay in its loading state.
  const handleGoogleSuccess = useCallback(async (): Promise<boolean> => {
    if (isRedirecting.current) return false
    isRedirecting.current = true
    try {
      // We just signed in, so the session is already in local storage. Use
      // getSession() (local read) instead of getUser() (a network round-trip
      // that re-validates the token against the Auth server) — the extra hop
      // was dead time between the Google prompt closing and navigating. The
      // /home and /onboarding routes are gated server-side by middleware
      // (getUser), so an unverified local session can't slip past routing.
      const { data: { session } } = await supabase.auth.getSession()
      const authUser = session?.user
      if (!authUser) {
        // Signed in but no local session yet — reset so the user can retry and
        // signal "did not navigate" so the button drops its loading state.
        isRedirecting.current = false
        return false
      }
      const isComplete = await checkOnboardingComplete(authUser.id)
      goTo(destinationAfterSignIn(isComplete))
      return true
    } catch (err) {
      // Post-auth routing failed even though sign-in succeeded. Surface it here
      // (not as a login failure in the button) and reset the guard so a retry
      // isn't permanently blocked by isRedirecting.
      isRedirecting.current = false
      const rawMessage = err instanceof Error ? err.message : String(err)
      setError(toUserMessage(rawMessage, { action: 'load your account' }))
      return false
    }
  }, [])

  const handleGoogleError = useCallback((rawMessage: string) => {
    console.error('Login error:', rawMessage)
    setError(toUserMessage(rawMessage, { action: 'sign in with Google' }))
  }, [])

  if (loading && showLoader) {
    return <PageLoader />
  }

  // Don't render login form until we know auth state
  if (loading) {
    return null
  }

  return (
    <div className="login-bg min-h-screen flex items-center justify-center px-4 relative overflow-hidden">
      <div className="login-orb login-orb-1" />
      <div className="login-orb login-orb-2" />
      <div className="relative z-10 flex flex-col gap-4 w-full max-w-sm">
        <YMLoginForm
          onSuccess={handleGoogleSuccess}
          onError={handleGoogleError}
          error={error}
        />
      </div>
    </div>
  )
}