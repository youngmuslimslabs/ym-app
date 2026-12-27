'use client'

import Script from 'next/script'
import { useState, useEffect, useCallback, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { signInWithGoogle } from '@/app/auth/actions'
import { NEXT_PARAM } from '@/lib/auth/next-path'

const ALLOWED_DOMAIN = 'youngmuslims.com'

// Proper TypeScript interfaces for Google Identity Services
interface GoogleCredentialResponse {
  credential: string
  select_by?: string
}

interface GoogleAccounts {
  id: {
    initialize: (config: {
      client_id: string
      callback: (response: GoogleCredentialResponse) => void
      hosted_domain?: string
    }) => void
    renderButton: (
      parent: HTMLElement | null,
      options: {
        type?: string
        theme?: string
        size?: string
        text?: string
        shape?: string
        logo_alignment?: string
        width?: number
      }
    ) => void
    cancel: () => void
  }
}

declare global {
  interface Window {
    google: {
      accounts: GoogleAccounts
    }
    handleSignInWithGoogle: (response: GoogleCredentialResponse) => void
  }
}

// Google's max button width is 400px (per GsiButtonConfiguration). We render
// the button at the container's exact width so it fills the slot and there's
// no leftover space for the fixed-width iframe to sit off-center in.
const GSI_MAX_WIDTH = 400
const SIGN_IN_TIMEOUT_MS = 30_000

interface GoogleSignInButtonProps {
  // Called once the session is set, with where to go next (?next= or /home).
  // The caller navigates; the button stays on "Signing in..." until it does.
  onSuccess?: (destination: string) => void
  onError?: (error: string) => void
}

export default function GoogleSignInButton({
  onSuccess,
  onError
}: GoogleSignInButtonProps) {
  const [phase, setPhase] = useState<'idle' | 'pending' | 'timeout'>('idle')
  const isLoading = phase === 'pending'
  const busy = useRef(false)
  const timer = useRef<number | null>(null)

  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
  }, [])

  // Ref to the container Google renders its (fixed-width) button into.
  const containerRef = useRef<HTMLDivElement>(null)
  // Last pixel width we rendered at — lets the ResizeObserver skip no-op
  // re-renders and avoid re-initializing GIS on every sub-pixel reflow.
  const lastRenderedWidth = useRef(0)

  // Memoized sign-in handler - stable reference across renders
  const handleSignInWithGoogle = useCallback(async (response: GoogleCredentialResponse) => {
    if (busy.current) return
    busy.current = true
    setPhase('pending')
    timer.current = window.setTimeout(() => {
      timer.current = null
      setPhase('timeout')
    }, SIGN_IN_TIMEOUT_MS)
    try {
      // Decode the JWT to check the email domain before sending to Supabase
      const payload = JSON.parse(atob(response.credential.split('.')[1]))

      // Domain validation is enforced by middleware
      // This client-side check provides immediate feedback
      // Verify email domain
      if (!payload.email?.endsWith(`@${ALLOWED_DOMAIN}`)) {
        const errorMsg = `Access restricted to @${ALLOWED_DOMAIN} accounts only`
        onError?.(errorMsg)
        busy.current = false
        setPhase('idle')
        return
      }

      // Exchange the ID token on the server, which sets the session cookies
      // on its response, so the next page load is already signed in.
      const next = new URLSearchParams(window.location.search).get(NEXT_PARAM)
      const result = await signInWithGoogle(response.credential, next)
      // A timeout or unmount retires the callback, including late successes.
      if (timer.current === null) return
      if (!result.success) throw new Error(result.error)

      onSuccess?.(result.destination)
    } catch (error: unknown) {
      if (timer.current === null) return
      if (process.env.NODE_ENV === 'development') {
        console.error('Google sign in error:', error)
      }
      const rawMessage = error instanceof Error ? error.message : String(error)
      try {
        import('posthog-js').then(({ default: posthog }) => {
          posthog.capture('user_login_failed', { error_message: rawMessage })
        })
      } catch { /* observability */ }
      busy.current = false
      setPhase('idle')
      onError?.(rawMessage)
    } finally {
      if (timer.current !== null) window.clearTimeout(timer.current)
      timer.current = null
    }
  }, [onSuccess, onError])

  // Memoized button renderer - stable reference
  // Note: Uses window.handleSignInWithGoogle which is set in useEffect
  const renderGoogleButton = useCallback(() => {
    if (!window.google || !process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID) {
      return
    }

    const buttonElement = containerRef.current
    if (!buttonElement) {
      return
    }

    // Measure the container. Google bakes a fixed pixel width into the button
    // at render time and never resizes it, so we pass an explicit width that
    // matches the slot. If the element hasn't been laid out yet (width 0):
    //   - with a ResizeObserver available, bail and let it call us back once
    //     there's a real width (this eliminates the "rendered before layout
    //     settled" race);
    //   - without one, fall back to rendering with no explicit width so the
    //     button still appears (a functional button beats no button).
    const measured = Math.floor(buttonElement.getBoundingClientRect().width)
    const canObserve = typeof ResizeObserver !== 'undefined'
    if (measured === 0 && canObserve) {
      return
    }
    const width = measured > 0 ? Math.min(measured, GSI_MAX_WIDTH) : undefined
    lastRenderedWidth.current = width ?? 0

    // Clear any existing button content before re-rendering
    buttonElement.innerHTML = ''

    // Initialize Google Identity Services
    window.google.accounts.id.initialize({
      client_id: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID,
      callback: window.handleSignInWithGoogle,
      hosted_domain: ALLOWED_DOMAIN,
    })

    // Disable automatic One Tap prompt
    // This ensures only our custom button is shown, not Google's floating One Tap UI
    window.google.accounts.id.cancel()

    // Render the sign-in button at the measured width so the iframe fills the
    // slot exactly — no descendant-selector CSS hacks needed to center it.
    window.google.accounts.id.renderButton(buttonElement, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      text: 'continue_with',
      shape: 'rectangular',
      logo_alignment: 'left',
      // Omitted when unmeasurable — GIS then sizes itself as before.
      ...(width !== undefined ? { width } : {}),
    })
  }, [])

  // Effect to render button whenever component mounts or Google SDK loads
  useEffect(() => {
    // Make the callback function globally available
    window.handleSignInWithGoogle = handleSignInWithGoogle

    // If Google is already loaded, render immediately
    if (window.google) {
      renderGoogleButton()
    }

    // Re-render when the container's width changes. This handles three cases:
    // 1) the initial layout settling after mount (measured width goes 0 → real),
    // 2) viewport resize / device rotation, and
    // 3) the login card's entry animation completing.
    // We only re-render when the integer width actually changes, so GIS isn't
    // re-initialized on every sub-pixel reflow.
    const container = containerRef.current
    let observer: ResizeObserver | undefined
    if (container && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        if (!window.google) return
        const width = Math.min(
          Math.floor(container.getBoundingClientRect().width),
          GSI_MAX_WIDTH
        )
        if (width > 0 && width !== lastRenderedWidth.current) {
          renderGoogleButton()
        }
      })
      observer.observe(container)
    }

    // Cleanup: remove global reference when component unmounts
    return () => {
      observer?.disconnect()
      // Cast to any to allow deletion of global property
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      delete (window as any).handleSignInWithGoogle
    }
  }, [handleSignInWithGoogle, renderGoogleButton])

  // Function to initialize when script first loads
  const initializeGoogleSignIn = useCallback(() => {
    // Make the callback function globally available
    window.handleSignInWithGoogle = handleSignInWithGoogle
    // Render the button
    renderGoogleButton()
  }, [handleSignInWithGoogle, renderGoogleButton])

  // Reload preserves ?next and starts with a fresh action queue, so retry
  // cannot get stuck behind the original request or submit a second token.
  if (phase === 'timeout') {
    return (
      <div className="space-y-3 text-center">
        <p role="alert" className="text-sm">Sign-in is taking too long. Check your connection and try again.</p>
        <Button type="button" onClick={() => window.location.reload()}>Try again</Button>
      </div>
    )
  }

  return (
    <>
      <Script
        src="https://accounts.google.com/gsi/client"
        strategy="afterInteractive"
        onLoad={initializeGoogleSignIn}
      />

      <div className="w-full">
        {/* Google renders a fixed-width button here. We size it to this
            container's width (see renderGoogleButton), so a simple centered
            flex is enough — no descendant-selector overrides to fight GIS's
            internal DOM, which is what made centering flaky before. */}
        <div
          ref={containerRef}
          id="google-signin-button"
          // Hidden, not removed, while the sign-in is in progress: Google owns this node.
          className={isLoading ? 'hidden' : 'flex w-full justify-center'}
        />

        {/* Loading overlay */}
        {/* The status region is always mounted. A live region that mounts with
            its text already inside is often not announced. */}
        {/* In progress: the same height as the button, so nothing moves. */}
        <div role="status" className={isLoading ? 'flex h-11 flex-col justify-center gap-2' : undefined}>
          {isLoading && (
            <>
              <span className="font-semibold">Signing in...</span>
              <span aria-hidden="true" className="relative block h-0.5 w-full overflow-hidden bg-current/20">
                <span className="signin-bar absolute inset-y-0 left-0 w-1/3 bg-current" />
              </span>
            </>
          )}
        </div>
      </div>
    </>
  )
}