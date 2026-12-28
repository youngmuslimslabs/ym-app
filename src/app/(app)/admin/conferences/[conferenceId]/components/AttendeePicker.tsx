'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { MoreHorizontal, Trash2, X } from 'lucide-react'
import type { ColumnDef } from '@tanstack/react-table'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Icon } from '@/components/ui/icon'
import { StateMessage } from '@/components/ui/state-message'
import { MemberAvatar } from '@/components/member-avatar'
import { cn } from '@/lib/utils'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { TooltipProvider } from '@/components/ui/tooltip'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  PeopleSearch,
  PeopleFilters,
  PeopleTable,
} from '@/app/(app)/people/components'
import { usePeopleFilters } from '@/app/(app)/people/hooks/usePeopleFilters'
import { useIsMobile } from '@/hooks/use-mobile'
import { TypeToConfirmDialog } from '../../components/TypeToConfirmDialog'
import { inviteAttendees, removeAttendee } from '../../client-actions'
import type { PersonListItem } from '@/lib/supabase/queries/people'
import type { FilterCategory } from '@/app/(app)/people/types'

interface Props {
  conferenceId: string
  people: PersonListItem[]
  filterCategories: FilterCategory[]
  invitedUserIds: string[]
}

export function AttendeePicker({
  conferenceId,
  people,
  filterCategories,
  invitedUserIds,
}: Props) {
  const router = useRouter()
  const isMobile = useIsMobile()
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [pending, setPending] = useState(false)
  const [removeTarget, setRemoveTarget] = useState<PersonListItem | null>(null)
  // Two views instead of one mixed list (#54): who is attending, and a
  // separate picker of everyone else to add. The old single list showed every
  // member with an "Invited" tag, which read as if they were all attendees.
  const [mode, setMode] = useState<'attendees' | 'add'>('attendees')

  const invitedSet = useMemo(() => new Set(invitedUserIds), [invitedUserIds])
  const attendees = useMemo(
    () => people.filter((p) => invitedSet.has(p.id)),
    [people, invitedSet]
  )
  const candidates = useMemo(
    () => people.filter((p) => !invitedSet.has(p.id)),
    [people, invitedSet]
  )

  const {
    filters,
    setSearch,
    setFilterValues,
    clearCategory,
    clearAllFilters,
    filteredPeople,
    visiblePeople,
    hasMore,
    loadMore,
  } = usePeopleFilters(mode === 'attendees' ? attendees : candidates)

  function switchMode(next: 'attendees' | 'add') {
    if (next === mode) return
    setSelected(new Set())
    clearAllFilters()
    setMode(next)
  }

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleAllFiltered() {
    const ids = filteredPeople.map((p) => p.id)
    const allSelected = ids.every((id) => selected.has(id))
    setSelected((prev) => {
      const next = new Set(prev)
      if (allSelected) for (const id of ids) next.delete(id)
      else for (const id of ids) next.add(id)
      return next
    })
  }

  // Only the add view selects, and it only lists people not yet attending.
  // The filter still guards a refresh landing mid-selection.
  const selectedNotInvited = useMemo(
    () => Array.from(selected).filter((id) => !invitedSet.has(id)),
    [selected, invitedSet]
  )

  async function handleInvite() {
    if (selectedNotInvited.length === 0 || pending) return
    setPending(true)
    try {
      const result = await inviteAttendees(conferenceId, selectedNotInvited)
      if (!result.success) {
        toast.error(result.error ?? 'Could not invite')
        return
      }
      toast.success(
        result.invited === 1
          ? '1 attendee added'
          : `${result.invited.toLocaleString()} attendees added`
      )
      setSelected(new Set())
      clearAllFilters()
      setMode('attendees')
      router.refresh()
    } finally {
      setPending(false)
    }
  }

  async function handleRemove() {
    if (!removeTarget || pending) return
    setPending(true)
    try {
      const result = await removeAttendee(conferenceId, removeTarget.id)
      if (!result.success) {
        toast.error(result.error ?? 'Could not remove')
        return
      }
      toast.success(
        `${removeTarget.firstName} ${removeTarget.lastName} removed`
      )
      setRemoveTarget(null)
      router.refresh()
    } finally {
      setPending(false)
    }
  }

  const allFilteredSelected =
    filteredPeople.length > 0 &&
    filteredPeople.every((p) => selected.has(p.id))
  const someFilteredSelected =
    !allFilteredSelected && filteredPeople.some((p) => selected.has(p.id))

  // Trailing row-actions column for the attendee list. Defined here (not in
  // PeopleTable) because it needs setRemoveTarget from this component's state.
  const actionsColumn = useMemo<ColumnDef<PersonListItem>>(
    () => ({
      id: 'actions',
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => (
        <div className="flex justify-end">
          <RowActionsMenu onRemove={() => setRemoveTarget(row.original)} />
        </div>
      ),
      enableSorting: false,
    }),
    []
  )

  const adding = mode === 'add'

  return (
    <TooltipProvider>
      <div className="flex flex-col gap-4 pb-24">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <Tabs value={mode} onValueChange={(next) => switchMode(next as 'attendees' | 'add')}>
            <TabsList aria-label="Attendee views">
              <TabsTrigger value="attendees" className="gap-1.5">
                Attendees
                <span className="text-muted-foreground tabular-nums">
                  {attendees.length.toLocaleString()}
                </span>
              </TabsTrigger>
              <TabsTrigger value="add">
                Add people
              </TabsTrigger>
            </TabsList>
          </Tabs>
          {adding && (
            <p className="text-sm text-muted-foreground">
              Members not attending yet. Select people, then add them.
            </p>
          )}
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex-1 min-w-[240px]">
            <PeopleSearch
              value={filters.search}
              onChange={setSearch}
              placeholder={adding ? 'Search members to add' : 'Search attendees'}
            />
          </div>
          {!isMobile && (
            <PeopleFilters
              filters={filters}
              filterCategories={filterCategories}
              onFilterChange={setFilterValues}
              onClearCategory={clearCategory}
              onClearAll={clearAllFilters}
            />
          )}
        </div>

        {filteredPeople.length === 0 ? (
          !adding && attendees.length === 0 ? (
            <StateMessage title="No attendees yet">
              Use Add people to add the members who are coming. You can add
              more at any time, also after the conference starts.
            </StateMessage>
          ) : (
            <StateMessage title="No matching people">
              Change the search{isMobile ? '' : ' or the filters'}.
            </StateMessage>
          )
        ) : isMobile ? (
          <CardList
            people={visiblePeople}
            selectable={adding}
            selected={selected}
            onToggle={toggle}
            onRemoveInvite={setRemoveTarget}
          />
        ) : adding ? (
          <PeopleTable
            people={filteredPeople}
            selection={{
              selected,
              onToggle: toggle,
              allSelected: allFilteredSelected,
              someSelected: someFilteredSelected,
              onToggleAll: toggleAllFiltered,
            }}
            hiddenColumns={['roles', 'skills']}
          />
        ) : (
          <PeopleTable
            people={filteredPeople}
            hiddenColumns={['roles', 'skills']}
            trailingColumn={actionsColumn}
          />
        )}

        {isMobile && hasMore && (
          <Button
            variant="outline"
            onClick={loadMore}
            className="self-center"
          >
            Load more
          </Button>
        )}
      </div>

      {adding && selected.size > 0 && (
        <ActionBar
          selectedCount={selected.size}
          inviteCount={selectedNotInvited.length}
          onClear={() => setSelected(new Set())}
          onInvite={handleInvite}
          pending={pending}
        />
      )}

      <TypeToConfirmDialog
        open={removeTarget !== null}
        onOpenChange={(next) => {
          if (!next) setRemoveTarget(null)
        }}
        title="Remove this attendee?"
        description={
          removeTarget && (
            <>
              Removes{' '}
              <span className="font-medium text-foreground">
                {removeTarget.firstName} {removeTarget.lastName}
              </span>{' '}
              from this conference. Their signups, check-ins and feedback are
              removed too. You cannot undo this.
            </>
          )
        }
        confirmText={
          removeTarget
            ? `${removeTarget.firstName} ${removeTarget.lastName}`
            : ''
        }
        confirmLabel="Remove attendee"
        pendingLabel="Removing"
        tone="destructive"
        pending={pending}
        onConfirm={handleRemove}
      />
    </TooltipProvider>
  )
}

