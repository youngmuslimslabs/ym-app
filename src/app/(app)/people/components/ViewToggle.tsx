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
 * List or table, as two joined squares. The current one is filled, as the
 * current section is in the navigation.
 */
export function ViewToggle({ view, onChange }: ViewToggleProps) {
  return (
    <div role="group" aria-label="View" className="flex border border-foreground">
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
              'flex size-10 items-center justify-center transition-colors duration-200',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
              current ? 'bg-primary text-primary-foreground' : 'hover:bg-foreground/[0.06]',
            )}
          >
            <Icon icon={option.icon} size="sm" />
          </button>
        )
      })}
    </div>
  )
}
