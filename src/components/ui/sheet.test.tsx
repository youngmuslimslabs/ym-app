import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Sheet, SheetContent, SheetDescription, SheetTitle } from './sheet'

function renderSheet(side: 'bottom' | 'right') {
  return render(
    <Sheet open>
      <SheetContent side={side}>
        <SheetTitle>Session</SheetTitle>
        <SheetDescription>Details</SheetDescription>
      </SheetContent>
    </Sheet>,
  )
}

const wavePath = () => screen.getByRole('dialog').querySelector('svg[viewBox="0 0 360 40"] path')

describe('SheetContent', () => {
  it('gives a bottom sheet a wave edge that is hidden from screen readers', () => {
    renderSheet('bottom')
    const path = wavePath()
    expect(path).not.toBeNull()
    expect(path?.closest('svg')).toHaveAttribute('aria-hidden', 'true')
  })

  it('keeps the wave inside the 360 by 40 box, so the curve is always smooth', () => {
    for (let i = 0; i < 25; i++) {
      const { unmount } = renderSheet('bottom')
      const d = wavePath()?.getAttribute('d') ?? ''
      const numbers = d.match(/\d+/g)?.map(Number) ?? []
      expect(numbers.length).toBeGreaterThan(10)
      // Each pair is x,y: x stays in 0..360 and y in 0..40.
      for (let n = 0; n < numbers.length; n += 2) {
        expect(numbers[n]).toBeLessThanOrEqual(360)
        expect(numbers[n + 1]).toBeLessThanOrEqual(40)
      }
      unmount()
    }
  })

  it('gives a side sheet no wave edge', () => {
    renderSheet('right')
    expect(wavePath()).toBeNull()
  })
})
