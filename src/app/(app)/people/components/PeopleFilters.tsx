'use client'

import { useState } from 'react'
import { SlidersHorizontal } from 'lucide-react'

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Icon } from '@/components/ui/icon'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useIsMobile } from '@/hooks/use-mobile'

import type { PeopleFilters as PeopleFiltersType, FilterCategory } from '../types'

type CategoryId = keyof Omit<PeopleFiltersType, 'search' | 'yearsInYM'>

interface PeopleFiltersProps {
  filters: PeopleFiltersType
  filterCategories: FilterCategory[]
  /**
   * How many people the filters give now. Shown on the button that closes the
   * panel. Not set while the full list loads.
   */
  resultCount?: number
  onFilterChange: (category: CategoryId, values: string[]) => void
  onClearAll: () => void
}

/**
 * The filters of the People list, in a panel: from the bottom on a phone, from
 * the side on desktop. Each group opens in place. The list behind the panel
 * changes at once, and the button at the bottom says how many people match.
 */
export function PeopleFilters({
  filters,
  filterCategories,
  resultCount,
  onFilterChange,
  onClearAll,
}: PeopleFiltersProps) {
  const [open, setOpen] = useState(false)
  const isMobile = useIsMobile()

  const selected = (id: CategoryId) => filters[id] ?? []
  const activeCount = filterCategories.reduce((n, cat) => n + selected(cat.id).length, 0)

  const toggle = (id: CategoryId, optionId: string) => {
    const current = selected(id)
    onFilterChange(id, current.includes(optionId) ? current.filter((v) => v !== optionId) : [...current, optionId])
  }

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)} className="shrink-0">
        <Icon icon={SlidersHorizontal} size="sm" />
        {activeCount > 0 ? `Filters (${activeCount})` : 'Filters'}
      </Button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side={isMobile ? 'bottom' : 'right'}
          className="flex max-h-[85dvh] flex-col gap-0 md:max-h-none md:w-[400px] md:max-w-[400px]"
        >
          <SheetHeader className="text-left">
            <SheetTitle>Filter people</SheetTitle>
            <SheetDescription>Select one or more in each group.</SheetDescription>
          </SheetHeader>

          <div className="-mx-1 mt-4 min-h-0 flex-1 overflow-y-auto px-1">
            <Accordion type="multiple" className="border-t">
              {filterCategories.map((category) => {
                const count = selected(category.id).length
                return (
                  <AccordionItem key={category.id} value={category.id}>
                    <AccordionTrigger className="min-h-14 text-base font-medium">
                      <span>
                        {category.label}
                        {count > 0 && <span className="ml-2 font-normal text-muted-foreground">{count} selected</span>}
                      </span>
                    </AccordionTrigger>
                    <AccordionContent>
                      <ul>
                        {category.options.map((option) => {
                          const inputId = `filter-${category.id}-${option.id}`
                          return (
                            <li key={option.id}>
                              <label htmlFor={inputId} className="flex min-h-11 cursor-pointer items-center gap-3 px-1">
                                <Checkbox
                                  id={inputId}
                                  checked={selected(category.id).includes(option.id)}
                                  onCheckedChange={() => toggle(category.id, option.id)}
                                />
                                <span className="text-base">{option.name}</span>
                              </label>
                            </li>
                          )
                        })}
                      </ul>
                    </AccordionContent>
                  </AccordionItem>
                )
              })}
            </Accordion>
          </div>

          <div className="flex flex-col gap-2 pt-4">
            <Button onClick={() => setOpen(false)}>
              {resultCount === undefined
                ? 'Show people'
                : resultCount === 1
                  ? 'Show 1 person'
                  : `Show ${resultCount} people`}
            </Button>
            {activeCount > 0 && (
              <Button variant="outline" onClick={onClearAll}>
                Clear all filters
              </Button>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}
