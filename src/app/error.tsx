'use client'

import { startTransition, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { usePostHog } from 'posthog-js/react'
import { ErrorFallbackCard } from '@/components/ErrorFallbackCard'
import { OfflineState } from '@/components/layout/screen-states'
import { useOnline } from '@/hooks/use-online'

interface ErrorProps {
  error: Error & { digest?: string }
  reset: () => void
}

export default function Error({ error, reset }: ErrorProps) {
  const posthog = usePostHog()
  const online = useOnline()
  const router = useRouter()

  // reset() alone shows the same server result again. refresh() asks the
  // server again, so a failure that is over (a permission check) can recover.
  const retry = () =>
    startTransition(() => {
      router.refresh()
      reset()
    })

  useEffect(() => {
    console.error('Route error:', error)
  }, [error])

  useEffect(() => {
    posthog?.captureException(error)
  }, [error, posthog])

  // With no connection, the cause is known: say so in place of the general error.
  if (!online) return <OfflineState onRetry={retry} />

  return <ErrorFallbackCard onReset={retry} error={error} />
}
