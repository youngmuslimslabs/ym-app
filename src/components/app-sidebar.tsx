'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  MessageSquare,
  User,
  LogOut,
  ChevronUp,
  PanelLeftClose,
  PanelLeft,
  Calendar,
  CalendarDays,
  Shield,
  Wrench,
  X,
} from 'lucide-react'
import { MemberAvatar } from '@/components/member-avatar'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar'
import { createClient } from '@/lib/supabase/client'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useAuth } from '@/contexts/AuthContext'
import { useCanNavigate } from '@/contexts/NavigationGuardContext'
import { FEEDBACK_URL } from '@/lib/feedback'
import { YMMark, YMWordmark } from '@/components/brand/ym-logo'
import { isSectionActive } from '@/components/layout/bottom-nav'
import { PRIMARY_NAV } from '@/components/layout/nav-items'
import { cn } from '@/lib/utils'

interface InvitedConference {
  id: string
  name: string
}

export function AppSidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const { user, signOut } = useAuth()
  // Using shadcn's useSidebar hook for state and toggle
  const { isMobile, setOpenMobile, state, toggleSidebar } = useSidebar()
  const [conferences, setConferences] = useState<InvitedConference[]>([])
  const [isAdmin, setIsAdmin] = useState(false)

  // Load conferences the user is invited to + admin status. RLS already
  // filters attendee rows to their own. The admin check uses the same
  // is_event_admin() function the DB policies use, so the sidebar visibility
  // matches what they're actually allowed to do.
  //
  // Fetched once per signed-in user, then refreshed on window focus (catches
  // the long-idle-tab case, e.g. a newly granted admin). It used to re-run on
  // every pathname change — three queries per click for data that rarely
  // changes. Real-time push for instant deltas would need a Supabase realtime
  // subscription on conference_attendees + role_assignments; we'll add that in
  // the realtime stage.
  const authId = user?.id
  useEffect(() => {
    if (!authId) return
    let cancelled = false
    // Coalesce focus-triggered refetches: tab-thrash should not fire
    // back-to-back queries.
    let lastFetchStartedAt = 0
    const supabase = createClient()

    async function fetchSidebarData() {
      if (Date.now() - lastFetchStartedAt < 30_000) return
      lastFetchStartedAt = Date.now()
      const { data: userRow } = await supabase
        .from('users')
        .select('id')
        .eq('auth_id', authId!)
        .maybeSingle()
      if (!userRow || cancelled) return
      const [confRes, adminRes] = await Promise.all([
        supabase
          .from('conference_attendees')
          .select('conferences(id, name)')
          .eq('user_id', userRow.id),
        supabase.rpc('is_event_admin', { p_user_id: userRow.id }),
      ])
      if (cancelled) return
      const list = ((confRes.data ?? []) as { conferences: InvitedConference | null }[])
        .map((r) => r.conferences)
        .filter((c): c is InvitedConference => c !== null)
        .sort((a, b) => a.name.localeCompare(b.name))
      setConferences(list)
      setIsAdmin(Boolean(adminRes.data))
    }

    void fetchSidebarData()
    const onFocus = () => {
      void fetchSidebarData()
    }
    window.addEventListener('focus', onFocus)
    return () => {
      cancelled = true
      window.removeEventListener('focus', onFocus)
    }
  }, [authId])

  // Custom state for hover effect on entire collapsed sidebar
  const [isHoveringCollapsed, setIsHoveringCollapsed] = useState(false)

  const isCollapsed = state === 'collapsed'
  // In the phone sheet a row is 48px high, so it is easy to tap.
  const rowSize = isMobile ? 'lg' : 'default'
  const activeIndex = PRIMARY_NAV.findIndex((item) => isSectionActive(pathname, item.href))

  // Extract display name from email (e.g., "omar.khan@..." -> "Omar")
  const displayName = user?.email?.split('@')[0]?.split('.')[0] ?? 'User'
  const capitalizedName = displayName.charAt(0).toUpperCase() + displayName.slice(1)

  const canNavigate = useCanNavigate()
  const [logOutOpen, setLogOutOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)

  // A link of the menu. A page with unsaved changes asks the member first.
  const handleNavClick = (e: React.MouseEvent<HTMLElement>) => {
    // A click that opens a new tab keeps this page, so there is nothing to guard.
    const newTab = e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1
    const href = (e.currentTarget as HTMLAnchorElement).getAttribute?.('href')
    if (href && !newTab && !canNavigate(href.replace(/\/$/, '') || '/')) e.preventDefault()
    // Close mobile sidebar when navigating
    if (isMobile) {
      setOpenMobile(false)
    }
  }

  const handleViewProfile = () => {
    if (isMobile) setOpenMobile(false)
    if (pathname.replace(/\/$/, '') === '/profile') return
    router.push('/profile')
  }

  // Log out asks first, on a phone and on desktop.
  const handleSignOut = () => {
    if (isMobile) setOpenMobile(false)
    setLogOutOpen(true)
  }

  const confirmSignOut = async () => {
    setLoggingOut(true)
    try {
      await signOut()
    } finally {
      setLoggingOut(false)
      setLogOutOpen(false)
    }
  }

  const handleFeedback = () => {
    if (isMobile) setOpenMobile(false)
    window.open(FEEDBACK_URL, '_blank')
  }

  // Handle click on collapsed sidebar to expand
  const handleSidebarClick = (e: React.MouseEvent) => {
    // Only expand if collapsed and on desktop
    if (isCollapsed && !isMobile) {
      // Don't expand if clicking on a button or link (let those handle their own actions)
      const target = e.target as HTMLElement
      const isInteractiveElement = target.closest(
        'button, a, [role="menuitem"], [role="button"], input, select, textarea'
      )
      if (!isInteractiveElement) {
        setIsHoveringCollapsed(false) // Reset hover state when expanding
        toggleSidebar()
      }
    }
  }

  return (
    <>
    <Sidebar
      collapsible="icon"
      onMouseEnter={() => isCollapsed && !isMobile && setIsHoveringCollapsed(true)}
      onMouseLeave={() => setIsHoveringCollapsed(false)}
      onClick={handleSidebarClick}
      className={isCollapsed && !isMobile ? 'cursor-pointer' : ''}
    >
      {/* Header - YM Logo */}
      <SidebarHeader className="relative">
        <SidebarMenu>
          <SidebarMenuItem>
            {/* When collapsed on desktop: logo swaps to expand icon on sidebar hover */}
            {isCollapsed && !isMobile ? (
              <SidebarMenuButton
                size="lg"
                onClick={toggleSidebar}
                tooltip="Open sidebar"
              >
                {isHoveringCollapsed ? (
                  <PanelLeft className="!size-4" />
                ) : (
                  <YMMark label="Young Muslims" className="!size-6 shrink-0" />
                )}
              </SidebarMenuButton>
            ) : (
              /* When expanded: show logo with app name */
              <SidebarMenuButton size="lg" className="pointer-events-none select-none" tabIndex={-1}>
                <YMWordmark className="!h-[18px] !w-auto shrink-0" />
              </SidebarMenuButton>
            )}
          </SidebarMenuItem>
        </SidebarMenu>

        {/* Close/Collapse button - vertically centered with logo */}
        {/* Mobile: X to close sheet overlay */}
        {isMobile && (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setOpenMobile(false)}
            className="absolute right-1 top-1/2 -translate-y-1/2 text-sidebar-foreground/70 hover:text-sidebar-foreground"
          >
            <X className="h-4 w-4" />
            <span className="sr-only">Close sidebar</span>
          </Button>
        )}
        {/* Desktop: PanelLeftClose to collapse (only when expanded) */}
        {!isCollapsed && !isMobile && (
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleSidebar}
            className="absolute right-2 top-1/2 -translate-y-1/2 h-7 w-7 text-sidebar-foreground/70 hover:text-sidebar-foreground"
          >
            <PanelLeftClose className="h-4 w-4" />
            <span className="sr-only">Collapse sidebar</span>
          </Button>
        )}
      </SidebarHeader>

      {/* Navigation - using shadcn's built-in tooltip support */}
      <SidebarContent>
        {/* The four sections. On a phone they are in the bottom bar, so the
            menu sheet does not repeat them. */}
        {!isMobile && (
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu className="relative" style={{ '--nav-index': Math.max(activeIndex, 0) } as CSSProperties}>
                {/* The Royal square that marks the current section. It slides
                    when the section changes: one row is 2rem high, and the
                    gap between rows is 0.25rem. */}
                <li
                  aria-hidden="true"
                  role="presentation"
                  className={cn(
                    'pointer-events-none absolute inset-x-0 top-0 h-8 translate-y-[calc(var(--nav-index)*2.25rem)] bg-sidebar-primary',
                    'transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none',
                    activeIndex < 0 && 'opacity-0',
                  )}
                />
                {PRIMARY_NAV.map((item, index) => {
                  const active = index === activeIndex
                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        asChild
                        isActive={active}
                        tooltip={item.label}
                        onClick={handleNavClick}
                        // The square behind the row gives the colour.
                        className="relative transition-[width,height,padding,color] duration-200 data-[active=true]:bg-transparent data-[active=true]:hover:bg-transparent data-[active=true]:active:bg-transparent data-[active=true]:active:text-sidebar-primary-foreground"
                      >
                        <Link href={item.href} aria-current={active ? 'page' : undefined}>
                          <item.icon />
                          <span>{item.label}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        {/* Phone: the member's own rows come first, as plain rows. A dropdown
            inside a sheet is one tap too many. */}
        {isMobile && (
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton size="lg" onClick={handleViewProfile}>
                    <User />
                    <span>View profile</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton size="lg" onClick={handleFeedback}>
                    <MessageSquare />
                    <span>Share feedback</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton size="lg" onClick={handleSignOut}>
                    <LogOut />
                    <span>Log out</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        {conferences.length > 0 && (
          <SidebarGroup>
            <SidebarGroupLabel>
              <CalendarDays className="mr-1.5 size-3" />
              Conferences
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {conferences.map((c) => (
                  <SidebarMenuItem key={c.id}>
                    <SidebarMenuButton
                      asChild
                      size={rowSize}
                      isActive={pathname === `/conferences/${c.id}`}
                      tooltip={c.name}
                      onClick={handleNavClick}
                    >
                      <Link href={`/conferences/${c.id}`}>
                        <Calendar />
                        <span className="truncate">{c.name}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        {isAdmin && (
          <SidebarGroup>
            <SidebarGroupLabel>
              <Shield className="mr-1.5 size-3" />
              Admin
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    size={rowSize}
                    isActive={pathname.startsWith('/admin/conferences')}
                    tooltip="Conferences"
                    onClick={handleNavClick}
                  >
                    <Link href="/admin/conferences">
                      <Calendar />
                      <span>Conferences</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    size={rowSize}
                    // Exact match: /admin/conferences highlights its own item.
                    isActive={pathname.replace(/\/$/, '') === '/admin'}
                    tooltip="Admin Tools"
                    onClick={handleNavClick}
                  >
                    <Link href="/admin">
                      <Wrench />
                      <span>Admin Tools</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>

      {/* Footer - User Profile + Feedback */}
      <SidebarFooter className={isMobile ? 'hidden' : undefined}>
        <SidebarMenu>
          {!isMobile && (
            /* Desktop: the member's own row, with a menu that opens upward. */
            <SidebarMenuItem>
              {/* Not modal: the Log out question opens from this menu. A modal menu
                  can leave the page with no pointer events after the question closes. */}
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <SidebarMenuButton
                    size="lg"
                    tooltip={capitalizedName}
                    className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                  >
                    {/* Avatar - 24px to match logo size in lg variant buttons */}
                    <MemberAvatar
                      name={capitalizedName}
                      src={user?.user_metadata?.avatar_url}
                      size="xs"
                      className="bg-primary text-primary-foreground"
                      decorative
                      priority
                    />
                    {/* Name with inline chevron */}
                    <span className="truncate font-semibold max-w-[100px]">{capitalizedName}</span>
                    <ChevronUp className="ml-auto h-4 w-4 shrink-0" />
                  </SidebarMenuButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  className="min-w-40 rounded-lg"
                  side="top"
                  align="start"
                  sideOffset={4}
                >
                  <DropdownMenuItem onClick={handleViewProfile} className="text-sm">
                    <User className="mr-2 h-3.5 w-3.5" />
                    View profile
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleFeedback} className="text-sm">
                    <MessageSquare className="mr-2 h-3.5 w-3.5" />
                    Share feedback
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleSignOut} className="text-sm">
                    <LogOut className="mr-2 h-3.5 w-3.5" />
                    Log out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </SidebarMenuItem>
          )}

        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>

    <Dialog open={logOutOpen} onOpenChange={(open) => !loggingOut && setLogOutOpen(open)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Log out?</DialogTitle>
          <DialogDescription>
            You will need to sign in with Google again. Changes that are not saved will be lost.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" disabled={loggingOut} onClick={() => setLogOutOpen(false)}>
            Stay signed in
          </Button>
          <Button variant="destructive" disabled={loggingOut} onClick={confirmSignOut}>
            {loggingOut ? 'Logging out' : 'Log out'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  )
}
