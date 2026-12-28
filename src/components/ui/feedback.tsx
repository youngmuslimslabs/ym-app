import type { LucideIcon } from 'lucide-react'

import { Icon } from '@/components/ui/icon'
import { cn } from '@/lib/utils'

interface SwapIconProps {
  /** The icon at rest, such as Copy. */
  icon: LucideIcon
  /** The icon after the action worked, such as Check. */
  doneIcon: LucideIcon
  done: boolean
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

/**
 * Two icons in one cell. When `done` changes, one turns into the other
 * (see `.swap-icon` in globals.css). The button text says the result, so both
 * icons are hidden from a screen reader.
 */
export function SwapIcon({ icon, doneIcon, done, size = 'sm', className }: SwapIconProps) {
  return (
    <span aria-hidden className={cn('swap-icon inline-grid shrink-0 [&>*]:col-start-1 [&>*]:row-start-1', className)}>
      <Icon icon={icon} size={size} data-on={!done} />
      <Icon icon={doneIcon} size={size} data-on={done} />
    </span>
  )
}

interface ChangingLabelProps {
  /** A value that changes when the label changes, such as "idle" and "busy". */
  state: string
  children: React.ReactNode
  className?: string
}

/**
 * The content of a button that changes while it works ("Save role", then
 * "Saving"). The new content rises into place, so the change is seen.
 */
export function ChangingLabel({ state, children, className }: ChangingLabelProps) {
  return (
    <span key={state} className={cn('label-in inline-flex items-center justify-center gap-2', className)}>
      {children}
    </span>
  )
}
