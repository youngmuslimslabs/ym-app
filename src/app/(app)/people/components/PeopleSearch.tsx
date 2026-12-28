'use client'

import { useEffect, useRef } from 'react'
import { Search, X } from 'lucide-react'
import { usePostHog } from 'posthog-js/react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Tip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

interface PeopleSearchProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
}

export function PeopleSearch({
  value,
  onChange,
  placeholder = 'Search people...',
}: PeopleSearchProps) {
  const posthog = usePostHog()
  const searchCaptureTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (searchCaptureTimer.current) clearTimeout(searchCaptureTimer.current)
    }
  }, [])

  const handleChange = (newValue: string) => {
    onChange(newValue)
    // debounce the analytics capture
    if (searchCaptureTimer.current) clearTimeout(searchCaptureTimer.current)
    searchCaptureTimer.current = setTimeout(() => {
      try {
        posthog?.capture('people_search_performed', {
          query_length: newValue.length,
          has_query: newValue.length > 0,
        })
      } catch { /* observability */ }
    }, 300)
  }

  return (
    <div className="relative min-w-0 flex-1 md:max-w-sm">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
      <Input
        type="text"
        value={value}
        onChange={(e) => handleChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="pl-9 pr-11"
      />
      <Tip label="Clear the search">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => handleChange('')}
          className={cn(
            'absolute right-0.5 top-1/2 size-11 -translate-y-1/2',
            'text-muted-foreground hover:text-foreground',
            'transition-opacity duration-200',
            value ? 'opacity-100' : 'opacity-0 pointer-events-none'
          )}
          tabIndex={value ? 0 : -1}
        >
          <X className="h-3.5 w-3.5" />
          <span className="sr-only">Clear the search</span>
        </Button>
      </Tip>
    </div>
  )
}
