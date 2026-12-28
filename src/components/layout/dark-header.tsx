import { cn } from '@/lib/utils'

import { HeaderShapes } from './header-shapes'

interface DarkHeaderProps {
  children: React.ReactNode
  /** Classes for the content, such as a maximum width. */
  contentClassName?: string
}

/**
 * The large dark header, for Home and the conference schedule only. It has the
 * three brand shapes with light inside (`HeaderShapes`). The edge at the bottom
 * is a straight line.
 */
export function DarkHeader({ children, contentClassName }: DarkHeaderProps) {
  return (
    <header className="relative isolate overflow-hidden bg-foreground px-5 pb-8 pt-6 text-background md:px-8 md:pb-10 md:pt-8">
      <HeaderShapes />
      <div className={cn('relative', contentClassName)}>{children}</div>
    </header>
  )
}
