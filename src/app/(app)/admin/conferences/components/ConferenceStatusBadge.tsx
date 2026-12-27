import { cn } from '@/lib/utils'
import { getConferenceLifecycleStatus } from '../lib/lifecycle'
import type { Conference } from '../types'

type ConferenceLite = Pick<Conference, 'status' | 'start_date' | 'end_date'>

interface Props {
  status: Conference['status']
  start_date: string
  end_date: string
  showPulse?: boolean
}

// Renders Live / Draft / Past in the design-system colors. Lives in one
// component so the dashboard, editor header, and any future surfaces all
// agree on the visual treatment.
export function ConferenceStatusBadge({
  status,
  start_date,
  end_date,
  showPulse = true,
}: Props) {
  const lifecycle = getConferenceLifecycleStatus({ status, start_date, end_date })
  const base = 'inline-flex items-center px-2 py-0.5 text-xs font-semibold'
  if (lifecycle === 'live') {
    return (
      <span className={cn(base, 'gap-1.5 bg-success text-success-foreground')}>
        {showPulse && <span className="size-1.5 rounded-full bg-success-foreground motion-safe:animate-pulse" />}
        Live
      </span>
    )
  }
  if (lifecycle === 'past') {
    return <span className={cn(base, 'bg-muted text-muted-foreground')}>Past</span>
  }
  return <span className={cn(base, 'border border-foreground text-foreground')}>Draft</span>
}

export type { ConferenceLite }
