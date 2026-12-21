import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { OnboardingFlow, OTHER_VALUE } from './OnboardingFlow'

type User = ReturnType<typeof userEvent.setup>

// Pick an option on the current question; a pick auto-advances the flow.
async function pick(user: User, name: string) {
  await user.click(screen.getByRole('combobox'))
  await user.click(await screen.findByRole('option', { name }))
}

describe('OnboardingFlow (Part 1 wiring)', () => {
  it('lands directly on the subregion question — no welcome screen, no personal-info questions', () => {
    render(<OnboardingFlow />)
    expect(screen.getByText('Which subregion are you in?')).toBeInTheDocument()
    expect(screen.queryByText(/phone number/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /get started/i })).not.toBeInTheDocument()
  })

  it('is three questions: subregion, NeighborNet, role — then the enter screen', async () => {
    const user = userEvent.setup()
    const onComplete = vi.fn()
    render(<OnboardingFlow onComplete={onComplete} />)
    await pick(user, 'Houston')
    expect(screen.getByText('And your NeighborNet?')).toBeInTheDocument()
    await pick(user, 'Katy')
    expect(screen.getByText('Your current role')).toBeInTheDocument()
    await pick(user, 'Core Team Member')
    expect(screen.getByText('Welcome to Young Muslims.')).toBeInTheDocument()
    expect(screen.getByText('Katy')).toBeInTheDocument()
    expect(screen.getByText('Core Team Member')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /enter the app/i }))
    expect(onComplete).toHaveBeenCalledWith({
      subregion: 'Houston',
      neighbornet: 'Katy',
      role: 'Core Team Member',
    })
  })

  it('offers "Other / N/A" on every question', async () => {
    const user = userEvent.setup()
    render(<OnboardingFlow />)
    await user.click(screen.getByRole('combobox'))
    expect(await screen.findByRole('option', { name: 'Other / N/A' })).toBeInTheDocument()
    await user.click(screen.getByRole('option', { name: 'Houston' }))

    await user.click(screen.getByRole('combobox'))
    expect(await screen.findByRole('option', { name: 'Other / N/A' })).toBeInTheDocument()
    await user.click(screen.getByRole('option', { name: 'Katy' }))

    await user.click(screen.getByRole('combobox'))
    expect(await screen.findByRole('option', { name: 'Other / N/A' })).toBeInTheDocument()
  })

  it('"Other / N/A" for subregion skips the NeighborNet question entirely', async () => {
    const user = userEvent.setup()
    render(<OnboardingFlow />)
    await pick(user, 'Other / N/A')
    expect(screen.getByText('Your current role')).toBeInTheDocument()
    // Back returns to subregion, not to a NeighborNet list with nothing in it.
    await user.click(screen.getByRole('button', { name: /back/i }))
    expect(screen.getByText('Which subregion are you in?')).toBeInTheDocument()
    // Changing to a real subregion brings the NeighborNet question back.
    await pick(user, 'Dallas')
    expect(screen.getByText('And your NeighborNet?')).toBeInTheDocument()
  })

  it('all "Other / N/A" still gets you to the enter screen, with no placement summary', async () => {
    const user = userEvent.setup()
    const onComplete = vi.fn()
    render(<OnboardingFlow onComplete={onComplete} />)
    await pick(user, 'Other / N/A')
    await pick(user, 'Other / N/A')
    expect(screen.getByText('Welcome to Young Muslims.')).toBeInTheDocument()
    expect(screen.queryByText('NeighborNet')).not.toBeInTheDocument()
    expect(screen.queryByText('Role')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /enter the app/i }))
    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({ subregion: OTHER_VALUE, role: OTHER_VALUE }),
    )
  })

  it('shows the subregion on the enter screen when the NeighborNet was "Other / N/A"', async () => {
    const user = userEvent.setup()
    render(<OnboardingFlow />)
    await pick(user, 'Houston')
    await pick(user, 'Other / N/A')
    await pick(user, 'Other / N/A')
    expect(screen.getByText('Subregion')).toBeInTheDocument()
    expect(screen.getByText('Houston')).toBeInTheDocument()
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
    // Nothing carried over, so Continue stays disabled until a Dallas pick.
    expect(screen.getByRole('button', { name: /continue/i })).toBeDisabled()
  })

  it('lets you proceed from an already-answered question after going Back (no re-selection needed)', async () => {
    const user = userEvent.setup()
    render(<OnboardingFlow />)
    await pick(user, 'Houston')
    await user.click(screen.getByRole('button', { name: /back/i }))
    expect(screen.getByText('Which subregion are you in?')).toBeInTheDocument()
    const cta = screen.getByRole('button', { name: /continue/i })
    expect(cta).toBeEnabled()
    await user.click(cta)
    expect(screen.getByText('And your NeighborNet?')).toBeInTheDocument()
  })
})
