'use client'

import { MemberAvatar } from '@/components/member-avatar'
import { AppSidebar } from '@/components/app-sidebar'
import { YMWordmark } from '@/components/brand/ym-logo'
import { SidebarInset, SidebarProvider, useSidebar } from '@/components/ui/sidebar'
import { useAuth } from '@/contexts/AuthContext'

import { BottomNav } from './bottom-nav'

interface AppShellProps {
  children: React.ReactNode
}

/**
 * The top row on a phone: the wordmark, and the member's own button.
 *
 * The button opens the menu with the profile, conferences, admin, feedback
 * and log out. The four main sections are in the bottom bar.
 */
function PhoneTopRow() {
  const { user } = useAuth()
  const { toggleSidebar } = useSidebar()
  const name = user?.email?.split('@')[0]?.split('.')[0] ?? ''

  return (
    // pt-safe adds padding for the iOS notch in PWA standalone mode.
    <header className="flex shrink-0 items-end justify-between border-b px-5 pb-2 pt-safe md:hidden">
      <YMWordmark className="mb-3 h-4 w-auto" />
      <button
        type="button"
        onClick={toggleSidebar}
        aria-label="Open your menu"
        className="flex size-11 items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <MemberAvatar
          name={name}
          src={user?.user_metadata?.avatar_url}
          size="sm"
          className="bg-primary text-primary-foreground"
          decorative
          priority
        />
      </button>
    </header>
  )
}

/**
 * AppShell wraps the pages of the signed-in area.
 *
 * - Phone: a top row, and a bottom bar with the four main sections.
 * - Desktop: a side menu that collapses to icons. State is kept in a cookie.
 */
export function AppShell({ children }: AppShellProps) {
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <PhoneTopRow />
        {/* Space at the bottom on a phone, so the bar does not cover content. */}
        <main className="flex-1 pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0">
          {/* The profile-completion strip + action gate (AppCompletion) is
              deliberately not mounted: nothing in the app is blocked on how
              much of a profile is filled in. */}
          {children}
        </main>
      </SidebarInset>
      <BottomNav />
    </SidebarProvider>
  )
}
