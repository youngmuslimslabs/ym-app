import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { OnboardingFlow, OTHER_VALUE } from './OnboardingFlow'

type User = ReturnType<typeof userEvent.setup>

// Tap an answer row on the current question; a tap answers and moves on.
async function pick(user: User, name: string) {
  await user.click(screen.getByRole('radio', { name }))
}

describe('OnboardingFlow (Part 1 wiring)', () => {
  it('lands directly on the subregion question — no welcome screen, no personal-info questions', () => {
    render(<OnboardingFlow />)
    expect(screen.getByText('Which subregion are you in?')).toBeInTheDocument()
    expect(screen.queryByText(/phone number/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /get started/i })).not.toBeInTheDocument()
  })

  it('is two questions: subregion, NeighborNet — then the enter screen', async () => {
    const user = userEvent.setup()
    const onComplete = vi.fn()
    render(<OnboardingFlow onComplete={onComplete} />)
    await pick(user, 'Houston')
    expect(screen.getByText('And your NeighborNet?')).toBeInTheDocument()
    await pick(user, 'Katy')
    expect(screen.getByText('Welcome to Young Muslims.')).toBeInTheDocument()
    expect(screen.getByText('Katy')).toBeInTheDocument()
    expect(screen.queryByText(/role/i)).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /enter the app/i }))
    expect(onComplete).toHaveBeenCalledWith({ subregion: 'Houston', neighbornet: 'Katy' })
  })

  it('offers "None of these" on both questions', async () => {
    const user = userEvent.setup()
    render(<OnboardingFlow />)
    expect(screen.getByRole('radio', { name: 'None of these' })).toBeInTheDocument()
    await pick(user, 'Houston')
    expect(screen.getByRole('radio', { name: 'None of these' })).toBeInTheDocument()
  })

  it('"None of these" for subregion skips the NeighborNet question and goes straight to the enter screen', async () => {
    const user = userEvent.setup()
    const onComplete = vi.fn()
    render(<OnboardingFlow onComplete={onComplete} />)
    await pick(user, 'None of these')
    expect(screen.getByText('Welcome to Young Muslims.')).toBeInTheDocument()
    // Nothing was placed, so there is no placement summary.
    expect(screen.queryByText('NeighborNet')).not.toBeInTheDocument()
    expect(screen.queryByText('Subregion')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /enter the app/i }))
    expect(onComplete).toHaveBeenCalledWith(expect.objectContaining({ subregion: OTHER_VALUE }))
  })

  it('Back from the enter screen after "Other" subregion returns to subregion, and a real pick restores the NeighborNet question', async () => {
    const user = userEvent.setup()
    render(<OnboardingFlow />)
    await pick(user, 'None of these')
    await user.click(screen.getByRole('button', { name: /back/i }))
    expect(screen.getByText('Which subregion are you in?')).toBeInTheDocument()
    await pick(user, 'Dallas')
    expect(screen.getByText('And your NeighborNet?')).toBeInTheDocument()
  })

  it('shows the subregion on the enter screen when the NeighborNet was "None of these"', async () => {
    const user = userEvent.setup()
    render(<OnboardingFlow />)
    await pick(user, 'Houston')
    await pick(user, 'None of these')
    expect(screen.getByText('Subregion')).toBeInTheDocument()
    expect(screen.getByText('Houston')).toBeInTheDocument()
  })

  it('with empty lists still lets you through via "None of these"', async () => {
    const user = userEvent.setup()
    render(<OnboardingFlow subregions={[]} neighborNetsFor={() => []} />)
    await pick(user, 'None of these')
    expect(screen.getByRole('button', { name: /enter the app/i })).toBeInTheDocument()
  })

  it('saves no stale NeighborNet after switching a placed answer to "Other" subregion', async () => {
    const user = userEvent.setup()
    const onComplete = vi.fn()
    render(<OnboardingFlow onComplete={onComplete} />)
    await pick(user, 'Houston')
    await pick(user, 'Katy')
    await user.click(screen.getByRole('button', { name: /back/i }))
    await user.click(screen.getByRole('button', { name: /back/i }))
    await pick(user, 'None of these')
    await user.click(screen.getByRole('button', { name: /enter the app/i }))
    expect(onComplete).toHaveBeenCalledWith({ subregion: OTHER_VALUE, neighbornet: '' })
  })

  it('changing subregion clears a NeighborNet picked under the old one', async () => {
    const user = userEvent.setup()
    render(<OnboardingFlow />)
    await pick(user, 'Houston')
    await pick(user, 'Katy')
    await user.click(screen.getByRole('button', { name: /back/i }))
    await user.click(screen.getByRole('button', { name: /back/i }))
    await pick(user, 'Dallas')
    expect(screen.getByText('And your NeighborNet?')).toBeInTheDocument()
    // Nothing carried over: no Dallas NeighborNet is chosen yet.
    for (const row of screen.getAllByRole('radio')) expect(row).toHaveAttribute('aria-checked', 'false')
  })

  it('after Back, the chosen answer shows as chosen, and a tap on it moves on again', async () => {
    const user = userEvent.setup()
    render(<OnboardingFlow />)
    await pick(user, 'Houston')
    await user.click(screen.getByRole('button', { name: /back/i }))
    expect(screen.getByText('Which subregion are you in?')).toBeInTheDocument()
    const chosen = screen.getByRole('radio', { name: 'Houston' })
    expect(chosen).toHaveAttribute('aria-checked', 'true')
    await user.click(chosen)
    expect(screen.getByText('And your NeighborNet?')).toBeInTheDocument()
  })

  it('has no Continue button: a tap on a row is the answer', () => {
    render(<OnboardingFlow />)
    expect(screen.queryByRole('button', { name: /continue/i })).toBeNull()
  })

  it('shows a search field only for a long list, and filters the rows', async () => {
    const user = userEvent.setup()
    const many = Array.from({ length: 22 }, (_, i) => ({ value: `s${i}`, label: i === 7 ? 'Katy' : `Subregion ${i}` }))
    render(<OnboardingFlow subregions={many} neighborNetsFor={() => []} />)
    await user.type(screen.getByRole('searchbox', { name: 'Search subregions' }), 'kat')
    expect(screen.getAllByRole('radio')).toHaveLength(1)
    expect(screen.getByRole('radio', { name: 'Katy' })).toBeInTheDocument()
  })

  it('does not carry the search text of one question into the next', async () => {
    const user = userEvent.setup()
    const many = Array.from({ length: 22 }, (_, i) => ({ value: `s${i}`, label: i === 7 ? 'Katy' : `Subregion ${i}` }))
    const nets = [{ value: 'n1', label: 'Cinco Ranch' }, { value: 'n2', label: 'Mason Road' }]
    render(<OnboardingFlow subregions={many} neighborNetsFor={() => nets} />)
    await user.type(screen.getByRole('searchbox', { name: 'Search subregions' }), 'kat')
    await pick(user, 'Katy')
    // The short list has no search field, so stale text would leave it empty.
    expect(screen.getByRole('radio', { name: 'Cinco Ranch' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Mason Road' })).toBeInTheDocument()
  })

  it('moves between the rows with the arrow keys, with one tab stop', async () => {
    const user = userEvent.setup()
    render(<OnboardingFlow />)
    const rows = screen.getAllByRole('radio')
    expect(rows.filter((r) => r.tabIndex === 0)).toHaveLength(1)
    rows[0].focus()
    await user.keyboard('{ArrowDown}')
    expect(rows[1]).toHaveFocus()
    await user.keyboard('{ArrowUp}{ArrowUp}')
    expect(rows[rows.length - 1]).toHaveFocus()
  })

  it('shows the step count', async () => {
    const user = userEvent.setup()
    render(<OnboardingFlow />)
    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument()
    await pick(user, 'Houston')
    expect(screen.getByText('Step 2 of 3')).toBeInTheDocument()
  })
})
