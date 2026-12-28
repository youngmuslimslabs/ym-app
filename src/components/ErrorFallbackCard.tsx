'use client'

import Link from 'next/link'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'

interface ErrorFallbackCardProps {
  /** Headline copy. */
  title?: string
  /** Body copy below the headline. */
  message?: string
  /** Reset callback fired from the "Try Again" button. */
  onReset: () => void
  /** Underlying Error to render in the dev-only details panel. */
  error?: (Error & { digest?: string }) | null
}

const DEFAULT_TITLE = 'This screen did not load'
const DEFAULT_MESSAGE = 'Check your connection, then try again.'

export function ErrorFallbackCard({
  title = DEFAULT_TITLE,
  message = DEFAULT_MESSAGE,
  onReset,
  error,
}: ErrorFallbackCardProps) {
  const showDetails = process.env.NODE_ENV === 'development' && error

  return (
    <div className="flex min-h-screen items-center bg-background px-5 py-10">
      <div className="mx-auto w-full max-w-md space-y-4 border-l-[3px] border-destructive pl-5" role="alert">
        <h1 className="text-[28px] font-bold leading-tight tracking-tight text-foreground">{title}</h1>
        <p className="text-muted-foreground">{message}</p>

        {showDetails && (
          <details className="w-full border border-destructive/30 bg-destructive/5 p-3 text-left">
            <summary className="cursor-pointer text-sm font-semibold text-destructive">
              Error details (development only)
            </summary>
            <pre className="mt-2 overflow-auto text-xs text-destructive">
              {error.message}
              {error.digest && `\n\nDigest: ${error.digest}`}
              {'\n\n'}
              {error.stack}
            </pre>
          </details>
        )}

        <div className="flex flex-col gap-2 pt-2 sm:flex-row">
          <Button onClick={onReset}>
            <Icon icon={RefreshCw} size="sm" />
            Try again
          </Button>
          <Button variant="outline" asChild>
            <Link href="/">Go to Home</Link>
          </Button>
        </div>
      </div>
    </div>
  )
}
