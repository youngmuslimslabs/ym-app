import Link from 'next/link'

import { YMWordmark } from '@/components/brand/ym-logo'
import { Button } from '@/components/ui/button'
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
export function HomeHeader({ conference, neighborNetName, subregionName, roles }: HomeHeaderProps) {
  const place = neighborNetName ?? subregionName
  const roleLine = roles.join(', ')

  return (
    <header className="bg-foreground px-5 pb-8 pt-6 text-background md:px-8 md:pb-10 md:pt-8">
      <div className="mx-auto max-w-3xl">
        {/* The phone top row already shows the wordmark. */}
        <YMWordmark className="mb-8 hidden h-5 w-auto md:block" />

        {conference ? (
          <>
            <p className="font-semibold text-background/80">
              {conference.isLive ? 'Live now' : 'Your next conference'}
            </p>
            <h1 className="mt-1 text-[28px] font-bold leading-tight tracking-tight md:text-[32px]">
              {conference.name}
            </h1>
            <p className="mt-2 text-background/80">
              {formatConferenceDateRange(conference.startDate, conference.endDate)}
            </p>
            <Button
              asChild
              size="lg"
              className="mt-6 w-full justify-start bg-background text-foreground hover:bg-background/90 md:w-auto"
            >
              <Link href={`/conferences/${conference.conferenceId}`}>View the schedule</Link>
            </Button>
          </>
        ) : (
          <>
            <p className="font-semibold text-background/80">
              {neighborNetName ? 'Your NeighborNet' : subregionName ? 'Your subregion' : 'Your place in YM'}
            </p>
            <h1 className="mt-1 text-[28px] font-bold leading-tight tracking-tight md:text-[32px]">
              {place ?? 'No NeighborNet yet'}
            </h1>
            {neighborNetName && subregionName && <p className="mt-2 text-background/80">{subregionName}</p>}
            {roleLine && <p className="mt-2 text-background/80">{roleLine}</p>}
          </>
        )}
      </div>
    </header>
  )
}
