'use client'

import { useCallback, useState } from 'react'
import { YMLoginForm } from '@/components/auth/YMLoginForm'
import { toUserMessage } from '@/lib/errors/userMessage'

// A signed-in member never sees this page: middleware sends them on from
// /login. So it renders the form straight away, with no client auth check.
export default function LoginPage() {
  const [error, setError] = useState<string | null>(null)

  // The server action has already set the session cookies, so a full page load
  // arrives signed in, and every client (AuthContext included) starts fresh
  // from them. replace() keeps /login out of the Back history.
  const handleGoogleSuccess = useCallback((destination: string) => {
    window.location.replace(destination)
  }, [])

  // Memoized so GoogleSignInButton's render effect keeps a stable callback
  // identity and doesn't re-initialise the Google button on every re-render.
  const handleGoogleError = useCallback((rawMessage: string) => {
    console.error('Login error:', rawMessage)
    setError(toUserMessage(rawMessage, { action: 'sign in with Google' }))
  }, [])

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
