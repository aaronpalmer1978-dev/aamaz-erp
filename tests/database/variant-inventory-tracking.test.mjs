import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const db = new PGlite();
let passed = 0;

function check(name, condition, detail = '') {
  assert.ok(condition, `${name}${detail ? `: ${detail}` : ''}`);
  passed += 1;
  console.log(`PASS ${name}${detail ? ` — ${detail}` : ''}`);
}

async function asUser(role, userId, sql, params = []) {
  await db.exec('RESET ROLE');
  await db.exec(`SET ROLE ${role}`);
  await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [userId]);
  try { return await db.query(sql, params); }
  finally {
    await db.exec('RESET ROLE');
    await db.query("SELECT set_config('request.jwt.claim.sub','',false)");
  }
}

async function expectError(name, role, userId, sql, code, params = []) {
  let actual;
  try { await asUser(role, userId, sql, params); }
  catch (error) { actual = error.code; }
  check(name, actual === code, `expected ${code}, received ${actual ?? 'no error'}`);
}

const businessA = '91000000-0000-0000-0000-000000000001';
const businessB = '91000000-0000-0000-0000-000000000002';
const ownerA = '92000000-0000-0000-0000-000000000001';
const adminA = '92000000-0000-0000-0000-000000000002';
const staffA = '92000000-0000-0000-0000-000000000003';
const ownerB = '92000000-0000-0000-0000-000000000004';
const productA = '93000000-0000-0000-0000-000000000001';
const productB = '93000000-0000-0000-0000-000000000002';
const productStocked = '93000000-0000-0000-0000-000000000003';
const variantA1 = '94000000-0000-0000-0000-000000000001';
const variantA2 = '94000000-0000-0000-0000-000000000002';
const variantB = '94000000-0000-0000-0000-000000000003';
const customerA = '95000000-0000-0000-0000-000000000001';
const memberOwnerA = '96000000-0000-0000-0000-000000000001';
const memberAdminA = '96000000-0000-0000-0000-000000000002';
const memberStaffA = '96000000-0000-0000-0000-000000000003';
const memberOwnerB = '96000000-0000-0000-0000-000000000004';

