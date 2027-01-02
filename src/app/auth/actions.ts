'use server'

import { createClient } from '@/lib/supabase/server'
import { safeNextPath } from '@/lib/auth/next-path'
import { logger } from '@/lib/posthog/logger'

const ALLOWED_DOMAIN = 'youngmuslims.com'

export type GoogleSignInResult =
    | { success: true; destination: string }
    | { success: false; error: string }

/**
 * Exchanges a Google Identity Services ID token for a Supabase session on the
 * server. The session cookies are set on this action's response, so the very
 * next request already carries them: no browser-side auth lock, no waiting for
 * the client to persist the session before navigating.
 *
 * Returns where to send the member. Middleware routes anyone who still needs
 * onboarding from there, so this never has to look that up itself.
 */
export async function signInWithGoogle(
    credential: string,
    next: string | null
): Promise<GoogleSignInResult> {
    const supabase = await createClient()

    const { data, error } = await supabase.auth.signInWithIdToken({
        provider: 'google',
        token: credential,
    })

    if (error || !data.user) {
        const message = error?.message ?? 'No user returned from sign-in'
        try {
            await logger.error('google_sign_in_failed', { attrs: { error_status: error?.status } })
        } catch { /* observability must not affect the request path */ }
        return { success: false, error: message }
    }

    // Supabase has verified the token; enforce the domain on the verified email.
    if (!data.user.email?.endsWith(`@${ALLOWED_DOMAIN}`)) {
        await supabase.auth.signOut()
        return { success: false, error: `Access restricted to @${ALLOWED_DOMAIN} accounts only` }
    }

    return { success: true, destination: safeNextPath(next) ?? '/home/' }
}

/**
 * Ends the session on the server. It returns a result and does not redirect:
 * a redirect from a server action is a soft navigation, which resolves the
 * call before the Login page shows and keeps the member in client memory.
 * The caller does a full page load to Login.
 */
export async function signOut(): Promise<{ success: boolean; error?: string }> {
    try {
        const supabase = await createClient()
        const { error } = await supabase.auth.signOut()
        if (error) {
            try {
                await logger.error('sign_out_failed', { attrs: { error_status: error.status } })
            } catch { /* observability */ }
            return { success: false, error: error.message }
        }
        return { success: true }
    } catch (error) {
        try { await logger.error('sign_out_failed') } catch { /* observability */ }
        return { success: false, error: error instanceof Error ? error.message : 'Unknown error' }
    }
}
