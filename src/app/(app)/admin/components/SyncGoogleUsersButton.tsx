'use client'

import { useState } from 'react'
import { usePostHog } from 'posthog-js/react'
import { RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'

interface SyncResult {
  created: number
  updated: number
  skipped: number
  errors: number
  total: number
}

type State =
  | { status: 'idle' }
  | { status: 'syncing' }
  | { status: 'done'; result: SyncResult }
  | { status: 'error'; message: string }

export function SyncGoogleUsersButton() {
  const [state, setState] = useState<State>({ status: 'idle' })
  const posthog = usePostHog()

  async function handleSync() {
    posthog?.capture('admin_google_sync_initiated', {})
    setState({ status: 'syncing' })
    try {
      const res = await fetch('/api/admin/sync-google-users', { method: 'POST' })
      const data = await res.json() as SyncResult & { error?: string }
      if (!res.ok) {
        const message = res.status === 409
          ? 'A sync is in progress. Try again in a moment.'
          : (data.error ?? 'The sync failed.')
        setState({ status: 'error', message })
        toast.error(message)
        return
      }
      setState({ status: 'done', result: data })
      if (data.errors > 0) {
        toast.error(data.errors === 1 ? 'The sync finished with 1 error.' : `The sync finished with ${data.errors} errors.`)
      } else {
        toast.success(`Synced: ${data.created} added, ${data.updated} updated`)
      }
    } catch {
      setState({ status: 'error', message: 'Network error. The sync did not finish.' })
      toast.error('Network error. The sync did not finish.')
    }
  }

  const syncing = state.status === 'syncing'
  return (
    <div className="space-y-3">
      <Button variant="outline" onClick={handleSync} disabled={syncing}>
        <Icon icon={RefreshCw} size="sm" className={syncing ? 'animate-spin' : undefined} />
        {syncing ? 'Syncing' : 'Sync Google users'}
      </Button>
      <div role="status" aria-live="polite" className="text-sm">
        {state.status === 'syncing' && (
          <p className="text-muted-foreground">Getting the accounts from Google Workspace.</p>
        )}
        {state.status === 'done' && (
          <>
            <p>
              <span className="font-medium">{state.result.created} added</span>, {state.result.updated} updated,{' '}
              {state.result.skipped} not changed, of {state.result.total}.
            </p>
            {state.result.errors > 0 && (
              <p className="mt-1 font-medium text-destructive">
                {state.result.errors === 1 ? '1 account had an error.' : `${state.result.errors} accounts had an error.`}
              </p>
            )}
          </>
        )}
        {state.status === 'error' && <p className="font-medium text-destructive">{state.message}</p>}
      </div>
    </div>
  )
}
