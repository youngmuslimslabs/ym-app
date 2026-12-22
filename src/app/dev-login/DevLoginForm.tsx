'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { createClient } from '@/lib/supabase/client'
import { DEV_LOGIN_PASSWORD, DEV_PERSONAS } from '@/lib/dev-login'

export function DevLoginForm() {
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const groups = [...new Set(DEV_PERSONAS.map((p) => p.group))]

  async function signInAs(email: string) {
    setBusy(email)
    const supabase = createClient()
    // 'local' only ends this browser's session; the default 'global' revokes every
    // session for the account, which breaks other open tabs with confusing errors.
    await supabase.auth.signOut({ scope: 'local' })
    const { error } = await supabase.auth.signInWithPassword({ email, password: DEV_LOGIN_PASSWORD })
    setBusy(null)
    if (error) {
      toast.error(`${error.message}. Did you run the local seed (scripts/dev/seed-local.ts)?`)
      return
    }
    // Full navigation so the server picks up the new session cookie.
    window.location.assign('/home/')
    router.refresh()
  }

  // Drops this browser's session even if it is stale (e.g. the account was wiped by a
  // database reset), which a normal sign-out cannot do because the server no longer knows it.
  async function clearSession() {
    const supabase = createClient()
    await supabase.auth.signOut({ scope: 'local' }).catch(() => {})
    document.cookie.split('; ').forEach((c) => {
      const name = c.split('=')[0]
      if (name.startsWith('sb-') || name === 'ym_role_prompt_skipped') {
        document.cookie = `${name}=; path=/; max-age=0`
      }
    })
    toast.success('Signed out of this browser')
    window.location.assign('/dev-login/')
  }

  return (
    <main className="mx-auto max-w-2xl space-y-8 px-6 py-12">
      <div>
        <div className="mb-2 text-xs uppercase tracking-widest text-muted-foreground">Local only</div>
        <h1 className="text-3xl font-semibold tracking-tight">Sign in as a test persona</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Fake accounts on your local Supabase. This page does not exist outside local development.
        </p>
        <Button variant="ghost" size="sm" className="mt-3 -ml-3 text-muted-foreground" onClick={() => void clearSession()}>
          Sign out of this browser
        </Button>
      </div>
      {groups.map((group) => (
        <section key={group} className="space-y-3">
          <h2 className="text-sm font-semibold">{group}</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {DEV_PERSONAS.filter((p) => p.group === group).map((p) => (
              <Button
                key={p.email}
                variant="outline"
                className="h-auto justify-start whitespace-normal py-3 text-left"
                disabled={busy !== null}
                onClick={() => void signInAs(p.email)}
              >
                {busy === p.email ? 'Signing in…' : p.label}
              </Button>
            ))}
          </div>
        </section>
      ))}
    </main>
  )
}