try {
  await db.exec(`
    CREATE ROLE anon NOLOGIN;
    CREATE ROLE authenticated NOLOGIN;
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,email_confirmed_at timestamptz);
    GRANT USAGE ON SCHEMA public TO anon,authenticated,service_role;
    GRANT USAGE ON SCHEMA auth TO anon,authenticated;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    GRANT EXECUTE ON FUNCTION auth.uid() TO anon,authenticated;
  `);
  const migrations = (await readdir(path.join(repo, 'supabase', 'migrations')))
    .filter(name => name.endsWith('.sql')).sort();
  for (const migration of migrations) {
    await db.exec(await readFile(path.join(repo, 'supabase', 'migrations', migration), 'utf8'));
  }
  await db.exec(`
    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
      ('${ownerA}','owner-a@test.invalid',now()),('${adminA}','admin-a@test.invalid',now()),
      ('${staffA}','staff-a@test.invalid',now()),('${ownerB}','owner-b@test.invalid',now());
    INSERT INTO public.businesses(id,legal_name,is_active) VALUES
      ('${businessA}','AAMAZ Creations synthetic',true),('${businessB}','Smiddys 3d Prints synthetic',true);
    INSERT INTO public.business_settings(business_id) VALUES ('${businessA}'),('${businessB}');
    INSERT INTO public.business_memberships(id,business_id,user_id,role,is_active) VALUES
      ('${memberOwnerA}','${businessA}','${ownerA}','owner',true),
      ('${memberAdminA}','${businessA}','${adminA}','admin',true),
      ('${memberStaffA}','${businessA}','${staffA}','staff',true),
      ('${memberOwnerB}','${businessB}','${ownerB}','owner',true);
    UPDATE public.business_inventory_settings SET posting_enabled=true
      WHERE business_id IN ('${businessA}','${businessB}');
    INSERT INTO public.business_customers(business_id,id,customer_type,customer_name)
      VALUES ('${businessA}','${customerA}','Individual','Synthetic customer');
    INSERT INTO public.business_products(business_id,id,sku,product_name,base_unit,track_stock) VALUES
      ('${businessA}','${productA}','SYN-PARENT-01','Synthetic parent tracked by variant','each',true),
      ('${businessB}','${productB}','SYN-PARENT-01','Independent tenant parent','each',true),
      ('${businessA}','${productStocked}','SYN-PARENT-02','Parent with physical history','each',true);
    INSERT INTO public.business_product_variants(
      business_id,id,product_id,variant_number,variant_code,option_values,normalized_options,
      idempotency_key,request_fingerprint,last_change_reason,created_by
    ) VALUES
      ('${businessA}','${variantA1}','${productA}',1,'SYN-PARENT-01-A','{"colour":"red"}','{"colour":"red"}',
        'synthetic-var-a1','0123456789abcdef0123456789abcdef','Synthetic test variant','${ownerA}'),
      ('${businessA}','${variantA2}','${productA}',2,'SYN-PARENT-01-B','{"colour":"blue"}','{"colour":"blue"}',
        'synthetic-var-a2','1123456789abcdef0123456789abcdef','Synthetic test variant','${ownerA}'),
      ('${businessB}','${variantB}','${productB}',1,'SYN-PARENT-01-A','{"colour":"red"}','{"colour":"red"}',
        'synthetic-var-b','2123456789abcdef0123456789abcdef','Synthetic test variant','${ownerB}');
    INSERT INTO public.business_member_permissions(business_id,membership_id,module_key,can_view,can_edit,can_approve)
      VALUES ('${businessA}','${memberAdminA}','inventory_products',true,true,false);
    UPDATE public.business_inventory_settings SET market_pos_enabled=true WHERE business_id='${businessA}';
  `);

  await expectError('Staff cannot change product inventory tracking mode', 'authenticated', staffA,
    'SELECT public.aamaz_set_product_inventory_tracking_mode($1,$2,$3,$4,$5)', '42501',
    [businessA, productA, 'variants', 'Synthetic permission test', 'variant-mode-staff-denied']);
  const modeResult = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_set_product_inventory_tracking_mode($1,$2,$3,$4,$5) AS result',
    [businessA, productA, 'variants', 'Synthetic empty-stock mode setup', 'variant-mode-owner-enable']);
  const mode = modeResult.rows[0].result;
  const mapped = await db.query(`SELECT v.id,v.inventory_item_id,i.base_unit,s.quantity_on_hand::text AS total,
      (SELECT count(*)::int FROM public.business_stock_location_balances b
        WHERE b.business_id=v.business_id AND b.inventory_item_id=v.inventory_item_id) AS locations
    FROM public.business_product_variants v
    JOIN public.business_inventory_items i ON i.business_id=v.business_id AND i.id=v.inventory_item_id
    JOIN public.business_stock_control s ON s.business_id=v.business_id AND s.inventory_item_id=v.inventory_item_id
    WHERE v.business_id=$1 AND v.product_id=$2 ORDER BY v.id`, [businessA, productA]);
  check('variant mode creates one canonical zero-stock item per active physical variant',
    mode.tracking_mode === 'variants' && mode.new_variant_identities === 2
      && mapped.rows.length === 2 && mapped.rows.every(row => row.inventory_item_id && row.base_unit === 'each'
        && row.total === '0.000' && row.locations === 1));
  const parent = await db.query(`SELECT p.inventory_tracking_mode,s.quantity_on_hand::text AS parent_total,
      (SELECT sum(quantity_on_hand)::text FROM public.business_stock_control x
        WHERE x.business_id=p.business_id AND x.inventory_item_id IN
          (SELECT v.inventory_item_id FROM public.business_product_variants v WHERE v.business_id=p.business_id AND v.product_id=p.id)) AS variant_total
    FROM public.business_products p LEFT JOIN public.business_stock_control s
      ON s.business_id=p.business_id AND s.inventory_item_id=p.inventory_item_id
    WHERE p.business_id=$1 AND p.id=$2`, [businessA, productA]);
  check('parent and separately tracked variants cannot duplicate on-hand quantity',
    parent.rows[0].inventory_tracking_mode === 'variants'
      && (parent.rows[0].parent_total === null || parent.rows[0].parent_total === '0.000')
      && parent.rows[0].variant_total === '0.000');

  await expectError('legacy product-keyed order capture fails closed for variant-tracked product', 'authenticated', ownerA,
    'SELECT public.aamaz_create_sales_order($1,$2,$3,$4::jsonb,$5)', '23514',
    [businessA, customerA, 'manual', JSON.stringify([{ product_id: productA, quantity: '1' }]), 'variant-order-blocked']);
  check('same visible product and variant codes remain isolated across tenants',
    (await db.query(`SELECT p.inventory_tracking_mode,v.inventory_item_id
      FROM public.business_products p JOIN public.business_product_variants v
        ON v.business_id=p.business_id AND v.product_id=p.id
      WHERE p.business_id=$1 AND p.id=$2`, [businessB, productB])).rows[0].inventory_tracking_mode === 'aggregate'
      && (await db.query(`SELECT inventory_item_id FROM public.business_product_variants WHERE business_id=$1 AND id=$2`,
        [businessB, variantB])).rows[0].inventory_item_id === null);

  const itemA1 = mapped.rows.find(row => row.id === variantA1).inventory_item_id;
  const move = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_record_variant_inventory_adjustment($1,$2,$3,NULL,$4,$5,$6) AS result',
    [businessA, productA, variantA1, 4, 'Synthetic verified variant stock receipt', 'variant-stock-add-001']);
  const replay = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_record_variant_inventory_adjustment($1,$2,$3,NULL,$4,$5,$6) AS result',
    [businessA, productA, variantA1, 4, 'Synthetic verified variant stock receipt', 'variant-stock-add-001']);
  check('variant stock movement is atomic and repeated idempotency key posts one movement',
    move.rows[0].result.replayed === false && replay.rows[0].result.replayed === true
      && (await db.query(`SELECT count(*)::int AS n,sum(quantity_delta)::text AS total
        FROM public.business_stock_movements WHERE business_id=$1 AND inventory_item_id=$2`, [businessA, itemA1])).rows[0].n === 1
      && (await db.query(`SELECT quantity_on_hand::text FROM public.business_stock_control
        WHERE business_id=$1 AND inventory_item_id=$2`, [businessA, itemA1])).rows[0].quantity_on_hand === '4.000');
  await expectError('variant adjustment cannot consume negative or reserved stock', 'authenticated', ownerA,
    'SELECT public.aamaz_record_variant_inventory_adjustment($1,$2,$3,NULL,$4,$5,$6)', '23514',
    [businessA, productA, variantA1, -5, 'Synthetic negative stock check', 'variant-stock-negative-001']);
  await expectError('Admin requires explicit approval for variant stock adjustments', 'authenticated', adminA,
    'SELECT public.aamaz_record_variant_inventory_adjustment($1,$2,$3,NULL,$4,$5,$6)', '42501',
    [businessA, productA, variantA2, 1, 'Synthetic permission check', 'variant-admin-denied-001']);

  await asUser('authenticated', ownerA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6)',
    [businessA, productStocked, 1, 'Synthetic aggregate opening stock', 'aggregate-stock-seed', null]);
  await expectError('mode change blocks when source physical stock exists and no reconciliation was approved', 'authenticated', ownerA,
    'SELECT public.aamaz_set_product_inventory_tracking_mode($1,$2,$3,$4,$5)', '55000',
    [businessA, productStocked, 'variants', 'Synthetic no-inference policy', 'variant-mode-nonzero-block']);
  check('blocked tracking-mode change leaves aggregate identity and quantity untouched',
    (await db.query(`SELECT p.inventory_tracking_mode,s.quantity_on_hand::text
      FROM public.business_products p JOIN public.business_stock_control s
        ON s.business_id=p.business_id AND s.inventory_item_id=p.inventory_item_id
      WHERE p.business_id=$1 AND p.id=$2`, [businessA, productStocked])).rows[0].inventory_tracking_mode === 'aggregate'
      && (await db.query(`SELECT quantity_on_hand::text FROM public.business_stock_control
        WHERE business_id=$1 AND product_id=$2`, [businessA, productStocked])).rows[0].quantity_on_hand === '1.000');

  await expectError('tenant cannot change another business tracking mode', 'authenticated', ownerA,
    'SELECT public.aamaz_set_product_inventory_tracking_mode($1,$2,$3,$4,$5)', '42501',
    [businessB, productB, 'variants', 'Synthetic cross-tenant check', 'cross-tenant-variant-mode']);
  console.log(`SUMMARY ${passed} variant inventory assertions passed; synthetic AAMAZ and Smiddys tenants only; PGlite is sequential.`);
} catch (error) {
  console.error(`VARIANT INVENTORY VALIDATION FAILED: ${error.message}\n${error.stack ?? ''}`);
  console.error(JSON.stringify({ position: error.position, detail: error.detail, context: error.context, routine: error.routine }));
  process.exitCode = 1;
} finally {
  await db.close();
}
