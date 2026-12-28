'use client'

import { useId, type ReactNode } from 'react'
import { ChevronDown, Plus, Trash2 } from 'lucide-react'

import { PageSection } from '@/components/layout/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { cn } from '@/lib/utils'

interface ExpandableCardProps {
  id: string
  title: string
  subtitle?: string
  badge?: string
  /** A state that needs the member, such as "Not filled in". */
  status?: string
  isExpanded: boolean
  onToggle: () => void
  onDelete?: () => void
  /** Saves this entry. With it, the entry has its own Save and Cancel buttons. */
  onSave?: () => void
  onCancel?: () => void
  saveLabel?: string
  canSave?: boolean
  isSaving?: boolean
  /** Not a prop of the card: `useEntryEditing` returns it, and it stops here. */
  isNew?: boolean
  children: ReactNode
  className?: string
}

/**
 * One entry of a profile list (a role, a project, a school). It is a row that
 * opens in place: the lines of the list come from `ExpandableCardList`.
 */
export function ExpandableCard({
  title,
  subtitle,
  badge,
  status,
  isExpanded,
  onToggle,
  onDelete,
  onSave,
  onCancel,
  saveLabel = 'Save',
  canSave = true,
  isSaving = false,
  children,
  className,
}: ExpandableCardProps) {
  const panelId = useId()

  return (
    <li
      className={cn(
        // The open entry has a Royal bar and a tint, so it is clear which one is in work.
        'border-l-[3px] transition-colors duration-200',
        isExpanded ? 'border-l-primary bg-foreground/[0.03]' : 'border-l-transparent',
        className,
      )}
    >
      <h3>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isExpanded}
          aria-controls={panelId}
          className={cn(
            'flex min-h-14 w-full items-center gap-3 px-3 py-3 text-left transition-colors duration-200',
            'hover:bg-foreground/[0.04] active:bg-foreground/[0.07]',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
          )}
        >
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className={cn('min-w-0 [overflow-wrap:anywhere]', isExpanded ? 'font-semibold' : 'font-medium')}>
                {title}
              </span>
              {badge && (
                <Badge variant="secondary" className="shrink-0">
                  {badge}
                </Badge>
              )}
              {status && (
                <Badge variant="outline" className="shrink-0">
                  {status}
                </Badge>
              )}
            </span>
            {subtitle && (
              <span className="block text-sm font-normal text-muted-foreground [overflow-wrap:anywhere]">
                {subtitle}
              </span>
            )}
          </span>

          <Icon
            icon={ChevronDown}
            className={cn(
              'text-muted-foreground transition-transform duration-200 motion-reduce:transition-none',
              isExpanded && 'rotate-180',
            )}
          />
        </button>
      </h3>

      {/* The content. `inert` keeps a closed entry out of the tab order. */}
      <div
        id={panelId}
        inert={!isExpanded}
        className={cn(
          'grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none',
          isExpanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
        )}
      >
        <div className="overflow-hidden">
          <div className="space-y-4 px-3 pb-6 pt-2">
            {children}

            {(onSave || onDelete) && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {onSave && (
                  <Button type="button" onClick={onSave} disabled={!canSave || isSaving}>
                    {isSaving ? 'Saving' : saveLabel}
                  </Button>
                )}
                {onCancel && (
                  <Button type="button" variant="outline" onClick={onCancel} disabled={isSaving}>
                    Cancel
                  </Button>
                )}
                {onDelete && (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={isSaving}
                    onClick={(e) => {
                      e.stopPropagation()
                      onDelete()
                    }}
                    className={cn('px-3 text-destructive hover:bg-destructive/10', onSave ? 'ml-auto' : '-ml-3')}
                  >
                    <Trash2 />
                    Remove
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </li>
  )
}

interface ExpandableCardListProps {
  title: string
  description?: string
  addLabel?: string
  onAdd?: () => void
  children: ReactNode
  className?: string
  emptyState?: ReactNode
}

export function ExpandableCardList({
  title,
  description,
  addLabel,
  onAdd,
  children,
  className,
  emptyState,
}: ExpandableCardListProps) {
  const hasChildren = Array.isArray(children) ? children.length > 0 : !!children

  return (
    <PageSection title={title} description={description} className={className}>
      {!hasChildren && emptyState ? (
        emptyState
      ) : (
        <>
          {hasChildren && <ul className="divide-y border-y">{children}</ul>}

          {onAdd && addLabel && (
            <Button type="button" variant="outline" onClick={onAdd} className="w-full sm:w-auto">
              <Plus />
              {addLabel}
            </Button>
          )}
        </>
      )}
    </PageSection>
  )
}
