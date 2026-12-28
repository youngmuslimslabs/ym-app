'use client'

import { useRouter } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'

import { Icon } from '@/components/ui/icon'

interface PersonFrameProps {
  /** Where the back arrow goes. */
  backUrl?: string
  children: React.ReactNode
}

/** The frame of a person's page: a plain back arrow, then the content. */
export function PersonFrame({ backUrl = '/people', children }: PersonFrameProps) {
  const router = useRouter()
  return (
    <div className="px-5 pb-10 pt-2 md:px-8 md:pt-4">
      <div className="mx-auto max-w-2xl">
        <button
          type="button"
          onClick={() => router.push(backUrl)}
          aria-label="Back to People"
          className="-ml-3 flex size-11 items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Icon icon={ChevronLeft} size="lg" />
        </button>
        {children}
      </div>
    </div>
  )
}
