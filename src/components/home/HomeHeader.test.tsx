import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { HomeHeader, formatConferenceDateRange } from './HomeHeader'

const conference = {
  conferenceId: 'conf-123',
  name: 'YM Annual Conference 2026',
  startDate: '2026-04-30',
  endDate: '2026-05-02',
  isLive: false,
  location: 'Houston, Texas',
  timezone: 'America/Chicago',
}

describe('formatConferenceDateRange', () => {
  it('renders a single date when start === end', () => {
    expect(formatConferenceDateRange('2026-05-02', '2026-05-02')).toBe('May 2')
  })

  it('omits the second month name when same month + same year', () => {
    expect(formatConferenceDateRange('2026-05-01', '2026-05-03')).toBe('May 1 – 3')
  })

  it('repeats the month name when crossing months or years', () => {
    expect(formatConferenceDateRange('2026-04-30', '2026-05-02')).toBe('April 30 – May 2')
    expect(formatConferenceDateRange('2026-12-30', '2027-01-02')).toBe('December 30 – January 2')
  })
})

describe('HomeHeader', () => {
  it('leads with the conference when there is one, with a link to its schedule', () => {
    render(<HomeHeader conference={conference} neighborNetName="Cinco Ranch" subregionName="Katy" roles={[]} />)
    expect(screen.getByRole('heading', { level: 1, name: 'YM Annual Conference 2026' })).toBeInTheDocument()
    expect(screen.getByText('April 30 – May 2')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open the schedule' })).toHaveAttribute('href', '/conferences/conf-123')
  })

  it('shows the place, and how many sessions the member signed up for', () => {
    render(<HomeHeader conference={conference} signedUpCount={2} neighborNetName={null} subregionName={null} roles={[]} />)
    expect(screen.getByText('Houston, Texas')).toBeInTheDocument()
    expect(screen.getByText('You are signed up for 2 sessions')).toBeInTheDocument()
  })

  it('asks the member to choose sessions when there is no sign-up', () => {
    render(<HomeHeader conference={conference} signedUpCount={0} neighborNetName={null} subregionName={null} roles={[]} />)
    expect(screen.getByText('You are not signed up for a session yet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Choose your sessions' })).toBeInTheDocument()
  })

  it('says nothing about sign-ups when the count is not known', () => {
    render(<HomeHeader conference={conference} neighborNetName={null} subregionName={null} roles={[]} />)
    expect(screen.queryByText(/signed up/)).toBeNull()
  })

  it('says "Live now" while the conference is in progress', () => {
    render(<HomeHeader conference={{ ...conference, isLive: true }} neighborNetName={null} subregionName={null} roles={[]} />)
    expect(screen.getByText(/Live now/)).toBeInTheDocument()
  })

  it('leads with the NeighborNet when there is no conference', () => {
    render(<HomeHeader conference={null} neighborNetName="Cinco Ranch" subregionName="Katy" roles={['Core Team Member']} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Cinco Ranch' })).toBeInTheDocument()
    expect(screen.getByText('NeighborNet in Katy')).toBeInTheDocument()
    expect(screen.getByText('Core Team Member')).toBeInTheDocument()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('shows the subregion for a member placed at subregion level', () => {
    render(<HomeHeader conference={null} neighborNetName={null} subregionName="Katy" roles={[]} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Katy' })).toBeInTheDocument()
    expect(screen.getByText('Your subregion. No NeighborNet yet.')).toBeInTheDocument()
  })

  it('says so when the member has no NeighborNet and no subregion', () => {
    render(<HomeHeader conference={null} neighborNetName={null} subregionName={null} roles={[]} />)
    expect(screen.getByRole('heading', { level: 1, name: 'No NeighborNet yet' })).toBeInTheDocument()
  })
})
