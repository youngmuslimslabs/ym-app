import { cn } from '@/lib/utils'

/**
 * Read-only details: a label and its value, with a line between the rows.
 * On a phone the value sits under the label, so a long email can wrap.
 */
export function DetailRows({ className, ...props }: React.HTMLAttributes<HTMLDListElement>) {
  return <dl className={cn('divide-y border-y', className)} {...props} />
}

interface DetailRowProps {
  label: string
  /** An empty value shows a dash, so the row never looks broken. */
  value?: React.ReactNode
  /** Makes the value a link, such as `tel:` or `mailto:`. Ignored when the value is empty. */
  href?: string
}

export function DetailRow({ label, value, href }: DetailRowProps) {
  return (
    <div className="flex min-h-14 flex-col justify-center gap-0.5 px-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <dt className="shrink-0 text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 whitespace-pre-wrap font-medium [overflow-wrap:anywhere] sm:text-right">
        {value && href ? (
          <a
            href={href}
            className="underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {value}
          </a>
        ) : (
          value || '—'
        )}
      </dd>
    </div>
  )
}

interface TagsRowProps {
  label: string
  tags: string[]
}

/** A row whose value is a set of tags, shown as chips. */
export function TagsRow({ label, tags }: TagsRowProps) {
  return (
    <div className="flex min-h-14 flex-col justify-center gap-2 px-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <dt className="shrink-0 text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0">
        <ul className="flex flex-wrap gap-2 sm:justify-end">
          {tags.map((tag) => (
            <li key={tag} className="border px-2.5 py-1 text-sm font-medium [overflow-wrap:anywhere]">
              {tag}
            </li>
          ))}
        </ul>
      </dd>
    </div>
  )
}
