'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef } from 'react'

/** Returns true when the app can go to `href` now. */
type Guard = (href: string) => boolean

interface NavigationGuardValue {
  /** Asks the page in view. False means: stay, the page shows its own question. */
  canNavigate: Guard
  setGuard: (guard: Guard | null) => void
}

const NavigationGuardContext = createContext<NavigationGuardValue>({
  canNavigate: () => true,
  setGuard: () => {},
})

/**
 * Lets a page with unsaved changes stop the navigation of the app shell (the
 * phone bar, the side menu, the member menu), so the member is asked first.
 */
export function NavigationGuardProvider({ children }: { children: React.ReactNode }) {
  const guard = useRef<Guard | null>(null)
  const canNavigate = useCallback<Guard>((href) => (guard.current ? guard.current(href) : true), [])
  const setGuard = useCallback((next: Guard | null) => {
    guard.current = next
  }, [])
  const value = useMemo(() => ({ canNavigate, setGuard }), [canNavigate, setGuard])
  return <NavigationGuardContext.Provider value={value}>{children}</NavigationGuardContext.Provider>
}

/** For the shell: `if (!canNavigate(href)) event.preventDefault()`. */
export function useCanNavigate(): Guard {
  return useContext(NavigationGuardContext).canNavigate
}

/** For a page: registers its guard while the page is in view. */
export function useNavigationGuard(guard: Guard) {
  const { setGuard } = useContext(NavigationGuardContext)
  // The newest guard is read from a ref, so it sees the current state of the page.
  const latest = useRef(guard)
  latest.current = guard
  useEffect(() => {
    setGuard((href) => latest.current(href))
    return () => setGuard(null)
  }, [setGuard])
}
