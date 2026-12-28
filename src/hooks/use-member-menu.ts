'use client'

import { useEffect, useState } from 'react'

import { createClient } from '@/lib/supabase/client'

export interface InvitedConference {
  id: string
  name: string
}

interface MemberMenu {
  /** The conferences that the member is invited to, by name. */
  conferences: InvitedConference[]
  isAdmin: boolean
}

/**
 * The member's own links: invited conferences, and whether Admin shows.
 *
 * The desktop side menu and the Manage group of the profile page (phone) both
 * use it. RLS filters attendee rows to the member's own. The admin check uses
 * is_event_admin(), the function that the database policies use, so what shows
 * matches what the member can do.
 *
 * Loaded one time for each signed-in member, then again on window focus (a
 * tab that was idle for a long time, such as a newly granted admin), at most
 * one time in 30 seconds. `enabled` false skips the load.
 */
export function useMemberMenu(authId: string | undefined, enabled = true): MemberMenu {
  const [conferences, setConferences] = useState<InvitedConference[]>([])
  const [isAdmin, setIsAdmin] = useState(false)

  useEffect(() => {
    if (!authId || !enabled) return
    let cancelled = false
    let lastFetchStartedAt = 0
    const supabase = createClient()

    async function load() {
      if (Date.now() - lastFetchStartedAt < 30_000) return
      lastFetchStartedAt = Date.now()
      const { data: userRow } = await supabase.from('users').select('id').eq('auth_id', authId!).maybeSingle()
      if (!userRow || cancelled) return
      const [confRes, adminRes] = await Promise.all([
        supabase.from('conference_attendees').select('conferences(id, name)').eq('user_id', userRow.id),
        supabase.rpc('is_event_admin', { p_user_id: userRow.id }),
      ])
      if (cancelled) return
      const list = ((confRes.data ?? []) as { conferences: InvitedConference | null }[])
        .map((r) => r.conferences)
        .filter((c): c is InvitedConference => c !== null)
        .sort((a, b) => a.name.localeCompare(b.name))
      setConferences(list)
      setIsAdmin(Boolean(adminRes.data))
    }

    void load()
    const onFocus = () => {
      void load()
    }
    window.addEventListener('focus', onFocus)
    return () => {
      cancelled = true
      window.removeEventListener('focus', onFocus)
    }
  }, [authId, enabled])

  return { conferences, isAdmin }
}
