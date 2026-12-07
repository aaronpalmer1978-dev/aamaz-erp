export type ProductionLeadTimeUnit = 'minutes' | 'hours' | 'days'

const MINUTES_PER_UNIT: Record<ProductionLeadTimeUnit, bigint> = {
  minutes: 1n,
  hours: 60n,
  days: 1_440n,
}
const MAX_POSTGRES_INTEGER = 2_147_483_647n

export function toElapsedMinutes(value: string, unit: ProductionLeadTimeUnit): number | null {
  const text = value.trim()
  if (!text) return null
  if (!Object.hasOwn(MINUTES_PER_UNIT, unit)) throw new Error('Choose a supported duration unit.')
  if (text.length > 64 || !/^\d+(?:\.\d+)?$/.test(text)) {
    throw new Error('Enter a non-negative duration.')
  }

  const [wholeText, fractionText = ''] = text.split('.')
  const scale = 10n ** BigInt(fractionText.length)
  const fraction = fractionText ? BigInt(fractionText) : 0n
  const numerator = (BigInt(wholeText) * scale + fraction) * MINUTES_PER_UNIT[unit]
  if (numerator % scale !== 0n) throw new Error('Enter a duration that converts to whole minutes.')

  const minutes = numerator / scale
  if (minutes > MAX_POSTGRES_INTEGER) throw new Error('Duration exceeds the supported whole-minute range.')
  return Number(minutes)
}

export function formatElapsedMinutes(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) return 'Not set'
  if (!Number.isSafeInteger(minutes) || minutes < 0 || minutes > Number(MAX_POSTGRES_INTEGER)) {
    throw new Error('Stored production lead time is invalid.')
  }
  if (minutes === 0) return '0 min (no delay)'
  const exact = `${minutes.toLocaleString()} min`
  if (minutes % 1_440 === 0) return `${minutes / 1_440} ${minutes === 1_440 ? 'day' : 'days'} (${exact})`
  if (minutes % 60 === 0) return `${minutes / 60} ${minutes === 60 ? 'hour' : 'hours'} (${exact})`
  return exact
}
