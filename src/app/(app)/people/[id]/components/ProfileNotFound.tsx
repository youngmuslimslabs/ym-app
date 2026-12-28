'use client'

import { useRouter } from 'next/navigation'

import { PageHeader } from '@/components/layout/page-header'
import { StateMessage } from '@/components/ui/state-message'

import { PersonFrame } from './PersonFrame'

interface ProfileNotFoundProps {
  /** Set when the load failed. Without it, the member does not exist or has not joined. */
  error?: string
  onRetry?: () => void
}

/** Shown when a person's page has no profile, or when the load failed. */
export function ProfileNotFound({ error, onRetry }: ProfileNotFoundProps) {
  const router = useRouter()
  return (
    <PersonFrame>
      <PageHeader title={error ? 'Profile' : 'Profile not found'} className="mt-2" />
      {error ? (
        <StateMessage
          kind="error"
          title="This profile did not load"
          action={onRetry ? { label: 'Try again', onClick: onRetry } : undefined}
          className="mt-6"
        >
          {error}
        </StateMessage>
      ) : (
        <StateMessage
          title="No profile at this address"
          action={{ label: 'Go to People', onClick: () => router.push('/people') }}
          className="mt-6"
        >
          This member does not exist, or has not joined yet.
        </StateMessage>
      )}
    </PersonFrame>
  )
}
