/**
 * The auth user id (`sub`) in a Supabase access token. NOT verified.
 *
 * Use it only to start a query at the same time as the auth check. Supabase
 * verifies the token on that query, and RLS applies to it. Use the result only
 * after the auth check gives the same id.
 */
export function unverifiedJwtSub(token: string | null | undefined): string | null {
  if (!token) return null
  try {
    const payload = token.split('.')[1]
    if (!payload) return null
    const json: unknown = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
    const sub = (json as { sub?: unknown } | null)?.sub
    return typeof sub === 'string' && sub.length > 0 ? sub : null
  } catch {
    return null
  }
}
