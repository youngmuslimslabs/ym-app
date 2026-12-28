'use client'

import { useEffect, useState, useCallback } from 'react'
import posthog from 'posthog-js'
import { fetchUserProfileById } from '@/lib/supabase/queries/profile'
import { toUserMessage } from '@/lib/errors/userMessage'
import type { ProfileFormState } from './useProfileForm'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

interface UsePersonProfileReturn {
  personData: ProfileFormState | null
  isLoading: boolean
  error: string | null
  /** True when the member does not exist. False when the load failed. */
  notFound: boolean
  refetch: () => Promise<void>
}

/**
 * Hook to fetch any user's profile by their user ID
 * @param userId - The user ID to fetch profile for
 */
export function usePersonProfile(userId: string): UsePersonProfileReturn {
  const [personData, setPersonData] = useState<ProfileFormState | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notFound, setNotFound] = useState(false)

  const fetchProfile = useCallback(async () => {
    // An address that is not a member id can never load, so it is "not found".
    if (!userId || !UUID.test(userId)) {
      setError("We couldn't find that profile.")
      setNotFound(true)
      setIsLoading(false)
      return
    }

    setIsLoading(true)
    setError(null)
    setNotFound(false)

    const { data, error: fetchError } = await fetchUserProfileById(userId)

    if (fetchError) {
      console.error('Person profile load error:', fetchError)
      try {
        posthog.capture('person_profile_load_failed', {
          error_message: fetchError ?? 'unknown',
        })
      } catch { /* observability */ }
      setError(toUserMessage(fetchError, { action: 'load this profile' }))
      setPersonData(null)
      setNotFound(fetchError === 'Profile not found')
    } else {
      setPersonData(data)
    }

    setIsLoading(false)
  }, [userId])

  useEffect(() => {
    fetchProfile()
  }, [fetchProfile])

  return {
    personData,
    isLoading,
    error,
    notFound,
    refetch: fetchProfile,
  }
}
