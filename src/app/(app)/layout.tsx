import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { AppShell } from '@/components/layout'
import { getCurrentUserRow } from '@/lib/supabase/current-user'
import { createClient } from '@/lib/supabase/server'
import { hasNoOpenRole, ROLE_PROMPT_SKIP_COOKIE } from '@/lib/role-prompt'

export const dynamic = 'force-dynamic'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Everyone signed in needs a role waiting for approval (or approved). Anyone
  // without one is sent to pick it. "I don't hold a role" skips it for this
  // browser session only, so it comes back at the next sign-in.
  const userRow = await getCurrentUserRow()
  if (userRow) {
    const skipped = (await cookies()).get(ROLE_PROMPT_SKIP_COOKIE)?.value === userRow.id
    if (!skipped && (await hasNoOpenRole(await createClient(), userRow.id))) {
      redirect('/choose-role/')
    }
  }
  return <AppShell>{children}</AppShell>
}
