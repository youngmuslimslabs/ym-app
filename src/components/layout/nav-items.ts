import { FileText, HandCoins, Home, Receipt, Users, type LucideIcon } from 'lucide-react'

export interface NavItem {
  href: string
  label: string
  icon: LucideIcon
}

/**
 * Keep the four core phone sections. The desktop sidebar adds the fundraising
 * display immediately after Finance; phones reach it from Finance.
 */
export const PRIMARY_NAV: NavItem[] = [
  { href: '/home', label: 'Home', icon: Home },
  { href: '/people', label: 'People', icon: Users },
  { href: '/finance', label: 'Finance', icon: Receipt },
  { href: '/docs', label: 'Docs', icon: FileText },
]

/** The campaign display opens as a full document, not an embedded page. */
export const FUNDRAISING_NAV: NavItem = { href: '/fundraising', label: 'Fundraising', icon: HandCoins }

export const DESKTOP_NAV: NavItem[] = PRIMARY_NAV.flatMap(item =>
  item.href === '/finance' ? [item, FUNDRAISING_NAV] : [item],
)
