'use client'

import { useState, useEffect, useCallback } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { usePostHog } from 'posthog-js/react'
import { PageHeader } from '@/components/layout/page-header'
import { RowList } from '@/components/ui/list-row'
import { StateMessage } from '@/components/ui/state-message'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useIsMobile } from '@/hooks/use-mobile'
import { replaceSearchParams } from '@/lib/replace-search-params'
import {
  PeopleSearch,
  PeopleFilters,
  PeopleListSkeleton,
  PersonCard,
  PersonRow,
  PeopleTable,
  ViewToggle,
  CopyEmailsButton,
  LoadMoreButton,
} from './components'
import { PAGE_SIZE, usePeopleFilters } from './hooks/usePeopleFilters'
import type { PersonListItem, FilterCategory, ViewMode } from './types'

interface PeoplePageClientProps {
  /** The first members. The page shows them at once. */
  initialPeople: PersonListItem[]
  /** The full directory. It arrives after the page, in the same response. */
  allPeople: Promise<PersonListItem[]>
  filterCategories: FilterCategory[]
}

function readViewFromParams(params: URLSearchParams): ViewMode {
  return params.get('view') === 'table' ? 'table' : 'cards'
}

export function PeoplePageClient({ initialPeople, allPeople, filterCategories }: PeoplePageClientProps) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const isMobile = useIsMobile()
  const posthog = usePostHog()
  const [viewMode, setViewMode] = useState<ViewMode>(() =>
    readViewFromParams(new URLSearchParams(searchParams.toString())),
  )

  // The list starts with the first members and changes to the full directory
  // when it arrives. Search, filters, the count and Copy emails need all of it.
  const [loaded, setLoaded] = useState<{ source: Promise<PersonListItem[]>; people: PersonListItem[] } | null>(null)
  const [loadError, setLoadError] = useState<unknown>(null)
  useEffect(() => {
    let current = true
    allPeople.then(
      (people) => {
        if (current) setLoaded({ source: allPeople, people })
      },
      (error: unknown) => {
        if (current) setLoadError(error ?? new Error('The people directory did not load'))
      },
    )
    return () => {
      current = false
    }
  }, [allPeople])
  // A failed load is not a short directory. Show the error page with "Try again".
  if (loadError) throw loadError

  const complete = loaded?.source === allPeople
  const people = complete ? loaded.people : initialPeople

  const handleViewChange = useCallback(
    (newMode: ViewMode) => {
      setViewMode(newMode)
      posthog?.capture('people_view_toggled', { view_mode: newMode })
    },
    [posthog],
  )

  // viewMode → URL (immediate; toggle is a single discrete action). History-only
  // so toggling doesn't re-run the server page and re-send the whole directory.
  useEffect(() => {
    const params = new URLSearchParams(searchParams.toString())
    if (viewMode === 'cards') {
      params.delete('view')
    } else {
      params.set('view', viewMode)
    }
    replaceSearchParams(pathname, params)
  }, [viewMode, pathname, searchParams])

  // URL → viewMode (browser back/forward, paste-in URL)
  useEffect(() => {
    const urlView = readViewFromParams(new URLSearchParams(searchParams.toString()))
    setViewMode((current) => (current === urlView ? current : urlView))
  }, [searchParams])

  const {
    filters,
    setSearch,
    setFilterValues,
    clearAllFilters,
    filteredPeople,
    visiblePeople,
    hasMore,
    loadMore,
  } = usePeopleFilters(people)

  const filtersActive = filterCategories.some((cat) => (filters[cat.id] ?? []).length > 0)
  const narrowed = filtersActive || filters.search.trim().length > 0
  const total = people.length
  const showTable = viewMode === 'table' && !isMobile
  const clearAll = () => {
    setSearch('')
    clearAllFilters()
  }

  return (
    <TooltipProvider>
      <div className="px-5 pb-10 pt-6 md:px-8 md:pt-8">
        <PageHeader
          title="People"
          actions={
            !isMobile ? (
              <>
                <ViewToggle view={viewMode} onChange={handleViewChange} />
                {/* Not before the full list: it copies the email of each member in the result. */}
                <CopyEmailsButton people={complete ? filteredPeople : []} />
              </>
            ) : undefined
          }
        />

        {/* Search and filters stay in view while the list scrolls. */}
        <div className="sticky top-0 z-30 -mx-5 mt-4 flex items-center gap-2 bg-background px-5 py-3 md:-mx-8 md:px-8">
          <PeopleSearch value={filters.search} onChange={setSearch} placeholder="Search people" />
          <PeopleFilters
            filters={filters}
            filterCategories={filterCategories}
            resultCount={complete ? filteredPeople.length : undefined}
            onFilterChange={setFilterValues}
            onClearAll={clearAllFilters}
          />
        </div>

        {!complete && (narrowed || total === 0 || showTable) ? (
          // A search, a filter and the table need the full list. Do not show a
          // result from the first members only: the table sorts by name, so its
          // rows would all change, and a sort click would act on 20 rows.
          <div className="mt-4">
            <PeopleListSkeleton shape={showTable ? 'rows' : 'auto'} />
          </div>
        ) : total === 0 ? (
          <StateMessage title="No people yet" className="mt-4">
            Members show here after the user sync runs.
          </StateMessage>
        ) : filteredPeople.length === 0 ? (
          <StateMessage
            title="No people match"
            action={{ label: 'Clear the search and filters', onClick: clearAll }}
            className="mt-4"
          >
            The search looks at names, roles, places and skills.
          </StateMessage>
        ) : (
          <>
            <p className="pb-3 pt-1 text-sm text-muted-foreground" role="status">
              {!complete
                ? 'Loading all people'
                : narrowed
                  ? `${filteredPeople.length} of ${total} people`
                  : `${total} people`}
              {filtersActive && (
                <>
                  {'. '}
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="font-medium text-foreground underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Clear filters
                  </button>
                </>
              )}
            </p>

            {showTable ? (
              <PeopleTable people={filteredPeople} />
            ) : (
              <>
                {/* Both are in the page, and CSS shows one. The width is not known
                    on the server, so a choice in code would show cards on a phone
                    for a moment. */}
                <div className="md:hidden">
                  <RowList>
                    {visiblePeople.map((person) => (
                      <PersonRow key={person.id} person={person} />
                    ))}
                  </RowList>
                </div>
                <ul data-rise className="hidden grid-cols-2 gap-4 md:grid lg:grid-cols-3 xl:grid-cols-4">
                  {visiblePeople.map((person) => (
                    <PersonCard key={person.id} person={person} />
                  ))}
                </ul>
                <LoadMoreButton
                  nextCount={hasMore ? Math.min(PAGE_SIZE, filteredPeople.length - visiblePeople.length) : 0}
                  onLoadMore={loadMore}
                />
              </>
            )}
          </>
        )}
      </div>
    </TooltipProvider>
  )
}
