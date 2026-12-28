'use client'

import Link from 'next/link'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

interface ScreenStateProps {
  /** What happened, in a few words. */
  title: string
  /** What the member can do next. */
  children: React.ReactNode
  /** The one action of the screen. */
  action?: React.ReactNode
  /** Fills the screen. Set to false to show the state inside a page, where it is not the page title. */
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
  // Inside a page, the page has its own h1.
  const Heading = fill ? 'h1' : 'h3'
  return (
    <div className={cn(fill && 'flex min-h-[70dvh] items-center px-5 py-10 md:px-8', className)}>
      <div className="mx-auto w-full max-w-md space-y-4">
        <Heading className="text-[28px] font-bold leading-tight tracking-tight">{title}</Heading>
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

interface SessionEndedDialogProps {
  open: boolean
  /** The member closes the question to look at the page, for example to copy unsaved text. */
  onOpenChange: (open: boolean) => void
  onSignIn: () => void
}

/**
 * The session expired or was revoked. A question over the page, so the page
 * and any unsaved text in it stay where they are.
 */
export function SessionEndedDialog({ open, onOpenChange, onSignIn }: SessionEndedDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Your session ended</DialogTitle>
          <DialogDescription>
            Sign in again to continue. Changes that are not saved will be lost, so copy them first.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Stay on this page
          </Button>
          <Button onClick={onSignIn}>Sign in again</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** The member is signed in, but the screen is not for them. */
export function NoAccessState({ fill }: StateProps) {
  return (
    <ScreenState
      title="You do not have access to this page"
      fill={fill}
      action={
        <Button asChild>
          <Link href="/home">Go to Home</Link>
        </Button>
      }
    >
      Only some members can open this page.
    </ScreenState>
  )
}
