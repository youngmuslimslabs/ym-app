'use client'

// Part-1 onboarding — the mandatory typeform. Middleware redirects users with
// onboarding_completed_at = null here. Reference data (subregions / NeighborNets)
// comes from Supabase via OnboardingReferenceProvider (authenticated →
// real data). On completion, completePart1Onboarding persists everything and
// sets onboarding_completed_at, then loads the app.

import posthog from 'posthog-js'
import { toast } from 'sonner'

import { Skeleton } from '@/components/ui/skeleton'
import { StateMessage } from '@/components/ui/state-message'
import { OnboardingFlow, OTHER_VALUE } from '@/components/onboarding-flow/OnboardingFlow'
import { completePart1Onboarding } from '@/lib/supabase/onboarding'
import { toUserMessage } from '@/lib/errors/userMessage'
import {
  OnboardingReferenceProvider,
  useOnboardingReference,
} from '@/contexts/OnboardingReferenceContext'

function OnboardingContent() {
  const { subregions, neighborNets, isLoading, error } = useOnboardingReference()

  // The flow is always handed the real DB lists (values are UUIDs), even when
  // they are empty — never OnboardingFlow's hardcoded, name-valued preview
  // lists, which would put a non-UUID string into a FK column. An empty list is
  // not an error: "Other / N/A" is still offered, so nobody is locked out.
  if (isLoading) {
    return (
      <div className="mx-auto min-h-dvh w-full max-w-lg space-y-4 px-5 pt-24" aria-busy="true" aria-label="Loading">
        <Skeleton className="h-9 w-3/4" />
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center px-5">
        <StateMessage
          kind="error"
          title="The setup did not load"
          action={{ label: 'Try again', onClick: () => window.location.reload() }}
        >
          {error}
        </StateMessage>
      </div>
    )
  }

  return (
    <OnboardingFlow
      onComplete={async (answers) => {
        let result: { success: boolean; error?: string }
        try {
          // Resolve raw answers to what the DB accepts. Only a value that is a
          // known id is written to a FK column; "Other / N/A" writes nothing.
          const pick = (v: unknown) =>
            typeof v === 'string' && v !== OTHER_VALUE ? v : undefined
          const subregion = pick(answers.subregion)
          const neighborNet = pick(answers.neighbornet)
          result = await completePart1Onboarding({
            subregionId: subregions.some((s) => s.id === subregion) ? subregion : undefined,
            neighborNetId: neighborNets.some((nn) => nn.id === neighborNet)
              ? neighborNet
              : undefined,
          })
        } catch (err) {
          console.error('Onboarding completion threw:', err)
          result = { success: false, error: toUserMessage(err, { action: 'save your info' }) }
        }
        if (!result.success) {
          try {
            posthog.capture('onboarding_error', {
              error_type: 'completion_failed',
              error_message: result.error,
            })
          } catch { /* observability must not affect error handling */ }
          toast.error(result.error ?? 'Could not save your info. Please try again.')
          return false
        }
        // A full page load rather than router.push: middleware re-reads the
        // now-set onboarding flag on a fresh request, there is no client
        // navigation for a re-tap to supersede, and replace() keeps the
        // finished form out of history (#61).
        window.location.replace('/home')
        return true
      }}
      subregions={subregions.map((s) => ({ value: s.id, label: s.name }))}
      neighborNetsFor={(subregionId: string) =>
        neighborNets
          .filter((nn) => nn.subregion_id === subregionId)
          .map((nn) => ({ value: nn.id, label: nn.name }))
      }
    />
  )
}

export default function OnboardingPage() {
  return (
    <OnboardingReferenceProvider>
      <OnboardingContent />
    </OnboardingReferenceProvider>
  )
}
