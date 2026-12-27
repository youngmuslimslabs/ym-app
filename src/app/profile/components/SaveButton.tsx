'use client'

import { FloatingSaveBar } from '@/components/ui/floating-save-bar'

interface SaveButtonProps {
  hasChanges: boolean
  changeCount: number
  onSave: () => Promise<void>
  className?: string
}

/**
 * Profile-specific save button wrapper.
 * Uses the shared save controller in its floating presentation.
 */
export function SaveButton({
  hasChanges,
  changeCount,
  onSave,
  className,
}: SaveButtonProps) {
  return (
    <FloatingSaveBar
      hasChanges={hasChanges}
      changeCount={changeCount}
      onSave={onSave}
      className={className}
    />
  )
}
