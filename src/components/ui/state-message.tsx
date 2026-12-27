import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface StateAction {
  label: string
  onClick: () => void
}

interface StateMessageProps {
  /** What happened, in a few words. */
  title: string
  /** What the member can do next. */
  children?: React.ReactNode
  action?: StateAction
  /**
   * `empty`: there is nothing to show, and that is normal.
   * `error`: something failed. It is announced to screen readers.
   */
  kind?: 'empty' | 'error'
  className?: string
}

/**
 * The message a screen shows in place of content: nothing to show, or a
 * failure. Left aligned text, no icon, no picture.
 *
 * Keep the two kinds apart. "No results" and "the load failed" must never
 * look the same, because the member does different things next.
 */
export function StateMessage({ title, children, action, kind = 'empty', className }: StateMessageProps) {
  return (
    <div
      role={kind === 'error' ? 'alert' : undefined}
      className={cn(
        'space-y-2',
        // An empty state sits where the list would be, between the same two lines.
        kind === 'error' ? 'border-l-[3px] border-destructive py-2 pl-4' : 'border-y py-5',
        className,
      )}
    >
      <p className="font-semibold">{title}</p>
      {children && <div className="max-w-prose text-muted-foreground">{children}</div>}
      {action && (
        <Button variant={kind === 'error' ? 'default' : 'outline'} onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  )
}
