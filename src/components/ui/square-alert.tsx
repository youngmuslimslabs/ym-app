import { createLucideIcon } from 'lucide-react'

/**
 * The alert icon of the app: an exclamation mark in a square.
 *
 * Lucide has the mark in a circle, a triangle and an octagon, but not in a
 * square. All controls of the app are square, so the alert is too. It is made
 * with Lucide's own builder, so it works with `<Icon icon={SquareAlert} />`.
 */
export const SquareAlert = createLucideIcon('square-alert', [
  ['rect', { width: '18', height: '18', x: '3', y: '3', key: 'frame' }],
  ['line', { x1: '12', x2: '12', y1: '8', y2: '12', key: 'stem' }],
  ['line', { x1: '12', x2: '12.01', y1: '16', y2: '16', key: 'dot' }],
])
