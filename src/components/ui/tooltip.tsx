"use client"

import * as React from "react"
import * as TooltipPrimitive from "@radix-ui/react-tooltip"

import { cn } from "@/lib/utils"

const TooltipProvider = TooltipPrimitive.Provider

const Tooltip = TooltipPrimitive.Root

const TooltipTrigger = TooltipPrimitive.Trigger

const TooltipContent = React.forwardRef<
  React.ElementRef<typeof TooltipPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>
>(({ className, sideOffset = 8, ...props }, ref) => (
  <TooltipPrimitive.Portal>
    <TooltipPrimitive.Content
      ref={ref}
      sideOffset={sideOffset}
      className={cn(
        // Obsidian box, Snow text, square. It answers "what does this icon do".
        "tip-in z-50 bg-foreground px-2.5 py-1.5 text-[13px] font-medium leading-tight text-background origin-[--radix-tooltip-content-transform-origin]",
        className
      )}
      {...props}
    />
  </TooltipPrimitive.Portal>
))
TooltipContent.displayName = TooltipPrimitive.Content.displayName

interface TipProps {
  /** What the control does, in a few words. */
  label: React.ReactNode
  side?: React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>["side"]
  /** The wait in ms. Set it where a parent provider has a different wait. */
  delay?: number
  children: React.ReactElement
}

/**
 * A tooltip for a control that is an icon with no visible text. The control
 * keeps its own accessible name: the tooltip is for people who use a mouse.
 * It needs the `TooltipProvider` of the root layout. A touch does not open it.
 */
function Tip({ label, side, delay, children }: TipProps) {
  return (
    <Tooltip delayDuration={delay}>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side={side}>{label}</TooltipContent>
    </Tooltip>
  )
}

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider, Tip }
