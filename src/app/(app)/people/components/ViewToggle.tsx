'use client'

import { List, Table2 } from 'lucide-react'

import { Icon } from '@/components/ui/icon'
import { cn } from '@/lib/utils'

import type { ViewMode } from '../types'

interface ViewToggleProps {
  view: ViewMode
  onChange: (view: ViewMode) => void
}

const OPTIONS = [
  { value: 'cards', label: 'List', icon: List },
  { value: 'table', label: 'Table', icon: Table2 },
] as const

/**
 * List or table, as two joined squares. Quiet: the current one has a light
 * fill, because this is a setting and not an action.
 */
export function ViewToggle({ view, onChange }: ViewToggleProps) {
  return (
    <div role="group" aria-label="View" className="flex border">
      {OPTIONS.map((option) => {
        const current = view === option.value
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={current}
            aria-label={`${option.label} view`}
            title={`${option.label} view`}
            onClick={() => onChange(option.value)}
            className={cn(
              'flex size-9 items-center justify-center transition-colors duration-200',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
              current ? 'bg-foreground/10 text-foreground' : 'text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground',
            )}
          >
            <Icon icon={option.icon} size="sm" />
          </button>
        )
      })}
    </div>
  )
}
