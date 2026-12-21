'use client'

import { createContext, useContext, useState, useEffect, ReactNode } from 'react'
import posthog from 'posthog-js'
import { fetchSubregions, fetchAllNeighborNets, type Subregion, type NeighborNet } from '@/lib/supabase/queries/location'
import { fetchRoleTypes, type RoleType } from '@/lib/supabase/queries/roles'
import { fetchCompletedUsers, type UserOption } from '@/lib/supabase/queries/users'
import { toUserMessage } from '@/lib/errors/userMessage'

interface OnboardingReferenceData {
  subregions: Subregion[]
  neighborNets: NeighborNet[]
  roleTypes: RoleType[]
  users: UserOption[]
  isLoading: boolean
  error: string | null
}

const OnboardingReferenceContext = createContext<OnboardingReferenceData | undefined>(undefined)

export function OnboardingReferenceProvider({ children }: { children: ReactNode }) {
  const [subregions, setSubregions] = useState<Subregion[]>([])
  const [neighborNets, setNeighborNets] = useState<NeighborNet[]>([])
  const [roleTypes, setRoleTypes] = useState<RoleType[]>([])
  const [users, setUsers] = useState<UserOption[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const loadAll = async () => {
      setIsLoading(true)
      setError(null)

      const [subregionsResult, neighborNetsResult, roleTypesResult, usersResult] = await Promise.all([
        fetchSubregions(),
        fetchAllNeighborNets(),
        fetchRoleTypes(),
        fetchCompletedUsers(),
      ])

      // Only the location lists are critical: onboarding asks nothing else, so
      // a failed roles/users load must not keep anyone out of the app.
      const firstError = subregionsResult.error ?? neighborNetsResult.error
      if (firstError) {
        console.error('Onboarding reference load error:', firstError)
        try {
          posthog.capture('onboarding_error', {
            error_type: 'reference_data_load_failed',
            error_message: firstError,
          })
        } catch { /* observability must not affect error handling */ }
        setError(toUserMessage(firstError, { action: 'load setup data' }))
        setIsLoading(false)
        return
      }

      setSubregions(subregionsResult.data || [])
      setNeighborNets(neighborNetsResult.data || [])
      setRoleTypes(roleTypesResult.data || [])
      // Users can be empty (no one completed onboarding yet) — that's OK
      setUsers(usersResult.data || [])
      setIsLoading(false)
    }

    loadAll()
  }, [])

  return (
    <OnboardingReferenceContext.Provider value={{
      subregions,
      neighborNets,
      roleTypes,
      users,
      isLoading,
      error,
    }}>
      {children}
    </OnboardingReferenceContext.Provider>
  )
}

export function useOnboardingReference() {
  const context = useContext(OnboardingReferenceContext)
  if (context === undefined) {
    throw new Error('useOnboardingReference must be used within an OnboardingReferenceProvider')
  }
  return context
}
