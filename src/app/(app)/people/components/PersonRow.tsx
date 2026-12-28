'use client'

import { usePathname, useSearchParams } from 'next/navigation'

import { MemberAvatar } from '@/components/member-avatar'
import { ListRow } from '@/components/ui/list-row'

import type { PersonListItem } from '../types'

/** "Role", or "Role, and 2 more". Roles are in the order that the data gives. */
export function roleLine(roles: PersonListItem['roles']): string | null {
  if (roles.length === 0) return null
  return roles.length === 1 ? roles[0].name : `${roles[0].name}, and ${roles.length - 1} more`
}

/** The NeighborNet, or the nearest place that the member has. */
export function placeLine(person: PersonListItem): string {
  return person.neighborNet?.name ?? person.subregion?.name ?? person.region?.name ?? 'No NeighborNet yet'
}

interface PersonRowProps {
  person: PersonListItem
}

/**
 * One member in the People list. A member who has not joined yet has no page,
 * so the row is plain text.
 */
export function PersonRow({ person }: PersonRowProps) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  // A member with no name yet shows by the first part of the email.
  const name = `${person.firstName} ${person.lastName}`.trim() || person.email.split('@')[0]
  const avatar = <MemberAvatar name={name} src={person.avatarUrl} size="md" decorative />

  if (!person.isClaimed) {
    return (
      <ListRow
        leading={avatar}
        title={<span className="text-muted-foreground">{name}</span>}
        detail="Not joined yet"
      />
    )
  }

  const query = searchParams.toString()
  const back = pathname + (query ? `?${query}` : '')
  const role = roleLine(person.roles)

  return (
    <ListRow
      leading={avatar}
      title={name}
      detail={
        <>
          {role && <span className="block">{role}</span>}
          <span className="block">{placeLine(person)}</span>
        </>
      }
      href={`/people/${person.id}?back=${encodeURIComponent(back)}`}
    />
  )
}
