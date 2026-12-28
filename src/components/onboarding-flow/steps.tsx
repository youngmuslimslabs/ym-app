'use client'

import { useMemo, useState } from 'react'
import { Check, Search } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Input } from '@/components/ui/input'
import { ResponsiveSelect } from '@/components/responsive-select'
import { DatePicker } from '@/components/ui/date-picker'
import { SearchableCombobox, type ComboboxValue } from '@/components/searchable-combobox'
import { cn } from '@/lib/utils'

function StepHeader({ label, help }: { label: string; help?: string }) {
  return (
    <div>
      <h1 className="text-[28px] font-bold leading-tight tracking-tight text-balance">{label}</h1>
      {help && <p className="mt-2 text-muted-foreground">{help}</p>}
    </div>
  )
}

interface TextStepProps {
  label: string
  value: string
  onChange: (value: string) => void
  onNext: () => void
  type?: 'text' | 'tel' | 'email'
  inputMode?: 'text' | 'tel' | 'email' | 'numeric'
  autoComplete?: string
  placeholder?: string
  help?: string
  ctaLabel?: string
  // Reuse the proven field logic from `@/lib/validation` (same functions the
  // profile editor uses) — the caller passes them in, this component never
  // reinvents formatting/validation.
  format?: (value: string) => string
  validate?: (value: string) => boolean
  errorMessage?: string
}

/** Typeform text field: type, then Enter/Continue advances. Never on keystroke. */
export function TextStep({
  label,
  value,
  onChange,
  onNext,
  type = 'text',
  inputMode,
  autoComplete,
  placeholder,
  help,
  ctaLabel = 'Continue',
  format,
  validate,
  errorMessage,
}: TextStepProps) {
  const [touched, setTouched] = useState(false)
  // With a validator, advance only when VALID; otherwise fall back to non-empty.
  const canAdvance = validate ? validate(value) : value.trim().length > 0
  // Show the error only after the field is touched (blurred) and the entered,
  // non-empty value fails validation — the original onboarding's `touched` pattern.
  const showError = touched && value.trim().length > 0 && !!validate && !validate(value)

  return (
    <div className="flex flex-col gap-6">
      <StepHeader label={label} help={help} />
      <div className="flex flex-col gap-1.5">
        <Input
          type={type}
          inputMode={inputMode}
          autoComplete={autoComplete}
          placeholder={placeholder}
          value={value}
          autoFocus
          aria-invalid={showError}
          onChange={(e) => onChange(format ? format(e.target.value) : e.target.value)}
          onBlur={() => setTouched(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && canAdvance) {
              e.preventDefault()
              onNext()
            }
          }}
          className={cn(
            'h-14 text-base',
            showError && 'border-destructive focus-visible:ring-destructive',
          )}
        />
        {showError && errorMessage && (
          <p className="text-sm text-destructive">{errorMessage}</p>
        )}
      </div>
      <div className="flex items-center justify-end gap-3">
        <span className="text-xs text-muted-foreground">press Enter ↵</span>
        <Button onClick={onNext} disabled={!canAdvance} className="min-w-32">
          {ctaLabel}
        </Button>
      </div>
    </div>
  )
}

export interface SelectOption {
  value: string
  label: string
}

interface ChoiceStepProps {
  label: string
  options: SelectOption[]
  /** Fired on a tap. The flow saves the answer and moves on. */
  onSelect: (value: string) => void
  value?: string
  help?: string
  /** Name of the things in the list, for the search field: "subregions". */
  searchNoun?: string
}

/** A search field shows only when the list is longer than this. */
const SEARCH_FROM = 8

/**
 * One question with its answers as rows. A tap on a row answers the question
 * and moves on: there is no Continue button. After Back, the chosen row shows
 * a check mark, and a tap on it moves on again.
 */
