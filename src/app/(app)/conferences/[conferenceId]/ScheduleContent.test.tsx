import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { ScheduleContent } from './ScheduleContent'
import type { ScheduleView, Session } from './types'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({ rpc }) }))
vi.mock('./components/ConferenceOnboardingBanner', () => ({ ConferenceOnboardingBanner: () => null }))
vi.mock('./components/DaySchedule', () => ({ DaySchedule: () => null }))
vi.mock('./components/SessionSheet', () => ({
  SessionSheet: ({ onSignup }: { onSignup: (id: string) => void }) =>
    <button onClick={() => onSignup('target')}>Sign up</button>,
}))

const session = (id: string): Session => ({
  id, title: id, conference_id: 'event', start_at: '2035-01-01T12:00:00Z',
  end_at: '2035-01-01T13:00:00Z', capacity: null, speaker: null, room: null,
  is_break: false, description: null, created_at: '', updated_at: '',
})
const initial: ScheduleView = {
  conference: {
    id: 'event', name: 'Event', timezone: 'UTC', status: 'published', start_date: '2035-01-01',
    end_date: '2035-01-01', tagline: null, description: null, location: null,
    published_at: null, created_at: '', updated_at: '',
  },
  sessions: ['target', 'First', 'Second'].map(session),
  currentUserId: 'guest', signupCounts: {}, mySignupSessionIds: new Set(),
  myCheckInSessionIds: new Set(), myFeedback: {},
}

it('requires a new decision when a second tab changes the conflicting signup', async () => {
  rpc.mockResolvedValueOnce({ data: { success: false, conflict_ids: ['First'] } })
     .mockResolvedValueOnce({ data: { success: false, conflict_ids: ['Second'] } })
  render(<ScheduleContent initialView={initial} />)
  fireEvent.click(screen.getByText('Sign up'))
  expect(await screen.findByText('First')).toBeVisible()
  expect(rpc).toHaveBeenCalledWith('confirm_session_signup', { p_session_id: 'target', p_confirmed_ids: [] })
  fireEvent.click(screen.getByText('Replace my sign-up'))
  expect(await screen.findByText('Second')).toBeVisible()
  expect(rpc).toHaveBeenLastCalledWith('confirm_session_signup', {
    p_session_id: 'target', p_confirmed_ids: ['First'],
  })
  fireEvent.click(screen.getByText('Keep my sign-up'))
  expect(rpc).toHaveBeenCalledTimes(2)
})
