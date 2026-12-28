'use client'

import { Copy, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SwapIcon } from '@/components/ui/feedback'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import type { PersonListItem } from '../types'

interface CopyEmailsButtonProps {
  people: PersonListItem[]
}

export function CopyEmailsButton({ people }: CopyEmailsButtonProps) {
  const { copied, copy } = useCopyToClipboard({
    onError: (err) => console.error('Failed to copy emails:', err),
  })

  const handleCopy = () => {
    void copy(people.map((p) => p.email).join(', '))
  }

  if (people.length === 0) {
    return null
  }

  const count = people.length
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={handleCopy}
      className="shrink-0 font-medium text-muted-foreground hover:text-foreground"
    >
      <SwapIcon icon={Copy} doneIcon={Check} done={copied} />
      <span aria-live="polite">
        {copied ? (count === 1 ? '1 email copied' : `${count} emails copied`) : count === 1 ? 'Copy 1 email' : `Copy ${count} emails`}
      </span>
    </Button>
  )
}
