export async function saveDraftThenRefresh<T>(
  saveDraft: () => Promise<T>,
  refreshDrafts: () => Promise<unknown>,
): Promise<{ result: T; refreshed: boolean }> {
  const result = await saveDraft()
  try {
    await refreshDrafts()
    return { result, refreshed: true }
  } catch {
    return { result, refreshed: false }
  }
}

/** Keep procurement quantity previews exact without converting through JS floats. */
export function decimalProduct(left: string, right: string): string {
  const [leftWhole, leftFraction = ''] = left.split('.')
  const [rightWhole, rightFraction = ''] = right.split('.')
  const value = BigInt(`${leftWhole}${leftFraction}`) * BigInt(`${rightWhole}${rightFraction}`)
  const scale = leftFraction.length + rightFraction.length
  if (scale === 0) return value.toString()
  const digits = value.toString().padStart(scale + 1, '0')
  const whole = digits.slice(0, -scale)
  const fraction = digits.slice(-scale).replace(/0+$/, '')
  return fraction ? `${whole}.${fraction}` : whole
}

/** Mirrors the existing draft form's positive-quantity validation exactly. */
export function isPositiveProcurementQuantity(value: string): boolean {
  return /^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/.test(value)
    && !/^0(?:\.0{1,6})?$/.test(value)
}
