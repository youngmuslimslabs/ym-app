import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RoleRequestsList } from './RoleRequestsList'
import type { RoleRequest } from '@/lib/supabase/queries/roleRequests'

const { rpc, refresh, error, success } = vi.hoisted(() => ({
  rpc: vi.fn(), refresh: vi.fn(), error: vi.fn(), success: vi.fn(),
}))

vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({ rpc }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))
vi.mock('sonner', () => ({ toast: { error, success, dismiss: vi.fn() } }))

const request: RoleRequest = {
  assignment_id: 'assignment', request_version: 'reviewed-version',
  user_id: 'member', email: 'member@example.com', first_name: 'Test', last_name: 'Member',
  role_type_id: 'type', role_type_name: 'Core Team', role_type_code: 'ct_member',
  role_type_custom: null, scope_id: 'area', scope_type: 'neighbor_net', scope_label: 'Area',
  requested_at: '2026-01-01', status: 'pending', needs_scope: false,
}

describe('stale role requests', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    rpc.mockResolvedValue({ data: { success: false, code: 'stale_request', error: 'Request changed' }, error: null })
    render(<RoleRequestsList requests={[request]} roleTypes={[]} />)
  })

  it.each(['Approve', 'Decline'])('checks the original version on %s and refreshes on conflict', async action => {
    fireEvent.click(screen.getByRole('button', { name: action }))
    if (action === 'Decline') {
      const dialog = within(screen.getByRole('dialog'))
      fireEvent.change(dialog.getByRole('textbox'), { target: { value: 'Already filled' } })
      fireEvent.click(dialog.getByRole('button', { name: action }))
    }

    await waitFor(() => expect(refresh).toHaveBeenCalledOnce())
    expect(rpc).toHaveBeenCalledWith(action === 'Decline' ? 'reject_role' : 'verify_role', expect.objectContaining({
      p_assignment_id: request.assignment_id,
      p_expected_version: request.request_version,
    }))
    expect(error).toHaveBeenCalledWith('Request changed')
    expect(success).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
