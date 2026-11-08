export type StockBarcodeTemplate = {
  id: string
  name: string
  kind: 'custom' | 'sheet'
  labelWidthMm: number
  labelHeightMm: number
  pageWidthMm?: number
  pageHeightMm?: number
  columns?: number
  rows?: number
  topMarginMm?: number
  leftMarginMm?: number
  horizontalGapMm?: number
  verticalGapMm?: number
}

export const STOCK_BARCODE_TEMPLATES: StockBarcodeTemplate[]
export function isValidLabelDimensions(widthMm: number, heightMm: number): boolean
export function paginateStockLabels<T>(labels: T[], slotsPerSheet: number, firstPosition?: number): Array<Array<T | null>>
