export function isCode128Sku(value) {
  return typeof value === 'string' && /^[\x20-\x7E]+$/.test(value)
}
