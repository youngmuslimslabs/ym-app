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
    await supabase.auth.signOut()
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

  return (
    <main className="mx-auto max-w-2xl space-y-8 px-6 py-12">
      <div>
        <div className="mb-2 text-xs uppercase tracking-widest text-muted-foreground">Local only</div>
        <h1 className="text-3xl font-semibold tracking-tight">Sign in as a test persona</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Fake accounts on your local Supabase. This page does not exist outside local development.
        </p>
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
