'use client'

import { LayoutGrid, Table2 } from 'lucide-react'

import { Icon } from '@/components/ui/icon'
import { Tip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

import type { ViewMode } from '../types'

interface ViewToggleProps {
  view: ViewMode
  onChange: (view: ViewMode) => void
}

const OPTIONS = [
  { value: 'cards', label: 'Card', icon: LayoutGrid },
  { value: 'table', label: 'Table', icon: Table2 },
] as const

/**
 * Cards or table, as two joined squares. Quiet: the current one has a light
 * fill that slides, because this is a setting and not an action.
 */
export function ViewToggle({ view, onChange }: ViewToggleProps) {
  return (
    <div role="group" aria-label="View" className="relative flex border">
      {/* The fill slides to the current view, as the square in the side menu does. */}
      <span
        aria-hidden
        className={cn(
          'pointer-events-none absolute inset-y-0 left-0 w-9 bg-foreground/10',
          'transition-transform duration-200 ease-out motion-reduce:transition-none',
          view === 'table' && 'translate-x-9',
        )}
      />
      {OPTIONS.map((option) => {
        const current = view === option.value
        return (
          <Tip key={option.value} label={`${option.label} view`}>
            <button
              type="button"
              aria-pressed={current}
              aria-label={`${option.label} view`}
              onClick={() => onChange(option.value)}
              className={cn(
                'relative flex size-9 items-center justify-center transition-colors duration-200',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                current ? 'text-foreground' : 'text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground',
              )}
            >
              <Icon icon={option.icon} size="sm" />
            </button>
          </Tip>
        )
      })}
    </div>
  )
}
