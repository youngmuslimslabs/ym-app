import type { Metadata } from 'next'

import { DesignKit } from '@/components/design/DesignKit'

export const metadata: Metadata = {
  title: 'Design system',
}

// Inside the (app) group, so only a signed-in member can open it. The page
// shows components and tokens only, and no member data.
export default function DesignPage() {
  return <DesignKit />
}
