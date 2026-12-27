import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { StatsStrip } from './StatsStrip'

describe('StatsStrip', () => {
  it('pairs each number with its label', () => {
    render(<StatsStrip stats={[{ label: 'Active members', value: 1280 }, { label: 'NeighborNets', value: 118 }]} />)
    expect(screen.getByText('Active members')).toBeInTheDocument()
    expect(screen.getByText('1,280')).toBeInTheDocument()
    expect(screen.getByText('118')).toBeInTheDocument()
  })

  it('shows a real zero', () => {
    render(<StatsStrip stats={[{ label: 'New this week', value: 0 }]} />)
    expect(screen.getByText('0')).toBeInTheDocument()
  })
})
