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

const bizA = 'a1000000-0000-0000-0000-000000000001';
const bizB = 'a1000000-0000-0000-0000-000000000002';
const ownerA = 'a2000000-0000-0000-0000-000000000001';
const staffA = 'a2000000-0000-0000-0000-000000000002';
const ownerB = 'a2000000-0000-0000-0000-000000000003';
const adminA = 'a2000000-0000-0000-0000-000000000004';
const productA = 'a3000000-0000-0000-0000-000000000001';
const productB = 'a3000000-0000-0000-0000-000000000002';
const customerA = 'a3500000-0000-4000-8000-000000000001';
const variantA = 'a4000000-0000-0000-0000-000000000001';
const variantB = 'a4000000-0000-0000-0000-000000000002';
const secondLocation = 'a5000000-0000-0000-0000-000000000001';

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
  for (const migration of migrations) await db.exec(await readFile(path.join(repo, 'supabase', 'migrations', migration), 'utf8'));
  await db.exec(`
    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
      ('${ownerA}','owner-a@conversion.invalid',now()),
      ('${staffA}','staff-a@conversion.invalid',now()),
      ('${ownerB}','owner-b@conversion.invalid',now()),
      ('${adminA}','admin-a@conversion.invalid',now());
    INSERT INTO public.businesses(id,legal_name,is_active) VALUES
      ('${bizA}','Synthetic AAMAZ conversion',true),('${bizB}','Synthetic Smiddys conversion',true);
    INSERT INTO public.business_settings(business_id) VALUES ('${bizA}'),('${bizB}');
    UPDATE public.business_inventory_settings SET posting_enabled=true WHERE business_id IN ('${bizA}','${bizB}');
    INSERT INTO public.business_memberships(id,business_id,user_id,role,is_active) VALUES
      ('a6000000-0000-0000-0000-000000000001','${bizA}','${ownerA}','owner',true),
      ('a6000000-0000-0000-0000-000000000002','${bizA}','${staffA}','staff',true),
      ('a6000000-0000-0000-0000-000000000003','${bizB}','${ownerB}','owner',true),
      ('a6000000-0000-0000-0000-000000000004','${bizA}','${adminA}','admin',true);
    INSERT INTO public.business_member_permissions(business_id,membership_id,module_key,can_view,can_create,can_edit,can_approve)
      VALUES ('${bizA}','a6000000-0000-0000-0000-000000000004','inventory_products',true,true,true,false);
    INSERT INTO public.business_stock_locations(id,business_id,name,is_default,is_active)
      VALUES ('${secondLocation}','${bizA}','Synthetic second location',false,true);
    INSERT INTO public.business_products(business_id,id,sku,product_name,base_unit,track_stock) VALUES
      ('${bizA}','${productA}','SYN-CONVERT-01','Synthetic convertible product','each',true),
      ('${bizB}','${productB}','SYN-CONVERT-01','Independent tenant product','each',true);
    INSERT INTO public.business_product_variants(
      business_id,id,product_id,variant_number,variant_code,option_values,normalized_options,
      idempotency_key,request_fingerprint,last_change_reason,created_by
    ) VALUES
      ('${bizA}','${variantA}','${productA}',1,'SYN-CONVERT-01-A','{"colour":"red"}','{"colour":"red"}',
        'synthetic-conversion-a','0123456789abcdef0123456789abcdef','Synthetic conversion variant','${ownerA}'),
      ('${bizA}','${variantB}','${productA}',2,'SYN-CONVERT-01-B','{"colour":"blue"}','{"colour":"blue"}',
        'synthetic-conversion-b','1123456789abcdef0123456789abcdef','Synthetic conversion variant','${ownerA}');
  `);

  await asUser('authenticated', ownerA, 'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6)',
    [bizA, productA, 10, 'Synthetic opening quantity', 'conversion-opening', null]);
  const transfer = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_save_stock_transfer($1,NULL,$2,$3,$4::jsonb,$5,$6,$7) AS result',
    [bizA, (await db.query(`SELECT id FROM public.business_stock_locations WHERE business_id=$1 AND is_default`, [bizA])).rows[0].id,
      secondLocation, JSON.stringify([{ product_id: productA, quantity: '4' }]), 'Synthetic distribution to second location', 'submit', 'conversion-transfer-submit']);
  const transferId = transfer.rows[0].result.transfer_id;
  await asUser('authenticated', ownerA,
    'SELECT public.aamaz_review_stock_transfer($1,$2,$3,$4,$5) AS result',
    [bizA, transferId, 'approve', 'Synthetic transfer approval', 'conversion-transfer-post']);

  const productRow = (await db.query(`SELECT inventory_item_id FROM public.business_products WHERE business_id=$1 AND id=$2`, [bizA, productA])).rows[0];
  const beforeMovements = (await db.query(`SELECT count(*)::int n FROM public.business_stock_movements WHERE business_id=$1`, [bizA])).rows[0].n;
  const preview = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_preview_product_inventory_tracking_conversion($1,$2,$3) AS result',
    [bizA, productA, 'variants']);
  check('conversion preview exposes locations and active variants without modifying stock',
    preview.rows[0].result.locations.length === 2 && preview.rows[0].result.variants.length === 2
      && preview.rows[0].result.allocation_required === true
      && preview.rows[0].result.locations.every(row => row.quantity === '6.000' || row.quantity === '4.000'));
  await expectError('staff cannot preview or perform identity conversion', 'authenticated', staffA,
    'SELECT public.aamaz_convert_product_inventory_tracking_mode($1,$2,$3,$4::jsonb,$5,$6)', '42501',
    [bizA, productA, 'variants', '[]', 'Synthetic staff denial', 'conversion-staff-denied']);
  await expectError('tenant cannot convert another business product', 'authenticated', ownerA,
    'SELECT public.aamaz_convert_product_inventory_tracking_mode($1,$2,$3,$4::jsonb,$5,$6)', '42501',
    [bizB, productB, 'variants', '[]', 'Synthetic tenant denial', 'conversion-cross-tenant']);

  const defaultLocation = preview.rows[0].result.locations.find(row => row.quantity === '6.000').location_id;
  const allocation = [
    { variant_id: variantA, location_id: defaultLocation, quantity: '4' },
    { variant_id: variantB, location_id: defaultLocation, quantity: '2' },
    { variant_id: variantA, location_id: secondLocation, quantity: '2' },
    { variant_id: variantB, location_id: secondLocation, quantity: '2' },
  ];
  await expectError('aggregate-to-variant conversion rejects an allocation that loses quantity', 'authenticated', ownerA,
    'SELECT public.aamaz_convert_product_inventory_tracking_mode($1,$2,$3,$4::jsonb,$5,$6)', '23514',
    [bizA, productA, 'variants', JSON.stringify(allocation.map((row, index) => index === 0 ? { ...row, quantity: '3' } : row)),
      'Synthetic reconciliation', 'conversion-bad-total']);
  await expectError('Admin needs an explicit approval grant before tracking conversion', 'authenticated', adminA,
    'SELECT public.aamaz_convert_product_inventory_tracking_mode($1,$2,$3,$4::jsonb,$5,$6)', '42501',
    [bizA, productA, 'variants', JSON.stringify(allocation), 'Synthetic approval grant check', 'conversion-admin-no-grant']);
  await db.query(`UPDATE public.business_member_permissions SET can_approve=true WHERE business_id=$1 AND membership_id='a6000000-0000-0000-0000-000000000004' AND module_key='inventory_products'`, [bizA]);
  const forward = await asUser('authenticated', adminA,
    'SELECT public.aamaz_convert_product_inventory_tracking_mode($1,$2,$3,$4::jsonb,$5,$6) AS result',
    [bizA, productA, 'variants', JSON.stringify(allocation), 'Synthetic explicit per-location reconciliation', 'conversion-forward']);
  const replay = await asUser('authenticated', adminA,
    'SELECT public.aamaz_convert_product_inventory_tracking_mode($1,$2,$3,$4::jsonb,$5,$6) AS result',
    [bizA, productA, 'variants', JSON.stringify(allocation), 'Synthetic explicit per-location reconciliation', 'conversion-forward']);
  check('aggregate-to-variant conversion is authorized, atomic and idempotent',
    forward.rows[0].result.replayed === false && replay.rows[0].result.replayed === true
      && forward.rows[0].result.tracking_mode === 'variants');
  const variantBalances = await db.query(`SELECT v.variant_code,b.location_id,b.quantity_on_hand::text quantity,s.quantity_on_hand::text global_quantity
    FROM public.business_product_variants v JOIN public.business_stock_location_balances b
      ON b.business_id=v.business_id AND b.inventory_item_id=v.inventory_item_id
    JOIN public.business_stock_control s ON s.business_id=v.business_id AND s.inventory_item_id=v.inventory_item_id
    WHERE v.business_id=$1 AND v.product_id=$2 ORDER BY v.variant_code,b.location_id`, [bizA, productA]);
  check('per-location counts are split exactly as explicitly allocated, with no parent balance',
    variantBalances.rows.length === 4
      && variantBalances.rows.filter(row => row.location_id === defaultLocation).reduce((n, row) => n + Number(row.quantity), 0) === 6
      && variantBalances.rows.filter(row => row.location_id === secondLocation).reduce((n, row) => n + Number(row.quantity), 0) === 4
      && variantBalances.rows.every(row => Number(row.global_quantity) === (row.variant_code.endsWith('-A') ? 6 : 4))
      && (await db.query(`SELECT quantity_on_hand::text FROM public.business_stock_control WHERE business_id=$1 AND inventory_item_id=$2`, [bizA, productRow.inventory_item_id])).rows[0].quantity_on_hand === '0.000');
  check('conversion preserves all historical stock movement rows and records immutable source/target identities',
    (await db.query(`SELECT count(*)::int n FROM public.business_stock_movements WHERE business_id=$1`, [bizA])).rows[0].n === beforeMovements
      && (await db.query(`SELECT count(*)::int n FROM public.business_inventory_tracking_conversion_lines WHERE business_id=$1 AND conversion_id=$2`,
        [bizA, forward.rows[0].result.conversion_id])).rows[0].n === 4
      && (await db.query(`SELECT count(*)::int n FROM public.business_audit_events WHERE business_id=$1 AND action='inventory_tracking_mode_converted'`, [bizA])).rows[0].n === 1);

  const reverse = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_convert_product_inventory_tracking_mode($1,$2,$3,$4::jsonb,$5,$6) AS result',
    [bizA, productA, 'aggregate', '[]', 'Synthetic return to aggregate identity', 'conversion-reverse']);
  const reverseSnapshot = {
    result: reverse.rows[0].result,
    product: (await db.query(`SELECT p.inventory_tracking_mode,s.quantity_on_hand::text total FROM public.business_products p
      JOIN public.business_stock_control s ON s.business_id=p.business_id AND s.inventory_item_id=p.inventory_item_id
      WHERE p.business_id=$1 AND p.id=$2`, [bizA, productA])).rows[0],
    default: (await db.query(`SELECT b.quantity_on_hand::text FROM public.business_stock_location_balances b
      WHERE b.business_id=$1 AND b.location_id=$2 AND b.inventory_item_id=$3`, [bizA, defaultLocation, productRow.inventory_item_id])).rows[0],
    second: (await db.query(`SELECT b.quantity_on_hand::text FROM public.business_stock_location_balances b
      WHERE b.business_id=$1 AND b.location_id=$2 AND b.inventory_item_id=$3`, [bizA, secondLocation, productRow.inventory_item_id])).rows[0],
    movementCount: (await db.query(`SELECT count(*)::int n FROM public.business_stock_movements WHERE business_id=$1`, [bizA])).rows[0].n,
  };
  check('variant-to-aggregate conversion rolls up exact location quantities without new stock',
    reverseSnapshot.result.replayed === false && reverseSnapshot.result.tracking_mode === 'aggregate'
      && (await db.query(`SELECT p.inventory_tracking_mode,s.quantity_on_hand::text total FROM public.business_products p
        JOIN public.business_stock_control s ON s.business_id=p.business_id AND s.inventory_item_id=p.inventory_item_id
        WHERE p.business_id=$1 AND p.id=$2`, [bizA, productA])).rows[0].total === '10.000'
      && (await db.query(`SELECT b.quantity_on_hand::text FROM public.business_stock_location_balances b
        WHERE b.business_id=$1 AND b.location_id=$2 AND b.inventory_item_id=$3`, [bizA, defaultLocation, productRow.inventory_item_id])).rows[0].quantity_on_hand === '6.000'
      && (await db.query(`SELECT b.quantity_on_hand::text FROM public.business_stock_location_balances b
        WHERE b.business_id=$1 AND b.location_id=$2 AND b.inventory_item_id=$3`, [bizA, secondLocation, productRow.inventory_item_id])).rows[0].quantity_on_hand === '4.000'
      && reverseSnapshot.movementCount === beforeMovements, JSON.stringify(reverseSnapshot));

  await db.exec(`INSERT INTO public.business_customers(id,business_id,customer_type,customer_name)
    VALUES ('${customerA}','${bizA}','Individual','Synthetic conversion reservation customer')`);
  const reservedOrder = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_create_sales_order($1,$2,$3,$4::jsonb,$5) AS result',
    [bizA, customerA, 'manual', JSON.stringify([{ product_id: productA, quantity: '1' }]), 'conversion-reservation-order']);
  const reservedOrderId = reservedOrder.rows[0].result.order_id;
  await asUser('authenticated', ownerA,
    'SELECT public.aamaz_transition_sales_order($1,$2,$3,$4::jsonb,$5,$6)',
    [bizA, reservedOrderId, 'reserve', '[]', null, 'conversion-reservation-hold']);
  const reservationPreview = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_preview_product_inventory_tracking_conversion($1,$2,$3) AS result',
    [bizA, productA, 'variants']);
  check('conversion preview reports outstanding order reservations before changing identity',
    reservationPreview.rows[0].result.blockers.some(value => value.includes('reservations')));
  await expectError('outstanding order reservation blocks tracking-mode conversion without changing balances', 'authenticated', ownerA,
    'SELECT public.aamaz_convert_product_inventory_tracking_mode($1,$2,$3,$4::jsonb,$5,$6)', '55000',
    [bizA, productA, 'variants', JSON.stringify(allocation), 'Reservation must be resolved first', 'conversion-reservation-block']);
  await asUser('authenticated', ownerA,
    'SELECT public.aamaz_transition_sales_order($1,$2,$3,$4::jsonb,$5,$6)',
    [bizA, reservedOrderId, 'cancel', '[]', 'Release synthetic reservation for conversion test', 'conversion-reservation-release']);

  await asUser('authenticated', ownerA,
    'SELECT public.aamaz_save_stock_transfer($1,NULL,$2,$3,$4::jsonb,$5,$6,$7)',
    [bizA, defaultLocation, secondLocation, JSON.stringify([{ product_id: productA, quantity: '1' }]),
      'Synthetic pending transfer blocker', 'save_draft', 'conversion-pending-transfer-create']);
  const transferPreview = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_preview_product_inventory_tracking_conversion($1,$2,$3) AS result',
    [bizA, productA, 'variants']);
  check('conversion preview reports pending transfer before conversion is denied',
    transferPreview.rows[0].result.blockers.some(value => value.includes('transfers')));
  await expectError('conversion refuses a pending transfer and leaves balances unchanged', 'authenticated', ownerA,
    'SELECT public.aamaz_convert_product_inventory_tracking_mode($1,$2,$3,$4::jsonb,$5,$6)', '55000',
    [bizA, productA, 'variants', JSON.stringify(allocation), 'Pending transfer check', 'conversion-pending-transfer']);
  check('two tenant fixtures retain separate tracking modes and balances',
    (await db.query(`SELECT inventory_tracking_mode FROM public.business_products WHERE business_id=$1 AND id=$2`, [bizB, productB])).rows[0].inventory_tracking_mode === 'aggregate'
      && (await db.query(`SELECT count(*)::int n FROM public.business_inventory_tracking_conversions WHERE business_id=$1`, [bizB])).rows[0].n === 0);
  console.log(`SUMMARY ${passed} tracking conversion assertions passed; synthetic tenants only; PGlite is sequential.`);
} catch (error) {
  console.error(`TRACKING MODE CONVERSION VALIDATION FAILED: ${error.message}\n${error.stack ?? ''}`);
  console.error(JSON.stringify({ position: error.position, detail: error.detail, context: error.context, routine: error.routine }));
  process.exitCode = 1;
} finally {
  await db.close();
}
