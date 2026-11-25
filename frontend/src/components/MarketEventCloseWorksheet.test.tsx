import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import MarketEventCloseWorksheet from './MarketEventCloseWorksheet'

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('MarketEventCloseWorksheet', () => {
  it('compares synthetic counts and exact decimal amounts, and clears discrepancies in memory', async () => {
    const user = userEvent.setup()
    const fetchMock = vi.fn()
    const storageWrite = vi.spyOn(Storage.prototype, 'setItem')
    vi.stubGlobal('fetch', fetchMock)
    render(<MarketEventCloseWorksheet />)

    expect(screen.getByText('3 discrepancies across 2 synthetic product lines.')).toBeTruthy()
    expect(screen.getByText('+0.20')).toBeTruthy()
    expect(screen.getByText('−1.000')).toBeTruthy()
    expect(screen.getByText('−0.05')).toBeTruthy()

    await user.clear(screen.getByRole('textbox', { name: 'Entered amount for DRAGON-RED' }))
    await user.type(screen.getByRole('textbox', { name: 'Entered amount for DRAGON-RED' }), '10.10')
    await user.clear(screen.getByRole('textbox', { name: 'Entered count for STAND-BLK' }))
    await user.type(screen.getByRole('textbox', { name: 'Entered count for STAND-BLK' }), '2.000')
    await user.clear(screen.getByRole('textbox', { name: 'Entered amount for STAND-BLK' }))
    await user.type(screen.getByRole('textbox', { name: 'Entered amount for STAND-BLK' }), '8.05')

    expect(screen.getByRole('status').textContent).toBe('No discrepancies in the synthetic worksheet.')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(storageWrite).not.toHaveBeenCalled()
    expect(localStorage.length).toBe(0)
    expect(sessionStorage.length).toBe(0)
  })

  it('rejects unsupported precision and resets only the in-memory worksheet', async () => {
    const user = userEvent.setup()
    render(<MarketEventCloseWorksheet />)
    const quantity = screen.getByRole('textbox', { name: 'Entered count for DRAGON-RED' })
    const amount = screen.getByRole('textbox', { name: 'Entered amount for DRAGON-RED' })

    await user.clear(quantity)
    await user.type(quantity, '1e3')
    await user.clear(amount)
    await user.type(amount, '10.105')
    expect(quantity.getAttribute('aria-invalid')).toBe('true')
    expect(amount.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByRole('alert').textContent).toContain('Enter valid counts and amounts')

    await user.click(screen.getByRole('button', { name: 'Reset worksheet' }))
    expect((screen.getByRole('textbox', { name: 'Entered count for DRAGON-RED' }) as HTMLInputElement).value).toBe('3.000')
    expect((screen.getByRole('textbox', { name: 'Entered amount for DRAGON-RED' }) as HTMLInputElement).value).toBe('10.30')
    expect(screen.getByText('3 discrepancies across 2 synthetic product lines.')).toBeTruthy()
  })
})
