'use client'

// Part-1 onboarding — the mandatory typeform. Middleware redirects users with
// onboarding_completed_at = null here. Reference data (subregions / NeighborNets
// / roles) comes from Supabase via OnboardingReferenceProvider (authenticated →
// real data). On completion, completePart1Onboarding persists everything and
// sets onboarding_completed_at, then loads the app.

import posthog from 'posthog-js'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { OnboardingFlow, OTHER_VALUE } from '@/components/onboarding-flow/OnboardingFlow'
import { completePart1Onboarding } from '@/lib/supabase/onboarding'
import { toUserMessage } from '@/lib/errors/userMessage'
import {
  OnboardingReferenceProvider,
  useOnboardingReference,
} from '@/contexts/OnboardingReferenceContext'

function OnboardingContent() {
  const { subregions, neighborNets, roleTypes, isLoading, error } = useOnboardingReference()

  // The authenticated flow MUST render with real DB options, whose values are
  // UUIDs. We never fall through to OnboardingFlow's hardcoded, name-valued
  // preview lists here — a completed answer would then write a non-UUID string
  // into a FK column and the save would fail, leaving onboarding uncompletable.
  const hasReferenceData = subregions.length > 0 && roleTypes.length > 0

  if (isLoading) {
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-lg items-center justify-center px-5">
        <p className="text-sm text-muted-foreground">Loading…</p>
      </div>
    )
  }

  if (error || !hasReferenceData) {
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col items-center justify-center gap-4 px-5 text-center">
        <p className="text-sm text-muted-foreground">
          {error ?? 'We couldn’t load the setup options. Please try again.'}
        </p>
        <Button onClick={() => window.location.reload()}>Try again</Button>
      </div>
    )
  }

  return (
    <OnboardingFlow
      onComplete={async (answers) => {
        let result: { success: boolean; error?: string }
        try {
          // Resolve raw answers to what the DB accepts. Only a value that is a
          // known id is written to a FK column; "Other / N/A" writes nothing,
          // and a role that isn't a known id is the title the member typed.
          const pick = (v: unknown) =>
            typeof v === 'string' && v.trim() && v !== OTHER_VALUE ? v.trim() : undefined
          const subregion = pick(answers.subregion)
          const neighborNet = pick(answers.neighbornet)
          const role = pick(answers.role)
          const isRoleType = roleTypes.some((rt) => rt.id === role)
          result = await completePart1Onboarding({
            subregionId: subregions.some((s) => s.id === subregion) ? subregion : undefined,
            neighborNetId: neighborNets.some((nn) => nn.id === neighborNet)
              ? neighborNet
              : undefined,
            roleTypeId: isRoleType ? role : undefined,
            roleTypeCustom: isRoleType ? undefined : role,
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
      roles={roleTypes.map((rt) => ({ value: rt.id, label: rt.name }))}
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
