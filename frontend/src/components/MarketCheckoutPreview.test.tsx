import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MarketCheckoutPreview from './MarketCheckoutPreview'
import { supabase } from '../lib/supabase'

vi.mock('../lib/supabase', () => ({ supabase: { auth: { getSession: vi.fn() } } }))

const tenantA = { id: 'tenant-a', name: 'AAMAZ Demo', role: 'staff', email: 'a@example.test' }
const tenantB = { id: 'tenant-b', name: 'Smiddy Demo', role: 'staff', email: 'b@example.test' }
const productA = { id: 'product-a', sku: 'A-1', product_name: 'Synthetic dragon', base_unit: 'each', is_active: true }
const productB = { id: 'product-b', sku: 'B-1', product_name: 'Synthetic stand', base_unit: 'each', is_active: true }

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })
}

function apiMock(products = [productA], price = { price_inclusive: '12.50', effective_on: '2026-11-17' }) {
  vi.mocked(supabase.auth.getSession).mockResolvedValue({
    data: { session: { access_token: 'synthetic-token' } }, error: null,
  } as never)
  const calls: Array<{ url: string; method: string | undefined }> = []
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    calls.push({ url, method: init?.method })
    if (url.includes('/products?')) return json({ products })
    if (url.includes('/pricing/current')) return json({ price, as_of: '2026-11-17' })
    return json({ detail: 'unexpected request' }, 404)
  }))
  return calls
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.resetModules() })

beforeEach(() => {
  vi.mocked(supabase.auth.getSession).mockReset()
})

