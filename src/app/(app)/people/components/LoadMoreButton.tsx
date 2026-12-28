'use client'

import { Button } from '@/components/ui/button'

interface LoadMoreButtonProps {
  /** How many more rows the next step shows. Zero hides the button. */
  nextCount: number
  onLoadMore: () => void
}

export function LoadMoreButton({ nextCount, onLoadMore }: LoadMoreButtonProps) {
  if (nextCount <= 0) return null
  return (
    <div className="pt-6">
      <Button variant="outline" onClick={onLoadMore} className="w-full sm:w-auto">
        Show {nextCount} more
      </Button>
    </div>
  )
}
