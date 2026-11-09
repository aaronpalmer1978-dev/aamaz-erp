import { effectiveDemoRate, listDemoProducts, type DemoRateVersion } from './demoStore.ts'

function scaled(value: unknown, places = 6): bigint {
  const text = String(value ?? '').trim()
  if (!/^\d+(?:\.\d+)?$/.test(text)) throw new Error('Enter a valid non-negative decimal amount.')
  const [whole, fraction = ''] = text.split('.')
  if (fraction.length > places) throw new Error(`Use no more than ${places} decimal places.`)
  return BigInt(whole) * 10n ** BigInt(places) + BigInt((fraction + '0'.repeat(places)).slice(0, places) || '0')
}

function roundedDivision(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) throw new Error('A positive divisor is required for this estimate.')
  return (numerator + denominator / 2n) / denominator
}

function formatScaled(value: bigint, places: number): string {
  const factor = 10n ** BigInt(places)
  return `${value / factor}.${String(value % factor).padStart(places, '0')}`
}

function today() {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

function calculate(payload: Record<string, unknown>, requireProduct: boolean) {
  const estimateDate = String(payload.estimate_date ?? today())
  const productId = String(payload.product_id ?? '')
  const product = listDemoProducts().find(row => row.id === productId)
  if (requireProduct && !product) throw new Error('Select an active product before estimating its price.')
  const units = Number(payload.units_per_batch)
  if (!Number.isSafeInteger(units) || units < 1) throw new Error('Finished units per batch must be a whole number above zero.')

  const materialLines = Array.isArray(payload.material_lines) ? payload.material_lines as Array<Record<string, unknown>> : []
  const otherLines = Array.isArray(payload.other_cost_lines) ? payload.other_cost_lines as Array<Record<string, unknown>> : []
  const six = 1_000_000n
  const selectedRates = new Map<DemoRateVersion['rate_key'], DemoRateVersion>()
  const rate = (key: DemoRateVersion['rate_key']) => {
    const selected = selectedRates.get(key) ?? effectiveDemoRate(key, estimateDate)
    if (!selected) throw new Error(`No synthetic cost rate is configured for ${key} on ${estimateDate}.`)
    selectedRates.set(key, selected)
    return selected
  }
  let materialMicros = 0n
  const usedRates = new Set<string>()
  for (const line of materialLines) {
    const key = String(line.rate_key ?? '')
    if (!key.startsWith('material.') || !['material.pla','material.petg','material.tpu','material.abs'].includes(key)) throw new Error('Choose a supported filament rate.')
    if (usedRates.has(key)) throw new Error('Use each filament type once per batch estimate.')
    usedRates.add(key)
    materialMicros += roundedDivision(scaled(line.grams_per_batch) * scaled(rate(key as DemoRateVersion['rate_key']).rate_value), 1000n * six)
  }

  const printMinutes = scaled(payload.print_minutes_per_batch ?? '0')
  let electricityMicros = 0n
  if (printMinutes > 0n) {
    const tariff = scaled(rate('electricity.tariff').rate_value)
    const power = scaled(rate('printer.power').rate_value)
    electricityMicros = roundedDivision(printMinutes * power * tariff, 60n * six * six)
  }

  const setupMinutes = scaled(payload.setup_labour_minutes_per_batch ?? '0')
  const unitMinutes = scaled(payload.labour_minutes_per_unit ?? '0')
  const totalLabourMinutes = setupMinutes + unitMinutes * BigInt(units)
  const labourMicros = totalLabourMinutes > 0n
    ? roundedDivision(totalLabourMinutes * scaled(rate('labour.hourly').rate_value), 60n * six)
    : 0n

  let otherMicros = 0n
  for (const line of otherLines) {
    const description = String(line.description ?? '').trim()
    const amountMicros = scaled(line.amount)
    if (!description || amountMicros <= 0n) throw new Error('Describe each optional cost and enter a positive amount.')
    otherMicros += amountMicros * (line.basis === 'per_unit' ? BigInt(units) : 1n)
  }

  const batchMicros = materialMicros + electricityMicros + labourMicros + otherMicros
  const unitCostMicros = roundedDivision(batchMicros, BigInt(units))
  const taxClass = String(payload.tax_class ?? 'taxable')
  const gstApplies = taxClass === 'taxable'
  const gstRateMicros = gstApplies ? scaled(rate('gst.taxable').rate_value) : 0n
  let priceExGstCents: bigint
  let gstCents: bigint
  let inclusiveCents: bigint
  let pricingPercentage: string | null = null
  const method = String(payload.pricing_method ?? 'manual')
  if (method === 'manual') {
    inclusiveCents = scaled(payload.manual_price_inclusive, 2)
    if (inclusiveCents <= 0n) throw new Error('Enter a GST-inclusive price above zero.')
    priceExGstCents = gstApplies
      ? roundedDivision(inclusiveCents * six, six + gstRateMicros)
      : inclusiveCents
    gstCents = inclusiveCents - priceExGstCents
  } else {
    const percentageTenThousandths = scaled(payload.pricing_percentage, 4)
    pricingPercentage = formatScaled(percentageTenThousandths, 4)
    if (unitCostMicros <= 0n) throw new Error('A positive estimated unit cost is required for a suggested price.')
    let numerator: bigint
    let denominator: bigint
    if (method === 'target_margin') {
      if (percentageTenThousandths >= 100n * 10_000n) throw new Error('Target gross margin must be less than 100%.')
      numerator = unitCostMicros * 1_000_000n
      denominator = 10_000n * (1_000_000n - percentageTenThousandths)
    } else if (method === 'markup') {
      numerator = unitCostMicros * (100n * 10_000n + percentageTenThousandths)
      denominator = 10_000n * 100n * 10_000n
    } else throw new Error('Choose target margin, markup or manual pricing.')
    priceExGstCents = roundedDivision(numerator, denominator)
    gstCents = gstApplies ? roundedDivision(priceExGstCents * gstRateMicros, six) : 0n
    inclusiveCents = priceExGstCents + gstCents
  }

  const rateSnapshot: Record<string, { id: string; rate_value: string; rate_unit: string; effective_on: string }> = {}
  for (const selected of selectedRates.values()) rateSnapshot[selected.rate_key] = {
    id: selected.id, rate_value: selected.rate_value, rate_unit: selected.rate_unit, effective_on: selected.effective_on,
  }

  return {
    estimate_date: estimateDate,
    ...(product ? { product: { id: product.id, sku: product.sku, product_name: product.product_name } } : {}),
    units_per_batch: units,
    material_cost_batch: formatScaled(materialMicros, 6),
    electricity_cost_batch: formatScaled(electricityMicros, 6),
    labour_cost_batch: formatScaled(labourMicros, 6),
    other_cost_batch: formatScaled(otherMicros, 6),
    batch_cost: formatScaled(batchMicros, 6),
    unit_cost: formatScaled(unitCostMicros, 6),
    pricing_method: method,
    pricing_percentage: pricingPercentage,
    tax_class: taxClass,
    gst_registered: true,
    gst_rate: formatScaled(gstRateMicros, 6),
    price_ex_gst: formatScaled(priceExGstCents, 2),
    gst_amount: formatScaled(gstCents, 2),
    price_inclusive: formatScaled(inclusiveCents, 2),
    rate_snapshot: rateSnapshot,
  }
}

export function calculateDemoCosting(payload: Record<string, unknown>) {
  return calculate(payload, true)
}

export function calculateDemoViabilityCosting(payload: Record<string, unknown>) {
  return calculate(payload, false)
}
