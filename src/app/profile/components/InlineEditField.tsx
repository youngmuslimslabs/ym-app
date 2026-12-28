'use client'

import { useState, useRef, useEffect, useId, type ReactNode } from 'react'
import { Pencil } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Icon } from '@/components/ui/icon'
import { cn } from '@/lib/utils'
import { format, isValid, parse } from 'date-fns'

interface BaseProps {
  label: string
  icon?: ReactNode
  className?: string
  disabled?: boolean
}

interface TextFieldProps extends BaseProps {
  type: 'text' | 'email' | 'tel'
  value: string
  onChange: (value: string) => void
  placeholder?: string
  formatter?: (value: string) => string
  validator?: (value: string) => boolean
  errorMessage?: string
}

interface SelectFieldProps extends BaseProps {
  type: 'select'
  value: string
  onChange: (value: string) => void
  options: { value: string; label: string }[]
  placeholder?: string
}

interface DateFieldProps extends BaseProps {
  type: 'date'
  value: Date | undefined
  onChange: (value: Date | undefined) => void
  placeholder?: string
}

const DATE_FORMAT = 'MM/dd/yyyy'

/** Adds the slashes while the member types: 03142001 becomes 03/14/2001.
 * A typed slash ends the month or the day: 3/14/2001 becomes 03/14/2001. */
