"use client"

import * as React from "react"
import * as TabsPrimitive from "@radix-ui/react-tabs"

import { cn } from "@/lib/utils"

const Tabs = TabsPrimitive.Root

/**
 * The list of tabs. One line marks the current tab, and it slides to the next
 * one with a small overshoot. Until the line is measured (first paint, and where
 * the browser cannot measure), each tab draws its own line, so nothing is lost.
 */
const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({ className, children, ...props }, ref) => {
  const listRef = React.useRef<HTMLDivElement | null>(null)
  const lineRef = React.useRef<HTMLSpanElement | null>(null)
  const [ready, setReady] = React.useState(false)

  React.useEffect(() => {
    const list = listRef.current
    const line = lineRef.current
    if (!list || !line || typeof ResizeObserver === "undefined") return

    let placed = false
    const place = () => {
      const active = list.querySelector<HTMLElement>('[role="tab"][data-state="active"]')
      if (!active || active.offsetWidth === 0) return
      line.style.width = `${active.offsetWidth}px`
      line.style.transform = `translateX(${active.offsetLeft}px)`
      if (!placed) {
        placed = true
        setReady(true)
        // The first placement has no motion. The next ones slide.
        requestAnimationFrame(() => line.classList.add("tab-line-move"))
      }
    }

    place()
    // The list and each tab are watched: a count in a label, or a late font,
    // changes the width of a tab with no change to the width of the list.
    const resize = new ResizeObserver(place)
    const watch = () => {
      resize.disconnect()
      resize.observe(list)
      list.querySelectorAll('[role="tab"]').forEach((tab) => resize.observe(tab))
    }
    watch()
    const mutation = new MutationObserver((records) => {
      if (records.some((record) => record.type === "childList")) watch()
      place()
    })
    mutation.observe(list, {
      attributes: true,
      attributeFilter: ["data-state"],
      subtree: true,
      childList: true,
      characterData: true,
    })
    return () => {
      resize.disconnect()
      mutation.disconnect()
    }
  }, [])

  return (
    <TabsPrimitive.List
      ref={(node) => {
        listRef.current = node
        if (typeof ref === "function") ref(node)
        else if (ref) ref.current = node
      }}
      data-line={ready ? "ready" : undefined}
      className={cn(
        "group/tabs relative flex h-12 items-center gap-6 overflow-x-auto border-b text-muted-foreground [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className
      )}
      {...props}
    >
      {children}
      <span
        ref={lineRef}
        aria-hidden
        className={cn("pointer-events-none absolute bottom-0 left-0 h-[3px] bg-foreground", !ready && "opacity-0")}
      />
    </TabsPrimitive.List>
  )
})
TabsList.displayName = TabsPrimitive.List.displayName

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      "inline-flex h-12 min-w-11 shrink-0 items-center justify-center whitespace-nowrap border-b-[3px] border-transparent pt-[3px] text-base font-semibold transition-colors duration-150 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:pointer-events-none disabled:text-muted-foreground/60 data-[state=active]:border-foreground data-[state=active]:text-foreground group-data-[line=ready]/tabs:data-[state=active]:border-transparent",
      className
    )}
    {...props}
  />
))
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName

const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn(
      "tab-in mt-2 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
      className
    )}
    {...props}
  />
))
TabsContent.displayName = TabsPrimitive.Content.displayName

export { Tabs, TabsList, TabsTrigger, TabsContent }
