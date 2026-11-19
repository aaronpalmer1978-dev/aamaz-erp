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

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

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
    expect(screen.getByText(/No currency conversion, tax or rounding is applied/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Complete checkout' })).toBeNull()
    expect(calls.every(call => call.method === undefined || call.method === 'GET')).toBe(true)
  })

  it('removes items and cancellation resets the in-memory basket', async () => {
    const user = userEvent.setup()
    apiMock()
    render(<MarketCheckoutPreview business={tenantA} />)
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Product' }), 'product-a')
    await screen.findByText('Current price: 12.50')
    await user.click(screen.getByRole('button', { name: 'Add product' }))
    await user.click(screen.getByRole('button', { name: 'Remove Synthetic dragon' }))
    expect(screen.getByText('Your preview basket is empty.')).toBeTruthy()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Product' }), 'product-a')
    await screen.findByText('Current price: 12.50')
    await user.click(screen.getByRole('button', { name: 'Add product' }))
    await user.click(screen.getByRole('button', { name: 'Review preview' }))
    await user.click(screen.getByRole('button', { name: 'Cancel preview' }))
    expect(screen.getByText('Your preview basket is empty.')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Review preview' })).toBeNull()
    expect(screen.getByText('Preview cancelled. The basket has been cleared.')).toBeTruthy()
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
    await screen.findByText('Current price: 12.50')
    await user.click(screen.getByRole('button', { name: 'Add product' }))
    expect(screen.getByRole('spinbutton', { name: 'Quantity' })).toBeTruthy()
    view.rerender(<MarketCheckoutPreview business={tenantB} />)
    expect(await screen.findByRole('option', { name: 'B-1 · Synthetic stand' })).toBeTruthy()
    expect(screen.queryByText('A-1 · Synthetic dragon')).toBeNull()
    expect(screen.getByText('Your preview basket is empty.')).toBeTruthy()
    expect(fetchMock.mock.calls.every(([url]) => String(url).includes('tenant-a') || String(url).includes('tenant-b'))).toBe(true)
  })

  it('ignores an older tenant product response after switching context', async () => {
    let resolveTenantA!: (response: Response) => void
    vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: { access_token: 'synthetic-token' } }, error: null } as never)
    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/business/tenant-a/products?')) return new Promise<Response>(resolve => { resolveTenantA = resolve })
      if (url.includes('/business/tenant-b/products?')) return Promise.resolve(json({ products: [productB] }))
      return Promise.resolve(json({ price: { price_inclusive: '8.00' }, as_of: '2026-11-17' }))
    }))
    const view = render(<MarketCheckoutPreview business={tenantA} />)
    await waitFor(() => expect(resolveTenantA).toBeTypeOf('function'))
    view.rerender(<MarketCheckoutPreview business={tenantB} />)
    expect(await screen.findByRole('option', { name: 'B-1 · Synthetic stand' })).toBeTruthy()
    resolveTenantA(json({ products: [productA] }))
    await waitFor(() => expect(screen.queryByRole('option', { name: 'A-1 · Synthetic dragon' })).toBeNull())
    expect(screen.getByRole('option', { name: 'B-1 · Synthetic stand' })).toBeTruthy()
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
    expect(localStorage.length).toBe(0)
    expect(sessionStorage.length).toBe(0)
    expect(calls.every(call => call.method === undefined || call.method === 'GET')).toBe(true)
    expect(calls.some(call => /sales|stock|movement|payment|accounting|receipt/i.test(call.url))).toBe(false)
  })

  it('rejects empty, zero, negative and non-finite quantities before review', async () => {
    const user = userEvent.setup()
    apiMock()
    render(<MarketCheckoutPreview business={tenantA} />)
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Product' }), 'product-a')
    await user.click(await screen.findByRole('button', { name: 'Add product' }))
    const quantity = screen.getByRole('spinbutton', { name: 'Quantity' })
    const review = screen.getByRole('button', { name: 'Review preview' })

    for (const value of ['', '0', '-2', 'Infinity']) {
      await user.clear(quantity)
      if (value) await user.type(quantity, value)
      expect(quantity.getAttribute('aria-invalid')).toBe('true')
      expect(screen.getByText('Enter a valid positive decimal quantity.')).toBeTruthy()
      expect(review.hasAttribute('disabled')).toBe(true)
    }

    await user.clear(quantity)
    await user.type(quantity, '0.25')
    expect(quantity.getAttribute('aria-invalid')).toBe('false')
    expect(review.hasAttribute('disabled')).toBe(false)
    await user.click(review)
    expect(screen.getByText('Quantity: 0.25')).toBeTruthy()
  })

  it('rejects exponent-form quantities that cannot produce a subtotal before review', async () => {
    const user = userEvent.setup()
    const calls = apiMock()
    render(<MarketCheckoutPreview business={tenantA} />)
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Product' }), 'product-a')
    await screen.findByText('Current price: 12.50')
    await user.click(screen.getByRole('button', { name: 'Add product' }))

    const quantity = screen.getByRole('spinbutton', { name: 'Quantity' })
    await user.clear(quantity)
    await user.type(quantity, '1e3')

    expect((quantity as HTMLInputElement).value).toBe('1e3')
    expect(quantity.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText('Enter a valid positive decimal quantity.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Review preview' }).hasAttribute('disabled')).toBe(true)
    expect(screen.getByText('Line subtotal preview: Unavailable for these values')).toBeTruthy()
    expect(calls.every(call => call.method === undefined || call.method === 'GET')).toBe(true)
    expect(calls.some(call => /sales|stock|movement|payment|accounting|receipt/i.test(call.url))).toBe(false)
  })

  it('allows retrying failed product and current-price reads without writes', async () => {
    const user = userEvent.setup()
    vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: { access_token: 'synthetic-token' } }, error: null } as never)
    let productAttempts = 0
    let priceAttempts = 0
    const calls: Array<{ url: string; method?: string }> = []
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      calls.push({ url, method: init?.method })
      if (url.includes('/products?')) return ++productAttempts === 1
        ? json({ detail: 'Product read unavailable' }, 503) : json({ products: [productA] })
      if (url.includes('/pricing/current')) return ++priceAttempts === 1
        ? json({ detail: 'Price read unavailable' }, 503) : json({ price: { price_inclusive: '12.50' } })
      return json({ detail: 'Unexpected request' }, 404)
    }))

    render(<MarketCheckoutPreview business={tenantA} />)
    expect(await screen.findByText('Product read unavailable')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Retry product loading' }))
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Product' }), 'product-a')
    expect(await screen.findByText('Price read unavailable')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Retry current price' }))
    expect(await screen.findByText('Current price: 12.50')).toBeTruthy()
    expect(calls.every(call => call.method === undefined || call.method === 'GET')).toBe(true)
    expect(calls.some(call => /sales|stock|movement|payment|accounting|receipt/i.test(call.url))).toBe(false)
  })

  it('invalidates cached price on reselect and cancellation until a fresh read succeeds', async () => {
    const user = userEvent.setup()
    vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: { access_token: 'synthetic-token' } }, error: null } as never)
    let priceAttempts = 0
    let resolveSecondPrice!: (response: Response) => void
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/products?')) return json({ products: [productA] })
      if (url.includes('/pricing/current')) {
        priceAttempts += 1
        if (priceAttempts === 1) return json({ price: { price_inclusive: '12.50' } })
        if (priceAttempts === 2) return new Promise<Response>(resolve => { resolveSecondPrice = resolve })
        return json({ detail: 'Fresh price unavailable' }, 503)
      }
      return json({ detail: 'Unexpected request' }, 404)
    }))

    render(<MarketCheckoutPreview business={tenantA} />)
    const picker = await screen.findByRole('combobox', { name: 'Product' })
    const addButton = screen.getByRole('button', { name: 'Add product' })

    await user.selectOptions(picker, 'product-a')
    expect(await screen.findByText('Current price: 12.50')).toBeTruthy()

    await user.selectOptions(picker, '')
    await user.selectOptions(picker, 'product-a')
    expect(await screen.findByText('Loading current price…')).toBeTruthy()
    expect(addButton.hasAttribute('disabled')).toBe(true)
    await waitFor(() => expect(resolveSecondPrice).toBeTypeOf('function'))
    resolveSecondPrice(json({ price: { price_inclusive: '14.00' } }))
    expect(await screen.findByText('Current price: 14.00')).toBeTruthy()
    await user.click(addButton)
    await user.click(screen.getByRole('button', { name: 'Cancel preview' }))

    await user.selectOptions(screen.getByRole('combobox', { name: 'Product' }), 'product-a')
    expect(await screen.findByText('Fresh price unavailable')).toBeTruthy()
    expect(screen.queryByText('Current price: 14.00')).toBeNull()
    expect(addButton.hasAttribute('disabled')).toBe(true)
    expect(priceAttempts).toBe(3)
  })

  it('searches products and shows exact synthetic line subtotals and a non-binding review total', async () => {
    const user = userEvent.setup()
    vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: { access_token: 'synthetic-token' } }, error: null } as never)
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/products?')) return json({ products: [productA, productB] })
      if (url.includes('/product-a/pricing/current')) return json({ price: { price_inclusive: '12.50' } })
      if (url.includes('/product-b/pricing/current')) return json({ price: { price_inclusive: '8.00' } })
      return json({ detail: 'Unexpected request' }, 404)
    }))

    render(<MarketCheckoutPreview business={tenantA} />)
    const picker = await screen.findByRole('combobox', { name: 'Product' })
    await user.selectOptions(picker, 'product-a')
    await screen.findByText('Current price: 12.50')
    await user.click(screen.getByRole('button', { name: 'Add product' }))
    await user.clear(screen.getByRole('spinbutton', { name: 'Quantity' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Quantity' }), '2')

    const search = screen.getByRole('searchbox', { name: 'Find a product' })
    await user.type(search, 'stand')
    expect(screen.getByRole('option', { name: 'B-1 · Synthetic stand' })).toBeTruthy()
    expect(screen.getByRole('option', { name: 'A-1 · Synthetic dragon (selected)' })).toBeTruthy()
    expect((picker as HTMLSelectElement).value).toBe('product-a')
    await user.selectOptions(picker, 'product-b')
    await screen.findByText('Current price: 8.00')
    await user.click(screen.getByRole('button', { name: 'Add product' }))
    const quantities = screen.getAllByRole('spinbutton', { name: 'Quantity' })
    await user.clear(quantities[1])
    await user.type(quantities[1], '.25')
    await user.click(screen.getByRole('button', { name: 'Review preview' }))

    expect(screen.getByText('Line subtotal preview: 25')).toBeTruthy()
    expect(screen.getByText('Line subtotal preview: 2')).toBeTruthy()
    expect(screen.getByText('Non-binding preview total: 27')).toBeTruthy()
    expect(screen.getByText(/No currency conversion, tax or rounding is applied/)).toBeTruthy()
    expect(screen.queryByText(/\$|AUD|GST/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Complete checkout' })).toBeNull()
  })

  it('does not invent a subtotal or total when the current-price API returns no price', async () => {
    const user = userEvent.setup()
    vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: { access_token: 'synthetic-token' } }, error: null } as never)
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => String(input).includes('/products?')
      ? json({ products: [productA] }) : json({ price: null, as_of: '2026-11-18' })))

    render(<MarketCheckoutPreview business={tenantA} />)
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Product' }), 'product-a')
    expect(await screen.findByText('No current price is available for this product.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Add product' }).hasAttribute('disabled')).toBe(true)
    expect(screen.getByText('Your preview basket is empty.')).toBeTruthy()
    expect(screen.queryByText(/Non-binding preview total/)).toBeNull()
  })

  it('keeps the selected product price current when an earlier price GET resolves late', async () => {
    const user = userEvent.setup()
    vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: { access_token: 'synthetic-token' } }, error: null } as never)
    let resolveProductAPrice!: (response: Response) => void
    const calls: Array<{ url: string; method?: string }> = []
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      calls.push({ url, method: init?.method })
      if (url.includes('/products?')) return json({ products: [productA, productB] })
      if (url.includes('/product-a/pricing/current')) return new Promise<Response>(resolve => { resolveProductAPrice = resolve })
      if (url.includes('/product-b/pricing/current')) return json({ price: { price_inclusive: '8.00' } })
      return json({ detail: 'Unexpected request' }, 404)
    }))

    render(<MarketCheckoutPreview business={tenantA} />)
    const picker = await screen.findByRole('combobox', { name: 'Product' })
    await user.selectOptions(picker, 'product-a')
    await waitFor(() => expect(resolveProductAPrice).toBeTypeOf('function'))
    await user.selectOptions(picker, 'product-b')
    expect(await screen.findByText('Current price: 8.00')).toBeTruthy()
    resolveProductAPrice(json({ price: { price_inclusive: '99.00' } }))
    await waitFor(() => expect(screen.queryByText('Current price: 99.00')).toBeNull())
    expect(screen.getByText('Current price: 8.00')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Add product' }))
    expect(screen.getAllByText('Current price: 8.00')).toHaveLength(2)
    expect(screen.queryByText('Current price: 99.00')).toBeNull()
    expect(calls.every(call => call.method === undefined || call.method === 'GET')).toBe(true)
    expect(calls.some(call => /sales|stock|movement|payment|accounting|receipt/i.test(call.url))).toBe(false)
  })

  it('does not calculate a subtotal from malformed price data and keeps preview writes disabled', async () => {
    const user = userEvent.setup()
    vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: { access_token: 'synthetic-token' } }, error: null } as never)
    const calls: Array<{ url: string; method?: string }> = []
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      calls.push({ url, method: init?.method })
      if (url.includes('/products?')) return json({ products: [productA] })
      if (url.includes('/pricing/current')) return json({ price: { price_inclusive: '1e3' } })
      return json({ detail: 'Unexpected request' }, 404)
    }))

    render(<MarketCheckoutPreview business={tenantA} />)
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Product' }), 'product-a')
    expect(await screen.findByText('Current price: 1e3')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Add product' }))
    expect(screen.getByText('Line subtotal preview: Unavailable for these values')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Review preview' }))
    expect(screen.getByText('Non-binding preview total: Unavailable for these values')).toBeTruthy()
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

