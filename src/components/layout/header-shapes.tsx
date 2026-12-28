'use client'

import { useEffect, useRef } from 'react'

import { cn } from '@/lib/utils'

/**
 * The three brand shapes of the large dark header, each with light inside.
 *
 * The motion is the motion of the Young Muslims website (its "people" section,
 * `src/lib/shape-motion.ts` there), with the same values:
 * - Each shape grows from 92% and fades in, one time.
 * - Each shape floats up 8px and back, on its own period.
 * - With a mouse, each shape moves toward the cursor: up to 14px times its
 *   depth, from the centre of the window. A CSS transition makes the move soft.
 * With "reduce motion" there is no motion. The styles are in globals.css.
 */
const REACH_PX = 14

const SHAPES = [
  {
    name: 'hs-1',
    depth: 1,
    place: '-right-[170px] -top-[120px] size-[300px] md:-right-[130px] md:-top-[170px] md:size-[430px]',
  },
  {
    name: 'hs-2',
    depth: 0.7,
    place: '-bottom-[110px] left-[60%] size-[170px] md:-bottom-[150px] md:left-[46%] md:size-[250px]',
  },
  {
    name: 'hs-3',
    depth: 0.85,
    place: '-left-[80px] -top-[80px] size-[130px] md:-left-[90px] md:-top-[90px] md:size-[190px]',
  },
] as const

interface HeaderShapesProps {
  /** Where the dark shade behind the text shows. `always`: text goes across the shapes at each width. */
  shade?: 'phone' | 'always'
  /** A copy with no motion, no grain and no shade: the reflection under the header. */
  still?: boolean
}

export function HeaderShapes({ shade = 'phone', still = false }: HeaderShapesProps) {
  const ref = useRef<HTMLDivElement>(null)

  // Off the screen, the animations stop.
  useEffect(() => {
    const field = ref.current
    if (!field || still || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => {
      field.classList.toggle('hs-paused', !entry.isIntersecting)
    })
    observer.observe(field)
    return () => observer.disconnect()
  }, [still])

  useEffect(() => {
    const field = ref.current
    if (!field || still || typeof window.matchMedia !== 'function') return
    const allowed = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)')
    const layers = [...field.querySelectorAll<HTMLElement>('[data-depth]')]
    let frame = 0
    let pointer: { x: number; y: number } | null = null

    const place = () => {
      frame = 0
      if (!pointer) return
      // From -1 to 1, from the centre of the window.
      const nx = (pointer.x / window.innerWidth - 0.5) * 2
      const ny = (pointer.y / window.innerHeight - 0.5) * 2
      for (const layer of layers) {
        const reach = REACH_PX * Number(layer.dataset.depth)
        layer.style.transform = `translate3d(${(nx * reach).toFixed(1)}px, ${(ny * reach).toFixed(1)}px, 0)`
      }
    }
    const onMove = (event: PointerEvent) => {
      // Read the setting each time: the member can change "reduce motion".
      if (!allowed.matches || field.classList.contains('hs-paused')) return
      pointer = { x: event.clientX, y: event.clientY }
      // At most one time for each frame.
      if (!frame) frame = requestAnimationFrame(place)
    }
    const onSetting = () => {
      if (!allowed.matches) for (const layer of layers) layer.style.transform = ''
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    allowed.addEventListener('change', onSetting)
    return () => {
      window.removeEventListener('pointermove', onMove)
      allowed.removeEventListener('change', onSetting)
      cancelAnimationFrame(frame)
    }
  }, [still])

  return (
    <div ref={ref} aria-hidden className={cn('pointer-events-none absolute inset-0', still && 'hs-still')}>
      {SHAPES.map((shape) => (
        <div key={shape.name} data-depth={shape.depth} className={cn('hs-drift', shape.place)}>
          <div className={cn('hs-float', shape.name)}>
            <div className="hs-enter">
              <div className="hs-shape">
                <i />
                <i />
                <i />
              </div>
            </div>
          </div>
        </div>
      ))}
      {!still && (
        <>
          <div className="hs-grain" />
          {/* On a phone the text goes across the header, over the shapes. This
              shade keeps the text at 4.5 to 1 or more. Desktop text is clear of them. */}
          <div
            className={cn(
              'absolute inset-0 bg-gradient-to-r from-foreground/85 via-foreground/70 via-70% to-transparent',
              shade === 'phone' && 'md:hidden',
            )}
          />
        </>
      )}
    </div>
  )
}
