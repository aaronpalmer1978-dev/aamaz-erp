import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'

const here = path.dirname(fileURLToPath(import.meta.url))
const repo = path.resolve(here, '../..')
const database = new PGlite()
const manifestPath = path.join(repo, 'docs/reference/currencies/marketnexa-currency-manifest-v1.0.0.json')
const manifestBytes = await readFile(manifestPath)
const canonicalBytes = Buffer.from(manifestBytes.toString('utf8').replace(/\r\n/g, '\n'), 'utf8')
const manifestSha = 'ce52b8358d1905949b354ba005caac320694e0c6878d76e1d0932d4d18414bdf'
let passed = 0

function check(name, condition) {
  assert.ok(condition, name)
  passed += 1
  console.log(`PASS ${name}`)
}

async function expectSqlState(name, sql, params, expected) {
  let actual
  try {
    await database.query(sql, params)
  } catch (error) {
    actual = error.code
  }
  check(name, actual === expected)
}

async function expectRoleSqlState(name, role, sql, params, expected) {
  let actual
  try {
    await database.exec(`SET ROLE ${role}`)
    await database.query(sql, params)
  } catch (error) {
    actual = error.code
  } finally {
    await database.exec('RESET ROLE')
  }
  check(name, actual === expected)
}

try {
  await database.exec(`
    CREATE ROLE anon NOLOGIN;
    CREATE ROLE authenticated NOLOGIN;
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
  `)

  await database.exec(await readFile(path.join(
    repo, 'supabase/migrations/202612050054_core_currency_manifest_registry.sql'
  ), 'utf8'))

  const stored = (await database.query(`
    SELECT manifest_version,canonical_sha256,
      pg_catalog.encode(pg_catalog.sha256(canonical_bytes),'hex') AS actual_sha256,
      canonical_bytes
    FROM public.core_currency_manifest_versions
  `)).rows[0]
  check('database registry SHA equals Core artifact metadata and stored bytes',
    stored.manifest_version === '1.0.0'
      && stored.canonical_sha256 === manifestSha
      && stored.actual_sha256 === manifestSha
      && Buffer.from(stored.canonical_bytes).equals(canonicalBytes)
      && createHash('sha256').update(canonicalBytes).digest('hex') === manifestSha)

  const scale = await database.query(
    'SELECT public.aamaz_core_currency_scale($1,$2,$3) AS scale',
    ['1.0.0',manifestSha,'AUD'])
  check('valid pinned manifest returns AUD scale 2', scale.rows[0].scale === 2)

  await expectSqlState('missing manifest version fails closed',
    'SELECT public.aamaz_core_currency_scale($1,$2,$3)', ['2.0.0',manifestSha,'AUD'], '55000')
  await expectSqlState('mismatched expected digest fails closed',
    'SELECT public.aamaz_core_currency_scale($1,$2,$3)', ['1.0.0','0'.repeat(64),'AUD'], '55000')
  await expectSqlState('unsupported code fails closed',
    'SELECT public.aamaz_core_currency_scale($1,$2,$3)', ['1.0.0',manifestSha,'NZD'], '22023')

  await expectRoleSqlState('authenticated role cannot read global manifest bytes','authenticated',
    'SELECT canonical_bytes FROM public.core_currency_manifest_versions', [], '42501')
  await expectRoleSqlState('authenticated role cannot execute internal verifier','authenticated',
    'SELECT public.aamaz_core_currency_scale($1,$2,$3)', ['1.0.0',manifestSha,'AUD'], '42501')
  await expectRoleSqlState('authenticated role cannot mutate manifest rows','authenticated',
    'INSERT INTO public.core_currency_manifest_versions(manifest_version,canonical_sha256,canonical_bytes) VALUES ($1,$2,$3)',
    ['1.0.1',manifestSha,canonicalBytes], '42501')
  await expectRoleSqlState('anon role cannot read global manifest bytes','anon',
    'SELECT canonical_bytes FROM public.core_currency_manifest_versions', [], '42501')
  await expectRoleSqlState('anon role cannot execute internal verifier','anon',
    'SELECT public.aamaz_core_currency_scale($1,$2,$3)', ['1.0.0',manifestSha,'AUD'], '42501')
  await expectRoleSqlState('service role cannot read global manifest bytes directly','service_role',
    'SELECT canonical_bytes FROM public.core_currency_manifest_versions', [], '42501')
  await expectRoleSqlState('service role cannot execute internal verifier directly','service_role',
    'SELECT public.aamaz_core_currency_scale($1,$2,$3)', ['1.0.0',manifestSha,'AUD'], '42501')

  await expectSqlState('registry history rejects row updates',
    "UPDATE public.core_currency_manifest_versions SET canonical_sha256='0' WHERE manifest_version='1.0.0'",
    [], '55000')
  await expectSqlState('registry history rejects row deletion',
    "DELETE FROM public.core_currency_manifest_versions WHERE manifest_version='1.0.0'",
    [], '55000')

  const corruptBytes = Buffer.from('{"manifest_schema_version":1}')
  const corruptHash = createHash('sha256').update(corruptBytes).digest('hex')
  await database.query(`
    INSERT INTO public.core_currency_manifest_versions(manifest_version,canonical_sha256,canonical_bytes)
    VALUES ('2.0.0',$1,$2)
  `, [corruptHash,corruptBytes])
  await expectSqlState('malformed manifest contract fails closed even with self-consistent checksum',
    'SELECT public.aamaz_core_currency_scale($1,$2,$3)', ['2.0.0',corruptHash,'AUD'], '55000')

  const staleDigestBytes = Buffer.from('{"manifest_schema_version":1}')
  await database.query(`
    INSERT INTO public.core_currency_manifest_versions(manifest_version,canonical_sha256,canonical_bytes)
    VALUES ('2.0.1',$1,$2)
  `, [manifestSha,staleDigestBytes])
  await expectSqlState('stored digest mismatch against manifest bytes fails closed',
    'SELECT public.aamaz_core_currency_scale($1,$2,$3)', ['2.0.1',manifestSha,'AUD'], '55000')

  const outOfRangeBytes = Buffer.from(manifestBytes.toString('utf8')
    .replaceAll('"1.0.0"', '"2.0.2"')
    .replace('"minor_unit_scale": 2', '"minor_unit_scale": 7'))
  const outOfRangeHash = createHash('sha256').update(outOfRangeBytes).digest('hex')
  await database.query(`
    INSERT INTO public.core_currency_manifest_versions(manifest_version,canonical_sha256,canonical_bytes)
    VALUES ('2.0.2',$1,$2)
  `, [outOfRangeHash,outOfRangeBytes])
  await expectSqlState('out-of-range scale fails closed despite matching digest',
    'SELECT public.aamaz_core_currency_scale($1,$2,$3)', ['2.0.2',outOfRangeHash,'AUD'], '55000')

  console.log(`\nCore currency registry assertions passed: ${passed}`)
} finally {
  await database.close()
}
