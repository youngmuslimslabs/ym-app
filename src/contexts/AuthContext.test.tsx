import { useState } from 'react'
import { act, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Listener = (event: string, session: { user: { id: string; email: string } } | null) => void

const h = vi.hoisted(() => ({
  listener: null as Listener | null,
  session: null as { user: { id: string; email: string } } | null,
  sessionError: null as { message: string } | null,
  getSession: vi.fn(),
  serverSignOut: vi.fn(),
  fullPageLoad: vi.fn(),
}))

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: {
      getSession: () => {
        h.getSession()
        return Promise.resolve({ data: { session: h.session }, error: h.sessionError })
      },
      onAuthStateChange: (cb: Listener) => {
        h.listener = cb
        return { data: { subscription: { unsubscribe: vi.fn() } } }
      },
      signOut: vi.fn(),
    },
  }),
}))
vi.mock('@/app/auth/actions', () => ({ signOut: () => h.serverSignOut() }))
vi.mock('@/lib/full-page-load', () => ({
  fullPageLoad: (url: string) => h.fullPageLoad(url),
  isLeavingPage: () => false,
}))
vi.mock('posthog-js/react', () => ({ usePostHog: () => null }))

import { AuthProvider, useAuth } from './AuthContext'

const member = { user: { id: 'u1', email: 'member@youngmuslims.com' } }

function Probe() {
  const { sessionEnded, loading, signOut } = useAuth()
  const [failed, setFailed] = useState(false)
  return (
    <>
      <p>{loading ? 'loading' : sessionEnded ? 'ended' : 'ok'}</p>
      {failed && <p>log out failed</p>}
      <button onClick={() => void signOut().catch(() => setFailed(true))}>Log out</button>
    </>
  )
}

async function mount() {
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  )
  await waitFor(() => expect(screen.queryByText('loading')).not.toBeInTheDocument())
}

describe('AuthContext sessionEnded', () => {
  beforeEach(() => {
    h.session = null
    h.sessionError = null
    h.getSession.mockClear()
    h.serverSignOut.mockReset()
    h.fullPageLoad.mockReset()
  })

  it('is false on the first load with no session', async () => {
    await mount()
    act(() => h.listener?.('INITIAL_SESSION', null))
    expect(screen.getByText('ok')).toBeInTheDocument()
  })

  it('is true when a signed-in member loses the session', async () => {
    h.session = member
    await mount()
    act(() => h.listener?.('SIGNED_OUT', null))
    expect(screen.getByText('ended')).toBeInTheDocument()
  })

  it('goes back to false when the member signs in again', async () => {
    h.session = member
    await mount()
    act(() => h.listener?.('SIGNED_OUT', null))
    act(() => h.listener?.('SIGNED_IN', member))
    expect(screen.getByText('ok')).toBeInTheDocument()
  })

  it('is false when a wrong-domain account is rejected', async () => {
    await mount()
    act(() => h.listener?.('SIGNED_IN', { user: { id: 'x', email: 'someone@example.com' } }))
    act(() => h.listener?.('SIGNED_OUT', null))
    expect(screen.getByText('ok')).toBeInTheDocument()
  })

  it('is false while the member logs out', async () => {
    h.session = member
    // The server action stays pending: the log out is in progress.
    h.serverSignOut.mockReturnValue(new Promise(() => {}))
    await mount()
    act(() => screen.getByRole('button', { name: 'Log out' }).click())
    act(() => h.listener?.('SIGNED_OUT', null))
    expect(screen.getByText('ok')).toBeInTheDocument()
  })

  it('loads Login with a full page load after the server ends the session', async () => {
    h.session = member
    h.serverSignOut.mockResolvedValue({ success: true })
    await mount()
    act(() => screen.getByRole('button', { name: 'Log out' }).click())
    await waitFor(() => expect(h.fullPageLoad).toHaveBeenCalledWith('/login/'))
    // The sign-out event that follows is the member's own: no "session ended".
    act(() => h.listener?.('SIGNED_OUT', null))
    expect(screen.getByText('ok')).toBeInTheDocument()
  })

  it('stays on the page when the server cannot end the session and the session is still there', async () => {
    h.session = member
    h.serverSignOut.mockResolvedValue({ success: false, error: 'Failed to fetch' })
    await mount()
    act(() => screen.getByRole('button', { name: 'Log out' }).click())
    await waitFor(() => expect(screen.getByText('log out failed')).toBeInTheDocument())
    expect(h.fullPageLoad).not.toHaveBeenCalled()
  })

  it('stays on the page when the session cannot be read after a failed log out', async () => {
    h.session = member
    h.serverSignOut.mockRejectedValue(new Error('offline'))
    await mount()
    h.session = null
    h.sessionError = { message: 'Failed to fetch' }
    act(() => screen.getByRole('button', { name: 'Log out' }).click())
    await waitFor(() => expect(screen.getByText('log out failed')).toBeInTheDocument())
    expect(h.fullPageLoad).not.toHaveBeenCalled()
  })

  it('loads Login when the server action fails and the session is already gone', async () => {
    h.session = member
    // A dead session: the middleware turns the action call away.
    h.serverSignOut.mockRejectedValue(new Error('redirected'))
    await mount()
    h.session = null
    act(() => screen.getByRole('button', { name: 'Log out' }).click())
    await waitFor(() => expect(h.fullPageLoad).toHaveBeenCalledWith('/login/'))
  })

  it('is true when the member returns to the tab and the session is gone', async () => {
    h.session = member
    await mount()
    // A log out in a different tab: no event here, and the session is gone.
    h.session = null
    act(() => document.dispatchEvent(new Event('visibilitychange')))
    await waitFor(() => expect(screen.getByText('ended')).toBeInTheDocument())
  })

  it('stays false when the member returns to the tab and the session is there', async () => {
    h.session = member
    await mount()
    h.getSession.mockClear()
    act(() => document.dispatchEvent(new Event('visibilitychange')))
    await waitFor(() => expect(h.getSession).toHaveBeenCalled())
    expect(screen.getByText('ok')).toBeInTheDocument()
  })

  it('stays false when the session cannot be read, such as offline', async () => {
    h.session = member
    await mount()
    // A failed token refresh gives no session and an error. The cookie is still valid.
    h.session = null
    h.sessionError = { message: 'Failed to fetch' }
    h.getSession.mockClear()
    act(() => document.dispatchEvent(new Event('visibilitychange')))
    await waitFor(() => expect(h.getSession).toHaveBeenCalled())
    await Promise.resolve()
    expect(screen.getByText('ok')).toBeInTheDocument()
  })
})