interface CardListProps {
  people: PersonListItem[]
  // Add view: rows toggle selection. Attendee view: rows carry a remove menu.
  selectable: boolean
  selected: Set<string>
  onToggle: (id: string) => void
  onRemoveInvite: (person: PersonListItem) => void
}

function CardList({
  people,
  selectable,
  selected,
  onToggle,
  onRemoveInvite,
}: CardListProps) {
  return (
    <ul className="divide-y border-y">
      {people.map((person) => {
        const isSelected = selectable && selected.has(person.id)
        return (
          <li
            key={person.id}
            className={cn(
              'flex min-h-14 items-center gap-3 px-1 py-3 transition-colors duration-200',
              selectable && 'cursor-pointer active:bg-foreground/[0.07]',
              isSelected && 'bg-foreground/[0.04]'
            )}
            onClick={selectable ? () => onToggle(person.id) : undefined}
          >
            {selectable && (
              <Checkbox
                checked={isSelected}
                onCheckedChange={() => onToggle(person.id)}
                onClick={(e) => e.stopPropagation()}
                aria-label={`Select ${person.firstName} ${person.lastName}`}
              />
            )}
            <MemberAvatar
              name={`${person.firstName} ${person.lastName}`}
              src={person.avatarUrl}
              size="sm"
              decorative
            />
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">
                {person.firstName} {person.lastName}
                {!person.isClaimed && (
                  <span className="ml-2 text-sm font-normal text-muted-foreground">
                    Not yet joined
                  </span>
                )}
              </div>
              <div className="truncate text-sm text-muted-foreground">
                {person.region?.name ?? '—'}
                {person.subregion ? ` · ${person.subregion.name}` : ''}
              </div>
            </div>
            {!selectable && (
              <div className="shrink-0">
                <RowActionsMenu onRemove={() => onRemoveInvite(person)} />
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

// Per-row actions menu, opened via the trailing "..." button. Currently just
// "Remove from conference"; future Stage 5 actions (resend invite, view
// signups, etc.) slot in here without a UI rework.
function RowActionsMenu({ onRemove }: { onRemove: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground"
          onClick={(e) => e.stopPropagation()}
          aria-label="Open row actions"
        >
          <Icon icon={MoreHorizontal} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        <DropdownMenuItem
          className="gap-2 text-destructive focus:text-destructive"
          onSelect={onRemove}
        >
          <Icon icon={Trash2} size="sm" />
          Remove from conference
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

interface ActionBarProps {
  selectedCount: number
  inviteCount: number
  onClear: () => void
  onInvite: () => void
  pending: boolean
}

function ActionBar({
  selectedCount,
  inviteCount,
  onClear,
  onInvite,
  pending,
}: ActionBarProps) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-background pb-safe">
      <div className="mx-auto flex max-w-screen-2xl items-center justify-between gap-3 px-5 py-3 md:px-8">
        <div className="flex items-center gap-3">
          <Button variant="ghost" onClick={onClear} disabled={pending} className="-ml-3 px-3">
            <Icon icon={X} />
            Clear
          </Button>
          <span className="text-sm text-muted-foreground">
            {selectedCount.toLocaleString()} selected
          </span>
        </div>
        <Button
          onClick={onInvite}
          disabled={pending || inviteCount === 0}
        >
          {pending
            ? 'Adding'
            : inviteCount === 0
              ? 'All selected already attending'
              : inviteCount === 1
                ? 'Add 1 attendee'
                : `Add ${inviteCount.toLocaleString()} attendees`}
        </Button>
      </div>
    </div>
  )
}
