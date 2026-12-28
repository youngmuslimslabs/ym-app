'use client'

import { useEffect, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: React.ReactNode
  // The exact string the user must type to enable the confirm button.
  // Sessions: "delete". Conferences: their full name verbatim.
  confirmText: string
  // Button label in the resting state.
  confirmLabel: string
  // Button label while the action is in flight.
  pendingLabel?: string
  // Destructive = red button (delete). Primary = Royal button (go live, or
  // another permanent action).
  tone?: 'destructive' | 'primary'
  pending?: boolean
  onConfirm: () => Promise<void> | void
}

export function TypeToConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmText,
  confirmLabel,
  pendingLabel = 'Working',
  tone = 'destructive',
  pending = false,
  onConfirm,
}: Props) {
  const [typed, setTyped] = useState('')

  // Reset the typed value whenever the dialog re-opens. Without this, a
  // previous correct input would keep the confirm button enabled when
  // re-opening for a different target.
  useEffect(() => {
    if (open) setTyped('')
  }, [open])

  const matches = typed === confirmText

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return
        onOpenChange(next)
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div>
          <Label htmlFor="type-confirm">
            Type{' '}
            <span className="font-bold text-foreground">{confirmText}</span> to
            confirm
          </Label>
          <Input
            id="type-confirm"
            autoFocus
            autoComplete="off"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            disabled={pending}
            className="mt-1.5"
          />
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            variant={tone === 'destructive' ? 'destructive' : 'default'}
            disabled={!matches || pending}
            onClick={async () => {
              await onConfirm()
            }}
          >
            {pending ? pendingLabel : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
