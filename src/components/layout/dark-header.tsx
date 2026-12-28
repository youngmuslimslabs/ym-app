import { cn } from '@/lib/utils'

interface DarkHeaderProps {
  children: React.ReactNode
  /** Classes for the content, such as a maximum width. */
  contentClassName?: string
}

/**
 * The large dark header, for Home and the conference schedule only. It has the
 * two brand shapes: Royal at the top right, Jade at the bottom left. The edge
 * at the bottom is a straight line.
 */
export function DarkHeader({ children, contentClassName }: DarkHeaderProps) {
  return (
    <header className="relative overflow-hidden bg-foreground px-5 pb-8 pt-6 text-background md:px-8 md:pb-10 md:pt-8">
      <span aria-hidden className="brand-shape -right-44 -top-24 size-[360px] bg-primary md:-right-24 md:-top-40 md:size-[440px]" />
      <span aria-hidden className="brand-shape -bottom-36 -left-32 size-[230px] rotate-[40deg] bg-success md:-bottom-44 md:-left-24 md:size-[280px]" />
      <div className={cn('relative', contentClassName)}>{children}</div>
    </header>
  )
}
