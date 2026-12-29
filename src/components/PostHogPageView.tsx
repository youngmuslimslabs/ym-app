'use client'

import { usePathname } from 'next/navigation'
import { usePostHog } from 'posthog-js/react'
import { useEffect } from 'react'
import { analyticsPath } from '@/lib/posthog/privacy'

export function PostHogPageView() {
  const pathname = usePathname()
  const posthog = usePostHog()

  useEffect(() => {
    if (!posthog) return
    posthog.capture('$pageview', { $current_url: window.origin + analyticsPath(pathname) })
  }, [pathname, posthog])

  return null
}
