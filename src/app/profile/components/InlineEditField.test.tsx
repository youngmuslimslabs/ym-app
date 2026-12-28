import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { InlineEditField, formatDateInput, parseDateInput } from './InlineEditField'

describe('InlineEditField — text commit behavior', () => {
  it('commits the typed value when focus leaves via the keyboard (Tab/blur)', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<InlineEditField type="text" label="Nickname" value="" onChange={onChange} />)

    // Enter edit mode
    await user.click(screen.getByRole('button', { name: /^add /i }))
    await user.type(screen.getByRole('textbox'), 'Zed')

    // Move focus away with the keyboard — this is the case that used to drop the edit
    await user.tab()

    expect(onChange).toHaveBeenCalledWith('Zed')
  })

  it('still commits on Enter (regression guard)', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<InlineEditField type="text" label="Nickname" value="" onChange={onChange} />)

    await user.click(screen.getByRole('button', { name: /^add /i }))
    await user.type(screen.getByRole('textbox'), 'Ali{Enter}')

    expect(onChange).toHaveBeenCalledWith('Ali')
  })

  it('does not commit an invalid value on blur and surfaces the error', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <InlineEditField
        type="text"
        label="Nickname"
        value=""
        onChange={onChange}
        validator={(v) => v.length >= 3}
        errorMessage="Too short"
      />
    )

    await user.click(screen.getByRole('button', { name: /^add /i }))
    await user.type(screen.getByRole('textbox'), 'Ze') // too short
    await user.tab()

    expect(onChange).not.toHaveBeenCalled()
    expect(screen.getByText('Too short')).toBeInTheDocument()
  })

  it('associates the label with the input so it is reachable by its accessible name', async () => {
    const user = userEvent.setup()
    render(<InlineEditField type="text" label="Nickname" value="" onChange={vi.fn()} />)

    await user.click(screen.getByRole('button', { name: /^add /i }))

    // getByLabelText resolves only when <Label htmlFor> is wired to the input id
    expect(screen.getByLabelText('Nickname')).toBe(screen.getByRole('textbox'))
  })

  it('does not commit when Escape is pressed (cancel)', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<InlineEditField type="text" label="Nickname" value="Original" onChange={onChange} />)

    await user.click(screen.getByRole('button', { name: /original/i }))
    await user.type(screen.getByRole('textbox'), 'X')
    await user.keyboard('{Escape}')

    expect(onChange).not.toHaveBeenCalled()
  })
})

describe('date field', () => {
  it('adds the slashes while the member types', () => {
    expect(formatDateInput('03142001')).toBe('03/14/2001')
    expect(formatDateInput('0314')).toBe('03/14')
    // One digit at a time, after the slashes that the field added.
    expect(formatDateInput('03/142')).toBe('03/14/2')
    expect(formatDateInput('03/14/2002')).toBe('03/14/2002')
    expect(formatDateInput('031')).toBe('03/1')
    // A digit put into a complete date does not move the year.
    expect(formatDateInput('033/14/2001')).toBe('03/14/2001')
    expect(formatDateInput('03/14/2001abc')).toBe('03/14/2001')
    expect(formatDateInput('3/14/2001')).toBe('03/14/2001')
    expect(formatDateInput('3/4/2001')).toBe('03/04/2001')
    expect(formatDateInput('3/')).toBe('03/')
  })

  it('accepts a real date in the past, and gives a reason for each other case', () => {
    expect(parseDateInput('03/14/2001').date?.getFullYear()).toBe(2001)
    expect(parseDateInput('').date).toBeUndefined()
    expect(parseDateInput('').error).toBeUndefined()
    expect(parseDateInput('02/30/2001').error).toBe('This date does not exist.')
    expect(parseDateInput('03/14').error).toBe('Enter the date as MM/DD/YYYY.')
    expect(parseDateInput('01/01/2999').error).toBe('Enter a date in the past.')
    expect(parseDateInput('', { required: true }).error).toBe('Enter your date of birth.')
    expect(parseDateInput(`01/01/${new Date().getFullYear() - 2}`).error).toMatch(/less than 10 years/)
  })

  it('saves a typed date of birth and keeps a wrong date open with its reason', async () => {
    const onChange = vi.fn()
    render(<InlineEditField type="date" label="Date of birth" value={undefined} onChange={onChange} />)
    fireEvent.click(screen.getByRole('button'))
    const input = screen.getByLabelText('Date of birth')
    fireEvent.change(input, { target: { value: '02302001' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(screen.getByRole('alert')).toHaveTextContent('This date does not exist.')
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.change(input, { target: { value: '03142001' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange.mock.calls[0][0].getDate()).toBe(14)
  })
})
