'use client'

import { useRouter } from 'next/navigation'

import { NoAccessState } from '@/components/layout/screen-states'

/** Where a signed-in member lands when a screen is not for them. */
export default function NoAccessPage() {
  const router = useRouter()
  return <NoAccessState onGoHome={() => router.push('/home')} />
}
