import { cn } from '@/lib/utils'

interface PageHeaderProps {
  title: string
  /** One short line under the title. Leave it out if it only repeats the title. */
  description?: string
  /** Controls on the right, such as one button. */
  actions?: React.ReactNode
  className?: string
}

/**
 * The compact title row of a screen. It is plain text on the page background.
 *
 * The large dark header is for Home and the conference schedule only, because
 * those screens have something to say there. All other screens use this row,
 * so the content starts high on a phone.
 */
export function PageHeader({ title, description, actions, className }: PageHeaderProps) {
  return (
    <header
      className={cn(
        // On a phone the actions go under the title, so a long title has the full width.
        'flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4',
        className,
      )}
    >
      <div className="min-w-0 space-y-1">
        <h1 className="text-[28px] font-bold leading-tight tracking-tight md:text-[32px]">{title}</h1>
        {description && <p className="text-muted-foreground [overflow-wrap:anywhere]">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  )
}

interface PageSectionProps {
  title: string
  description?: string
  children: React.ReactNode
  className?: string
}

/** A titled group inside a screen. */
export function PageSection({ title, description, children, className }: PageSectionProps) {
  return (
    <section className={cn('space-y-4', className)}>
      <div className="space-y-1">
        <h2 className="text-[22px] font-bold leading-tight tracking-tight">{title}</h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  )
}