describe('MarketCheckoutPreview', () => {
  it('loads tenant products/current prices and supports selection, quantity edits, removal and review', async () => {
    const user = userEvent.setup()
    const calls = apiMock([productA, productB])
    render(<MarketCheckoutPreview business={tenantA} />)

    const picker = await screen.findByRole('combobox', { name: 'Product' })
    await user.selectOptions(picker, 'product-a')
    expect(await screen.findByText('Current price: 12.50')).toBeTruthy()
    expect(calls.some(call => call.url.includes('/pricing/current') && call.method === 'GET')).toBe(true)
    expect((fetch as ReturnType<typeof vi.fn>).mock.calls.every(([, init]) => init?.method === 'GET')).toBe(true)

    await user.click(screen.getByRole('button', { name: 'Add product' }))
    const quantity = screen.getByRole('spinbutton', { name: 'Quantity' })
    await user.clear(quantity)
    await user.type(quantity, '2')
    expect((quantity as HTMLInputElement).value).toBe('2')
    await user.click(screen.getByRole('button', { name: 'Review preview' }))
    expect(screen.getByRole('heading', { name: 'Review preview' })).toBeTruthy()
    expect(screen.getByText('Quantity: 2')).toBeTruthy()
    expect(screen.getByText(/No tax or total is calculated/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Complete checkout' })).toBeNull()
    expect(calls.every(call => call.method === undefined || call.method === 'GET')).toBe(true)
  })

  it('removes items and cancellation resets the in-memory basket', async () => {
    const user = userEvent.setup()
    apiMock()
    render(<MarketCheckoutPreview business={tenantA} />)
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Product' }), 'product-a')
    await user.click(screen.getByRole('button', { name: 'Add product' }))
    await user.click(screen.getByRole('button', { name: 'Remove Synthetic dragon' }))
    expect(screen.getByText('Your preview basket is empty.')).toBeTruthy()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Product' }), 'product-a')
    await user.click(screen.getByRole('button', { name: 'Add product' }))
    await user.click(screen.getByRole('button', { name: 'Review preview' }))
    await user.click(screen.getByRole('button', { name: 'Cancel preview' }))
    expect(screen.getByText('Your preview basket is empty.')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Review preview' })).toBeNull()
  })

  it.each(['', '0', '-1'])('blocks review for invalid quantity "%s"', async value => {
    const user = userEvent.setup()
    apiMock()
    render(<MarketCheckoutPreview business={tenantA} />)
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Product' }), 'product-a')
    await user.click(screen.getByRole('button', { name: 'Add product' }))
    const quantity = screen.getByRole('spinbutton', { name: 'Quantity' })
    await user.clear(quantity)
    if (value) await user.type(quantity, value)

    expect(quantity.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByRole('alert').textContent).toContain('greater than zero')
    expect(screen.getByRole('button', { name: 'Review preview' }).hasAttribute('disabled')).toBe(true)

    await user.clear(quantity)
    await user.type(quantity, '2')
    expect(screen.getByRole('button', { name: 'Review preview' }).hasAttribute('disabled')).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Review preview' }))
    expect(screen.getByRole('heading', { name: 'Review preview' })).toBeTruthy()
  })

  it('does not mount the authenticated product preview in offline demo mode', async () => {
    vi.stubEnv('VITE_DEMO_MODE', 'true')
    vi.resetModules()
    const { default: MarketPOS } = await import('./MarketPOS')
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    render(<MarketPOS business={tenantA} />)

    expect(screen.queryByRole('heading', { name: 'Checkout preview' })).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('clears tenant A basket and product selection when context switches to tenant B', async () => {
    const user = userEvent.setup()
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/business/tenant-a/products?')) return json({ products: [productA] })
      if (url.includes('/business/tenant-a/products/product-a/pricing/current')) return json({ price: { price_inclusive: '12.50' } })
      if (url.includes('/business/tenant-b/products?')) return json({ products: [productB] })
      if (url.includes('/business/tenant-b/products/product-b/pricing/current')) return json({ price: { price_inclusive: '8.00' } })
      return json({ detail: 'unexpected request' }, 404)
    })
    vi.stubGlobal('fetch', fetchMock)
    vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: { access_token: 'synthetic-token' } }, error: null } as never)
    const view = render(<MarketCheckoutPreview business={tenantA} />)
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Product' }), 'product-a')
    await user.click(screen.getByRole('button', { name: 'Add product' }))
    view.rerender(<MarketCheckoutPreview business={tenantB} />)
    expect(await screen.findByRole('option', { name: 'B-1 · Synthetic stand' })).toBeTruthy()
    expect(screen.queryByText('A-1 · Synthetic dragon')).toBeNull()
    expect(screen.getByText('Your preview basket is empty.')).toBeTruthy()
    expect(fetchMock.mock.calls.every(([url]) => String(url).includes('tenant-a') || String(url).includes('tenant-b'))).toBe(true)
  })

  it('shows product-list and current-price read failures', async () => {
    vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: { access_token: 'synthetic-token' } }, error: null } as never)
    vi.stubGlobal('fetch', vi.fn(async () => json({ detail: 'Synthetic read failure' }, 503)))
    const { unmount } = render(<MarketCheckoutPreview business={tenantA} />)
    expect(await screen.findByRole('alert')).toBeTruthy()
    unmount()

    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => String(input).includes('/products?')
      ? json({ products: [productA] }) : json({ detail: 'Price read failed' }, 503)))
    render(<MarketCheckoutPreview business={tenantA} />)
    await userEvent.setup().selectOptions(await screen.findByRole('combobox', { name: 'Product' }), 'product-a')
    expect(await screen.findByText('Price read failed')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Add product' }).hasAttribute('disabled')).toBe(true)
  })

  it('supports keyboard selection and action and performs no browser storage writes or API writes', async () => {
    const calls = apiMock()
    const storageWrite = vi.spyOn(Storage.prototype, 'setItem')
    render(<MarketCheckoutPreview business={tenantA} />)
    await screen.findByRole('combobox', { name: 'Product' })
    const picker = screen.getByRole('combobox', { name: 'Product' })
    picker.focus()
    await userEvent.setup().selectOptions(picker, 'product-a')
    const addButton = screen.getByRole('button', { name: 'Add product' })
    addButton.focus()
    await userEvent.setup().keyboard('{Enter}')
    expect(await screen.findByRole('spinbutton', { name: 'Quantity' })).toBeTruthy()
    expect(storageWrite).not.toHaveBeenCalled()
    expect(calls.every(call => call.method === undefined || call.method === 'GET')).toBe(true)
    expect(calls.some(call => /sales|stock|movement|payment|accounting|receipt/i.test(call.url))).toBe(false)
  })

  it('renders loading and empty states accessibly', async () => {
    let resolveFetch!: (response: Response) => void
    vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: { access_token: 'synthetic-token' } }, error: null } as never)
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(resolve => { resolveFetch = resolve })))
    render(<MarketCheckoutPreview business={tenantA} />)
    expect(screen.getByText('Loading products and current prices…')).toBeTruthy()
    await waitFor(() => expect(resolveFetch).toBeTypeOf('function'))
    resolveFetch(json({ products: [] }))
    expect(await screen.findByText('No active products are available for preview.')).toBeTruthy()
  })
})
