import { cn } from "@/lib/utils"

/** A grey block in the shape of content that loads. A soft light moves across it. */
function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("skeleton-shine relative overflow-hidden bg-foreground/[0.09]", className)}
      {...props}
    />
  )
}

export { Skeleton }
