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
const productA = '40000000-0000-0000-0000-000000000001';
const productB = '40000000-0000-0000-0000-000000000002';
const productC = '40000000-0000-0000-0000-000000000003';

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
  check('procurement plan migration applies after all ERP migrations', true);

  await db.exec(`
    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
      ('${ownerA}','procurement-owner-a@test.invalid',now()),
      ('${ownerB}','procurement-owner-b@test.invalid',now()),
      ('${staffA}','procurement-staff-a@test.invalid',now());
    INSERT INTO public.businesses(id,legal_name,is_active) VALUES
      ('${businessA}','Synthetic Procurement A',true),
      ('${businessB}','Synthetic Procurement B',true);
    INSERT INTO public.business_settings(business_id) VALUES ('${businessA}'),('${businessB}');
    INSERT INTO public.business_memberships(business_id,user_id,role,is_active) VALUES
      ('${businessA}','${ownerA}','owner',true),
      ('${businessA}','${staffA}','staff',true),
      ('${businessB}','${ownerB}','owner',true);
    INSERT INTO public.business_suppliers(business_id,id,supplier_name,is_active) VALUES
      ('${businessA}','${supplierA}','Synthetic Procurement Supplier',true);
    INSERT INTO public.business_products(business_id,id,sku,product_name,is_active) VALUES
      ('${businessA}','${productA}','SYN-FIL-001','Synthetic Filament',true),
      ('${businessA}','${productB}','SYN-PKG-001','Synthetic Packaging',true),
      ('${businessA}','${productC}','SYN-CMP-001','Synthetic Component',true);
  `);

  const mappingA = await asUser('authenticated', ownerA,
    `INSERT INTO public.business_supplier_products(
       business_id,supplier_id,product_id,supplier_item_code,supplier_product_name,
       purchase_unit,inventory_unit,units_per_purchase_unit
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [businessA,supplierA,productA,'SYN-FIL-SPOOL','Synthetic 1kg spool','spool','g','1000.123456789']);
  const mappingB = await asUser('authenticated', ownerA,
    `INSERT INTO public.business_supplier_products(
       business_id,supplier_id,product_id,supplier_item_code,supplier_product_name,
       purchase_unit,inventory_unit,units_per_purchase_unit
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [businessA,supplierA,productB,'SYN-PKG-BOX','Synthetic carton','box','each','24']);
  const mapA = mappingA.rows[0].id;
  const mapB = mappingB.rows[0].id;
  check('synthetic supplier item references are prepared', Boolean(mapA && mapB));

  const acl = (await db.query(`
    SELECT has_function_privilege('anon','public.aamaz_create_procurement_plan_draft(uuid,text,jsonb)','EXECUTE') AS anon_exec,
      has_function_privilege('authenticated','public.aamaz_create_procurement_plan_draft(uuid,text,jsonb)','EXECUTE') AS auth_exec,
      has_table_privilege('authenticated','public.business_procurement_plan_drafts','INSERT') AS auth_header_insert,
      has_table_privilege('authenticated','public.business_procurement_plan_draft_lines','INSERT') AS auth_line_insert,
      has_table_privilege('authenticated','public.business_procurement_plan_drafts','UPDATE') AS auth_update
  `)).rows[0];
  check('RPC is authenticated-only and draft tables reject direct writes',
    !acl.anon_exec && acl.auth_exec && !acl.auth_header_insert && !acl.auth_line_insert && !acl.auth_update);

  const created = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_create_procurement_plan_draft($1,$2,$3::jsonb) AS result',
    [businessA,'procurement-plan-001',JSON.stringify([
      {supplier_product_id:mapA,purchase_quantity:'2.500000'},
      {supplier_product_id:mapB,purchase_quantity:'3'},
    ])]);
  const first = created.rows[0].result;
  check('owner saves one procurement planning draft with multiple exact-quantity lines',
    first.replayed === false && Boolean(first.plan_draft_id));

  const replay = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_create_procurement_plan_draft($1,$2,$3::jsonb) AS result',
    [businessA,'procurement-plan-001',JSON.stringify([
      {supplier_product_id:mapA,purchase_quantity:'2.500000'},
      {supplier_product_id:mapB,purchase_quantity:'3.000000'},
    ])]);
  check('identical normalized retry reuses the original plan without creating a duplicate',
    replay.rows[0].result.plan_draft_id === first.plan_draft_id && replay.rows[0].result.replayed === true);
  await expectError('idempotency key cannot be reused for changed quantity','authenticated',ownerA,
    'SELECT public.aamaz_create_procurement_plan_draft($1,$2,$3::jsonb)', '22023',
    [businessA,'procurement-plan-001',JSON.stringify([{supplier_product_id:mapA,purchase_quantity:'2.75'}])]);

  await expectError('zero purchase quantity is rejected by the database','authenticated',ownerA,
    'SELECT public.aamaz_create_procurement_plan_draft($1,$2,$3::jsonb)', '22023',
    [businessA,'procurement-plan-zero',JSON.stringify([{supplier_product_id:mapA,purchase_quantity:'0'}])]);
  await expectError('purchase quantity with more than six decimals is rejected','authenticated',ownerA,
    'SELECT public.aamaz_create_procurement_plan_draft($1,$2,$3::jsonb)', '22023',
    [businessA,'procurement-plan-scale',JSON.stringify([{supplier_product_id:mapA,purchase_quantity:'1.0000001'}])]);
  await expectError('client-supplied price and tax fields are rejected','authenticated',ownerA,
    'SELECT public.aamaz_create_procurement_plan_draft($1,$2,$3::jsonb)', '22023',
    [businessA,'procurement-plan-extra',JSON.stringify([{supplier_product_id:mapA,purchase_quantity:'1',price:'10.00'}])]);
  await expectError('same supplier item cannot be duplicated on plan lines','authenticated',ownerA,
    'SELECT public.aamaz_create_procurement_plan_draft($1,$2,$3::jsonb)', '22023',
    [businessA,'procurement-plan-duplicate',JSON.stringify([
      {supplier_product_id:mapA,purchase_quantity:'1'},
      {supplier_product_id:mapA,purchase_quantity:'2'},
    ])]);
  await expectError('plan requires at least one line','authenticated',ownerA,
    'SELECT public.aamaz_create_procurement_plan_draft($1,$2,$3::jsonb)', '22023',
    [businessA,'procurement-plan-empty','[]']);

  await expectError('staff cannot create procurement planning drafts','authenticated',staffA,
    'SELECT public.aamaz_create_procurement_plan_draft($1,$2,$3::jsonb)', '42501',
    [businessA,'procurement-plan-staff',JSON.stringify([{supplier_product_id:mapA,purchase_quantity:'1'}])]);
  await expectError('owner from another business cannot create in this business','authenticated',ownerB,
    'SELECT public.aamaz_create_procurement_plan_draft($1,$2,$3::jsonb)', '42501',
    [businessA,'procurement-plan-other-owner',JSON.stringify([{supplier_product_id:mapA,purchase_quantity:'1'}])]);
  await expectError('cross-business supplier item references are rejected','authenticated',ownerB,
    'SELECT public.aamaz_create_procurement_plan_draft($1,$2,$3::jsonb)', '23503',
    [businessB,'procurement-plan-cross-item',JSON.stringify([{supplier_product_id:mapA,purchase_quantity:'1'}])]);

  await asUser('authenticated', ownerA,
    `UPDATE public.business_supplier_products SET units_per_purchase_unit='999' WHERE id=$1`, [mapA]);
  const snapshots = await asUser('authenticated', ownerA,
    `SELECT supplier_name_snapshot,product_sku_snapshot,purchase_unit_snapshot,inventory_unit_snapshot,
        units_per_purchase_unit_snapshot::text, purchase_quantity::text,
        planned_inventory_quantity::text, supplier_item_code_snapshot, supplier_product_name_snapshot
      FROM public.business_procurement_plan_draft_lines
      WHERE business_id=$1 AND plan_draft_id=$2 ORDER BY line_number`, [businessA,first.plan_draft_id]);
  check('plan snapshots immutable supplier and product details and exact conversion result',
    snapshots.rows.length === 2
      && snapshots.rows[0].supplier_name_snapshot === 'Synthetic Procurement Supplier'
      && snapshots.rows[0].product_sku_snapshot === 'SYN-FIL-001'
      && snapshots.rows[0].purchase_unit_snapshot === 'spool'
      && snapshots.rows[0].inventory_unit_snapshot === 'g'
      && snapshots.rows[0].units_per_purchase_unit_snapshot === '1000.123456789'
      && snapshots.rows[0].purchase_quantity === '2.500000'
      && snapshots.rows[0].planned_inventory_quantity === '2500.308641972500000'
      && snapshots.rows[0].supplier_item_code_snapshot === 'SYN-FIL-SPOOL'
      && snapshots.rows[0].supplier_product_name_snapshot === 'Synthetic 1kg spool');

  const ownRows = await asUser('authenticated', ownerA,
    `SELECT id FROM public.business_procurement_plan_drafts WHERE business_id=$1`,[businessA]);
  const crossRows = await asUser('authenticated', ownerA,
    `SELECT id FROM public.business_procurement_plan_drafts WHERE business_id=$1`,[businessB]);
  const staffRows = await asUser('authenticated', staffA,
    `SELECT id FROM public.business_procurement_plan_drafts WHERE business_id=$1`,[businessA]);
  check('draft RLS is owner-only and tenant scoped',
    ownRows.rows.length === 1 && crossRows.rows.length === 0 && staffRows.rows.length === 0);
  await expectError('authenticated clients cannot directly insert plan headers','authenticated',ownerA,
    `INSERT INTO public.business_procurement_plan_drafts(business_id,idempotency_key,created_by)
      VALUES ('${businessA}','direct-write','${ownerA}')`, '42501');
  await expectError('authenticated clients cannot directly insert plan lines','authenticated',ownerA,
    `INSERT INTO public.business_procurement_plan_draft_lines(
      business_id,plan_draft_id,line_number,supplier_product_id,supplier_id,product_id,
      supplier_name_snapshot,product_sku_snapshot,product_name_snapshot,purchase_quantity,
      purchase_unit_snapshot,inventory_unit_snapshot,units_per_purchase_unit_snapshot,planned_inventory_quantity
     ) VALUES ('${businessA}','${first.plan_draft_id}',1,'${mapA}','${supplierA}','${productA}',
      'Synthetic Supplier','SYN-FIL-001','Synthetic Filament',1,'spool','g',1000,1000)`,'42501');

  const effects = await db.query(`
    SELECT
      (SELECT count(*)::int FROM public.business_stock_movements WHERE business_id=$1) AS movements,
      (SELECT count(*)::int FROM public.business_journal_drafts WHERE business_id=$1) AS journals,
      (SELECT count(*)::int FROM public.business_audit_events WHERE business_id=$1
        AND entity_type='procurement_plan' AND entity_id=$2 AND action='procurement_plan_draft_created') AS audits
  `,[businessA,first.plan_draft_id]);
  check('draft has one transactional audit event and no stock or journal effect',
    effects.rows[0].movements === 0 && effects.rows[0].journals === 0 && effects.rows[0].audits === 1);

  await db.exec(`
    CREATE FUNCTION public.reject_procurement_plan_audit()
    RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF NEW.entity_type='procurement_plan' THEN
        RAISE EXCEPTION 'synthetic procurement audit failure' USING ERRCODE='23514';
      END IF;
      RETURN NEW;
    END; $$;
    CREATE TRIGGER reject_procurement_plan_audit BEFORE INSERT ON public.business_audit_events
      FOR EACH ROW EXECUTE FUNCTION public.reject_procurement_plan_audit();
  `);
  await expectError('audit failure rolls back procurement plan and lines','authenticated',ownerA,
    'SELECT public.aamaz_create_procurement_plan_draft($1,$2,$3::jsonb)', '23514',
    [businessA,'procurement-plan-audit-fail',JSON.stringify([{supplier_product_id:mapA,purchase_quantity:'9'}])]);
  await db.exec('DROP TRIGGER reject_procurement_plan_audit ON public.business_audit_events; DROP FUNCTION public.reject_procurement_plan_audit();');
  const rollback = await db.query(`
    SELECT
      (SELECT count(*)::int FROM public.business_procurement_plan_drafts
        WHERE business_id=$1 AND idempotency_key='procurement-plan-audit-fail') AS headers,
      (SELECT count(*)::int FROM public.business_procurement_plan_draft_lines
        WHERE business_id=$1 AND plan_draft_id IN (
          SELECT id FROM public.business_procurement_plan_drafts WHERE idempotency_key='procurement-plan-audit-fail'
        )) AS lines
  `,[businessA]);
  check('failed audit leaves no procurement plan header or line behind',
    rollback.rows[0].headers === 0 && rollback.rows[0].lines === 0);

  console.log(`SUMMARY ${passed} procurement planning database assertions passed; PostgreSQL WASM, synthetic data only.`);
} catch (error) {
  console.error(`PROCUREMENT PLAN VALIDATION FAILED: ${error.message}\n${error.stack ?? ''}`);
  console.error(JSON.stringify({position:error.position,detail:error.detail,context:error.context,routine:error.routine}));
  process.exitCode = 1;
} finally {
  await db.close();
}
