import Link from 'next/link'
import { Calendar, MapPin } from 'lucide-react'

import { DarkHeader } from '@/components/layout/dark-header'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import type { UpcomingAttendance } from '@/lib/supabase/queries'

const MONTH_DAY = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric' })

function parseDate(yyyymmdd: string): Date {
  return new Date(`${yyyymmdd}T00:00:00`)
}

export function formatConferenceDateRange(startDate: string, endDate: string): string {
  const start = parseDate(startDate)
  const end = parseDate(endDate)
  if (startDate === endDate) return MONTH_DAY.format(start)
  if (start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth()) {
    return `${MONTH_DAY.format(start)} – ${end.getDate()}`
  }
  return `${MONTH_DAY.format(start)} – ${MONTH_DAY.format(end)}`
}

export interface HomeHeaderProps {
  /** The member's next conference in the coming 30 days, if there is one. */
  conference: UpcomingAttendance | null
  /** How many sessions of the conference the member signed up for. Null: not known. */
  signedUpCount?: number | null
  neighborNetName: string | null
  subregionName: string | null
  roles: string[]
}

/**
 * The large dark header of Home. It shows the most useful thing for the
 * member's situation:
 *
 * 1. A conference in the next 30 days: the conference, with its schedule.
 * 2. No conference: the member's NeighborNet.
 * 3. No NeighborNet: the subregion, or a plain line that says so.
 *
 * Only real data. If a field is not known, its line is left out.
 */
export function HomeHeader({
  conference,
  signedUpCount = null,
  neighborNetName,
  subregionName,
  roles,
}: HomeHeaderProps) {
  const place = neighborNetName ?? subregionName
  const roleLine = roles.join(', ')
  // The line under the heading says what the name is. No label above the heading.
  const placeLine = neighborNetName
    ? subregionName
      ? `NeighborNet in ${subregionName}`
      : 'Your NeighborNet'
    : subregionName
      ? 'Your subregion. No NeighborNet yet.'
      : null

  return (
    <DarkHeader contentClassName="mx-auto max-w-3xl">
        {conference ? (
          <>
            <h1 className="text-[28px] font-bold leading-tight tracking-tight md:text-[32px]">
              {conference.name}
            </h1>
            <p className="mt-3 flex items-center gap-2 text-background/80">
              <Icon icon={Calendar} size="sm" />
              {conference.isLive && <span className="font-semibold text-background">Live now, </span>}
              {formatConferenceDateRange(conference.startDate, conference.endDate)}
            </p>
            {conference.location && (
              <p className="mt-1.5 flex items-center gap-2 text-background/80">
                <Icon icon={MapPin} size="sm" />
                {conference.location}
              </p>
            )}
            {signedUpCount != null && (
              <p className="mt-3 font-semibold">
                {signedUpCount === 0
                  ? 'You are not signed up for a session yet'
                  : `You are signed up for ${signedUpCount} ${signedUpCount === 1 ? 'session' : 'sessions'}`}
              </p>
            )}
            <Button
              asChild
              size="lg"
              className="mt-5 w-full justify-start bg-background text-foreground hover:bg-background/90 md:w-auto"
            >
              <Link href={`/conferences/${conference.conferenceId}`}>
                {signedUpCount === 0 ? 'Choose your sessions' : 'Open the schedule'}
              </Link>
            </Button>
          </>
        ) : (
          <>
            <h1 className="text-[28px] font-bold leading-tight tracking-tight md:text-[32px]">
              {place ?? 'No NeighborNet yet'}
            </h1>
            {placeLine && (
              <p className="mt-3 flex items-center gap-2 text-background/80">
                <Icon icon={MapPin} size="sm" />
                {placeLine}
              </p>
            )}
            {roleLine && <p className="mt-3 font-semibold">{roleLine}</p>}
          </>
        )}
    </DarkHeader>
  )
}
