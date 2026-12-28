'use client'

import { useState } from 'react'
import { Check, Plus } from 'lucide-react'

import { Icon } from '@/components/ui/icon'
import { cn } from '@/lib/utils'

export interface TagOption {
  value: string
  label: string
}

interface TagChipSelectorProps {
  options: TagOption[]
  selected: string[]
  onToggle: (value: string) => void
  /** Show an "Add your own" affordance for free-text tags (e.g. contribution tags). */
  allowCustom?: boolean
  className?: string
}

export function TagChipSelector({
  options,
  selected,
  onToggle,
  allowCustom = false,
  className,
}: TagChipSelectorProps) {
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')

  // Selected values that aren't in the fixed option list are custom tags —
  // render them as chips too so they can be toggled off.
  const optionValues = new Set(options.map((o) => o.value))
  const customChips: TagOption[] = selected
    .filter((v) => !optionValues.has(v))
    .map((v) => ({ value: v, label: v }))
  const chips = [...options, ...customChips]

  function commitDraft() {
    const value = draft.trim()
    if (!value) return
    onToggle(value)
    setDraft('')
  }

  // A chip is a square toggle, 44px high so it is easy to tap.
  const chipClass =
    'inline-flex min-h-11 max-w-full items-center gap-1.5 border-[1.5px] px-3 py-2 text-left text-sm font-medium transition-colors duration-200 [overflow-wrap:anywhere] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background'

  return (
    <div className={cn('flex flex-wrap gap-2', className)}>
      {chips.map((option) => {
        const isSelected = selected.includes(option.value)
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onToggle(option.value)}
            className={cn(
              chipClass,
              isSelected
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border hover:border-foreground hover:bg-foreground/[0.04]',
            )}
          >
            {isSelected && <Icon icon={Check} size="sm" />}
            {option.label}
          </button>
        )
      })}

      {allowCustom && !adding && (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className={cn(chipClass, 'border-border text-muted-foreground hover:border-foreground hover:text-foreground')}
        >
          <Icon icon={Plus} size="sm" />
          Add your own
        </button>
      )}

      {allowCustom && adding && (
        <input
          type="text"
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              commitDraft()
            } else if (e.key === 'Escape') {
              setDraft('')
              setAdding(false)
            }
          }}
          onBlur={() => {
            // Clicking out of the field commits a non-empty draft, then closes.
            commitDraft()
            setAdding(false)
          }}
          placeholder="Type and press Enter"
          aria-label="Add your own"
          className="h-11 min-w-[10rem] max-w-full border-[1.5px] border-input bg-background px-3 text-base placeholder:text-muted-foreground focus-visible:border-primary focus-visible:shadow-[inset_0_0_0_1.5px_oklch(var(--primary))] focus-visible:outline-none"
        />
      )}
    </div>
  )
}
