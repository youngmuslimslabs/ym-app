'use client'

import type { KeyboardEvent } from 'react'
import { useMemo, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  flexRender,
  type Column,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table'
import { ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { skillLabel } from '@/app/profile/components/SkillsChipSelector'
import { MemberAvatar } from '@/components/member-avatar'
import { Icon } from '@/components/ui/icon'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Tip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import type { PersonListItem } from '../types'

// Column ids managed by this component. `hiddenColumns` accepts any of these.
type DefaultColumnId = 'name' | 'roles' | 'region' | 'subregion' | 'neighborNet' | 'skills'

export interface PeopleTableSelection {
  // Set of selected person ids — managed externally so "select all" can mean
  // "all filtered rows" rather than "all rows on this paginated page".
  selected: Set<string>
  onToggle: (id: string) => void
  // Header checkbox state, also externally computed.
  allSelected: boolean
  someSelected: boolean
  onToggleAll: () => void
}

interface PeopleTableProps {
  people: PersonListItem[]
  // When provided, the table renders in selection mode: prepends a checkbox
  // column, replaces row-click navigation with selection toggle, and shades
  // selected rows. Caller owns the state.
  selection?: PeopleTableSelection
  // Drop default columns the caller doesn't need (e.g. the attendee picker
  // hides roles + skills to keep rows scannable).
  hiddenColumns?: DefaultColumnId[]
  // Optional column appended after the defaults — for context-specific cells
  // like the "Invited" pill on the attendee picker.
  trailingColumn?: ColumnDef<PersonListItem>
}

/**
 * A fixed width for each column, so the table does not move when the sort or
 * the page changes. Roles and skills share the space that is left.
 */
const COLUMN_WIDTH: Record<string, string> = {
  select: 'w-12',
  name: 'w-[24%]',
  region: 'w-[11%]',
  subregion: 'w-[14%]',
  neighborNet: 'w-[15%]',
}

/** The header of a column that sorts. Same text as a plain header. */
function SortHeader({ column, label }: { column: Column<PersonListItem>; label: string }) {
  const sorted = column.getIsSorted()
  return (
    <button
      type="button"
      onClick={() => column.toggleSorting(sorted === 'asc')}
      className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors duration-200 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {label}
      <Icon
        icon={sorted === 'asc' ? ArrowUp : sorted === 'desc' ? ArrowDown : ArrowUpDown}
        size="sm"
        className={sorted ? 'text-foreground' : 'opacity-50'}
      />
    </button>
  )
}

export function PeopleTable({
  people,
  selection,
  hiddenColumns,
  trailingColumn,
}: PeopleTableProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  // The person page returns here, with the view, search and filters as they are.
  const query = searchParams.toString()
  const back = encodeURIComponent(pathname + (query ? `?${query}` : ''))
  const [sorting, setSorting] = useState<SortingState>([
    { id: 'name', desc: false },
  ])

  const columns = useMemo<ColumnDef<PersonListItem>[]>(() => {
    const hidden = new Set(hiddenColumns ?? [])
    const defaults: ColumnDef<PersonListItem>[] = [
      {
        id: 'name',
        accessorFn: (row) => `${row.firstName} ${row.lastName}`,
        header: ({ column }) => <SortHeader column={column} label="Name" />,
        cell: ({ row }) => {
          const person = row.original
          return (
            <div className="flex items-center gap-3">
              <MemberAvatar
                name={`${person.firstName} ${person.lastName}`}
                src={person.avatarUrl}
                size="sm"
                decorative
              />
              <div>
                {person.isClaimed ? (
                  <span className="font-medium">
                    {person.firstName} {person.lastName}
                  </span>
                ) : (
                  // The grey row says it. The words are for a mouse (tooltip)
                  // and for a screen reader, so the table has no line wrap.
                  <Tip label="Not joined yet">
                    <span className="font-medium">
                      {person.firstName} {person.lastName}
                      <span className="sr-only">, not joined yet</span>
                    </span>
                  </Tip>
                )}
              </div>
            </div>
          )
        },
      },
      {
        id: 'roles',
        accessorFn: (row) => row.roles.map((r) => r.name).join(', '),
        header: 'Roles',
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1">
            {row.original.roles.map((role, i) => {
              return (
                <Badge key={`${role.id}-${i}`} variant="outline" className="text-xs font-medium">
                  {role.name}
                </Badge>
              )
            })}
          </div>
        ),
        enableSorting: false,
      },
      {
        id: 'region',
        accessorFn: (row) => row.region?.name ?? '',
        header: ({ column }) => <SortHeader column={column} label="Region" />,
        cell: ({ row }) => row.original.region?.name ?? '—',
      },
      {
        id: 'subregion',
        accessorFn: (row) => row.subregion?.name ?? '',
        header: ({ column }) => <SortHeader column={column} label="Subregion" />,
        cell: ({ row }) => row.original.subregion?.name ?? '—',
      },
      {
        id: 'neighborNet',
        accessorFn: (row) => row.neighborNet?.name ?? '',
        header: ({ column }) => <SortHeader column={column} label="NeighborNet" />,
        cell: ({ row }) => row.original.neighborNet?.name ?? '—',
      },
      {
        id: 'skills',
        accessorFn: (row) => row.skills.join(', '),
        header: 'Skills',
        cell: ({ row }) => (
          <span className="text-sm text-muted-foreground">
            {row.original.skills.slice(0, 3).map(skillLabel).join(', ') || '—'}
          </span>
        ),
        enableSorting: false,
      },
    ]
    const result = defaults.filter(
      (c) => !hidden.has(c.id as DefaultColumnId)
    )
    if (selection) {
      result.unshift({
        id: 'select',
        header: () => (
          <Checkbox
            checked={
              selection.allSelected
                ? true
                : selection.someSelected
                  ? 'indeterminate'
                  : false
            }
            onCheckedChange={selection.onToggleAll}
            aria-label={
              selection.allSelected ? 'Deselect all' : 'Select all'
            }
          />
        ),
        cell: ({ row }) => (
          <Checkbox
            checked={selection.selected.has(row.original.id)}
            onCheckedChange={() => selection.onToggle(row.original.id)}
            onClick={(e) => e.stopPropagation()}
            aria-label={`Select ${row.original.firstName} ${row.original.lastName}`}
          />
        ),
        enableSorting: false,
      })
    }
    if (trailingColumn) result.push(trailingColumn)
    return result
  }, [hiddenColumns, selection, trailingColumn])

  const table = useReactTable({
    data: people,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: {
      pagination: { pageSize: 20 },
    },
  })

  return (
    <div className="space-y-4">
      <div className="border-y">
        <Table className="table-fixed">
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead
                    key={header.id}
                    className={cn('text-sm font-medium text-muted-foreground', COLUMN_WIDTH[header.column.id])}
                    aria-sort={
                      header.column.getIsSorted() === 'asc'
                        ? 'ascending'
                        : header.column.getIsSorted() === 'desc'
                          ? 'descending'
                          : undefined
                    }
                  >
                    {header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header, header.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.map((row) => {
              const isClaimed = row.original.isClaimed
              const isSelected = selection?.selected.has(row.original.id) ?? false
              // In selection mode: row click toggles selection (always, even
              // for unclaimed users — they're valid invite targets).
              // In navigation mode: row click navigates to the profile page,
              // but only for claimed users.
              const handleRowClick = () => {
                if (selection) selection.onToggle(row.original.id)
                else if (isClaimed) router.push(`/people/${row.original.id}?back=${back}`)
              }
              const handleRowKeyDown = (e: KeyboardEvent<HTMLTableRowElement>) => {
                if ((e.key === 'Enter' || (selection && e.key === ' ')) && (selection || isClaimed)) {
                  e.preventDefault()
                  handleRowClick()
                }
              }
              const interactive = selection ? true : isClaimed
              const className = selection
                ? `cursor-pointer focus:outline-none focus-visible:bg-muted/50 ${
                    isSelected ? 'bg-primary/5 hover:bg-primary/10' : ''
                  }`
                : isClaimed
                  ? 'cursor-pointer focus:outline-none focus-visible:bg-muted/50'
                  : 'opacity-60'
              return (
                <TableRow
                  key={row.id}
                  onClick={interactive ? handleRowClick : undefined}
                  onKeyDown={interactive ? handleRowKeyDown : undefined}
                  tabIndex={interactive ? 0 : -1}
                  role={interactive ? (selection ? 'button' : 'link') : undefined}
                  aria-label={
                    selection
                      ? `Toggle ${row.original.firstName} ${row.original.lastName}`
                      : isClaimed
                        ? `View profile of ${row.original.firstName} ${row.original.lastName}`
                        : undefined
                  }
                  aria-pressed={selection ? isSelected : undefined}
                  className={className}
                >
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id} className="[overflow-wrap:anywhere]">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>

      {/* Pagination */}
      {table.getPageCount() > 1 && (
        <div className="flex items-center justify-between px-2">
          <p className="text-sm text-muted-foreground">
            Page {table.getState().pagination.pageIndex + 1} of {table.getPageCount()}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
