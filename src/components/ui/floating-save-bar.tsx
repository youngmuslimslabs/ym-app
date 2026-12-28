'use client'

import { useEffect, useRef, useState } from 'react'
import { Save, Loader2, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { SquareAlert } from '@/components/ui/square-alert'
import { cn } from '@/lib/utils'

interface FloatingSaveBarProps {
  /** Whether there are unsaved changes */
  hasChanges: boolean
  /** Number of changes to display (optional - if not provided, shows generic message) */
  changeCount?: number
  /** Async function to call when save is clicked */
  onSave: () => Promise<void>
  /** Custom save button text (default: "Save") */
  saveLabel?: string
  /** Custom success message (default: "Changes saved!") */
  successMessage?: string
  /** Custom error message (default: "Couldn't save") */
  errorMessage?: string
  /** Duration to show a successful save confirmation in ms (default: 2000) */
  successDuration?: number
  /** When set, the form cannot be saved yet. The bar shows this text and Save is off. */
  blockedReason?: string
  /** Full-width form footer or the existing floating presentation. */
  presentation?: 'floating' | 'footer'
  /** Additional class names */
  className?: string
}

/**
 * A floating action bar that appears at the bottom of the screen when there are unsaved changes.
 *
 * Features:
 * - Appears only when there are changes (or showing success)
 * - Shows change count with contextual messaging
 * - Loading state during save
 * - Success confirmation that auto-dismisses
 * - Failures stay visible beside Retry until another save succeeds
 * - Optional full-width footer presentation for standalone forms
 *
 * @example
 * ```tsx
 * <FloatingSaveBar
 *   hasChanges={formHasChanges}
 *   changeCount={3}
 *   onSave={handleSave}
 * />
 * ```
 */
export function FloatingSaveBar({
  hasChanges,
  changeCount,
  onSave,
  saveLabel = 'Save',
  successMessage = 'Changes saved!',
  errorMessage = "Couldn't save",
  successDuration = 2000,
  presentation = 'floating',
  blockedReason,
  className,
}: FloatingSaveBarProps) {
  const [isSaving, setIsSaving] = useState(false)
  const [showSuccess, setShowSuccess] = useState(false)
  // The state of the form when a save failed. The error shows only while the
  // form is still in that state, so it goes away when the edits change or are
  // reverted, and it does not hide the count of unsaved changes for ever.
  const [errorKey, setErrorKey] = useState<string | null>(null)
  const formKey = `${hasChanges}:${changeCount ?? ''}`
  const showError = errorKey === formKey
  const floating = presentation === 'floating'

  const savingRef = useRef(false)
  const successTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => {
    if (successTimer.current) clearTimeout(successTimer.current)
  }, [])

  const handleSave = async () => {
    if (savingRef.current || blockedReason) return
    savingRef.current = true
    if (successTimer.current) clearTimeout(successTimer.current)
    setShowSuccess(false)
    setIsSaving(true)
    setErrorKey(null)
    try {
      await onSave()
      setShowSuccess(true)
      successTimer.current = setTimeout(() => setShowSuccess(false), successDuration)
    } catch (error) {
      console.error('FloatingSaveBar onSave threw:', error)
      setErrorKey(formKey)
    } finally {
      savingRef.current = false
      setIsSaving(false)
    }
  }

  if (!hasChanges && !isSaving && !showSuccess && !showError) return null

  const changeText =
    changeCount !== undefined
      ? `${changeCount} unsaved ${changeCount === 1 ? 'change' : 'changes'}`
      : 'Unsaved changes'


  return (
    <div
      className={cn(
        'z-50',
        // The outer box only places the bar. The motion is on the inner box, so
        // it does not fight the transform that centres the bar.
        presentation === 'footer'
          ? 'sticky bottom-0 w-full border-t bg-card px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]'
          : // On a phone the bar sits above the bottom navigation of the app shell.
            'pointer-events-none fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom)+0.75rem)] flex justify-center px-4 md:bottom-6',
        className
      )}
    >
      <div className={cn(
        'flex items-center',
        presentation === 'footer'
          ? 'mx-auto min-h-11 max-w-2xl justify-between gap-3'
          : 'save-bar-in pointer-events-auto max-w-full gap-2 border border-foreground/15 bg-card py-2 pl-4 pr-2 shadow-[0_10px_30px_-6px_oklch(var(--foreground)/0.35)] sm:gap-3'
      )}>
        {showSuccess ? (
          <>
            <Icon icon={Check} size="sm" className="text-success" />
            <span role="status" className={cn('text-sm font-medium text-success', floating && 'whitespace-nowrap')}>
              {successMessage}
            </span>
          </>
        ) : showError ? (
          <>
            <Icon icon={SquareAlert} size="sm" className="text-destructive" />
            <span role="alert" className={cn('text-sm font-medium text-destructive', floating ? 'whitespace-nowrap' : 'min-w-0 flex-1')}>
              {errorMessage}
            </span>
            <Button
              onClick={handleSave}
              disabled={isSaving}
              size="sm"
              variant="destructive"
              className={cn('shrink-0', floating ? 'min-h-11 px-3 sm:px-4' : 'min-h-11 px-4')}
            >
              Retry
            </Button>
          </>
        ) : (
          <>
            <span
              role="status"
              className={cn(
                'text-sm',
                blockedReason ? 'font-medium text-foreground' : 'text-muted-foreground',
                floating ? (blockedReason ? 'min-w-0' : 'whitespace-nowrap') : 'min-w-0 flex-1',
              )}
            >
              {isSaving ? 'Saving changes…' : blockedReason ?? changeText}
            </span>
            <Button
              onClick={handleSave}
              disabled={isSaving || Boolean(blockedReason)}
              size="sm"
              aria-label={isSaving ? 'Saving…' : saveLabel}
              className={cn('shrink-0', floating ? 'min-h-11 px-3 sm:px-4' : 'min-h-11 px-4')}
            >
              {isSaving ? (
                <>
                  <Icon icon={Loader2} size="sm" className="animate-spin" />
                  <span className={cn(floating && 'hidden sm:inline')}>Saving…</span>
                </>
              ) : (
                <>
                  <Icon icon={Save} size="sm" />
                  <span className={cn(floating && 'hidden sm:inline')}>{saveLabel}</span>
                </>
              )}
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
