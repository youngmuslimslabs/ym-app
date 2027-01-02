import Link from 'next/link'
import { ChevronRight, ExternalLink } from 'lucide-react'

import { Icon } from '@/components/ui/icon'
import { cn } from '@/lib/utils'

/**
 * A list of rows with a line between them. Prefer this to a grid of cards:
 * a row is easier to scan, and it uses the full width on a phone.
 */
export function RowList({ className, ...props }: React.HTMLAttributes<HTMLUListElement>) {
  return <ul data-rise className={cn('divide-y border-y', className)} {...props} />
}

interface ListRowProps {
  title: React.ReactNode
  /** A second line in muted text. */
  detail?: React.ReactNode
  /** Shown before the text, such as a profile image. */
  leading?: React.ReactNode
  /** Shown at the end, such as a status. Replaces the arrow. */
  trailing?: React.ReactNode
  /** Makes the row a link. An address that starts with http opens in a new tab. */
  href?: string
  /** Opens the link in a new tab, also for a file of the app such as a PDF. */
  newTab?: boolean
  /** Loads a same-site standalone document rather than a Next.js screen. */
  documentNavigation?: boolean
  /** Makes the row a button. */
  onClick?: () => void
  className?: string
}

const rowClass =
  'flex min-h-14 w-full items-center gap-3 px-1 py-3 text-left transition-colors duration-150'
const interactiveClass =
  'hover:bg-foreground/[0.04] active:bg-foreground/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring'

/**
 * One row. At least 56px high, so it is easy to tap. With `href` it is a
 * link, with `onClick` it is a button, and with neither it is plain text.
 */
export function ListRow({ title, detail, leading, trailing, href, newTab, documentNavigation, onClick, className }: ListRowProps) {
  const external = newTab ?? href?.startsWith('http') ?? false
  const body = (
    <>
      {leading && <span className="shrink-0">{leading}</span>}
      <span className="min-w-0 flex-1">
        <span className="block font-medium [overflow-wrap:anywhere]">{title}</span>
        {detail && <span className="block text-sm text-muted-foreground [overflow-wrap:anywhere]">{detail}</span>}
      </span>
      {trailing ? (
        <span className="shrink-0 text-sm text-muted-foreground">{trailing}</span>
      ) : href || onClick ? (
        <Icon icon={external ? ExternalLink : ChevronRight} className="shrink-0 text-muted-foreground" />
      ) : null}
    </>
  )

  let inner: React.ReactNode
  if (href && external) {
    inner = (
      <a href={href} target="_blank" rel="noopener noreferrer" className={cn(rowClass, interactiveClass, className)}>
        {body}
        <span className="sr-only">(opens in a new tab)</span>
      </a>
    )
  } else if (href && documentNavigation) {
    inner = (
      // A route handler may return a complete document, not a Next.js screen.
      // eslint-disable-next-line @next/next/no-html-link-for-pages
      <a href={href} className={cn(rowClass, interactiveClass, className)}>
        {body}
      </a>
    )
  } else if (href) {
    inner = (
      <Link href={href} className={cn(rowClass, interactiveClass, className)}>
        {body}
      </Link>
    )
  } else if (onClick) {
    inner = (
      <button type="button" onClick={onClick} className={cn(rowClass, interactiveClass, className)}>
        {body}
      </button>
    )
  } else {
    inner = <div className={cn(rowClass, className)}>{body}</div>
  }

  return <li>{inner}</li>
}
