'use client'

import { useState } from 'react'
import { ChevronLeft, Check, MapPin, BadgeCheck } from 'lucide-react'

import { EnterAppButton } from './EnterAppButton'
import { useOnboardingFlow } from './useOnboardingFlow'
import { SelectStep, ComboboxStep, type SelectOption } from './steps'

// NOTE: static option lists for the auth-free preview and tests. The live flow
// is handed real options from Supabase (subregions/neighbor_nets/role_types).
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

// Real role_types (name, by sort_order) from the DB, hardcoded here only for the
// auth-free preview; the live flow fetches these from Supabase at DB-integration.
// System-category roles (e.g. Event Admin) are intentionally excluded — mirrors
// fetchRoleTypes()'s `category !== 'system'` filter so a user can't self-assign
// admin. (Hard boundary is the role_assignments RLS in migration 00016.)
const ROLES: SelectOption[] = [
  'NeighborNet Coordinator', 'Core Team Member', 'Sub-Regional Coordinator',
  'Sub-Regional Secretary General', 'Regional Coordinator', 'Regional Cloud Rep',
  'Regional Special Projects', 'Cloud Coordinator', 'Cloud Member', 'Cabinet Chair',
  'Cabinet Secretary General', 'Cabinet Department Head', 'Cabinet Team Lead',
  'Cabinet Team Member', 'National Coordinator', 'NS Secretary General',
  'Council Coordinator', 'National Cloud Rep', 'NS Member',
].map((v) => ({ value: v, label: v }))

// The whole flow: where you are, what you do, then in. Everything else (phone,
// personal email, nationality, date of birth, history) is collected later from
// the profile, not as a condition of entry.
const STEPS = ['subregion', 'neighbornet', 'role', 'done']

/**
 * Sentinel answer for "none of these fit". Every question offers it so a list
 * that is missing someone's subregion, NeighborNet or role never blocks entry.
 * It is never written to the database — see `completePart1Onboarding`.
 */
export const OTHER_VALUE = 'other'
const OTHER_OPTION: SelectOption = { value: OTHER_VALUE, label: 'Other / N/A' }
const withOther = (options: SelectOption[]): SelectOption[] => [...options, OTHER_OPTION]

interface OnboardingFlowProps {
  // Resolve true once the app is leaving onboarding; the CTA then stays pending
  // until the page unloads. Anything else re-enables it for another try.
  onComplete?: (answers: Record<string, unknown>) => Promise<boolean | void> | boolean | void
  // Real reference data (injected by the authenticated page). When omitted, the
  // hardcoded preview lists are used so the anonymous preview + tests still work.
  subregions?: SelectOption[]
  neighborNetsFor?: (subregionValue: string) => SelectOption[]
  roles?: SelectOption[]
}

export function OnboardingFlow({
  onComplete,
  subregions = SUBREGIONS,
  neighborNetsFor = (s) => asOptions(NEIGHBORNETS[s]),
  roles = ROLES,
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

  const progress = Math.round((flow.index / (steps.length - 1)) * 100)
  // Show Back on every non-first step, including the final "done" screen — a user
  // who realizes they picked the wrong role needs a way back to fix it before
  // entering the app.
  const showBack = !flow.isFirst

  let content: React.ReactNode = null
  switch (flow.stepId) {
    case 'subregion':
      content = (
        <SelectStep
          label="Which subregion are you in?"
          options={withOther(subregions)}
          value={val('subregion')}
          placeholder="Select your subregion"
          onSelect={(v) => {
            // reset dependent neighbornet when subregion changes
            if (v !== val('subregion')) set('neighbornet', '')
            setSkipNeighborNet(v === OTHER_VALUE)
            choose('subregion', v)
          }}
          onNext={flow.next}
        />
      )
      break
    case 'neighbornet':
      content = (
        <SelectStep
          label="And your NeighborNet?"
          options={withOther(neighborNetsFor(val('subregion')))}
          value={val('neighbornet')}
          placeholder="Select your NeighborNet"
          onSelect={(v) => choose('neighbornet', v)}
          onNext={flow.next}
        />
      )
      break
    case 'role':
      content = (
        <ComboboxStep
          label="Your current role"
          help="Don’t see yours? Type it in, or pick Other / N/A."
          options={withOther(roles)}
          value={val('role')}
          placeholder="Select your current role"
          searchPlaceholder="Search or type your role…"
          allowCustom
          onSelect={(v) => choose('role', v)}
          onNext={flow.next}
        />
      )
      break
    case 'done': {
      // Most specific place known: the NeighborNet, else just the subregion.
      const nnLabel = neighborNetsFor(val('subregion')).find(
        (o) => o.value === val('neighbornet'),
      )?.label
      const placeLabel = nnLabel ?? subregions.find((o) => o.value === val('subregion'))?.label
      // A typed-in role has no option to look up — show what they typed.
      const role = val('role')
      const roleLabel =
        role === OTHER_VALUE ? undefined : (roles.find((o) => o.value === role)?.label ?? role)
      content = (
        <div className="flex flex-col gap-8">
          <div className="flex flex-col gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
              <Check className="h-3.5 w-3.5" strokeWidth={3} /> You&rsquo;re all set
            </span>
            <h1 className="text-3xl font-bold tracking-tight text-balance">
              Welcome to Young Muslims.
            </h1>
            <p className="text-[15px] leading-relaxed text-muted-foreground">
              That&rsquo;s all we need for now. You can add more to your profile whenever
              you&rsquo;re ready.
            </p>
          </div>

          {(placeLabel || roleLabel) && (
            <dl className="divide-y divide-border overflow-hidden rounded-xl border bg-card">
              {placeLabel && (
                <div className="flex items-center gap-3 px-4 py-3.5">
                  <MapPin className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <dt className="text-sm text-muted-foreground">
                    {nnLabel ? 'NeighborNet' : 'Subregion'}
                  </dt>
                  <dd className="ml-auto text-sm font-medium">{placeLabel}</dd>
                </div>
              )}
              {roleLabel && (
                <div className="flex items-center gap-3 px-4 py-3.5">
                  <BadgeCheck className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <dt className="text-sm text-muted-foreground">Role</dt>
                  <dd className="ml-auto text-sm font-medium">{roleLabel}</dd>
                </div>
              )}
            </dl>
          )}

          <EnterAppButton onEnter={() => onComplete?.(flow.answers)} />
        </div>
      )
      break
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col px-5">
      <div className="pt-6">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-primary/15">
          <div
            className="h-full rounded-full bg-primary transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
      {showBack && (
        <button
          type="button"
          onClick={flow.back}
          className="mt-4 -ml-1 flex w-fit items-center gap-1 rounded-md px-1 py-1 text-sm text-muted-foreground transition-colors hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring sm:fixed sm:left-6 sm:top-6 sm:z-10 sm:mt-0 sm:ml-0"
        >
          <ChevronLeft className="h-4 w-4" /> Back
        </button>
      )}
      <div className="flex flex-1 flex-col justify-center py-8">{content}</div>
    </div>
  )
}
