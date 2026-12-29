import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { useEntryEditing, type EntrySave } from './useEntryEditing'

const toastMock = vi.hoisted(() => vi.fn())
vi.mock('sonner', () => ({ toast: toastMock }))

interface Entry {
  id: string
  name: string
}

const saved: Entry[] = [
  { id: 'a', name: 'First' },
  { id: 'b', name: 'Second' },
]

function setup(entries: Entry[], opts: { blocked?: boolean } = {}) {
  const entrySave: EntrySave<Entry> = {
    saved,
    onSave: vi.fn().mockResolvedValue(true),
    onRevert: vi.fn(),
  }
  return renderHook(
    (props: { entries: Entry[]; blocked?: boolean }) =>
      useEntryEditing({ entries: props.entries, hasMainField: (e) => Boolean(e.name), entrySave, blocked: props.blocked }),
    { initialProps: { entries, blocked: opts.blocked } },
  )
}

describe('useEntryEditing: one entry in edit at a time', () => {
  it('opens a different entry while nothing has changes', () => {
    const { result } = setup(saved)
    act(() => result.current.cardProps(saved[0]).onToggle())
    act(() => result.current.cardProps(saved[1]).onToggle())
    expect(result.current.expandedId).toBe('b')
  })

  it('keeps an entry with changes open, and does not open a different one', () => {
    toastMock.mockClear()
    const { result, rerender } = setup(saved)
    act(() => result.current.cardProps(saved[0]).onToggle())
    const edited = [{ id: 'a', name: 'Changed' }, saved[1]]
    rerender({ entries: edited, blocked: false })

    expect(result.current.cardProps(edited[0]).locked).toBe(true)
    act(() => result.current.cardProps(edited[1]).onToggle())
    expect(result.current.expandedId).toBe('a')
    expect(toastMock).toHaveBeenCalledTimes(1)
  })

  it('does not add an entry while a different entry has changes', () => {
    const { result, rerender } = setup(saved)
    act(() => result.current.cardProps(saved[0]).onToggle())
    const edited = [{ id: 'a', name: 'Changed' }, saved[1]]
    rerender({ entries: edited, blocked: false })
    const onAdd = vi.fn()
    act(() => result.current.add(onAdd))
    expect(onAdd).not.toHaveBeenCalled()
  })

  it('closes a clean open entry when a different section gets changes', () => {
    const { result, rerender } = setup(saved)
    act(() => result.current.cardProps(saved[0]).onToggle())
    expect(result.current.expandedId).toBe('a')
    rerender({ entries: saved, blocked: true })
    expect(result.current.expandedId).toBeNull()
  })

  it('does not open or add while an entry of a different section has changes', () => {
    const { result } = setup(saved, { blocked: true })
    const onAdd = vi.fn()
    act(() => result.current.cardProps(saved[0]).onToggle())
    act(() => result.current.add(onAdd))
    expect(result.current.expandedId).toBeNull()
    expect(onAdd).not.toHaveBeenCalled()
  })
})

it('keeps the editor open when the member types during a save', async () => {
  const { result, rerender } = setup(saved)
  act(() => result.current.cardProps(saved[0]).onToggle())
  const first = { id: 'a', name: 'Edited' }
  rerender({ entries: [first], blocked: false })
  let saving: Promise<void> | undefined
  act(() => { saving = result.current.cardProps(first).onSave?.() })
  rerender({ entries: [{ ...first, name: 'Still typing' }], blocked: false })
  await act(async () => { await saving })
  expect(result.current.expandedId).toBe('a')
})
