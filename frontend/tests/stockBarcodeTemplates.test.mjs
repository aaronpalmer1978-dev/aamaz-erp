import assert from 'node:assert/strict'
import test from 'node:test'
import { isValidLabelDimensions, paginateStockLabels, STOCK_BARCODE_TEMPLATES } from '../src/lib/stockBarcodeTemplates.js'

test('Avery L7160 preset matches the A4 label dimensions and grid', () => {
  const template = STOCK_BARCODE_TEMPLATES.find(item => item.id === 'avery-l7160')
  assert.ok(template)
  assert.equal(template.pageWidthMm, 210)
  assert.equal(template.pageHeightMm, 297)
  assert.equal(template.labelWidthMm, 63.5)
  assert.equal(template.labelHeightMm, 38.1)
  assert.equal(template.columns * template.rows, 21)
  assert.equal(template.leftMarginMm * 2 + template.columns * template.labelWidthMm + (template.columns - 1) * template.horizontalGapMm, template.pageWidthMm)
  assert.equal(template.topMarginMm * 2 + template.rows * template.labelHeightMm, template.pageHeightMm)
})

test('labels fill a sheet then continue on the next sheet', () => {
  const labels = Array.from({ length: 22 }, (_, index) => `label-${index + 1}`)
  const pages = paginateStockLabels(labels, 21)
  assert.equal(pages.length, 2)
  assert.deepEqual(pages[0].slice(0, 2), ['label-1', 'label-2'])
  assert.equal(pages[0][20], 'label-21')
  assert.equal(pages[1][0], 'label-22')
  assert.equal(pages[1].filter(Boolean).length, 1)
})

test('label dimensions accept fractional millimetres used by sheet templates', () => {
  assert.equal(isValidLabelDimensions(63.5, 38.1), true)
  assert.equal(isValidLabelDimensions(50, 30), true)
  assert.equal(isValidLabelDimensions(19.9, 30), false)
  assert.equal(isValidLabelDimensions(50, 70.1), false)
})

test('partly used sheets start at the chosen slot and preserve blanks', () => {
  const pages = paginateStockLabels(['label-a', 'label-b'], 21, 21)
  assert.equal(pages.length, 2)
  assert.equal(pages[0].filter(Boolean).length, 1)
  assert.equal(pages[0][20], 'label-a')
  assert.equal(pages[1][0], 'label-b')
})

test('sheet pagination rejects invalid capacity and first position', () => {
  assert.throws(() => paginateStockLabels([], 0), RangeError)
  assert.throws(() => paginateStockLabels([], 21, 22), RangeError)
})
