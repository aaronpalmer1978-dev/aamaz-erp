import assert from 'node:assert/strict'
import test from 'node:test'
import JsBarcode from 'jsbarcode'
import { isCode128Sku } from '../src/lib/stockBarcodes.js'

test('Code 128 encoding retains the exact synthetic product SKU as its payload', () => {
  const products = [
    { sku: 'SYN-00042', product_name: 'Synthetic Widget' },
    { sku: 'FIL-PLA-BLK-1KG', product_name: 'Synthetic PLA spool' },
    { sku: 'AAZ-01/BLUE', product_name: 'Synthetic variant' },
  ]

  for (const product of products) {
    assert.equal(isCode128Sku(product.sku), true)
    const generated = {}
    JsBarcode(generated, product.sku, { format: 'CODE128', displayValue: false })
    assert.equal(generated.encodings.length, 1)
    assert.equal(generated.encodings[0].text, product.sku)
    assert.match(generated.encodings[0].data, /^[01]+$/)
  }
})

test('labels reject SKUs that the Code 128 renderer truncates or cannot encode', () => {
  assert.equal(isCode128Sku('SKU-É'), false)
  assert.equal(isCode128Sku('SKU-🙂'), false)
  assert.equal(isCode128Sku(''), false)
})
