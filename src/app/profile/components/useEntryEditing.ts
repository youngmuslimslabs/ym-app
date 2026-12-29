'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { toast } from 'sonner'

/** Lets a list section save one entry at a time. Without it, the page saves. */
export interface EntrySave<T extends { id: string }> {
  /** The entries as they were last saved. */
  saved: T[]
  /** Saves the entry. Resolves to true when the save was successful. */
  onSave: () => Promise<boolean>
  /** Puts the saved values back, or removes an entry that was never saved. */
  onRevert: (id: string) => void
  /** Removes a saved entry and saves at once. Resolves to true on success. */
  onRemove?: (id: string) => Promise<boolean>
}

interface Options<T extends { id: string }> {
  entries: T[]
  /** True when the entry has its main field (a role, a project type, a school). */
  hasMainField: (entry: T) => boolean
  /** True when the entry can be saved. Defaults to `hasMainField`. */
  canSave?: (entry: T) => boolean
  entrySave?: EntrySave<T>
  /** Tells the page that an open entry has changes and its own Save button. */
  onEditingChange?: (editing: boolean) => void
  /** True while an entry of a different section has changes that are not saved. */
  blocked?: boolean
}

const focusById = (id: string) => {
  // After the list has drawn again: the element can be new or no longer inert.
  setTimeout(() => document.getElementById(id)?.focus(), 0)
}

/**
 * The open and closed state of a list of profile entries (roles, projects,
 * schools), and the Save and Cancel of one entry.
 *
 * - A new entry opens when it is added, and it stays open until the member
 *   saves it or cancels it. It has no header to close, so it cannot go away
 *   by accident.
 * - While a new entry is not saved, the Add button stays away.
 * - One entry is in edit at a time. An entry with
 *   changes stays open until Save or Cancel, and no other entry opens.
 */
export function useEntryEditing<T extends { id: string }>({
  entries,
  hasMainField,
  canSave = hasMainField,
  entrySave,
  onEditingChange,
  blocked = false,
}: Options<T>) {
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [savingId, setSavingId] = useState<string | null>(null)
  const listId = useId()
  const addButtonId = `${listId}-add`
  const headerId = (id: string) => `${listId}-${id}`

  const latestEntries = useRef(entries)
  latestEntries.current = entries

  const savedOf = useCallback(
    (id: string) => entrySave?.saved.find((e) => e.id === id),
    [entrySave],
  )
  const isNew = (entry: T) => Boolean(entrySave) && !savedOf(entry.id)
  const isDirty = (entry: T) => isNew(entry) || JSON.stringify(savedOf(entry.id)) !== JSON.stringify(entry)

  // Open a new entry so it is ready to fill.
  const prevCount = useRef(entries.length)
  useEffect(() => {
    if (entries.length > prevCount.current) setExpandedId(entries[entries.length - 1].id)
    prevCount.current = entries.length
  }, [entries])

  // The open entry was removed: nothing is open now.
  const openEntry = entries.find((e) => e.id === expandedId)
  useEffect(() => {
    if (expandedId && !openEntry) setExpandedId(null)
  }, [expandedId, openEntry])

  // The page hides its own save bar only while an open entry has changes, because
  // then the entry shows a Save button that is on. Report only when the state
  // changes. The callback is read from a ref, so a page that passes a new
  // function on each render cannot start a loop.
  const editing = Boolean(entrySave) && (entries.some((e) => isNew(e)) || Boolean(openEntry && isDirty(openEntry)))
  const onEditingChangeRef = useRef(onEditingChange)
  onEditingChangeRef.current = onEditingChange
  useEffect(() => {
    onEditingChangeRef.current?.(editing)
  }, [editing])

  // The entry of this section that has changes: a new one, or the open one.
  const editingEntry = entrySave
    ? (entries.find((e) => isNew(e)) ?? (openEntry && isDirty(openEntry) ? openEntry : undefined))
    : undefined

  /** False, with a message, while a different entry has changes that are not saved. */
  const mayOpen = (id?: string) => {
    if (!blocked && (!editingEntry || editingEntry.id === id)) return true
    toast('Save or cancel your open changes first.')
    if (editingEntry) focusById(headerId(editingEntry.id))
    return false
  }

  // An entry of a different section now has changes. Close a clean entry that
  // is open here, so that it cannot get changes too.
  const openIsClean = Boolean(openEntry && !editingEntry)
  useEffect(() => {
    if (blocked && openIsClean) setExpandedId(null)
  }, [blocked, openIsClean])

  const toggle = (id: string) => {
    if (expandedId !== id && !mayOpen(id)) return
    setExpandedId(expandedId === id ? null : id)
  }

  /** Adds an entry, or opens the new one that is not saved yet. */
  const add = (onAdd: () => void) => {
    const draft = entrySave ? entries.find((e) => !savedOf(e.id)) : undefined
    if (draft) setExpandedId(draft.id)
    else if (mayOpen()) onAdd()
  }

  const cardProps = (entry: T) => {
    const dirty = isDirty(entry)
    const fresh = isNew(entry)
    return {
      headerId: headerId(entry.id),
      // A new entry, or an entry with changes, is open until Save or Cancel.
      isExpanded: fresh || expandedId === entry.id,
      locked: fresh || (Boolean(entrySave) && expandedId === entry.id && dirty),
      onToggle: () => toggle(entry.id),
      isNew: fresh,
      // A saved entry: Remove asks first, then removes and saves at once.
      ...(entrySave?.onRemove && !fresh
        ? {
            onRemoveSaved: async () => {
              const ok = await entrySave.onRemove!(entry.id)
              if (ok) focusById(addButtonId)
              return ok
            },
          }
        : {}),
      ...(entrySave
        ? {
            isSaving: savingId === entry.id,
            canSave: canSave(entry) && dirty,
            onSave: async () => {
              setSavingId(entry.id)
              const ok = await entrySave.onSave()
              setSavingId(null)
              const latest = latestEntries.current.find(e => e.id === entry.id)
              if (ok && JSON.stringify(latest) === JSON.stringify(entry)) {
                setExpandedId(null)
                focusById(headerId(entry.id))
              }
            },
            onCancel: () => {
              if (dirty) entrySave.onRevert(entry.id)
              setExpandedId(null)
              // A new entry is gone after Cancel, so the Add button gets the focus.
              focusById(fresh ? addButtonId : headerId(entry.id))
            },
          }
        : {}),
    }
  }

  /** True while a new entry is not saved. The Add button stays away then. */
  const hasDraft = Boolean(entrySave) && entries.some((e) => !savedOf(e.id))

  return { expandedId, setExpandedId, add, cardProps, hasDraft, addButtonId }
}
