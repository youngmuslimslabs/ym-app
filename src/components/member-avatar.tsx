'use client'

import { useState } from 'react'
import Image from 'next/image'
import { cn } from '@/lib/utils'

// Member avatar: initials, with the member's photo on top when there is one
// and it loads. Google profile photos expire or return 403 often, so a photo
// that fails must fall back to the initials and not show a broken image.

type AvatarSize = 'xs' | 'sm' | 'md' | 'lg'

const SIZE: Record<AvatarSize, { box: string; px: number; text: string }> = {
  xs: { box: 'size-6', px: 24, text: 'text-xs font-medium' },
  sm: { box: 'size-8', px: 32, text: 'text-xs font-medium' },
  md: { box: 'size-10', px: 40, text: 'text-sm font-semibold' },
  lg: { box: 'size-12', px: 48, text: 'text-sm font-semibold' },
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  const first = parts[0].charAt(0)
  const last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : ''
  return (first + last).toUpperCase()
}

interface MemberAvatarProps {
  name: string
  src?: string | null
  size?: AvatarSize
  className?: string
  /**
   * Hide from screen readers. Use when the name is printed right beside the
   * avatar (cards, table rows), so it isn't announced twice.
   */
  decorative?: boolean
  /** Load the photo eagerly. Use for an avatar that is always above the fold. */
  priority?: boolean
}

export function MemberAvatar({ name, src, size = 'md', className, decorative, priority }: MemberAvatarProps) {
  // Remember which photo failed, not only that one failed: list rows are reused
  // for another member when a search or filter changes the list.
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const s = SIZE[size]
  const showImage = Boolean(src) && failedSrc !== src
  // With no name there is nothing to announce, so keep it out of the accessibility tree.
  const hidden = decorative || name.trim() === ''

  return (
    <span
      role={hidden ? undefined : 'img'}
      aria-label={hidden ? undefined : name.trim()}
      aria-hidden={hidden || undefined}
      className={cn(
        'relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full bg-primary/10 text-primary/70',
        s.box,
        className,
      )}
    >
      <span aria-hidden="true" className={cn('leading-none', s.text)}>
        {getInitials(name)}
      </span>
      {showImage && (
        <Image
          src={src!}
          alt=""
          width={s.px}
          height={s.px}
          className="absolute inset-0 size-full object-cover"
          referrerPolicy="no-referrer"
          unoptimized
          priority={priority}
          onError={() => setFailedSrc(src ?? null)}
        />
      )}
    </span>
  )
}
