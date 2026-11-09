export const STOCK_BARCODE_TEMPLATES = [
  {
    id: 'custom',
    name: 'Custom / single labels',
    kind: 'custom',
    labelWidthMm: 50,
    labelHeightMm: 30,
  },
  {
    id: 'avery-l7160',
    name: 'A4 · Avery L7160 or compatible (21 per sheet)',
    kind: 'sheet',
    pageWidthMm: 210,
    pageHeightMm: 297,
    labelWidthMm: 63.5,
    labelHeightMm: 38.1,
    columns: 3,
    rows: 7,
    topMarginMm: 15.15,
    leftMarginMm: 7.25,
    horizontalGapMm: 2.5,
    verticalGapMm: 0,
  },
]

export function isValidLabelDimensions(widthMm, heightMm) {
  return Number.isFinite(widthMm) && widthMm >= 20 && widthMm <= 100
    && Number.isFinite(heightMm) && heightMm >= 15 && heightMm <= 70
}

export function paginateStockLabels(labels, slotsPerSheet, firstPosition = 1) {
  if (!Array.isArray(labels)) throw new TypeError('Labels must be an array.')
  if (!Number.isInteger(slotsPerSheet) || slotsPerSheet < 1) {
    throw new RangeError('Slots per sheet must be a positive whole number.')
  }
  if (!Number.isInteger(firstPosition) || firstPosition < 1 || firstPosition > slotsPerSheet) {
    throw new RangeError('First label position must be within the sheet.')
  }

  const pages = []
  const firstSlot = firstPosition - 1
  labels.forEach((label, index) => {
    const absoluteSlot = firstSlot + index
    const pageIndex = Math.floor(absoluteSlot / slotsPerSheet)
    const slotIndex = absoluteSlot % slotsPerSheet
    pages[pageIndex] ??= Array.from({ length: slotsPerSheet }, () => null)
    pages[pageIndex][slotIndex] = label
  })
  return pages
}