export function ChoiceStep({ label, options, onSelect, value, help, searchNoun = 'the list' }: ChoiceStepProps) {
  const [query, setQuery] = useState('')
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options
  }, [options, query])

  const hasChosen = shown.some((o) => o.value === value)

  return (
    <div className="flex flex-col gap-5">
      <StepHeader label={label} help={help} />
      {options.length > SEARCH_FROM && (
        <div className="relative">
          <Icon
            icon={Search}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${searchNoun}`}
            aria-label={`Search ${searchNoun}`}
            className="pl-11"
          />
        </div>
      )}
      <div
        role="radiogroup"
        aria-label={label}
        className="divide-y border-y"
        onKeyDown={(e) => {
          // Arrow keys move between the rows, as in a group of radio buttons.
          const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0
          if (!step) return
          const rows = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]'))
          const at = rows.indexOf(document.activeElement as HTMLButtonElement)
          if (at < 0) return
          e.preventDefault()
          rows[(at + step + rows.length) % rows.length]?.focus()
        }}
      >
        {shown.map((option, index) => {
          const checked = option.value === value
          // One tab stop for the group: the chosen row, or the first row.
          const tabStop = hasChosen ? checked : index === 0
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={checked}
              tabIndex={tabStop ? 0 : -1}
              onClick={() => onSelect(option.value)}
              className={cn(
                'flex min-h-14 w-full items-center justify-between gap-3 px-1 py-3 text-left font-semibold transition-colors duration-150',
                'hover:bg-foreground/[0.04] active:bg-foreground/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                checked && 'text-primary',
              )}
            >
              <span className="[overflow-wrap:anywhere]">{option.label}</span>
              {checked && <Icon icon={Check} className="choice-pop shrink-0" />}
            </button>
          )
        })}
      </div>
      {shown.length === 0 && (
        <p className="text-muted-foreground">Nothing matches. Clear the search to see the full list.</p>
      )}
    </div>
  )
}

interface SelectStepProps {
  label: string
  options: SelectOption[]
  onSelect: (value: string) => void
  onNext: () => void
  value?: string
  placeholder?: string
  help?: string
}

/**
 * Typeform single choice on the proven shadcn <Select>. Picking an option fires
 * onSelect (the flow sets the answer and auto-advances). The Continue button is
 * the forward affordance when a value is already set — e.g. after navigating Back
 * to an answered screen, where no new selection fires.
 * NOTE (roadmap): later upgrade to full-width tappable tiles + search-at-top /
 * the Nationality soft-suggestion combobox — see docs/project-todos.md.
 */
export function SelectStep({
  label,
  options,
  onSelect,
  onNext,
  value,
  placeholder = 'Select an option',
  help,
}: SelectStepProps) {
  return (
    <div className="flex flex-col gap-6">
      <StepHeader label={label} help={help} />
      <ResponsiveSelect
        options={options}
        value={value || undefined}
        onValueChange={onSelect}
        placeholder={placeholder}
        triggerClassName="h-14 text-base"
      />
      <div className="flex justify-end">
        <Button onClick={onNext} disabled={!value} className="min-w-32">
          Continue
        </Button>
      </div>
    </div>
  )
}

interface ComboboxStepProps {
  label: string
  options: SelectOption[]
  onSelect: (value: string) => void
  onNext: () => void
  value?: string
  placeholder?: string
  searchPlaceholder?: string
  /** Allow a typed-in value not in the list (soft-suggestion). */
  allowCustom?: boolean
  help?: string
}

/**
 * Typeform single choice on the proven `SearchableCombobox` (searchable, with an
 * optional free-text "add your own"). Picking/adding fires onSelect with the plain
 * string (the flow sets the answer and auto-advances). The component speaks its own
 * `{ type, value }` shape; we adapt string ↔ that shape here so the flow stays uniform.
 */
export function ComboboxStep({
  label,
  options,
  onSelect,
  onNext,
  value,
  placeholder = 'Select an option',
  searchPlaceholder = 'Search…',
  allowCustom = false,
  help,
}: ComboboxStepProps) {
  const comboValue: ComboboxValue | undefined = value
    ? options.some((o) => o.value === value)
      ? { type: 'existing', value, label: options.find((o) => o.value === value)?.label }
      : { type: 'custom', value }
    : undefined

  return (
    <div className="flex flex-col gap-6">
      <StepHeader label={label} help={help} />
      <SearchableCombobox
        options={options}
        value={comboValue}
        onChange={(v) => v && onSelect(v.value)}
        placeholder={placeholder}
        searchPlaceholder={searchPlaceholder}
        allowCustom={allowCustom}
        className="h-14 text-base"
        // Onboarding pickers are bounded reference lists (nationalities ~191,
        // NeighborNets ~118) that fit in the scrollable popover. Show them all —
        // the default 50-item cap would truncate the un-searched list (e.g.
        // nationalities cut off at "D") and force users to type to find the rest.
        maxDisplayed={options.length}
      />
      <div className="flex justify-end">
        <Button onClick={onNext} disabled={!value} className="min-w-32">
          Continue
        </Button>
      </div>
    </div>
  )
}

interface DateStepProps {
  label: string
  value: Date | undefined
  onChange: (value: Date | undefined) => void
  onNext: () => void
  help?: string
  fromYear?: number
  toYear?: number
}

/**
 * Date of birth on the proven shadcn `DatePicker` (calendar). Range is enforced
 * by the picker's fromYear/toYear. Requires an explicit Continue — no premature
 * or keystroke auto-advance.
 */
export function DateStep({
  label,
  value,
  onChange,
  onNext,
  help,
  fromYear,
  toYear,
}: DateStepProps) {
  return (
    <div className="flex flex-col gap-6">
      <StepHeader label={label} help={help} />
      <DatePicker
        id="onboarding-dob"
        value={value}
        onChange={onChange}
        placeholder="Select your date of birth"
        fromYear={fromYear}
        toYear={toYear}
        className="h-14 text-base"
      />
      <div className="flex justify-end">
        <Button onClick={onNext} disabled={!value} className="min-w-32">
          Continue
        </Button>
      </div>
    </div>
  )
}
