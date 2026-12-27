'use client'

import { useCallback, useEffect, useState } from 'react'
import { YMLoginForm } from '@/components/auth/YMLoginForm'
import { DoorwayArt } from '@/components/brand/doorway-art'
import { YMWordmark } from '@/components/brand/ym-logo'
import { toUserMessage } from '@/lib/errors/userMessage'

// A signed-in member never sees this page: middleware sends them on from
// /login. So it renders the form straight away, with no client auth check.
export default function LoginPage() {
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // Middleware adds ?error=... when it sends somebody here.
  useEffect(() => {
    const reason = new URLSearchParams(window.location.search).get('error')
    if (reason === 'session_expired') setNotice('Your session ended.')
    if (reason === 'invalid_domain') {
      setError('That Google account is not a member account. Use your youngmuslims.com account.')
    }
  }, [])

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
    // Phone: one dark screen, with the content at the bottom, near the thumb.
    // Desktop: a split. The brand is on the left, and sign-in is on the right.
    <main className="relative flex min-h-dvh flex-col justify-end bg-foreground px-5 pb-10 pt-[calc(env(safe-area-inset-top)+64px)] text-background lg:pt-0 lg:justify-center lg:bg-background lg:px-0 lg:pb-0 lg:text-foreground">
      <DoorwayArt className="inset-0 lg:right-1/2" />
      <YMWordmark label="Young Muslims" className="absolute left-5 top-[calc(env(safe-area-inset-top)+26px)] z-10 h-[14px] w-auto text-background lg:left-12 lg:top-10 lg:h-5" />

      <div className="relative z-10 lg:ml-[50%] lg:w-1/2 lg:px-[clamp(48px,8vw,140px)]">
        <h1 className="doorway-rise-1 mb-3 max-w-[16ch] font-display text-2xl uppercase leading-[1.45] lg:fixed lg:bottom-14 lg:left-12 lg:mb-0 lg:max-w-[11ch] lg:text-[40px] lg:text-background">
          The Young Muslims app
        </h1>
        <p className="doorway-rise-1 mb-3 hidden text-[32px] font-bold leading-tight tracking-tight lg:block">Sign in</p>
        <YMLoginForm onSuccess={handleGoogleSuccess} onError={handleGoogleError} error={error} notice={notice} />
      </div>
    </main>
  )
}
