export function parseCsv(source: string, maximumRows = 2001): string[][] {
  const input = source.replace(/^\uFEFF/, '')
  if (input.length > 2_000_000) throw new Error('CSV files must be 2 MB or smaller.')
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false

  for (let index = 0; index < input.length; index += 1) {
    const character = input[index]
    if (quoted) {
      if (character === '"' && input[index + 1] === '"') {
        field += '"'
        index += 1
      } else if (character === '"') quoted = false
      else field += character
      continue
    }
    if (character === '"' && field.length === 0) quoted = true
    else if (character === ',') { row.push(field); field = '' }
    else if (character === '\n' || character === '\r') {
      if (character === '\r' && input[index + 1] === '\n') index += 1
      row.push(field)
      if (row.some(value => value.trim() !== '')) rows.push(row)
      row = []
      field = ''
      if (rows.length > maximumRows) throw new Error(`CSV files may contain at most ${maximumRows - 1} data rows.`)
    } else field += character
  }
  if (quoted) throw new Error('CSV contains an unclosed quoted field.')
  if (field.length || row.length) {
    row.push(field)
    if (row.some(value => value.trim() !== '')) rows.push(row)
  }
  if (rows.length > maximumRows) throw new Error(`CSV files may contain at most ${maximumRows - 1} data rows.`)
  if (!rows.length) throw new Error('The CSV file is empty.')
  return rows
}

export type ProductImportColumnMap = { sku: number; product_name: number; legacy_sku: number; category: number }
export type ImportedProduct = {
  sku: string; product_name: string; legacy_sku: string; category: string
  description: string; sub_category: string; base_unit: string; track_stock: false
}
export type ProductImportCandidate = {
  rowNumber: number; payload: ImportedProduct; state: 'ready' | 'invalid' | 'duplicate'; reason: string
}

export function buildProductImportCandidates(
  rows: string[][],
  columns: ProductImportColumnMap,
  existingSkus: Iterable<string>,
): ProductImportCandidate[] {
  const alreadyExists = new Set([...existingSkus].map(sku => sku.trim().toLocaleUpperCase()))
  const seen = new Set<string>()
  return rows.map((row, index) => {
    const value = (column: number) => column >= 0 ? (row[column] ?? '').trim() : ''
    const sku = value(columns.sku).toLocaleUpperCase()
    const productName = value(columns.product_name)
    const payload: ImportedProduct = {
      sku, legacy_sku: value(columns.legacy_sku), product_name: productName,
      description: '', category: value(columns.category), sub_category: '', base_unit: '', track_stock: false,
    }
    let state: ProductImportCandidate['state'] = 'ready'
    let reason = 'Ready to create'
    if (!sku || !productName) { state = 'invalid'; reason = 'SKU and product name are required' }
    else if (alreadyExists.has(sku)) { state = 'duplicate'; reason = 'SKU already exists; review manually' }
    else if (seen.has(sku)) { state = 'duplicate'; reason = 'Duplicate SKU in this file; review manually' }
    else seen.add(sku)
    return { rowNumber: index + 2, payload, state, reason }
  })
}
