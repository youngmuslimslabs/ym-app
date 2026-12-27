import { cn } from '@/lib/utils'

/**
 * The dark brand panel of a doorway screen: Obsidian with the two brand
 * shapes. Decoration only, so it is hidden from screen readers. Put it in a
 * `relative` parent and give it its position with `className`.
 */
export function DoorwayArt({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn('pointer-events-none absolute overflow-hidden bg-foreground', className)}>
      <i className="brand-shape doorway-shape-a -right-44 -top-24 size-[360px] bg-primary lg:-right-64 lg:-top-72 lg:size-[760px]" />
      <i className="brand-shape doorway-shape-b -bottom-44 -left-36 size-[230px] rotate-[40deg] bg-success lg:-bottom-48 lg:-right-28 lg:left-auto lg:size-[420px] lg:rotate-0" />
    </div>
  )
}
