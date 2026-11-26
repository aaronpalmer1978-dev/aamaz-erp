import assert from 'node:assert/strict'
import test from 'node:test'
import {
  MASTER_DATA_PAGE_SIZE,
  buildMasterDataPageParams,
  nextPageOffset,
  pageNumber,
  previousPageOffset,
} from '../src/lib/masterDataPaging.ts'

test('master data query keeps search and tenant-owned status with bounded page coordinates', () => {
  const params = buildMasterDataPageParams('  SYN  ', true, 200)
  assert.equal(params.get('q'), 'SYN')
  assert.equal(params.get('include_inactive'), 'true')
  assert.equal(params.get('limit'), '100')
  assert.equal(params.get('offset'), '200')
})

test('master data pagination advances only when another page exists', () => {
  assert.equal(MASTER_DATA_PAGE_SIZE, 100)
  assert.equal(pageNumber(200), 3)
  assert.equal(nextPageOffset(100, true), 200)
  assert.equal(nextPageOffset(100, false), 100)
  assert.equal(previousPageOffset(200), 100)
  assert.equal(previousPageOffset(0), 0)
})
