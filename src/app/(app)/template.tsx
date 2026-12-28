'use client'

import { useEffect, useRef, useState } from 'react'

import { cn } from '@/lib/utils'

// The first screen of a visit has no entrance. Each later screen has one.
let firstScreen = true

/** How long the rows may rise after the loading shapes are gone. */
const WINDOW_MS = 450
/** A screen that still loads after this time gets no entrance. */
const MAX_WAIT_MS = 8000

/**
 * Marks a screen as "just opened" for a short time, so its rows rise one time
 * (see `.screen-in` in globals.css). The mark stays while loading shapes are on
 * the screen, so the rows rise when the content arrives, then it goes: a search
 * or a filter that changes the rows later has no motion.
 */
export default function AppTemplate({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [opening, setOpening] = useState(() => !firstScreen)

  useEffect(() => {
    if (firstScreen) {
      firstScreen = false
      return
    }
    const started = Date.now()
    let done: ReturnType<typeof setTimeout> | undefined
    const check = setInterval(() => {
      const loading = ref.current?.querySelector('.skeleton-shine')
      if (loading && Date.now() - started < MAX_WAIT_MS) return
      clearInterval(check)
      done = setTimeout(() => setOpening(false), loading ? 0 : WINDOW_MS)
    }, 100)
    return () => {
      clearInterval(check)
      if (done) clearTimeout(done)
    }
  }, [])

  return (
    <div ref={ref} className={cn('contents', opening && 'screen-in')}>
      {children}
    </div>
  )
}
