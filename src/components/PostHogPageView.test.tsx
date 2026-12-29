import { render } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { PostHogPageView } from './PostHogPageView'

const client = vi.hoisted(() => ({ capture: vi.fn() }))
vi.mock('posthog-js/react', () => ({ usePostHog: () => client }))
vi.mock('next/navigation', () => ({
  usePathname: () => '/people/private-member/',
  useSearchParams: () => new URLSearchParams('back=%2Fpeople%3Fq%3Dprivate-search'),
}))

it('reports only the route template and ignores query-only rerenders', () => {
  const page = render(<PostHogPageView />)
  page.rerender(<PostHogPageView />)
  expect(client.capture).toHaveBeenCalledWith('$pageview', { $current_url: window.origin + '/people/[id]' })
  expect(client.capture).toHaveBeenCalledTimes(1)
})
