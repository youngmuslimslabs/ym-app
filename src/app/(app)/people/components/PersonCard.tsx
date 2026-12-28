'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'

import { skillLabel } from '@/app/profile/components/SkillsChipSelector'
import { MemberAvatar } from '@/components/member-avatar'
import { cn } from '@/lib/utils'

import type { PersonListItem } from '../types'
import { placeLine, roleLine } from './PersonRow'

interface PersonCardProps {
  person: PersonListItem
}

/**
 * One member in the card view of People, on desktop. A phone shows `PersonRow`.
 * Flat: a line around it and no shadow. A member who has not joined yet has no
 * page, so the card is not a link.
 */
export function PersonCard({ person }: PersonCardProps) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const name = `${person.firstName} ${person.lastName}`.trim() || person.email.split('@')[0]
  const role = roleLine(person.roles)
  const skills = person.skills.slice(0, 3).map(skillLabel)
  const more = person.skills.length - skills.length

  const body = (
    <>
      <MemberAvatar name={name} src={person.avatarUrl} size="lg" decorative />
      <div className="mt-4 min-w-0">
        <p
          title={name}
          className={cn('truncate text-lg font-semibold leading-snug', !person.isClaimed && 'text-muted-foreground')}
        >
          {name}
        </p>
        {person.isClaimed ? (
          <>
            {role && <p className="truncate text-sm">{role}</p>}
            <p className="truncate text-sm text-muted-foreground">{placeLine(person)}</p>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Not joined yet</p>
        )}
      </div>
      {skills.length > 0 && (
        <p className="mt-4 line-clamp-2 border-t pt-3 text-sm text-muted-foreground">
          {skills.join(', ')}
          {more > 0 && `, and ${more} more`}
        </p>
      )}
    </>
  )

  if (!person.isClaimed) {
    return <li className="flex flex-col border p-6">{body}</li>
  }

  const query = searchParams.toString()
  const back = pathname + (query ? `?${query}` : '')

  return (
    <li className="flex">
      <Link
        href={`/people/${person.id}?back=${encodeURIComponent(back)}`}
        className={cn(
          'flex w-full flex-col border p-6 transition-colors duration-200',
          'hover:border-foreground hover:bg-foreground/[0.03] active:bg-foreground/[0.06]',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        )}
      >
        {body}
      </Link>
    </li>
  )
}
