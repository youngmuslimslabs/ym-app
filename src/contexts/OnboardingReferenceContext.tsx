'use client'

import { createContext, useContext, useState, useEffect, ReactNode } from 'react'
import posthog from 'posthog-js'
import { fetchSubregions, fetchAllNeighborNets, type Subregion, type NeighborNet } from '@/lib/supabase/queries/location'
import { toUserMessage } from '@/lib/errors/userMessage'

interface OnboardingReferenceData {
  subregions: Subregion[]
  neighborNets: NeighborNet[]
  isLoading: boolean
  error: string | null
}

const OnboardingReferenceContext = createContext<OnboardingReferenceData | undefined>(undefined)

export function OnboardingReferenceProvider({ children }: { children: ReactNode }) {
  const [subregions, setSubregions] = useState<Subregion[]>([])
  const [neighborNets, setNeighborNets] = useState<NeighborNet[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const loadAll = async () => {
      setIsLoading(true)
      setError(null)

      // Onboarding asks only for a location, so it loads only the location
      // lists — nothing else is fetched (or waited on) before the first question.
      const [subregionsResult, neighborNetsResult] = await Promise.all([
        fetchSubregions(),
        fetchAllNeighborNets(),
      ])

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
      setIsLoading(false)
    }

    loadAll()
  }, [])

  return (
    <OnboardingReferenceContext.Provider value={{
      subregions,
      neighborNets,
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
