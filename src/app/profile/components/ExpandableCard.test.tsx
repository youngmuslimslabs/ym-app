import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { DetailRow, DetailRows } from './DetailRows'
import { ExpandableCard, ExpandableCardList } from './ExpandableCard'

function renderCard(isExpanded: boolean, onToggle = vi.fn(), onDelete?: () => void) {
  render(
    <ExpandableCardList title="YM roles" addLabel="Add another role" onAdd={vi.fn()}>
      {[
        <ExpandableCard
          key="a"
          id="a"
          title="Coordinator"
          subtitle="Mar 2023 - Present"
          badge="Current"
          isExpanded={isExpanded}
          onToggle={onToggle}
          onDelete={onDelete}
        >
          <p>Inside</p>
        </ExpandableCard>,
      ]}
    </ExpandableCardList>,
  )
  return onToggle
}

describe('ExpandableCard', () => {
  it('tells screen readers if the entry is open', () => {
    renderCard(false)
    expect(screen.getByRole('button', { name: /Coordinator/ })).toHaveAttribute('aria-expanded', 'false')
  })

  it('keeps the content of a closed entry out of reach', () => {
    renderCard(false)
    expect(screen.getByText('Inside').closest('[inert]')).not.toBeNull()
  })

  it('opens the content of an open entry', () => {
    renderCard(true)
    expect(screen.getByRole('button', { name: /Coordinator/ })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Inside').closest('[inert]')).toBeNull()
  })

  it('calls onToggle from the header and onDelete from Remove', async () => {
    const user = userEvent.setup()
    const onDelete = vi.fn()
    const onToggle = renderCard(true, vi.fn(), onDelete)
    await user.click(screen.getByRole('button', { name: /Coordinator/ }))
    expect(onToggle).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('button', { name: 'Remove' }))
    expect(onDelete).toHaveBeenCalledTimes(1)
    expect(onToggle).toHaveBeenCalledTimes(1)
  })
})

describe('ExpandableCardList', () => {
  it('shows the empty state in place of the list', () => {
    render(
      <ExpandableCardList title="YM roles" emptyState={<p>No roles added yet</p>}>
        {[]}
      </ExpandableCardList>,
    )
    expect(screen.getByText('No roles added yet')).toBeInTheDocument()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })

  it('shows only the add button when the list is empty in edit mode', () => {
    render(
      <ExpandableCardList title="YM roles" addLabel="Add another role" onAdd={vi.fn()}>
        {[]}
      </ExpandableCardList>,
    )
    expect(screen.getByRole('button', { name: 'Add another role' })).toBeInTheDocument()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })
})

describe('DetailRow', () => {
  it('shows a dash for an empty value', () => {
    render(
      <DetailRows>
        <DetailRow label="Nationality" value="" />
      </DetailRows>,
    )
    expect(screen.getByText('Nationality').nextElementSibling).toHaveTextContent('—')
  })

  it('has its own Save and Cancel when it saves on its own, and Save is off until it can save', () => {
    const onSave = vi.fn()
    const onCancel = vi.fn()
    const { rerender } = render(
      <ul>
        <ExpandableCard id="a" title="New role" isExpanded onToggle={() => {}} onSave={onSave} onCancel={onCancel} saveLabel="Save role" canSave={false}>
          <p>Fields</p>
        </ExpandableCard>
      </ul>,
    )
    expect(screen.getByRole('button', { name: 'Save role' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onCancel).toHaveBeenCalledTimes(1)
    rerender(
      <ul>
        <ExpandableCard id="a" title="Amir" isExpanded onToggle={() => {}} onSave={onSave} onCancel={onCancel} saveLabel="Save role" canSave>
          <p>Fields</p>
        </ExpandableCard>
      </ul>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Save role' }))
    expect(onSave).toHaveBeenCalledTimes(1)
  })

  it('asks before it removes a saved entry, and removes only on the answer', async () => {
    const onRemoveSaved = vi.fn().mockResolvedValue(true)
    render(
      <ul>
        <ExpandableCard id="a" title="Amir" noun="role" isExpanded onToggle={() => {}} onRemoveSaved={onRemoveSaved}>
          <p>Fields</p>
        </ExpandableCard>
      </ul>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    expect(onRemoveSaved).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toHaveTextContent('Remove this role?')
    fireEvent.click(screen.getByRole('button', { name: 'Keep the role' }))
    expect(onRemoveSaved).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove the role' }))
    await vi.waitFor(() => expect(onRemoveSaved).toHaveBeenCalledTimes(1))
  })

  it('opens the question again when the removal does not save', async () => {
    const onRemoveSaved = vi.fn().mockResolvedValue(false)
    render(
      <ul>
        <ExpandableCard id="a" title="Amir" noun="role" isExpanded onToggle={() => {}} onRemoveSaved={onRemoveSaved}>
          <p>Fields</p>
        </ExpandableCard>
      </ul>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove the role' }))
    await vi.waitFor(() => expect(onRemoveSaved).toHaveBeenCalledTimes(1))
    await vi.waitFor(() => expect(screen.getByRole('dialog')).toHaveTextContent('Remove this role?'))
    expect(screen.getByRole('button', { name: 'Remove the role' })).toBeEnabled()
  })
})
