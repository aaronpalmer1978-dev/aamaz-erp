import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const db = new PGlite();
let passed = 0;

function check(name, condition) {
  assert.ok(condition, name);
  passed += 1;
  console.log(`PASS ${name}`);
}

async function asUser(role, userId, sql, params = []) {
  await db.exec('RESET ROLE');
  await db.exec(`SET ROLE ${role}`);
  await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [userId]);
  try { return await db.query(sql, params); }
  finally {
    await db.exec('RESET ROLE');
    await db.query("SELECT set_config('request.jwt.claim.sub', '', false)");
  }
}

async function expectError(name, role, userId, sql, params, code) {
  let actual;
  try { await asUser(role, userId, sql, params); }
  catch (error) { actual = error.code; }
  check(name, actual === code);
}

const businessA = '51000000-0000-0000-0000-000000000001';
const businessB = '51000000-0000-0000-0000-000000000002';
const ownerA = '52000000-0000-0000-0000-000000000001';
const ownerB = '52000000-0000-0000-0000-000000000002';
const adminA = '52000000-0000-0000-0000-000000000003';
const staffA = '52000000-0000-0000-0000-000000000004';
const productA = '53000000-0000-0000-0000-000000000001';
const productB = '53000000-0000-0000-0000-000000000002';

try {
  await db.exec(`
    CREATE ROLE anon NOLOGIN;
    CREATE ROLE authenticated NOLOGIN;
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, email_confirmed_at timestamptz);
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    GRANT USAGE ON SCHEMA auth TO anon, authenticated;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
  `);
  const migrations = (await readdir(path.join(repo, 'supabase', 'migrations')))
    .filter(name => name.endsWith('.sql')).sort();
  for (const migration of migrations) {
    await db.exec(await readFile(path.join(repo, 'supabase', 'migrations', migration), 'utf8'));
  }
  check('available PR #113 migration set and migration 057 apply in disposable PGlite',
    migrations.some(name => name === '202612050056_owner_first_business_setup.sql')
      && migrations.some(name => name === '202612060057_product_manual_gross_catalog_amount.sql')
      && !migrations.some(name => name.includes('049')));

  await db.exec(`
    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
      ('${ownerA}','owner-a@test.invalid',now()),
      ('${ownerB}','owner-b@test.invalid',now()),
      ('${adminA}','admin-a@test.invalid',now()),
      ('${staffA}','staff-a@test.invalid',now());
    INSERT INTO public.businesses(id,legal_name,country_code,currency_code,timezone,is_active) VALUES
      ('${businessA}','Synthetic Gross Business A','AU','AUD','Australia/Perth',true),
      ('${businessB}','Synthetic Gross Business B','AU','AUD','Australia/Perth',true);
    INSERT INTO public.business_memberships(business_id,user_id,role,is_active) VALUES
      ('${businessA}','${ownerA}','owner',true),
      ('${businessA}','${adminA}','admin',true),
      ('${businessA}','${staffA}','staff',true),
      ('${businessB}','${ownerB}','owner',true);
    INSERT INTO public.business_products(business_id,id,sku,product_name) VALUES
      ('${businessA}','${productA}','SYN-GROSS-A','Synthetic Gross Product A'),
      ('${businessB}','${productB}','SYN-GROSS-B','Synthetic Gross Product B');
  `);

  const privileges = (await db.query(`
    SELECT has_table_privilege('anon','public.business_product_manual_gross_prices','SELECT') AS anon_read,
      has_table_privilege('authenticated','public.business_product_manual_gross_prices','SELECT') AS auth_read,
      has_column_privilege('authenticated','public.business_product_manual_gross_prices','gross_amount_aud','INSERT') AS auth_insert,
      has_column_privilege('authenticated','public.business_product_manual_gross_prices','gross_amount_aud','UPDATE') AS auth_update,
      has_column_privilege('authenticated','public.business_product_manual_gross_prices','product_id','UPDATE') AS auth_identity_update,
      has_table_privilege('authenticated','public.business_product_manual_gross_prices','DELETE') AS auth_delete
  `)).rows[0];
  check('table grants expose authenticated read/create/update but no anonymous access or deletion',
    !privileges.anon_read && privileges.auth_read && privileges.auth_insert
      && privileges.auth_update && privileges.auth_identity_update && !privileges.auth_delete);

  const insertedA = await asUser('authenticated', ownerA, `
    INSERT INTO public.business_product_manual_gross_prices(business_id,product_id,gross_amount_aud)
    VALUES ($1,$2,$3) RETURNING gross_amount_aud::text,currency_code,created_by,updated_by
  `, [businessA, productA, '12.50']);
  check('Owner A stores exact manual AUD gross amount and actor snapshot',
    insertedA.rows[0].gross_amount_aud === '12.50' && insertedA.rows[0].currency_code === 'AUD'
      && insertedA.rows[0].created_by === ownerA && insertedA.rows[0].updated_by === ownerA);

  const insertedB = await asUser('authenticated', ownerB, `
    INSERT INTO public.business_product_manual_gross_prices(business_id,product_id,gross_amount_aud)
    VALUES ($1,$2,$3) RETURNING gross_amount_aud::text
  `, [businessB, productB, '48.75']);
  const readA = await asUser('authenticated', ownerA, `
    SELECT product_id,gross_amount_aud::text FROM public.business_product_manual_gross_prices
    ORDER BY product_id
  `);
  const readB = await asUser('authenticated', ownerB, `
    SELECT product_id,gross_amount_aud::text FROM public.business_product_manual_gross_prices
    ORDER BY product_id
  `);
  check('each Owner reads only that tenant product amount',
    insertedB.rows[0].gross_amount_aud === '48.75'
      && readA.rows.length === 1 && readA.rows[0].product_id === productA && readA.rows[0].gross_amount_aud === '12.50'
      && readB.rows.length === 1 && readB.rows[0].product_id === productB && readB.rows[0].gross_amount_aud === '48.75');

  await expectError('cross-tenant product reference is rejected by composite foreign key', 'authenticated', ownerA,
    `INSERT INTO public.business_product_manual_gross_prices(business_id,product_id,gross_amount_aud) VALUES ($1,$2,3.00)`,
    [businessA, productB], '23503');
  await expectError('saved product and tenant identity cannot be reassigned', 'authenticated', ownerA,
    `UPDATE public.business_product_manual_gross_prices SET product_id=$3 WHERE business_id=$1 AND product_id=$2`,
    [businessA, productA, productB], '42501');
  const adminRead = await asUser('authenticated', adminA,
    `SELECT count(*)::integer AS count FROM public.business_product_manual_gross_prices WHERE business_id=$1`, [businessA]);
  check('Admin cannot read Owner-only trial amounts through direct table access', adminRead.rows[0].count === 0);
  await expectError('Admin cannot insert Owner-only trial amount', 'authenticated', adminA,
    `INSERT INTO public.business_product_manual_gross_prices(business_id,product_id,gross_amount_aud) VALUES ($1,$2,4.00)`,
    [businessA, productA], '42501');
  const staffRead = await asUser('authenticated', staffA,
    `SELECT count(*)::integer AS count FROM public.business_product_manual_gross_prices WHERE business_id=$1`, [businessA]);
  check('Staff cannot read Owner-only trial amounts through direct table access', staffRead.rows[0].count === 0);
  await expectError('Staff cannot insert Owner-only trial amount', 'authenticated', staffA,
    `INSERT INTO public.business_product_manual_gross_prices(business_id,product_id,gross_amount_aud) VALUES ($1,$2,4.00)`,
    [businessA, productA], '42501');
  await expectError('zero amount is rejected by database constraint', 'authenticated', ownerA,
    `INSERT INTO public.business_product_manual_gross_prices(business_id,product_id,gross_amount_aud) VALUES ($1,$2,0)`,
    [businessA, productA], '23514');
  await expectError('non-finite numeric amount is rejected by database constraint', 'authenticated', ownerA,
    `INSERT INTO public.business_product_manual_gross_prices(business_id,product_id,gross_amount_aud) VALUES ($1,$2,'NaN')`,
    [businessA, productA], '23514');

  const update = await asUser('authenticated', ownerA, `
    UPDATE public.business_product_manual_gross_prices
    SET gross_amount_aud='15.25' WHERE business_id=$1 AND product_id=$2
    RETURNING gross_amount_aud::text
  `, [businessA, productA]);
  check('Owner can revise the separate catalog amount without touching tax-aware price rows',
    update.rows[0].gross_amount_aud === '15.25');
  await asUser('authenticated', ownerA, `
    UPDATE public.business_product_manual_gross_prices
    SET gross_amount_aud='15.25' WHERE business_id=$1 AND product_id=$2
  `, [businessA, productA]);
  const audit = await asUser('authenticated', ownerA, `
    SELECT action,details->'before'->>'gross_amount_aud' AS old_amount,
      details->'after'->>'gross_amount_aud' AS new_amount,details->>'source' AS source
    FROM public.business_audit_events
    WHERE business_id=$1 AND entity_type='product' AND entity_id=$2
      AND action='product_manual_gross_amount_saved'
    ORDER BY created_at,id
  `, [businessA, productA]);
  check('audit records initial and changed amounts, with no duplicate event for a same-value save',
    audit.rows.length === 2 && audit.rows[0].old_amount === null && audit.rows[0].new_amount === '12.50'
      && audit.rows[1].old_amount === '12.50' && audit.rows[1].new_amount === '15.25'
      && audit.rows.every(row => row.source === 'manual_from_sheets'));

  const currentPrice = await asUser('authenticated', ownerA,
    `SELECT public.aamaz_get_effective_business_product_price($1::uuid,$2::uuid,CURRENT_DATE) AS price`,
    [businessA, productA]);
  const effectCounts = await db.query(`
    SELECT (SELECT count(*)::integer FROM public.business_product_price_versions WHERE business_id=$1) AS tax_prices,
      (SELECT count(*)::integer FROM public.business_stock_movements WHERE business_id=$1) AS stock_movements,
      (SELECT count(*)::integer FROM public.business_journal_drafts WHERE business_id=$1) AS journal_drafts
  `, [businessA]);
  check('manual amount is absent from POS price RPC and creates no tax price, stock, or accounting effect',
    currentPrice.rows[0].price === null && effectCounts.rows[0].tax_prices === 0
      && effectCounts.rows[0].stock_movements === 0 && effectCounts.rows[0].journal_drafts === 0);

  await db.query(`UPDATE public.businesses SET currency_code='NZD' WHERE id=$1`, [businessA]);
  const unsupportedRead = await asUser('authenticated', ownerA,
    `SELECT count(*)::integer AS count FROM public.business_product_manual_gross_prices WHERE business_id=$1`, [businessA]);
  check('non-AUD tenant currency fails closed by hiding the trial amount', unsupportedRead.rows[0].count === 0);
  const unsupportedUpdate = await asUser('authenticated', ownerA,
    `UPDATE public.business_product_manual_gross_prices SET gross_amount_aud='20.00' WHERE business_id=$1 AND product_id=$2`,
    [businessA, productA]);
  check('non-AUD tenant cannot revise stored AUD amount', unsupportedUpdate.rowCount === 0);
  await db.query(`UPDATE public.businesses SET currency_code='AUD' WHERE id=$1`, [businessA]);
  const restored = await asUser('authenticated', ownerA,
    `SELECT gross_amount_aud::text FROM public.business_product_manual_gross_prices WHERE business_id=$1 AND product_id=$2`,
    [businessA, productA]);
  check('restoring supported AUD visibility preserves the previously saved value',
    restored.rows.length === 1 && restored.rows[0].gross_amount_aud === '15.25');

  console.log(`Completed ${passed} product manual gross amount database assertions.`);
} finally {
  await db.close();
}
