'use client'

import { useLayoutEffect } from 'react'
import posthog from 'posthog-js'
import { PostHogProvider } from 'posthog-js/react'
import { privateEvent } from '@/lib/posthog/privacy'

export function PHProvider({ children }: { children: React.ReactNode }) {
  useLayoutEffect(() => {
    posthog.init(process.env.NEXT_PUBLIC_POSTHOG_KEY!, {
      api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST ?? 'https://us.i.posthog.com',
      person_profiles: 'identified_only',
      capture_pageview: false,
      before_send: privateEvent,
      autocapture: false,
      disable_session_recording: true,
      capture_performance: false,
      save_referrer: false,
      save_campaign_params: false,
      advanced_disable_flags: true,
      capture_exceptions: true,
    })
  }, [])

  return <PostHogProvider client={posthog}>{children}</PostHogProvider>
}