export function formatDateInput(raw: string): string {
  const clean = raw.replace(/[^\d/]/g, '')
  if (clean.includes('/')) {
    const parts = clean.split('/').slice(0, 3)
    const last = parts.length - 1
    const out: string[] = []
    // Digits past the two of the last month or day part go to the next part: after the
    // slash that this function added, 03/14 then 2 becomes 03/14/2.
    let carry = ''
    for (let i = 0; i < 3; i++) {
      if (i > last && !carry) break
      let p = carry + (parts[i] ?? '')
      carry = ''
      if (i === 2) {
        out.push(p.slice(0, 4))
        break
      }
      // A part that a slash follows is complete: one digit gets a zero in front.
      if (i < last && p.length === 1) p = `0${p}`
      if (p.length > 2) {
        // Only the part that the member types at the end gives its extra digits
        // to the next part. A digit put into a complete date is dropped.
        if (i === last) carry = p.slice(2)
        p = p.slice(0, 2)
      }
      out.push(p)
    }
    return out.join('/')
  }
  const d = clean.slice(0, 8)
  if (d.length <= 2) return d
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`
}

/** A member is 10 years old or more, as the calendar before this field required. */
const MIN_AGE_YEARS = 10

/** The typed date, or the reason it is not accepted. */
export function parseDateInput(text: string, opts: { required?: boolean } = {}): { date?: Date; error?: string } {
  if (!text.trim()) return opts.required ? { error: 'Enter your date of birth.' } : {}
  if (text.length !== 10) return { error: 'Enter the date as MM/DD/YYYY.' }
  const date = parse(text, DATE_FORMAT, new Date())
  if (!isValid(date) || format(date, DATE_FORMAT) !== text) return { error: 'This date does not exist.' }
  const now = new Date()
  if (date > now) return { error: 'Enter a date in the past.' }
  if (date.getFullYear() < 1900) return { error: 'Enter a year after 1900.' }
  const youngest = new Date(now.getFullYear() - MIN_AGE_YEARS, now.getMonth(), now.getDate())
  if (date > youngest) return { error: 'Check the year. This date is less than 10 years ago.' }
  return { date }
}

const toDateText = (d: Date | undefined) => (d ? format(d, DATE_FORMAT) : '')

type InlineEditFieldProps = TextFieldProps | SelectFieldProps | DateFieldProps

export function InlineEditField(props: InlineEditFieldProps) {
  const { label, icon, className, disabled = false } = props
  const [isEditing, setIsEditing] = useState(false)
  // A date is edited as text (MM/DD/YYYY): a birth year is far from today, and a
  // calendar is slow for that.
  const [tempValue, setTempValue] = useState<string>(
    props.type === 'date' ? toDateText(props.value) : props.value
  )
  const [hasError, setHasError] = useState(false)
  const [dateError, setDateError] = useState<string | null>(null)
  // Stable id so the <Label> is associated with whichever control is mounted
  // (display button, text input, select trigger, or date trigger).
  const fieldId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  // Ref to track latest tempValue for click-outside handler (avoids stale closure)
  const tempValueRef = useRef(tempValue)
  tempValueRef.current = tempValue
  // A programmatic close (Enter/Escape/click-outside) unmounts the input, which
  // fires one final blur. This flag lets onBlur ignore that trailing blur so a
  // commit never happens twice — while a genuine Tab-away still commits once.
  const skipBlurCommitRef = useRef(false)

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus()
      inputRef.current.select()
    }
  }, [isEditing])

  // Reset temp value when props change
  const propsValue = props.value
  const propsType = props.type
  useEffect(() => {
    setTempValue(propsType === 'date' ? toDateText(propsValue as Date | undefined) : (propsValue as string))
  }, [propsValue, propsType])

  // Handle click outside to confirm/blur
  useEffect(() => {
    if (!isEditing) return

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        // Use ref to get latest tempValue (avoids stale closure)
        const currentValue = tempValueRef.current
        if (props.type === 'text' || props.type === 'email' || props.type === 'tel') {
          if (props.validator && currentValue && !props.validator(currentValue)) {
            setHasError(true)
            return
          }
          setHasError(false)
          props.onChange(currentValue)
        } else if (props.type === 'select') {
          props.onChange(currentValue)
        } else if (props.type === 'date') {
          const parsed = parseDateInput(currentValue, { required: Boolean(props.value) })
          if (parsed.error) {
            setDateError(parsed.error)
            return
          }
          setDateError(null)
          props.onChange(parsed.date)
        }
        skipBlurCommitRef.current = true
        setIsEditing(false)
      }
    }

    // Delay adding listener to avoid immediate trigger
    const timer = setTimeout(() => {
      document.addEventListener('mousedown', handleClickOutside)
    }, 0)

    return () => {
      clearTimeout(timer)
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [isEditing, props])

  const handleConfirm = () => {
    if (props.type === 'text' || props.type === 'email' || props.type === 'tel') {
      // Run validation if provided
      if (props.validator && tempValue && !props.validator(tempValue)) {
        setHasError(true)
        return // Don't save invalid value, keep editing
      }
      setHasError(false)
      props.onChange(tempValue)
    } else if (props.type === 'select') {
      props.onChange(tempValue)
    } else if (props.type === 'date') {
      const parsed = parseDateInput(tempValue, { required: Boolean(props.value) })
      if (parsed.error) {
        setDateError(parsed.error)
        return // Keep the field open so the member can correct the date.
      }
      setDateError(null)
      props.onChange(parsed.date)
    }
    skipBlurCommitRef.current = true
    setIsEditing(false)
  }

  // Commit the current value when focus leaves the field (keyboard Tab or a
  // click away). Skips the trailing blur that follows a programmatic close, and
  // skips when focus merely moves to another control inside this field.
  const handleBlur = (e: React.FocusEvent) => {
    if (skipBlurCommitRef.current) {
      skipBlurCommitRef.current = false
      return
    }
    if (containerRef.current?.contains(e.relatedTarget as Node | null)) return
    handleConfirm()
  }

  const handleCancel = () => {
    setTempValue(props.type === 'date' ? toDateText(props.value) : props.value)
    setHasError(false)
    setDateError(null)
    skipBlurCommitRef.current = true
    setIsEditing(false)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleConfirm()
    } else if (e.key === 'Escape') {
      handleCancel()
    }
  }

  // Display value formatting
  const getDisplayValue = (): string => {
    if (props.type === 'date') {
      return props.value ? format(props.value, 'MMMM d, yyyy') : ''
    }
    if (props.type === 'select') {
      const option = props.options.find(o => o.value === props.value)
      return option?.label ?? ''
    }
    return props.value || ''
  }

  const displayValue = getDisplayValue()
  const isEmpty = !displayValue

  if (disabled) {
    return (
      <div className={cn('flex min-w-0 flex-col gap-2', className)}>
        <Label className="text-muted-foreground">{label}</Label>
        <div className="flex min-h-12 items-center gap-2 border-[1.5px] border-border bg-muted px-3.5 text-muted-foreground">
          {icon && <span className="shrink-0">{icon}</span>}
          <span className="min-w-0 [overflow-wrap:anywhere]">{displayValue}</span>
        </div>
      </div>
    )
  }

  return (
    <div ref={containerRef} className={cn('flex min-w-0 flex-col gap-2', className)}>
      <Label htmlFor={fieldId}>{label}</Label>

      {!isEditing ? (
        <button
          type="button"
          onClick={() => {
            skipBlurCommitRef.current = false
            setIsEditing(true)
          }}
          // "Add" alone does not say what: the name for screen readers has the label.
          aria-label={isEmpty && props.type !== 'select' ? `Add ${label.toLowerCase()}` : undefined}
          className={cn(
            'flex h-12 w-full items-center gap-2 border-[1.5px] border-input px-3.5 text-left transition-colors duration-200',
            'hover:bg-foreground/[0.04]',
            'focus-visible:border-primary focus-visible:shadow-[inset_0_0_0_1.5px_oklch(var(--primary))] focus-visible:outline-none',
            isEmpty && 'text-muted-foreground'
          )}
        >
          {icon && <span className="shrink-0 text-muted-foreground">{icon}</span>}
          <span className="min-w-0 flex-1 truncate">
            {isEmpty ? (props.type === 'select' ? props.placeholder : 'Add') : displayValue}
          </span>
          <Icon icon={Pencil} size="sm" className="text-muted-foreground" />
        </button>
      ) : (
        <div className="space-y-1">
          {props.type === 'text' || props.type === 'email' || props.type === 'tel' ? (
            <div className="relative">
              {icon && (
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                  {icon}
                </span>
              )}
              <Input
                ref={inputRef}
                id={fieldId}
                type={props.type}
                value={tempValue}
                onChange={(e) => {
                  const val = props.formatter ? props.formatter(e.target.value) : e.target.value
                  setTempValue(val)
                  setHasError(false) // Clear error on change
                }}
                onKeyDown={handleKeyDown}
                onBlur={handleBlur}
                placeholder={props.placeholder}
                aria-invalid={hasError || undefined}
                className={cn(icon && 'pl-10')}
              />
            </div>
          ) : props.type === 'select' ? (
            <Select
              value={tempValue}
              onValueChange={(val) => {
                setTempValue(val)
                props.onChange(val)
                setIsEditing(false)
              }}
              open
              onOpenChange={(open) => {
                if (!open) {
                  setIsEditing(false)
                }
              }}
            >
              <SelectTrigger id={fieldId} className="w-full">
                <SelectValue placeholder={props.placeholder} />
              </SelectTrigger>
              <SelectContent>
                {props.options.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : props.type === 'date' ? (
            <Input
              ref={inputRef}
              id={fieldId}
              type="text"
              inputMode="numeric"
              autoComplete="bday"
              value={tempValue}
              onChange={(e) => {
                setTempValue(formatDateInput(e.target.value))
                setDateError(null)
              }}
              onKeyDown={handleKeyDown}
              onBlur={handleBlur}
              placeholder="MM/DD/YYYY"
              aria-invalid={dateError ? true : undefined}
            />
          ) : null}
          {dateError && props.type === 'date' && (
            <p role="alert" className="text-sm font-semibold text-destructive">{dateError}</p>
          )}
          {hasError && (props.type === 'text' || props.type === 'email' || props.type === 'tel') && props.errorMessage && (
            <p className="text-sm font-semibold text-destructive">{props.errorMessage}</p>
          )}
        </div>
      )}
    </div>
  )
}
