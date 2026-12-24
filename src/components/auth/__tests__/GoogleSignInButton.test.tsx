import { render, act, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// Sign-in runs as a server action; stub it.
const { mockSignInWithGoogle } = vi.hoisted(() => ({ mockSignInWithGoogle: vi.fn() }))
vi.mock('@/app/auth/actions', () => ({ signInWithGoogle: mockSignInWithGoogle }))
vi.mock('posthog-js', () => ({ default: { capture: vi.fn() } }))

// next/script is irrelevant here: we drive rendering through the mount effect's
// `if (window.google) renderGoogleButton()` path by putting the GIS SDK on window
// before render, so the <Script> onLoad never needs to fire.
vi.mock('next/script', () => ({ default: () => null }))

import GoogleSignInButton from '../GoogleSignInButton'

const renderButton = vi.fn()
const initialize = vi.fn()
const cancel = vi.fn()

function stubContainerWidth(width: number) {
  // jsdom doesn't lay out, so getBoundingClientRect().width is 0 by default.
  // The component bails on a 0 width (its "not laid out yet" guard), so we must
  // give the container a real measured width or renderButton is never called.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    width,
    height: 40,
    top: 0,
    left: 0,
    right: width,
    bottom: 40,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  } as DOMRect)
}

describe('GoogleSignInButton', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('NEXT_PUBLIC_GOOGLE_CLIENT_ID', 'test-client-id')
    // jsdom has no ResizeObserver; stub one so the component's defer-until-laid-out
    // path (which relies on it) matches real-browser behavior.
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      unobserve() {}
      disconnect() {}
    })
    // Pretend the GIS SDK is already loaded so the mount effect renders.
    ;(window as unknown as { google: unknown }).google = {
      accounts: { id: { initialize, cancel, renderButton } },
    }
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    delete (window as unknown as { google?: unknown }).google
  })

  it('renders the Google button with an explicit numeric width matching the container', async () => {
    stubContainerWidth(334)
    await act(async () => {
      render(<GoogleSignInButton />)
    })

    expect(renderButton).toHaveBeenCalled()
    const options = renderButton.mock.calls[0][1]
    // The core of the centering fix: GIS must be given a concrete width so its
    // fixed-width iframe fills the slot instead of measuring nondeterministically.
    expect(typeof options.width).toBe('number')
    expect(options.width).toBe(334)
  })

  it("clamps the width to Google's 400px maximum", async () => {
    stubContainerWidth(640)
    await act(async () => {
      render(<GoogleSignInButton />)
    })

    const options = renderButton.mock.calls[0][1]
    expect(options.width).toBe(400)
  })

  it('defers rendering when the container has no measured width and a ResizeObserver can call back', async () => {
    stubContainerWidth(0)
    await act(async () => {
      render(<GoogleSignInButton />)
    })

    // With width 0 the component defers to the ResizeObserver rather than baking
    // in a wrong width — so renderButton must not be called on this pass.
    expect(renderButton).not.toHaveBeenCalled()
  })

  it('falls back to rendering without an explicit width when no ResizeObserver exists', async () => {
    // No ResizeObserver to call back, so a functional (self-sized) button beats
    // no button at all.
    vi.stubGlobal('ResizeObserver', undefined)
    stubContainerWidth(0)
    await act(async () => {
      render(<GoogleSignInButton />)
    })

    expect(renderButton).toHaveBeenCalled()
    expect(renderButton.mock.calls[0][1].width).toBeUndefined()
  })

  describe('sign-in', () => {
    // A GIS credential is a JWT; only the payload's email matters client-side.
    const credentialFor = (email: string) =>
      `h.${btoa(JSON.stringify({ email }))}.s`

    afterEach(() => window.history.replaceState(null, '', '/'))

    async function signIn(email: string, props = {}) {
      stubContainerWidth(334)
      await act(async () => {
        render(<GoogleSignInButton {...props} />)
      })
      await act(async () => {
        await window.handleSignInWithGoogle({ credential: credentialFor(email) })
      })
    }

    it('exchanges the token on the server and hands back the destination', async () => {
      window.history.replaceState(null, '', '/login/?next=%2Fpeople%2F')
      mockSignInWithGoogle.mockResolvedValue({ success: true, destination: '/people/' })
      const onSuccess = vi.fn()
      await signIn('zaid@youngmuslims.com', { onSuccess })

      const credential = mockSignInWithGoogle.mock.calls[0][0]
      expect(mockSignInWithGoogle).toHaveBeenCalledWith(credential, '/people/')
      expect(onSuccess).toHaveBeenCalledWith('/people/')
    })

    it('reports a server failure and never calls onSuccess', async () => {
      mockSignInWithGoogle.mockResolvedValue({ success: false, error: 'Invalid token' })
      const onSuccess = vi.fn()
      const onError = vi.fn()
      await signIn('zaid@youngmuslims.com', { onSuccess, onError })

      expect(onError).toHaveBeenCalledWith('Invalid token')
      expect(onSuccess).not.toHaveBeenCalled()
    })

    it('offers a fresh login after a timeout and ignores a late success', async () => {
      vi.useFakeTimers()
      const location = window.location
      const reload = vi.fn()
      Object.defineProperty(window, 'location', { configurable: true, value: { ...location, reload } })
      try {
        let finish!: (result: { success: true; destination: string }) => void
        mockSignInWithGoogle.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
        const onSuccess = vi.fn()
        const onError = vi.fn()
        stubContainerWidth(334)
        render(<GoogleSignInButton onSuccess={onSuccess} onError={onError} />)
        const response = { credential: credentialFor('zaid@youngmuslims.com') }
        act(() => {
          void window.handleSignInWithGoogle(response)
          void window.handleSignInWithGoogle(response)
        })
        expect(screen.getByText('Signing in...')).toBeInTheDocument()
        await act(async () => { await vi.advanceTimersByTimeAsync(30_000) })
        expect(screen.queryByText('Signing in...')).not.toBeInTheDocument()
        expect(mockSignInWithGoogle).toHaveBeenCalledTimes(1)
        fireEvent.click(screen.getByRole('button', { name: /try again/i }))
        expect(reload).toHaveBeenCalledOnce()
        await act(async () => { finish({ success: true, destination: '/home/' }) })
        expect(onSuccess).not.toHaveBeenCalled()
        expect(onError).not.toHaveBeenCalled()
      } finally {
        vi.useRealTimers()
        Object.defineProperty(window, 'location', { configurable: true, value: location })
      }
    })

    it('rejects another domain before calling the server', async () => {
      const onError = vi.fn()
      await signIn('someone@gmail.com', { onError })

      expect(mockSignInWithGoogle).not.toHaveBeenCalled()
      expect(onError).toHaveBeenCalledWith('Access restricted to @youngmuslims.com accounts only')
    })
  })
})
