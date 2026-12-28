'use client'

import { useEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { Icon } from '@/components/ui/icon'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { ChangingLabel } from '@/components/ui/feedback'
import { Input } from '@/components/ui/input'
import { CHECK_IN_CODE_MAX_LENGTH, formatCheckInCode } from '@/lib/check-in-code'

interface Props {
  alreadyCheckedIn: boolean
  pending: boolean
  // Parent-supplied error from the last RPC attempt. When non-null, the form
  // renders destructive chrome and the input remains so the user can edit.
  error: string | null
  // The session has ended but check-in is still open in its grace tail. Shifts
  // the copy to convey urgency ("check in now, before it closes").
  inGracePeriod?: boolean
  onSubmit: (code: string) => Promise<void>
}

export function CheckInDialog({
  alreadyCheckedIn,
  pending,
  error,
  inGracePeriod = false,
  onSubmit,
}: Props) {
  const [code, setCode] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const wasPending = useRef(false)
  const sent = useRef(false)

  // A code that the server refused: the field shakes one time.
  useEffect(() => {
    // `pending` is shared with sign-up, so only a check-in from this form counts.
    const failed = wasPending.current && !pending && Boolean(error) && sent.current
    wasPending.current = pending
    if (!pending) sent.current = false
    const input = inputRef.current
    if (!failed || !input) return
    input.classList.remove('field-shake')
    void input.offsetWidth
    input.classList.add('field-shake')
  }, [pending, error])

  const submit = () => {
    const trimmed = code.trim()
    if (trimmed && !pending) {
      sent.current = true
      void onSubmit(trimmed)
    }
  }

  if (alreadyCheckedIn) {
    return (
      <div className="border-l-[3px] border-success pl-4">
        <h3 className="inline-flex items-center gap-2 font-semibold text-success">
          <Icon icon={Check} />
          You&apos;re checked in
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">Feedback opens once the session ends.</p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div>
        <h3 className={cn('font-semibold', error && 'text-destructive')}>
          {error
            ? "That code didn't match"
            : inGracePeriod
              ? 'Session ended. Check in now'
              : 'Check in to this session'}
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {error
            ? 'Double-check the code with the speaker.'
            : inGracePeriod
              ? 'Check in now before the window closes.'
              : 'Enter the check-in code from the speaker.'}
        </p>
      </div>
      <Input
        ref={inputRef}
        value={code}
        onChange={(e) => setCode(formatCheckInCode(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') submit()
        }}
        disabled={pending}
        maxLength={CHECK_IN_CODE_MAX_LENGTH}
        autoComplete="one-time-code"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        aria-label="Check-in code"
        aria-invalid={error ? true : undefined}
        placeholder="Enter code"
        className="text-center text-lg font-semibold tracking-[0.3em]"
      />
      <Button size="lg" className="w-full justify-start" disabled={!code.trim() || pending} onClick={submit}>
        <ChangingLabel state={pending ? 'busy' : error ? 'retry' : 'idle'}>
          {pending ? 'Checking in' : error ? 'Try again' : 'Check in'}
        </ChangingLabel>
      </Button>
    </div>
  )
}
