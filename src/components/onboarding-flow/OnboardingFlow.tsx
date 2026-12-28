'use client'

import { useState } from 'react'
import { ChevronLeft } from 'lucide-react'

import { YMWordmark } from '@/components/brand/ym-logo'
import { HeaderShapes } from '@/components/layout/header-shapes'
import { Icon } from '@/components/ui/icon'

import { EnterAppButton } from './EnterAppButton'
import { useOnboardingFlow } from './useOnboardingFlow'
import { ChoiceStep, type SelectOption } from './steps'

// NOTE: static option lists for the auth-free preview and tests. The live flow
// is handed real options from Supabase (subregions/neighbor_nets).
const SUBREGIONS: SelectOption[] = ['Houston', 'Dallas', 'Austin', 'DMV', 'Bay Area'].map(
  (v) => ({ value: v, label: v }),
)

const NEIGHBORNETS: Record<string, string[]> = {
  Houston: ['Katy', 'Sugar Land', 'Downtown', 'Pearland'],
  Dallas: ['Plano', 'Irving', 'Richardson'],
  Austin: ['North Austin', 'Round Rock'],
  DMV: ['Northern Virginia', 'Maryland', 'DC'],
  'Bay Area': ['South Bay', 'East Bay', 'Peninsula'],
}
const asOptions = (labels: string[] = []): SelectOption[] =>
  labels.map((v) => ({ value: v, label: v }))

// The whole flow: where you are, then in. Everything else (role, phone, personal
// email, nationality, date of birth, history) is collected later from the
// profile, not as a condition of entry.
const STEPS = ['subregion', 'neighbornet', 'done']

/**
 * Sentinel answer for "none of these fit". Every question offers it so a list
 * that is missing someone's subregion or NeighborNet never blocks entry.
 * It is never written to the database — see `completePart1Onboarding`.
 */
export const OTHER_VALUE = 'other'
const OTHER_OPTION: SelectOption = { value: OTHER_VALUE, label: 'None of these' }
const withOther = (options: SelectOption[]): SelectOption[] => [...options, OTHER_OPTION]

interface OnboardingFlowProps {
  // Resolve true once the app is leaving onboarding; the CTA then stays pending
  // until the page unloads. Anything else re-enables it for another try.
  onComplete?: (answers: Record<string, unknown>) => Promise<boolean | void> | boolean | void
  // Real reference data (injected by the authenticated page). When omitted, the
  // hardcoded preview lists are used so the anonymous preview + tests still work.
  subregions?: SelectOption[]
  neighborNetsFor?: (subregionValue: string) => SelectOption[]
}

export function OnboardingFlow({
  onComplete,
  subregions = SUBREGIONS,
  neighborNetsFor = (s) => asOptions(NEIGHBORNETS[s]),
}: OnboardingFlowProps) {
  // With no subregion there is no NeighborNet list to pick from, so that
  // question drops out of the flow instead of offering a single dead-end option.
  const [skipNeighborNet, setSkipNeighborNet] = useState(false)
  const steps = skipNeighborNet ? STEPS.filter((s) => s !== 'neighbornet') : STEPS
  const flow = useOnboardingFlow(steps)
  const val = (id: string) => (flow.answers[id] as string) ?? ''
  const set = (id: string, v: string) => flow.setAnswer(id, v)
  const choose = (id: string, v: string) => {
    set(id, v)
    flow.next()
  }

  const progress = Math.round(((flow.index + 1) / steps.length) * 100)
  // Show Back on every non-first step, including the final "done" screen — a user
  // who realizes they picked the wrong place needs a way back to fix it before
  // entering the app.
  const showBack = !flow.isFirst

  let content: React.ReactNode = null
  switch (flow.stepId) {
    case 'subregion':
      content = (
        <ChoiceStep
          // A key for each step, so the search text of one step does not stay for the next.
          key="subregion"
          label="Which subregion are you in?"
          options={withOther(subregions)}
          value={val('subregion')}
          searchNoun="subregions"
          onSelect={(v) => {
            // reset dependent neighbornet when subregion changes
            if (v !== val('subregion')) set('neighbornet', '')
            setSkipNeighborNet(v === OTHER_VALUE)
            choose('subregion', v)
          }}
        />
      )
      break
    case 'neighbornet':
      content = (
        <ChoiceStep
          key="neighbornet"
          label="And your NeighborNet?"
          options={withOther(neighborNetsFor(val('subregion')))}
          value={val('neighbornet')}
          searchNoun="NeighborNets"
          onSelect={(v) => choose('neighbornet', v)}
        />
      )
      break
    case 'done': {
      // Most specific place known: the NeighborNet, else just the subregion.
      const nnLabel = neighborNetsFor(val('subregion')).find(
        (o) => o.value === val('neighbornet'),
      )?.label
      const placeLabel = nnLabel ?? subregions.find((o) => o.value === val('subregion'))?.label
      // The welcome is a doorway, as Login is: dark, with the brand shapes.
      return (
        <div className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-foreground px-5 pb-10 pt-safe text-background">
          <HeaderShapes shade="always" />
          <div className="relative mx-auto flex w-full max-w-lg flex-1 flex-col">
            <div className="flex h-14 items-center">
              {showBack ? (
                <button
                  type="button"
                  onClick={flow.back}
                  aria-label="Back"
                  className="-ml-3 flex size-11 items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-background"
                >
                  <Icon icon={ChevronLeft} size="lg" />
                </button>
              ) : (
                <YMWordmark className="h-4 w-auto" />
              )}
            </div>
            <div className="flex flex-1 flex-col justify-end gap-5 pb-2">
              <h1 className="doorway-rise-1 max-w-[14ch] font-display text-[26px] uppercase leading-[1.45]">
                Welcome to Young Muslims
              </h1>
              <p className="doorway-rise-2 text-background/80">
                {placeLabel ? (
                  <>
                    <span className="font-semibold text-background">{placeLabel}</span>
                    {nnLabel ? ' NeighborNet' : ' subregion'}
                  </>
                ) : (
                  'You can add more to your profile when you are ready.'
                )}
              </p>
              <div className="doorway-rise-3 pt-3">
                <EnterAppButton
                  onEnter={() => onComplete?.(flow.answers)}
                  className="bg-background text-foreground hover:bg-background/90 active:bg-background/80"
                />
              </div>
            </div>
          </div>
        </div>
      )
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col px-5 pb-10 pt-safe">
      <div className="flex h-14 items-center justify-between">
        {showBack ? (
          <button
            type="button"
            onClick={flow.back}
            aria-label="Back"
            className="-ml-3 flex size-11 items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Icon icon={ChevronLeft} size="lg" />
          </button>
        ) : (
          <YMWordmark className="h-4 w-auto" />
        )}
        <span className="text-sm text-muted-foreground">
          Step {flow.index + 1} of {steps.length}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Setup progress"
        aria-valuemin={0}
        aria-valuemax={steps.length}
        aria-valuenow={flow.index + 1}
        aria-valuetext={`Step ${flow.index + 1} of ${steps.length}`}
        className="h-1 w-full bg-foreground/10"
      >
        <div
          className="h-full bg-primary transition-[width] duration-300 ease-out motion-reduce:transition-none"
          style={{ width: `${progress}%` }}
        />
      </div>
      <div className="flex flex-1 flex-col pt-8">{content}</div>
    </div>
  )
}
