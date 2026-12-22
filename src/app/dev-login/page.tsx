import { notFound } from 'next/navigation'
import { isDevLoginEnabled } from '@/lib/dev-login'
import { DevLoginForm } from './DevLoginForm'

export const dynamic = 'force-dynamic'

// Local development only. Anywhere else this is a plain 404.
export default function DevLoginPage() {
  if (!isDevLoginEnabled()) notFound()
  return <DevLoginForm />
}
