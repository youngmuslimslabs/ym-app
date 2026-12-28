'use client'

import { useEffect, useState, useCallback } from 'react'
import posthog from 'posthog-js'
import { fetchCurrentUserProfile } from '@/lib/supabase/queries/profile'
import { toUserMessage } from '@/lib/errors/userMessage'
import type { ProfileFormState } from './useProfileForm'

interface UseProfileDataReturn {
  profileData: ProfileFormState | null
  isLoading: boolean
  error: string | null
  refetch: () => Promise<void>
}

const LOAD_TIMEOUT_MS = 20_000

/**
 * Hook to fetch the current authenticated user's profile. Pass
 * `{ enabled: false }` to hold off the (multi-query) fetch until it's needed.
 */
export function useProfileData({ enabled = true }: { enabled?: boolean } = {}): UseProfileDataReturn {
  const [profileData, setProfileData] = useState<ProfileFormState | null>(null)
  const [isLoading, setIsLoading] = useState(enabled)
  const [error, setError] = useState<string | null>(null)

  const fetchProfile = useCallback(async () => {
    setIsLoading(true)
    setError(null)

    // A thrown error or a load with no answer must not leave the page in the
    // loading state: on a phone, Log out is on this page.
    let result: Awaited<ReturnType<typeof fetchCurrentUserProfile>>
    try {
      result = await Promise.race([
        fetchCurrentUserProfile(),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), LOAD_TIMEOUT_MS)),
      ])
    } catch (thrown) {
      result = { data: null, error: thrown instanceof Error ? thrown.message : 'unknown' }
    }
    const { data, error: fetchError } = result

    if (fetchError) {
      console.error('Profile load error:', fetchError)
      try {
        posthog.capture('profile_load_failed', {
          error_message: fetchError ?? 'unknown',
        })
      } catch { /* observability */ }
      setError(toUserMessage(fetchError, { action: 'load your profile' }))
      setProfileData(null)
    } else {
      setProfileData(data)
    }

    setIsLoading(false)
  }, [])

  useEffect(() => {
    if (enabled) fetchProfile()
  }, [enabled, fetchProfile])

  return {
    profileData,
    isLoading,
    error,
    refetch: fetchProfile,
  }
}
