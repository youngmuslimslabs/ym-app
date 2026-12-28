'use client'

import { useEffect } from 'react'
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

  useEffect(() => {
    console.error('Route error:', error)
  }, [error])

  useEffect(() => {
    posthog?.captureException(error)
  }, [error, posthog])

  // With no connection, the cause is known: say so in place of the general error.
  if (!online) return <OfflineState onRetry={reset} />

  return <ErrorFallbackCard onReset={reset} error={error} />
}
