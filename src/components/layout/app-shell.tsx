'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

import { MemberAvatar } from '@/components/member-avatar'
import { AppSidebar } from '@/components/app-sidebar'
import { YMWordmark } from '@/components/brand/ym-logo'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { useAuth } from '@/contexts/AuthContext'
import { NavigationGuardProvider } from '@/contexts/NavigationGuardContext'
import { useOnline } from '@/hooks/use-online'
import { cn } from '@/lib/utils'

import { BottomNav } from './bottom-nav'
import { SessionEndedDialog } from './screen-states'

interface AppShellProps {
  children: React.ReactNode
}

/**
 * The top row on a phone: the wordmark, and the member's own button.
 *
 * The button goes to the profile page. That page has the member's
 * conferences, Admin, feedback and log out. The four main sections are in the
 * bottom bar. A phone has no side menu.
 */
function PhoneTopRow({ overlay }: { overlay: boolean }) {
  const { user } = useAuth()
  const pathname = usePathname()
  const name = user?.email?.split('@')[0]?.split('.')[0] ?? ''
  const onProfile = pathname.replace(/\/$/, '') === '/profile'

  return (
    // pt-safe adds padding for the iOS notch in PWA standalone mode.
    // On a screen with the large dark header (Home, a schedule), the row sits
    // inside that header: no background, light text. `:has()` finds the header,
    // so a loading or error state of the same address keeps the plain row.
    <header
      className={cn(
        'flex shrink-0 items-end justify-between border-b px-5 pb-2 pt-safe md:hidden',
        overlay &&
          'group-has-[[data-dark-header]]/inset:absolute group-has-[[data-dark-header]]/inset:inset-x-0 group-has-[[data-dark-header]]/inset:top-0 group-has-[[data-dark-header]]/inset:z-10 group-has-[[data-dark-header]]/inset:border-transparent group-has-[[data-dark-header]]/inset:text-background',
      )}
    >
      <YMWordmark className="mb-3 h-4 w-auto" />
      <Link
        href="/profile"
        aria-label="Your profile"
        aria-current={onProfile ? 'page' : undefined}
        className="flex size-11 items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <MemberAvatar
          name={name}
          src={user?.user_metadata?.avatar_url}
          size="sm"
          className={cn('bg-primary text-primary-foreground', onProfile && 'ring-2 ring-primary ring-offset-2 ring-offset-background')}
          decorative
          priority
        />
      </Link>
    </header>
  )
}

/**
 * AppShell wraps the pages of the signed-in area.
 *
 * - Phone: a top row, and a bottom bar with the four main sections.
 * - Desktop: a side menu that collapses to icons. State is kept in a cookie.
 * - Offline: a line at the top says so. The page stays, because it can still be read.
 * - Session ended: a question over the page asks the member to sign in again.
 *   The page stays mounted, so unsaved text is not lost.
 */
export function AppShell({ children }: AppShellProps) {
  const { sessionEnded } = useAuth()
  const online = useOnline()
  const [promptOpen, setPromptOpen] = useState(false)

  // Ask again each time a session ends.
  useEffect(() => {
    if (sessionEnded) setPromptOpen(true)
  }, [sessionEnded])

  return (
    <NavigationGuardProvider>
    <SidebarProvider>
      <AppSidebar />
      {/* `data-overlay`: off while the offline line shows, because that line is at the top. */}
      <SidebarInset className="group/inset" data-overlay={online}>
        <PhoneTopRow overlay={online} />
        {!online && (
          <p role="status" className="bg-foreground px-5 py-2 text-sm font-medium text-background md:px-8">
            You are offline. Some things will not load or save.
          </p>
        )}
        {/* Space at the bottom on a phone, so the bar does not cover content. */}
        <main className="flex-1 pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0">
          {/* The profile-completion strip + action gate (AppCompletion) is
              deliberately not mounted: nothing in the app is blocked on how
              much of a profile is filled in. */}
          {children}
        </main>
      </SidebarInset>
      <BottomNav />
      <SessionEndedDialog
        open={sessionEnded && promptOpen}
        onOpenChange={setPromptOpen}
        // A full page load, so the server reads the new state of the session.
        onSignIn={() =>
          window.location.assign(
            `/login/?next=${encodeURIComponent(window.location.pathname + window.location.search)}`,
          )
        }
      />
    </SidebarProvider>
    </NavigationGuardProvider>
  )
}
