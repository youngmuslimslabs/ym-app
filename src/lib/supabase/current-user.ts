import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import { unverifiedJwtSub } from '@/lib/supabase/session-sub'

// Request-scoped lookups for server components. React `cache()` dedupes these
// per render, so a page, its sections and its data loaders share one Auth check
// and one users-row read instead of each repeating the round-trips.

// Verified with Supabase Auth (getUser, not getSession) — the session cookie
// alone isn't trusted in server code.
export const getAuthUser = cache(async () => {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user
})

export interface CurrentUserRow {
  id: string
  first_name: string | null
  last_name: string | null
}

async function readUserRow(authId: string) {
  const supabase = await createClient()
  return supabase
    .from('users')
    .select('id, first_name, last_name')
    .eq('auth_id', authId)
    .maybeSingle()
}

// The signed-in user's public.users row (auth_id → users.id), or null when
// signed out or not yet linked.
//
// The row read starts at the same time as the Auth check, with the user id from
// the session cookie. That id is not verified at that point: Supabase verifies
// the token on the read, and the row is used only if the Auth check gives the
// same id.
export const getCurrentUserRow = cache(async (): Promise<CurrentUserRow | null> => {
  const supabase = await createClient()
  const {
    data: { session },
  } = await supabase.auth.getSession()
  const sessionSub = unverifiedJwtSub(session?.access_token)
  const early = sessionSub ? readUserRow(sessionSub).then((r) => r, () => null) : null

  const authUser = await getAuthUser()
  if (!authUser) return null

  const { data, error } =
    (early && sessionSub === authUser.id ? await early : null) ?? (await readUserRow(authUser.id))
  if (error) {
    console.error('getCurrentUserRow: users lookup failed', error)
    return null
  }
  return data
})
