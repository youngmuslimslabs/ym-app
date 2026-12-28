'use client'

import { useId, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, Plus, Trash2 } from 'lucide-react'

import { PageSection } from '@/components/layout/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ChangingLabel } from '@/components/ui/feedback'
import { Icon } from '@/components/ui/icon'
import { cn } from '@/lib/utils'

interface ExpandableCardProps {
  id: string
  /** The id of the header button, so the focus can return to it. */
  headerId?: string
  title: string
  subtitle?: string
  badge?: string
  /** A state that needs the member, such as "Not filled in". */
  status?: string
  isExpanded: boolean
  /** Open with no way to close it from the header: a new entry that is not saved. */
  locked?: boolean
  onToggle: () => void
  onDelete?: () => void
  /** Removes a saved entry and saves at once. With it, Remove asks first. */
  onRemoveSaved?: () => Promise<boolean>
  /** The kind of entry for the question: "role", "project", "school". */
  noun?: string
  /** Saves this entry. With it, the entry has its own Save and Cancel buttons. */
  onSave?: () => void
  onCancel?: () => void
  saveLabel?: string
  canSave?: boolean
  /** Why Save is off, such as "Add a start date to save." */
  saveHint?: string | null
  isSaving?: boolean
  /** Not a prop of the card: `useEntryEditing` returns it, and it stops here. */
  isNew?: boolean
  children: ReactNode
  className?: string
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/**
 * One entry of a profile list (a role, a project, a school). It is a row that
 * opens in place: the lines of the list come from `ExpandableCardList`.
 */
export function ExpandableCard({
  headerId,
  title,
  subtitle,
  badge,
  status,
  isExpanded,
  locked = false,
  onToggle,
  onDelete,
  onRemoveSaved,
  noun = 'entry',
  onSave,
  onCancel,
  saveLabel = 'Save',
  canSave = true,
  saveHint,
  isSaving = false,
  children,
  className,
}: ExpandableCardProps) {
  const panelId = useId()
  const [asking, setAsking] = useState(false)
  const [removing, setRemoving] = useState(false)
  const canRemove = Boolean(onDelete || onRemoveSaved)
  const rowRef = useRef<HTMLLIElement>(null)

  /** The row fades with a small move, then the rows below close the gap. */
  const leave = async () => {
    const row = rowRef.current
    // No motion with "Reduce motion", or where the browser cannot say.
    const still =
      typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!row || still) return
    // The question fades out first, so the row is in view when it leaves.
    await wait(150)
    // Out of reach while it leaves. The state is in `data-row`, not in a
    // class: React owns `className` and would drop a class on a new render.
    row.inert = true
    row.dataset.row = 'leave'
    await wait(150)
    row.style.height = `${row.offsetHeight}px`
    row.dataset.row = 'collapse'
    void row.offsetHeight
    row.style.height = '0px'
    await wait(250)
  }
  /** Puts the row back, for a removal that did not save. */
  const comeBack = () => {
    const row = rowRef.current
    if (!row) return
    delete row.dataset.row
    row.style.height = ''
    row.inert = false
  }

  return (
    <li
      ref={rowRef}
      className={cn(
        // The open entry has a Royal bar and a tint, so it is clear which one is in work.
        'border-l-[3px] transition-colors duration-200',
        isExpanded ? 'border-l-primary bg-foreground/[0.03]' : 'border-l-transparent',
        className,
      )}
    >
      <h3>
        {locked ? (
          <span id={headerId} tabIndex={-1} className="flex min-h-14 w-full items-center gap-3 px-3 py-3 text-left focus-visible:outline-none">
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
          </span>
        ) : (
          <button
            id={headerId}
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
        )}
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

            {(onSave || canRemove) && (
              // Phone: Save and Cancel share one row, and Remove is on its own
              // line below. Desktop: one row, with Remove at the far end.
              <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:flex-wrap sm:items-center">
                {onSave && saveHint && !canSave && (
                  <p className="text-sm text-muted-foreground sm:w-full">{saveHint}</p>
                )}
                {onSave && (
                  <div className="grid grid-cols-2 gap-2 sm:flex">
                    <Button type="button" onClick={onSave} disabled={!canSave || isSaving}>
                      <ChangingLabel state={isSaving ? 'busy' : 'idle'}>{isSaving ? 'Saving' : saveLabel}</ChangingLabel>
                    </Button>
                    {onCancel && (
                      <Button type="button" variant="outline" onClick={onCancel} disabled={isSaving}>
                        Cancel
                      </Button>
                    )}
                  </div>
                )}
                {canRemove && (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={isSaving || removing}
                    onClick={(e) => {
                      e.stopPropagation()
                      if (onRemoveSaved) setAsking(true)
                      else onDelete?.()
                    }}
                    className="-ml-3 self-start px-3 text-destructive hover:bg-destructive/10 sm:ml-auto sm:self-auto"
                  >
                    <Icon icon={Trash2} size="sm" />
                    Remove
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {onRemoveSaved && (
        <Dialog open={asking} onOpenChange={(open) => !removing && setAsking(open)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Remove this {noun}?</DialogTitle>
              <DialogDescription>
                {title} goes from your profile now. You cannot undo this.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={removing} onClick={() => setAsking(false)}>
                Keep the {noun}
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={removing}
                onClick={async () => {
                  // The question closes and the row leaves at once. Then the
                  // profile saves. If the save fails, the row comes back, the
                  // question opens again, and the page shows the reason.
                  setRemoving(true)
                  setAsking(false)
                  await leave()
                  const ok = await onRemoveSaved()
                  setRemoving(false)
                  if (!ok) {
                    comeBack()
                    setAsking(true)
                  }
                }}
              >
                {removing ? 'Removing' : `Remove the ${noun}`}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </li>
  )
}

interface ExpandableCardListProps {
  title: string
  description?: string
  addLabel?: string
  addButtonId?: string
  onAdd?: () => void
  children: ReactNode
  className?: string
  emptyState?: ReactNode
}

export function ExpandableCardList({
  title,
  description,
  addLabel,
  addButtonId,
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
            <Button id={addButtonId} type="button" variant="outline" onClick={onAdd} className="w-full sm:w-auto">
              <Icon icon={Plus} size="sm" />
              {addLabel}
            </Button>
          )}
        </>
      )}
    </PageSection>
  )
}
