'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

/** Lets a list section save one entry at a time. Without it, the page saves. */
export interface EntrySave<T extends { id: string }> {
  /** The entries as they were last saved. */
  saved: T[]
  /** Saves the form. Resolves to true when the save was successful. */
  onSave: () => Promise<boolean>
  /** Puts the saved values back, or removes an entry that was never saved. */
  onRevert: (id: string) => void
}

interface Options<T extends { id: string }> {
  entries: T[]
  /** True when the entry has its main field (a role, a project type, a school). */
  isReady: (entry: T) => boolean
  entrySave?: EntrySave<T>
  /** Tells the page that an entry is open with its own Save button. */
  onEditingChange?: (editing: boolean) => void
}

/**
 * The open and closed state of a list of profile entries (roles, projects,
 * schools), and the Save and Cancel of one entry.
 *
 * - A new entry opens when it is added.
 * - A new entry that is closed before it has its main field is removed, so an
 *   empty entry never stays in the list.
 * - Only one entry that is not filled in can exist: "Add" opens it again.
 */
export function useEntryEditing<T extends { id: string }>({
  entries,
  isReady,
  entrySave,
  onEditingChange,
}: Options<T>) {
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [savingId, setSavingId] = useState<string | null>(null)

  const savedOf = useCallback(
    (id: string) => entrySave?.saved.find((e) => e.id === id),
    [entrySave],
  )

  // Open a new entry so it is ready to fill.
  const prevCount = useRef(entries.length)
  useEffect(() => {
    if (entries.length > prevCount.current) setExpandedId(entries[entries.length - 1].id)
    prevCount.current = entries.length
  }, [entries])

  const editing = Boolean(entrySave && expandedId)
  useEffect(() => {
    onEditingChange?.(editing)
  }, [editing, onEditingChange])

  // A new entry that is left before it has its main field is removed, however
  // it was closed (its header, Cancel, or a different entry that opened).
  const lastExpanded = useRef<string | null>(null)
  useEffect(() => {
    const left = lastExpanded.current
    lastExpanded.current = expandedId
    if (!left || left === expandedId || !entrySave) return
    const entry = entries.find((e) => e.id === left)
    if (entry && !savedOf(left) && !isReady(entry)) entrySave.onRevert(left)
    // Only a change of the open entry starts this check.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expandedId])

  const toggle = (id: string) => setExpandedId(expandedId === id ? null : id)

  /** Adds an entry, or opens the one that is not filled in yet. */
  const add = (onAdd: () => void) => {
    const open = entrySave ? entries.find((e) => !savedOf(e.id) && !isReady(e)) : undefined
    if (open) setExpandedId(open.id)
    else onAdd()
  }

  const cardProps = (entry: T) => {
    const saved = savedOf(entry.id)
    const isNew = Boolean(entrySave) && !saved
    const isDirty = isNew || JSON.stringify(saved) !== JSON.stringify(entry)
    return {
      isExpanded: expandedId === entry.id,
      onToggle: () => toggle(entry.id),
      isNew,
      ...(entrySave
        ? {
            isSaving: savingId === entry.id,
            canSave: isReady(entry) && isDirty,
            onSave: async () => {
              setSavingId(entry.id)
              const ok = await entrySave.onSave()
              setSavingId(null)
              if (ok) setExpandedId(null)
            },
            onCancel: () => {
              if (isDirty) entrySave.onRevert(entry.id)
              setExpandedId(null)
            },
          }
        : {}),
    }
  }

  return { expandedId, setExpandedId, add, cardProps }
}
