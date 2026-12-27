'use server'

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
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
            logger.error('google_sign_in_failed', { attrs: { error_message: message } })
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

export async function signOut() {
    const supabase = await createClient()
    await supabase.auth.signOut()
    redirect('/login/')
}
