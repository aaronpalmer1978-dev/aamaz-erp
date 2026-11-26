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
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec('RESET ROLE');
    await db.query("SELECT set_config('request.jwt.claim.sub', '', false)");
  }
}

async function expectError(name, role, userId, sql, code, params = []) {
  let actual;
  try {
    await asUser(role, userId, sql, params);
  } catch (error) {
    actual = error.code;
  }
  check(name, actual === code);
}

const businessA = '10000000-0000-0000-0000-000000000001';
const businessB = '10000000-0000-0000-0000-000000000002';
const ownerA = '20000000-0000-0000-0000-000000000001';
const ownerB = '20000000-0000-0000-0000-000000000002';
const staffA = '20000000-0000-0000-0000-000000000003';
const supplierA = '30000000-0000-0000-0000-000000000001';
const supplierB = '30000000-0000-0000-0000-000000000002';
const inactiveSupplier = '30000000-0000-0000-0000-000000000003';
const productA = '40000000-0000-0000-0000-000000000001';
const productB = '40000000-0000-0000-0000-000000000002';
const inactiveProduct = '40000000-0000-0000-0000-000000000003';
const crossTenantProduct = '40000000-0000-0000-0000-000000000004';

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
  check('all migrations, including supplier product catalogue, apply to disposable PostgreSQL', true);

  await db.exec(`
    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
      ('${ownerA}','owner-a@test.invalid',now()),
      ('${ownerB}','owner-b@test.invalid',now()),
      ('${staffA}','staff-a@test.invalid',now());
    INSERT INTO public.businesses(id,legal_name,is_active) VALUES
      ('${businessA}','Synthetic Supplier Catalog A',true),
      ('${businessB}','Synthetic Supplier Catalog B',true);
    INSERT INTO public.business_settings(business_id) VALUES ('${businessA}'),('${businessB}');
    INSERT INTO public.business_memberships(business_id,user_id,role,is_active) VALUES
      ('${businessA}','${ownerA}','owner',true),
      ('${businessA}','${staffA}','staff',true),
      ('${businessB}','${ownerB}','owner',true);
  `);

  await db.exec(`
    INSERT INTO public.business_products(business_id,id,sku,product_name,is_active) VALUES
      ('${businessA}','${productA}','SYN-SKU-001','Synthetic Filament',true),
      ('${businessA}','${productB}','SYN-SKU-002','Synthetic Hardware',true),
      ('${businessA}','${inactiveProduct}','SYN-SKU-003','Inactive Product',false);
    INSERT INTO public.business_suppliers(business_id,id,supplier_name,is_active) VALUES
      ('${businessA}','${supplierA}','Synthetic Supplier A',true),
      ('${businessA}','${inactiveSupplier}','Synthetic Supplier Inactive',false),
      ('${businessB}','${supplierB}','Other Business Supplier',true);
    INSERT INTO public.business_products(business_id,id,sku,product_name) VALUES
      ('${businessB}','${crossTenantProduct}','OTHER-SKU-001','Other Business Product');
  `);

  const acl = (await db.query(`
    SELECT has_table_privilege('anon','public.business_supplier_products','SELECT') AS anon_select,
      has_table_privilege('authenticated','public.business_supplier_products','SELECT') AS auth_select,
      has_table_privilege('authenticated','public.business_supplier_products','DELETE') AS auth_delete
  `)).rows[0];
  check('catalog table is unavailable to anonymous users and cannot be deleted by clients',
    !acl.anon_select && acl.auth_select && !acl.auth_delete);

  const created = await asUser('authenticated', ownerA,
    `INSERT INTO public.business_supplier_products(
       business_id,supplier_id,product_id,supplier_item_code,supplier_product_name,
       purchase_unit,inventory_unit,units_per_purchase_unit,notes
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id,units_per_purchase_unit`,
    [businessA,supplierA,productA,'SUP-SYN-001','Synthetic 1kg spool','spool','g','1000.125000001','synthetic only']);
  const mappingId = created.rows[0].id;
  check('owner creates explicit supplier pack mapping with exact high-precision conversion',
    created.rows[0].units_per_purchase_unit === '1000.125000001');

  await asUser('authenticated', ownerA,
    `UPDATE public.business_products SET base_unit='g' WHERE business_id='${businessA}' AND id='${productA}'`);
  check('product base unit can be set to match its existing supplier inventory unit', true);
  const unitAudit = await asUser('authenticated', ownerA,
    `SELECT details FROM public.business_audit_events
     WHERE business_id='${businessA}' AND entity_type='product' AND entity_id='${productA}'
     ORDER BY created_at DESC, id DESC LIMIT 1`);
  check('product unit change records before/after values in the transactional audit',
    unitAudit.rows[0]?.details?.before?.base_unit === null
      && unitAudit.rows[0]?.details?.after?.base_unit === 'g');
  await expectError('referenced product base unit cannot silently change','authenticated',ownerA,
    `UPDATE public.business_products SET base_unit='kg' WHERE id='${productA}'`, '23514');
  await expectError('supplier inventory unit cannot diverge from configured product base unit','authenticated',ownerA,
    `UPDATE public.business_supplier_products SET inventory_unit='kg' WHERE id='${mappingId}'`, '23514');

  const ownRows = await asUser('authenticated', ownerA,
    `SELECT id,inventory_unit,units_per_purchase_unit FROM public.business_supplier_products WHERE business_id='${businessA}'`);
  const crossRows = await asUser('authenticated', ownerA,
    `SELECT id FROM public.business_supplier_products WHERE business_id='${businessB}'`);
  check('RLS shows only same-business supplier item rows', ownRows.rows.length === 1 && crossRows.rows.length === 0);

  await expectError('non-owner cannot create supplier product references','authenticated',staffA,
    `INSERT INTO public.business_supplier_products(
       business_id,supplier_id,product_id,purchase_unit,inventory_unit,units_per_purchase_unit
     ) VALUES ('${businessA}','${supplierA}','${productB}','box','each',10)`, '42501');
  const staffRows = await asUser('authenticated', staffA,
    `SELECT id FROM public.business_supplier_products WHERE business_id='${businessA}'`);
  check('non-owner cannot read owner-only supplier item data', staffRows.rows.length === 0);

  await expectError('cross-business supplier reference is rejected by composite foreign keys','authenticated',ownerA,
    `INSERT INTO public.business_supplier_products(
       business_id,supplier_id,product_id,purchase_unit,inventory_unit,units_per_purchase_unit
     ) VALUES ('${businessA}','${supplierB}','${productA}','box','g',100)`, '23503');
  await expectError('cross-business product reference is rejected by composite foreign keys','authenticated',ownerA,
    `INSERT INTO public.business_supplier_products(
       business_id,supplier_id,product_id,purchase_unit,inventory_unit,units_per_purchase_unit
     ) VALUES ('${businessA}','${supplierA}','${crossTenantProduct}','box','g',100)`, '23503');
  await expectError('inactive supplier cannot be used for an active mapping','authenticated',ownerA,
    `INSERT INTO public.business_supplier_products(
       business_id,supplier_id,product_id,purchase_unit,inventory_unit,units_per_purchase_unit
     ) VALUES ('${businessA}','${inactiveSupplier}','${productB}','box','each',10)`, '23514');
  await expectError('inactive product cannot be used for an active mapping','authenticated',ownerA,
    `INSERT INTO public.business_supplier_products(
       business_id,supplier_id,product_id,purchase_unit,inventory_unit,units_per_purchase_unit
     ) VALUES ('${businessA}','${supplierA}','${inactiveProduct}','box','each',10)`, '23514');

  await expectError('same product cannot have conflicting inventory unit labels','authenticated',ownerA,
    `INSERT INTO public.business_supplier_products(
       business_id,supplier_id,product_id,purchase_unit,inventory_unit,units_per_purchase_unit
     ) VALUES ('${businessA}','${supplierA}','${productA}','bag','kg',1)`, '23514');

  await asUser('authenticated', ownerA,
    `UPDATE public.business_products SET base_unit='each' WHERE business_id='${businessA}' AND id='${productB}'`);
  await expectError('supplier mapping must match the configured product base unit','authenticated',ownerA,
    `INSERT INTO public.business_supplier_products(
       business_id,supplier_id,product_id,purchase_unit,inventory_unit,units_per_purchase_unit
     ) VALUES ('${businessA}','${supplierA}','${productB}','case','g',10)`, '23514');
  await expectError('duplicate supplier item code cannot be mapped twice','authenticated',ownerA,
    `INSERT INTO public.business_supplier_products(
       business_id,supplier_id,product_id,supplier_item_code,purchase_unit,inventory_unit,units_per_purchase_unit
     ) VALUES ('${businessA}','${supplierA}','${productB}','sup-syn-001','box','each',10)`, '23505');
  await asUser('authenticated', ownerA,
    `INSERT INTO public.business_supplier_products(
       business_id,supplier_id,product_id,purchase_unit,inventory_unit,units_per_purchase_unit
     ) VALUES ('${businessA}','${supplierA}','${productB}','box','each',10)`);
  const firstCatalogPage = await asUser('authenticated', ownerA,
    `SELECT id,product_id,purchase_unit FROM public.business_supplier_products
     WHERE business_id=$1 ORDER BY supplier_id,product_id,purchase_unit,id LIMIT 1 OFFSET 0`,
    [businessA]);
  const secondCatalogPage = await asUser('authenticated', ownerA,
    `SELECT id,product_id,purchase_unit FROM public.business_supplier_products
     WHERE business_id=$1 ORDER BY supplier_id,product_id,purchase_unit,id LIMIT 1 OFFSET 1`,
    [businessA]);
  check('supplier catalogue order is stable across adjacent offset pages',
    firstCatalogPage.rows.length === 1 && secondCatalogPage.rows.length === 1
      && firstCatalogPage.rows[0].product_id === productA
      && secondCatalogPage.rows[0].product_id === productB);
  const foreignPage = await asUser('authenticated', ownerA,
    `SELECT id FROM public.business_supplier_products
     WHERE business_id=$1 ORDER BY supplier_id,product_id,purchase_unit,id LIMIT 1 OFFSET 0`,
    [businessB]);
  check('paged catalogue request remains tenant-scoped under RLS', foreignPage.rows.length === 0);
  await expectError('duplicate item/unit mapping is rejected instead of silently duplicating','authenticated',ownerA,
    `INSERT INTO public.business_supplier_products(
       business_id,supplier_id,product_id,purchase_unit,inventory_unit,units_per_purchase_unit
     ) VALUES ('${businessA}','${supplierA}','${productB}','box','each',10)`, '23505');
  await expectError('zero conversion is rejected by database constraint','authenticated',ownerA,
    `INSERT INTO public.business_supplier_products(
       business_id,supplier_id,product_id,purchase_unit,inventory_unit,units_per_purchase_unit
     ) VALUES ('${businessA}','${supplierA}','${productB}','box','each',0)`, '23514');
  await expectError('malformed unit label is rejected by database constraint','authenticated',ownerA,
    `INSERT INTO public.business_supplier_products(
       business_id,supplier_id,product_id,purchase_unit,inventory_unit,units_per_purchase_unit
     ) VALUES ('${businessA}','${supplierA}','${productB}','small box','each',10)`, '23514');

  await expectError('supplier/product identity cannot be silently changed','authenticated',ownerA,
    `UPDATE public.business_supplier_products SET product_id='${productB}' WHERE id=$1`, '42501', [mappingId]);
  await expectError('supplier product references cannot be directly deleted','authenticated',ownerA,
    `DELETE FROM public.business_supplier_products WHERE id=$1`, '42501', [mappingId]);
  const guessedUpdate = await asUser('authenticated', ownerB,
    `UPDATE public.business_supplier_products SET notes='unauthorized' WHERE id=$1 RETURNING id`, [mappingId]);
  check('RLS hides a mapping from guessed cross-business updates', guessedUpdate.rows.length === 0);

  await asUser('authenticated', ownerA,
    `UPDATE public.business_supplier_products SET units_per_purchase_unit='1000.250000001' WHERE id=$1`, [mappingId]);
  const audit = await asUser('authenticated', ownerA,
    `SELECT action,details->'changed_fields' AS fields FROM public.business_audit_events
     WHERE business_id=$1 AND entity_type='supplier_product' AND entity_id=$2 ORDER BY id`,
    [businessA,mappingId]);
  check('create and update each write an audit event in the same transaction', audit.rows.length === 2);
  check('unit conversion edits are identified in changed-field audit metadata',
    audit.rows[1].fields.includes('units_per_purchase_unit'));

  const movementCount = (await db.query('SELECT count(*)::int AS n FROM public.business_stock_movements')).rows[0].n;
  check('catalog operations do not create stock movements', movementCount === 0);
  const forbiddenColumns = (await db.query(`
    SELECT count(*)::int AS n FROM information_schema.columns
    WHERE table_schema='public' AND table_name='business_supplier_products'
      AND column_name IN ('price','tax_code','ledger_account_id','receipt_id','purchase_order_id')
  `)).rows[0].n;
  check('catalog stores no purchase price, tax, accounting or receipt fields', forbiddenColumns === 0);

  await db.exec(`CREATE FUNCTION public.reject_supplier_product_audit()
    RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF NEW.entity_type='supplier_product' THEN
        RAISE EXCEPTION 'synthetic supplier product audit failure' USING ERRCODE='23514';
      END IF;
      RETURN NEW;
    END; $$;
    CREATE TRIGGER reject_supplier_product_audit BEFORE INSERT ON public.business_audit_events
      FOR EACH ROW EXECUTE FUNCTION public.reject_supplier_product_audit();`);
  await expectError('audit failure rolls back a supplier product reference','authenticated',ownerA,
    `INSERT INTO public.business_supplier_products(
       business_id,supplier_id,product_id,purchase_unit,inventory_unit,units_per_purchase_unit
     ) VALUES ('${businessA}','${supplierA}','${productB}','bag','each',10)`, '23514');
  await db.exec('DROP TRIGGER reject_supplier_product_audit ON public.business_audit_events; DROP FUNCTION public.reject_supplier_product_audit();');
  const rolledBack = (await db.query(`
    SELECT count(*)::int AS n FROM public.business_supplier_products
    WHERE business_id=$1 AND product_id=$2 AND purchase_unit='bag'
  `, [businessA,productB])).rows[0].n;
  check('audit rejection rolls back the supplier product write', rolledBack === 0);

  console.log(`SUMMARY ${passed} supplier product database assertions passed; PostgreSQL WASM, synthetic data only.`);
} catch (error) {
  console.error(`SUPPLIER PRODUCT VALIDATION FAILED: ${error.message}\n${error.stack ?? ''}`);
  console.error(JSON.stringify({position:error.position,detail:error.detail,context:error.context,routine:error.routine}));
  process.exitCode = 1;
} finally {
  await db.close();
}
