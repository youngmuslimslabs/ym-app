'use client'

import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { Icon } from '@/components/ui/icon'

interface Props {
  conferenceId: string
}

const STEPS = [
  {
    text: 'Sign up for sessions before they fill up',
  },
  {
    text: 'At each session, enter the code to check in',
  },
  {
    text: 'Rate each session after checking in',
  },
]

export function ConferenceOnboardingBanner({ conferenceId }: Props) {
  const storageKey = `ym_conf_onboarding_v1_${conferenceId}`
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    try {
      const dismissed = localStorage.getItem(storageKey)
      if (!dismissed) setVisible(true)
    } catch {
      // localStorage unavailable (private browsing, etc.) — skip the banner
    }
  }, [storageKey])

  function dismiss() {
    try {
      localStorage.setItem(storageKey, '1')
    } catch {
      // ignore
    }
    setVisible(false)
  }

  if (!visible) return null

  return (
    <div className="mx-5 mt-6 border-l-[3px] border-primary pl-4 md:mx-8">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-semibold">How it works</h2>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss"
          className="-mr-2 -mt-2 flex size-11 shrink-0 items-center justify-center text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Icon icon={X} />
        </button>
      </div>
      <ol className="mt-1 list-decimal space-y-1 pl-5 text-foreground/80">
        {STEPS.map(({ text }) => (
          <li key={text}>{text}</li>
        ))}
      </ol>
    </div>
  )
}
