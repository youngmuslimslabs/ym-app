'use client'

import { Toaster as SonnerToaster } from 'sonner'

/**
 * Messages show at the bottom of the screen. On a phone they sit above the
 * bottom bar (see `[data-sonner-toaster]` in globals.css).
 */
export function Toaster() {
  return (
    <SonnerToaster
      position="bottom-center"
      richColors={false}
      closeButton={false}
      duration={4000}
      toastOptions={{
        // "!" is necessary: Sonner sets its own colours with a high priority.
        classNames: {
          toast:
            '!rounded-none !border-0 !bg-foreground !text-background !shadow-none !font-sans font-semibold data-[type=error]:!bg-destructive data-[type=error]:!text-destructive-foreground',
          description: '!text-background/80',
          actionButton:
            '!bg-transparent !text-background underline underline-offset-4',
          cancelButton: '!bg-transparent !text-background/80',
        },
      }}
    />
  )
}
