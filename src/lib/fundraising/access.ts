import { createClient } from '@/lib/supabase/server'
import { isFundraisingDemo } from '@/lib/fundraising/config'

/** Middleware is not the only access check. Fail closed on authentication errors. */
export async function mayViewFundraising(): Promise<boolean> {
  if (isFundraisingDemo()) return true
  try {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.getUser()
    return !error && Boolean(data.user?.email?.toLowerCase().endsWith('@youngmuslims.com'))
  } catch {
    return false
  }
}
