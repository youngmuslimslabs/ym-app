import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { NavigationGuardProvider, useNavigationGuard } from '@/contexts/NavigationGuardContext'

import { BottomNav, isSectionActive } from './bottom-nav'

let pathname = '/home/'
vi.mock('next/navigation', () => ({
  usePathname: () => pathname,
}))

function scrollTo(y: number) {
  Object.defineProperty(window, 'scrollY', { value: y, configurable: true })
  fireEvent.scroll(window)
}

describe('isSectionActive', () => {
  it('matches the section with or without a trailing slash', () => {
    expect(isSectionActive('/people', '/people')).toBe(true)
    expect(isSectionActive('/people/', '/people')).toBe(true)
  })

  it('matches a page inside the section', () => {
    expect(isSectionActive('/people/123/', '/people')).toBe(true)
  })

  it('does not match a different section that starts with the same letters', () => {
    expect(isSectionActive('/docs-old/', '/docs')).toBe(false)
    expect(isSectionActive('/home/', '/people')).toBe(false)
  })
})

describe('BottomNav', () => {
  beforeEach(() => {
    pathname = '/home/'
    scrollTo(0)
  })

  it('has a link with a name for each of the four sections', () => {
    render(<BottomNav />)
    for (const name of ['Home', 'People', 'Finance', 'Docs']) {
      expect(screen.getByRole('link', { name })).toBeInTheDocument()
    }
    expect(screen.getAllByRole('link')).toHaveLength(4)
  })

  it('marks the current section, also on a page inside it', () => {
    pathname = '/people/123/'
    render(<BottomNav />)
    expect(screen.getByRole('link', { name: 'People' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current')
  })

  it('marks no section on a page outside the four sections', () => {
    pathname = '/admin/'
    render(<BottomNav />)
    for (const link of screen.getAllByRole('link')) {
      expect(link).not.toHaveAttribute('aria-current')
    }
  })

  it('hides on a scroll down and returns on a scroll up', () => {
    render(<BottomNav />)
    const nav = screen.getByRole('navigation', { name: 'Sections' })
    expect(nav).not.toHaveAttribute('inert')

    act(() => scrollTo(300))
    expect(nav).toHaveAttribute('inert')

    act(() => scrollTo(200))
    expect(nav).not.toHaveAttribute('inert')
  })

  it('ignores a very small scroll', () => {
    render(<BottomNav />)
    const nav = screen.getByRole('navigation', { name: 'Sections' })
    act(() => scrollTo(100))
    act(() => scrollTo(96))
    expect(nav).toHaveAttribute('inert')
  })

  it('hides while a text field has focus, and returns after', () => {
    render(
      <>
        <input aria-label="Search" />
        <input type="checkbox" aria-label="Mine" />
        <BottomNav />
      </>,
    )
    // The nav is inert while hidden, so find it by its label attribute.
    const nav = document.querySelector('nav[aria-label="Sections"]') as HTMLElement

    act(() => screen.getByLabelText('Search').focus())
    expect(nav).toHaveAttribute('inert')

    act(() => screen.getByLabelText('Search').blur())
    expect(nav).not.toHaveAttribute('inert')

    // A checkbox opens no keyboard.
    act(() => screen.getByLabelText('Mine').focus())
    expect(nav).not.toHaveAttribute('inert')
  })
})

describe('navigation guard', () => {
  function Page({ guard }: { guard: (href: string) => boolean }) {
    useNavigationGuard(guard)
    return null
  }

  it('asks the page first, and stops the link when the page says no', () => {
    pathname = '/profile/'
    const guard = vi.fn().mockReturnValue(false)
    render(
      <NavigationGuardProvider>
        <Page guard={guard} />
        <BottomNav />
      </NavigationGuardProvider>,
    )
    const link = screen.getByRole('link', { name: 'People' })
    const event = new MouseEvent('click', { bubbles: true, cancelable: true })
    act(() => {
      link.dispatchEvent(event)
    })
    expect(guard).toHaveBeenCalledWith('/people')
    expect(event.defaultPrevented).toBe(true)
  })

  it('lets the link go when no page has a guard', () => {
    pathname = '/home/'
    render(
      <NavigationGuardProvider>
        <BottomNav />
      </NavigationGuardProvider>,
    )
    const link = screen.getByRole('link', { name: 'People' })
    // jsdom does not navigate. Stop the default after the handlers ran.
    let prevented = true
    link.addEventListener('click', (e) => {
      prevented = e.defaultPrevented
      e.preventDefault()
    })
    fireEvent.click(link)
    expect(prevented).toBe(false)
  })
})
