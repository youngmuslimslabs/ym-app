'use client'

import { useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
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
import { useMemberMenu } from '@/hooks/use-member-menu'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import { Tip } from '@/components/ui/tooltip'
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
import { DESKTOP_NAV, FUNDRAISING_NAV } from '@/components/layout/nav-items'
import { Icon } from '@/components/ui/icon'
import { cn } from '@/lib/utils'

export function AppSidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const { user, signOut } = useAuth()
  // Using shadcn's useSidebar hook for state and toggle
  const { isMobile, setOpenMobile, state, toggleSidebar } = useSidebar()
  // On a phone this menu does not show: the profile page has the same links.
  const { conferences, isAdmin } = useMemberMenu(user?.id, !isMobile)

  // Custom state for hover effect on entire collapsed sidebar
  const [isHoveringCollapsed, setIsHoveringCollapsed] = useState(false)

  const isCollapsed = state === 'collapsed'
  // In the phone sheet a row is 48px high, so it is easy to tap.
  const rowSize = isMobile ? 'lg' : 'default'
  const activeIndex = DESKTOP_NAV.findIndex((item) => isSectionActive(pathname, item.href))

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
      // On success this does not return: the page loads Login.
      await signOut()
    } catch {
      setLoggingOut(false)
      setLogOutOpen(false)
      toast.error('Log out did not work. Check your connection, then try again.')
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
                  <Icon icon={PanelLeft} size="sm" className="!size-4" />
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
            <Icon icon={X} size="sm" />
            <span className="sr-only">Close sidebar</span>
          </Button>
        )}
        {/* Desktop: PanelLeftClose to collapse (only when expanded) */}
        {!isCollapsed && !isMobile && (
          <Tip label="Collapse the menu" delay={600}>
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleSidebar}
              className="absolute right-2 top-1/2 -translate-y-1/2 h-7 w-7 text-sidebar-foreground/70 hover:text-sidebar-foreground"
            >
              <Icon icon={PanelLeftClose} size="sm" />
              <span className="sr-only">Collapse the menu</span>
            </Button>
          </Tip>
        )}
      </SidebarHeader>

      {/* Navigation - using shadcn's built-in tooltip support */}
      <SidebarContent>
        {/* Desktop adds the standalone fundraising display. Phone members
            reach it from Finance, preserving the four-section bottom bar. */}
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
                {DESKTOP_NAV.map((item, index) => {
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
                        {item.href === FUNDRAISING_NAV.href ? (
                          // This route returns a complete HTML document, so use a regular link.
                          // eslint-disable-next-line @next/next/no-html-link-for-pages
                          <a href="/fundraising/" aria-current={active ? 'page' : undefined}>
                            <item.icon />
                            <span>{item.label}</span>
                          </a>
                        ) : (
                          <Link href={item.href} aria-current={active ? 'page' : undefined}>
                            <item.icon />
                            <span>{item.label}</span>
                          </Link>
                        )}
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
                    <Icon icon={User} size="sm" />
                    <span>View profile</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton size="lg" onClick={handleFeedback}>
                    <Icon icon={MessageSquare} size="sm" />
                    <span>Share feedback</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton size="lg" onClick={handleSignOut}>
                    <Icon icon={LogOut} size="sm" />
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
              <Icon icon={CalendarDays} size="sm" className="mr-1.5 size-3" />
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
                        <Icon icon={Calendar} size="sm" />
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
              <Icon icon={Shield} size="sm" className="mr-1.5 size-3" />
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
                      <Icon icon={Calendar} size="sm" />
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
                      <Icon icon={Wrench} size="sm" />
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
                    <Icon icon={ChevronUp} size="sm" className="ml-auto" />
                  </SidebarMenuButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  className="min-w-40 rounded-lg"
                  side="top"
                  align="start"
                  sideOffset={4}
                >
                  <DropdownMenuItem onClick={handleViewProfile} className="text-sm">
                    <Icon icon={User} size="sm" className="mr-2" />
                    View profile
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleFeedback} className="text-sm">
                    <Icon icon={MessageSquare} size="sm" className="mr-2" />
                    Share feedback
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleSignOut} className="text-sm">
                    <Icon icon={LogOut} size="sm" className="mr-2" />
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
