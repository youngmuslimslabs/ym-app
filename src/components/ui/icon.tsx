import type { LucideIcon, LucideProps } from 'lucide-react'

import { cn } from '@/lib/utils'

/**
 * The one way to show an icon.
 *
 * It sets the brand style for Lucide icons in one place: three sizes, a 2px
 * stroke, and square line ends (the square ends come from the `.lucide` rule in
 * globals.css, so they also apply to icons that do not use this component yet).
 *
 *   <Icon icon={Search} />                       decorative, hidden from screen readers
 *   <Icon icon={Search} size="lg" label="Search" /> has a name for screen readers
 */

const SIZES = {
  /** 16px: next to small text, inside a badge. */
  sm: 16,
  /** 20px: the default, next to body text and in buttons. */
  md: 20,
  /** 24px: navigation and page-level actions. */
  lg: 24,
} as const

export type IconSize = keyof typeof SIZES

interface IconProps extends Omit<LucideProps, 'ref' | 'size' | 'strokeWidth' | 'absoluteStrokeWidth'> {
  /** A Lucide icon, e.g. `import { Search } from 'lucide-react'`. */
  icon: LucideIcon
  size?: IconSize
  /** Name for screen readers. Leave it out when the icon sits next to text that says the same thing. */
  label?: string
}

export function Icon({ icon: Glyph, size = 'md', label, className, ...props }: IconProps) {
  return (
    <Glyph
      {...props}
      size={SIZES[size]}
      strokeWidth={2}
      className={cn('shrink-0', className)}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    />
  )
}
