'use client'

/**
 * Global error boundary for the root layout.
 *
 * This file catches errors that occur in the root layout itself.
 * It must render its own <html> and <body> tags because the root layout has failed.
 *
 * NOTE: The brand colours are plain hex values in `style`, not tokens
 * (bg-primary, text-foreground), because globals.css may not be available when
 * the root layout crashes. The look follows DESIGN.md: square, flat, left aligned.
 */

import { useEffect } from 'react'
import posthog from 'posthog-js'
import { Figtree } from 'next/font/google'

const figtree = Figtree({
  subsets: ['latin', 'latin-ext'],
  variable: '--font-figtree',
  display: 'swap',
})

interface GlobalErrorProps {
  error: Error & { digest?: string }
  reset: () => void
}

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    console.error('Global error:', error)
  }, [error])

  useEffect(() => {
    posthog.captureException(error)
  }, [error])

  return (
    <html lang="en">
      <body className={`${figtree.variable} font-sans antialiased`}>
        {/* Brand colours as plain values: the tokens of globals.css may be missing here. */}
        <div
          className="flex min-h-screen items-center p-6"
          style={{ background: '#FCFAF8', color: '#171725' }}
        >
          <div className="mx-auto w-full max-w-md">
            <h1 className="text-2xl font-bold leading-tight">This screen did not load</h1>
            <p className="mt-2" style={{ color: '#63626A' }}>
              Check your connection, then try again.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                onClick={reset}
                className="inline-flex h-12 items-center justify-center px-5 font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{ background: '#234080', color: '#FCFAF8', outlineColor: '#234080' }}
              >
                Try again
              </button>
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- next/link may not work when root layout crashes */}
              <a
                href="/"
                className="inline-flex h-12 items-center justify-center border-[1.5px] px-5 font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{ borderColor: '#171725', outlineColor: '#234080' }}
              >
                Go to Home
              </a>
            </div>
          </div>
        </div>
      </body>
    </html>
  )
}
