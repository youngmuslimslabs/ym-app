'use client'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface ScreenStateProps {
  /** What happened, in a few words. */
  title: string
  /** What the member can do next. */
  children: React.ReactNode
  /** The one action of the screen. */
  action?: React.ReactNode
  /** Fills the screen. Set to false to show the state inside a page. */
  fill?: boolean
  className?: string
}

/**
 * A state that takes the place of a whole screen. Left aligned text, no icon,
 * no picture, and one action.
 *
 * For a state inside a list or a section, use `StateMessage`.
 */
export function ScreenState({ title, children, action, fill = true, className }: ScreenStateProps) {
  return (
    <div className={cn(fill && 'flex min-h-[70dvh] items-center px-5 py-10 md:px-8', className)}>
      <div className="mx-auto w-full max-w-md space-y-4">
        <h1 className="text-[28px] font-bold leading-tight tracking-tight">{title}</h1>
        <div className="text-muted-foreground">{children}</div>
        {action && <div className="pt-2">{action}</div>}
      </div>
    </div>
  )
}

interface StateProps {
  fill?: boolean
}

/** The device has no connection, so the screen cannot load. */
export function OfflineState({ onRetry, fill }: StateProps & { onRetry: () => void }) {
  return (
    <ScreenState title="You are offline" fill={fill} action={<Button onClick={onRetry}>Try again</Button>}>
      Connect to Wi-Fi or mobile data, then try again.
    </ScreenState>
  )
}

/** The member was signed out, for example in a different tab or after a long time. */
export function SessionEndedState({ onSignIn, fill }: StateProps & { onSignIn: () => void }) {
  return (
    <ScreenState title="Your session ended" fill={fill} action={<Button onClick={onSignIn}>Sign in again</Button>}>
      Sign in again to continue where you were.
    </ScreenState>
  )
}

/** The member is signed in, but the screen is not for them. */
export function NoAccessState({ onGoHome, fill }: StateProps & { onGoHome: () => void }) {
  return (
    <ScreenState
      title="You do not have access to this page"
      fill={fill}
      action={<Button onClick={onGoHome}>Go to Home</Button>}
    >
      Only some members can open this page.
    </ScreenState>
  )
}
