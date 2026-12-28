"use client"

import * as React from "react"
import { Check, ChevronsUpDown, Plus } from "lucide-react"

import { cn } from "@/lib/utils"
import { useIsMobile } from "@/hooks/use-mobile"
import { Button } from "@/components/ui/button"
import { Icon } from '@/components/ui/icon'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"

export interface ComboboxOption {
  value: string
  label: string
  // Secondary text shown muted beside the label and matched by search, e.g.
  // where a member is from when several share a name.
  description?: string
}

export interface ComboboxValue {
  type: "existing" | "custom"
  value: string
  label?: string
}

interface SearchableComboboxProps {
  options: ComboboxOption[]
  value?: ComboboxValue
  onChange: (value: ComboboxValue | undefined) => void
  placeholder?: string
  searchPlaceholder?: string
  emptyMessage?: string
  allowCustom?: boolean
  disabled?: boolean
  className?: string
  /** Limit displayed results for performance with large lists */
  maxDisplayed?: number
}

export function SearchableCombobox({
  options,
  value,
  onChange,
  placeholder = "Select...",
  searchPlaceholder = "Search...",
  emptyMessage = "No results found.",
  allowCustom = false,
  disabled = false,
  className,
  maxDisplayed = 50,
}: SearchableComboboxProps) {
  const isMobile = useIsMobile()
  const [open, setOpen] = React.useState(false)
  const [search, setSearch] = React.useState("")

  // Filter options based on search, limit for performance
  const filteredOptions = React.useMemo(() => {
    if (!search) return options.slice(0, maxDisplayed)

    // Every typed word must appear somewhere in the label or description, so
    // "zaid houston" finds the Zaid Khan from Houston.
    const terms = search.toLowerCase().split(/\s+/).filter(Boolean)
    return options
      .filter((option) => {
        const haystack = `${option.label} ${option.description ?? ""}`.toLowerCase()
        return terms.every((term) => haystack.includes(term))
      })
      .slice(0, maxDisplayed)
  }, [options, search, maxDisplayed])

  // Check if search matches any existing option exactly
  const exactMatch = React.useMemo(() => {
    if (!search) return false
    return options.some(
      (option) => option.label.toLowerCase() === search.toLowerCase()
    )
  }, [options, search])

  // Display value
  const displayValue = React.useMemo(() => {
    if (!value) return null
    if (value.type === "custom") return value.value
    const option = options.find((o) => o.value === value.value)
    const label = value.label || option?.label
    return label && option?.description ? `${label} · ${option.description}` : label
  }, [value, options])

  const handleSelect = (selectedValue: string) => {
    const option = options.find((o) => o.value === selectedValue)
    if (option) {
      onChange({ type: "existing", value: option.value, label: option.label })
    }
    setOpen(false)
    setSearch("")
  }

  const handleAddCustom = () => {
    onChange({ type: "custom", value: search })
    setOpen(false)
    setSearch("")
  }

  // Reset the query whenever the overlay closes (select, Close button, backdrop,
  // or Escape) so a dismissed-without-selecting search doesn't persist and hide
  // the full option list on the next open.
  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (!next) setSearch("")
  }

  const trigger = (
    <Button
      variant="outline"
      role="combobox"
      aria-expanded={open}
      disabled={disabled}
      className={cn(
        "w-full justify-between font-normal",
        !displayValue && "text-muted-foreground",
        className
      )}
    >
      {displayValue || placeholder}
      <Icon icon={ChevronsUpDown} size="sm" className="ml-2 opacity-50" />
    </Button>
  )

  // On mobile the CommandList grows to fill the sheet (search stays pinned on
  // top, list scrolls below and rides above the keyboard); on desktop it keeps
  // its default 300px cap inside the trigger-width popover.
  const command = (opts?: { listClassName?: string; className?: string }) => (
    <Command shouldFilter={false} className={opts?.className}>
      <CommandInput
        placeholder={searchPlaceholder}
        value={search}
        onValueChange={setSearch}
      />
      <CommandList className={opts?.listClassName}>
        {filteredOptions.length === 0 && !allowCustom && (
          <CommandEmpty>{emptyMessage}</CommandEmpty>
        )}
        {filteredOptions.length === 0 && allowCustom && search && (
          <CommandEmpty className="py-2">
            <button
              onClick={handleAddCustom}
              className="flex w-full items-center gap-2 px-2 py-1.5 text-sm hover:bg-accent rounded-sm cursor-pointer"
            >
              <Icon icon={Plus} size="sm" />
              Add &ldquo;{search}&rdquo;
            </button>
          </CommandEmpty>
        )}
        <CommandGroup>
          {filteredOptions.map((option) => (
            <CommandItem
              key={option.value}
              value={option.value}
              onSelect={handleSelect}
            >
              <Icon
                icon={Check}
                size="sm"
                className={cn(
                  "mr-2",
                  value?.type === "existing" && value?.value === option.value
                    ? "opacity-100"
                    : "opacity-0"
                )}
              />
              <span className="truncate">{option.label}</span>
              {option.description && (
                <span className="ml-auto truncate pl-3 text-xs text-muted-foreground">
                  {option.description}
                </span>
              )}
            </CommandItem>
          ))}
          {allowCustom && search && !exactMatch && filteredOptions.length > 0 && (
            <CommandItem onSelect={handleAddCustom} className="border-t">
              <Icon icon={Plus} size="sm" className="mr-2" />
              Add &ldquo;{search}&rdquo;
            </CommandItem>
          )}
        </CommandGroup>
      </CommandList>
    </Command>
  )

  // Mobile: a centered modal (same pattern as ResponsiveSelect). Decoupling the
  // overlay from the trigger sidesteps the Radix collision math that clips
  // anchored popovers on small viewports. Fixed height (not max-h) so the frame
  // stays put as the filtered list shrinks — only the list scrolls inside.
  if (isMobile) {
    return (
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogTrigger asChild>{trigger}</DialogTrigger>
        <DialogContent
          aria-describedby={undefined}
          className="flex h-[70dvh] max-w-[calc(100vw-2rem)] flex-col gap-0 rounded-lg p-0 sm:max-w-md"
        >
          <DialogTitle className="sr-only">{placeholder}</DialogTitle>
          {/* rounded-none lets the Dialog's overflow-hidden own the corner
              radius (no inner rounded-md sliver); pr-9 keeps the search row's
              text/tap target clear of the Dialog's absolute Close button. */}
          {command({
            listClassName: "max-h-none min-h-0 flex-1",
            className: "min-h-0 flex-1 rounded-none [&_[cmdk-input-wrapper]]:pr-9",
          })}
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
        {command()}
      </PopoverContent>
    </Popover>
  )
}
