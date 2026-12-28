'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { CSSProperties } from 'react'

import { Icon } from '@/components/ui/icon'
import { useCanNavigate } from '@/contexts/NavigationGuardContext'
import { useNavHidden } from '@/hooks/use-nav-hidden'
import { cn } from '@/lib/utils'

import { PRIMARY_NAV } from './nav-items'

/** True when `pathname` is this section or a page inside it. */
export function isSectionActive(pathname: string, href: string): boolean {
  const path = pathname.replace(/\/$/, '') || '/'
  return path === href || path.startsWith(`${href}/`)
}

/**
 * The navigation on a phone: four icons at the bottom of the screen.
 *
 * - Icons only. Each link has a name for screen readers.
 * - A Royal square marks the current section, and slides when it changes.
 * - It hides while the member scrolls down or types (see useNavHidden).
 * - It sits under sheets and dialogs, so an open sheet covers it.
 */
export function BottomNav() {
  const pathname = usePathname()
  const hidden = useNavHidden()
  const canNavigate = useCanNavigate()
  const activeIndex = PRIMARY_NAV.findIndex((item) => isSectionActive(pathname, item.href))

  return (
    <nav
      aria-label="Sections"
      // inert: a hidden bar must not take keyboard focus.
      inert={hidden}
      style={{ '--nav-count': PRIMARY_NAV.length, '--nav-index': Math.max(activeIndex, 0) } as CSSProperties}
      className={cn(
        'fixed inset-x-0 bottom-0 z-30 border-t bg-background pb-safe md:hidden',
        'transition-transform duration-200 ease-out motion-reduce:transition-none',
        hidden && 'translate-y-full',
      )}
    >
      <div className="relative mx-3 flex h-16 items-center">
        {/* The square that marks the current section. */}
        <span
          aria-hidden="true"
          className={cn(
            'absolute left-0 top-2.5 size-11 bg-primary transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none',
            activeIndex < 0 && 'opacity-0',
          )}
          style={{
            // The bar is the screen width minus 1.5rem of margin. Each link
            // takes an equal part. Put the square in the centre of its part.
            transform:
              'translateX(calc((100vw - 1.5rem) / var(--nav-count) * (var(--nav-index) + 0.5) - 50%))',
          }}
        />
        {PRIMARY_NAV.map((item, index) => {
          const active = index === activeIndex
          return (
            <Link
              key={item.href}
              href={item.href}
              // A page with unsaved changes asks the member first.
              onClick={(e) => {
                const newTab = e.metaKey || e.ctrlKey || e.shiftKey
                if (!active && !newTab && !canNavigate(item.href)) e.preventDefault()
              }}
              aria-label={item.label}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative flex h-16 flex-1 items-center justify-center transition-colors duration-150',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                active ? 'text-primary-foreground' : 'text-foreground',
              )}
            >
              <Icon icon={item.icon} size="lg" />
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
