import { useState } from 'react'
import './MarketEventCloseWorksheet.css'

type WorksheetLine = {
  id: string
  sku: string
  productName: string
  expectedQuantity: string
  enteredQuantity: string
  expectedAmount: string
  enteredAmount: string
}

const SYNTHETIC_FIXTURE: WorksheetLine[] = [
  { id: 'synthetic-dragon', sku: 'DRAGON-RED', productName: 'Dragon figurine · red', expectedQuantity: '3.000', enteredQuantity: '3.000', expectedAmount: '10.10', enteredAmount: '10.30' },
  { id: 'synthetic-stand', sku: 'STAND-BLK', productName: 'Display stand · black', expectedQuantity: '2.000', enteredQuantity: '1.000', expectedAmount: '8.05', enteredAmount: '8.00' },
]

function parseScaled(value: string, decimalPlaces: number): bigint | null {
  const normalized = value.trim()
  const pattern = new RegExp(`^\\d{1,12}(?:\\.\\d{1,${decimalPlaces}})?$`)
  if (!pattern.test(normalized)) return null
  const [whole, fraction = ''] = normalized.split('.')
  return BigInt(whole) * (10n ** BigInt(decimalPlaces)) + BigInt((fraction + '0'.repeat(decimalPlaces)).slice(0, decimalPlaces))
}

function formatDifference(value: bigint, decimalPlaces: number): string {
  const base = 10n ** BigInt(decimalPlaces)
  const magnitude = value < 0n ? -value : value
  const whole = magnitude / base
  const fraction = String(magnitude % base).padStart(decimalPlaces, '0')
  const sign = value < 0n ? '−' : value > 0n ? '+' : ''
  return decimalPlaces ? `${sign}${whole}.${fraction}` : `${sign}${whole}`
}

function freshFixture() {
  return SYNTHETIC_FIXTURE.map(line => ({ ...line }))
}

export default function MarketEventCloseWorksheet() {
  const [lines, setLines] = useState<WorksheetLine[]>(freshFixture)
  const comparisons = lines.map(line => {
    const expectedQuantity = parseScaled(line.expectedQuantity, 3)
    const enteredQuantity = parseScaled(line.enteredQuantity, 3)
    const expectedAmount = parseScaled(line.expectedAmount, 2)
    const enteredAmount = parseScaled(line.enteredAmount, 2)
    const valid = expectedQuantity !== null && enteredQuantity !== null && expectedAmount !== null && enteredAmount !== null
    return {
      valid,
      quantityDifference: valid ? enteredQuantity - expectedQuantity : null,
      amountDifference: valid ? enteredAmount - expectedAmount : null,
    }
  })
  const invalidLineCount = comparisons.filter(comparison => !comparison.valid).length
  const discrepancyCount = comparisons.reduce((count, comparison) => count
    + (comparison.quantityDifference !== null && comparison.quantityDifference !== 0n ? 1 : 0)
    + (comparison.amountDifference !== null && comparison.amountDifference !== 0n ? 1 : 0), 0)
  const discrepancyLineCount = comparisons.filter(comparison => comparison.quantityDifference !== null
    && comparison.amountDifference !== null
    && (comparison.quantityDifference !== 0n || comparison.amountDifference !== 0n)).length

  function updateLine(id: string, field: 'enteredQuantity' | 'enteredAmount', value: string) {
    setLines(current => current.map(line => line.id === id ? { ...line, [field]: value } : line))
  }

  return <section className="market-close-worksheet" aria-labelledby="market-close-worksheet-title">
    <div className="market-close-worksheet-heading">
      <div>
        <span className="market-close-worksheet-eyebrow">Synthetic · no-write</span>
        <h3 id="market-close-worksheet-title">Event-close comparison worksheet</h3>
        <p>Synthetic Sunday Market · sample figures only</p>
      </div>
      <button type="button" className="market-close-worksheet-reset" onClick={() => setLines(freshFixture())}>Reset worksheet</button>
    </div>
    <p className="market-close-worksheet-note" role="note">
      Compare sample expected counts and amounts with entered figures. Values are synthetic decimal examples; no currency, tax, tender, inventory or accounting meaning is inferred. This worksheet is not saved and does not close an event.
    </p>
    {invalidLineCount > 0
      ? <p className="market-close-worksheet-summary" role="alert">Enter valid counts and amounts on {invalidLineCount} line{invalidLineCount === 1 ? '' : 's'} to compare the worksheet.</p>
      : discrepancyCount > 0
        ? <p className="market-close-worksheet-summary has-discrepancies" role="status" aria-live="polite">{discrepancyCount} {discrepancyCount === 1 ? 'discrepancy' : 'discrepancies'} across {discrepancyLineCount} synthetic product line{discrepancyLineCount === 1 ? '' : 's'}.</p>
        : <p className="market-close-worksheet-summary" role="status" aria-live="polite">No discrepancies in the synthetic worksheet.</p>}
    <div className="market-close-worksheet-table-wrap">
      <table>
        <caption>Synthetic market close comparison</caption>
        <thead><tr><th scope="col">Product</th><th scope="col">Expected count</th><th scope="col">Entered count</th><th scope="col">Count discrepancy</th><th scope="col">Expected amount</th><th scope="col">Entered amount</th><th scope="col">Amount discrepancy</th></tr></thead>
        <tbody>{lines.map((line, index) => {
          const comparison = comparisons[index]
          const quantityInvalid = parseScaled(line.enteredQuantity, 3) === null
          const amountInvalid = parseScaled(line.enteredAmount, 2) === null
          return <tr key={line.id}>
            <th scope="row"><span>{line.sku}</span><small>{line.productName}</small></th>
            <td>{line.expectedQuantity}</td>
            <td><label className="market-close-worksheet-sr-only" htmlFor={`${line.id}-quantity`}>Entered count for {line.sku}</label>
              <input id={`${line.id}-quantity`} inputMode="decimal" value={line.enteredQuantity} aria-invalid={quantityInvalid}
                aria-describedby={quantityInvalid ? `${line.id}-quantity-help` : undefined} onChange={event => updateLine(line.id, 'enteredQuantity', event.target.value)} />
              {quantityInvalid && <span id={`${line.id}-quantity-help`} className="market-close-worksheet-error">Enter a non-negative count with up to 3 decimal places.</span>}
            </td>
            <td>{comparison.quantityDifference === null ? 'Unavailable' : comparison.quantityDifference === 0n ? 'Match' : formatDifference(comparison.quantityDifference, 3)}</td>
            <td>{line.expectedAmount}</td>
            <td><label className="market-close-worksheet-sr-only" htmlFor={`${line.id}-amount`}>Entered amount for {line.sku}</label>
              <input id={`${line.id}-amount`} inputMode="decimal" value={line.enteredAmount} aria-invalid={amountInvalid}
                aria-describedby={amountInvalid ? `${line.id}-amount-help` : undefined} onChange={event => updateLine(line.id, 'enteredAmount', event.target.value)} />
              {amountInvalid && <span id={`${line.id}-amount-help`} className="market-close-worksheet-error">Enter a non-negative amount with up to 2 decimal places.</span>}
            </td>
            <td>{comparison.amountDifference === null ? 'Unavailable' : comparison.amountDifference === 0n ? 'Match' : formatDifference(comparison.amountDifference, 2)}</td>
          </tr>
        })}</tbody>
      </table>
    </div>
  </section>
}
