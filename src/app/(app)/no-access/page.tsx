import type { Metadata } from 'next'

import { NoAccessState } from '@/components/layout/screen-states'

export const metadata: Metadata = { title: 'No access' }

/** Where a signed-in member lands when a screen is not for them. */
export default function NoAccessPage() {
  return <NoAccessState />
}
