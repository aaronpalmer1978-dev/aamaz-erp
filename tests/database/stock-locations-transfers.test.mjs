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

const businessA = '81000000-0000-0000-0000-000000000001';
const businessB = '81000000-0000-0000-0000-000000000002';
const businessNew = '81000000-0000-0000-0000-000000000003';
const ownerA = '82000000-0000-0000-0000-000000000001';
const adminA = '82000000-0000-0000-0000-000000000002';
const staffA = '82000000-0000-0000-0000-000000000003';
const managerA = '82000000-0000-0000-0000-000000000004';
const ownerB = '82000000-0000-0000-0000-000000000005';
const ownerNew = '82000000-0000-0000-0000-000000000006';
const memberOwnerA = '83000000-0000-0000-0000-000000000001';
const memberAdminA = '83000000-0000-0000-0000-000000000002';
const memberStaffA = '83000000-0000-0000-0000-000000000003';
const memberManagerA = '83000000-0000-0000-0000-000000000004';
const memberOwnerB = '83000000-0000-0000-0000-000000000005';
const productA = '84000000-0000-0000-0000-000000000001';
const productAliasA = '84000000-0000-0000-0000-000000000002';
const productB = '84000000-0000-0000-0000-000000000003';
const productC = '84000000-0000-0000-0000-000000000004';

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
  const locationMigration = '202611100038_stock_locations_and_transfers.sql';
  const reservationMigration = '202611100039_location_aware_stock_reservations.sql';
  const stocktakeSerializationMigration = '202611100040_stocktake_creation_serialization.sql';
  const variantInventoryMigration = '202611100041_variant_inventory_tracking.sql';
  const stocktakeTemplatesMigration = '202611100042_stocktake_templates_and_workflow.sql';
  const stocktakeWorkflowRpcsMigration = '202611100043_stocktake_workflow_rpcs.sql';
  const stocktakeStaleReviewMigration = '202611160044_stocktake_stale_review_return.sql';
  const trackingModeConversionMigration = '202611160045_tracking_mode_conversion.sql';
  const stocktakeCorrectionMigration = '202611160046_posted_stocktake_corrections.sql';
  const stocktakePostSerializationMigration = '202611160047_stocktake_post_idempotency_serialization.sql';
  const correctionLockOrderMigration = '202611160048_stocktake_correction_lock_order.sql';
  const locationSql = await readFile(path.join(repo, 'supabase', 'migrations', locationMigration), 'utf8');
  const reservationSql = await readFile(path.join(repo, 'supabase', 'migrations', reservationMigration), 'utf8');
  const stocktakeSerializationSql = await readFile(path.join(repo, 'supabase', 'migrations', stocktakeSerializationMigration), 'utf8');
  const variantInventorySql = await readFile(path.join(repo, 'supabase', 'migrations', variantInventoryMigration), 'utf8');
  for (const migration of migrations.filter(name => ![
    locationMigration, reservationMigration, stocktakeSerializationMigration, variantInventoryMigration,
    stocktakeTemplatesMigration, stocktakeWorkflowRpcsMigration, stocktakeStaleReviewMigration,
    trackingModeConversionMigration, stocktakeCorrectionMigration,
    stocktakePostSerializationMigration, correctionLockOrderMigration,
    '202611260050_stocktake_create_owner_admin_gate.sql',
  ].includes(name))) {
    await db.exec(await readFile(path.join(repo, 'supabase', 'migrations', migration), 'utf8'));
  }
  check('all migrations through 037 apply before location migration 038', true);

  await db.exec(`
    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
      ('${ownerA}','owner-a@test.invalid',now()),('${adminA}','admin-a@test.invalid',now()),
      ('${staffA}','staff-a@test.invalid',now()),('${managerA}','manager-a@test.invalid',now()),
      ('${ownerB}','owner-b@test.invalid',now()),('${ownerNew}','owner-new@test.invalid',now());
    INSERT INTO public.businesses(id,legal_name,is_active) VALUES
      ('${businessA}','AAMAZ Creations synthetic',true),
      ('${businessB}','Smiddys 3d Prints synthetic',true);
    INSERT INTO public.business_settings(business_id) VALUES ('${businessA}'),('${businessB}');
    INSERT INTO public.business_memberships(id,business_id,user_id,role,is_active) VALUES
      ('${memberOwnerA}','${businessA}','${ownerA}','owner',true),
      ('${memberAdminA}','${businessA}','${adminA}','admin',true),
      ('${memberStaffA}','${businessA}','${staffA}','staff',true),
      ('${memberManagerA}','${businessA}','${managerA}','manager',true),
      ('${memberOwnerB}','${businessB}','${ownerB}','owner',true);
    INSERT INTO public.business_products(business_id,id,sku,product_name,base_unit,track_stock) VALUES
      ('${businessA}','${productA}','SYN-LOCATION-01','Synthetic physical item','each',true),
      ('${businessA}','${productAliasA}','SYN-LOCATION-ALIAS','Second identity, same item','each',true),
      ('${businessA}','${productC}','SYN-LOCATION-02','Synthetic location reservation item','each',true),
      ('${businessB}','${productB}','SYN-LOCATION-01','Other tenant item','each',true);
    UPDATE public.business_inventory_settings SET posting_enabled=true, market_pos_enabled=true
      WHERE business_id IN ('${businessA}','${businessB}');
  `);
  await asUser('authenticated', ownerA,
    'SELECT public.aamaz_link_business_product_inventory_item($1,$2,$3,$4,$5)',
    [businessA, productAliasA,
      (await db.query('SELECT inventory_item_id FROM public.business_products WHERE business_id=$1 AND id=$2', [businessA, productA])).rows[0].inventory_item_id,
      'Synthetic commercial identities share one physical item', 'location-shared-link']);
  const itemA = (await db.query('SELECT inventory_item_id FROM public.business_products WHERE business_id=$1 AND id=$2', [businessA, productA])).rows[0].inventory_item_id;
  const itemB = (await db.query('SELECT inventory_item_id FROM public.business_products WHERE business_id=$1 AND id=$2', [businessB, productB])).rows[0].inventory_item_id;
  await asUser('authenticated', ownerA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6)',
    [businessA, productA, 20, 'Synthetic pre-migration opening count', 'location-backfill-a', null]);
  await asUser('authenticated', ownerB,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6)',
    [businessB, productB, 9, 'Synthetic pre-migration opening count', 'location-backfill-b', null]);
  const beforeMovementCounts = await db.query(`SELECT business_id,count(*)::int AS n
    FROM public.business_stock_movements WHERE business_id IN ($1,$2) GROUP BY business_id ORDER BY business_id`, [businessA, businessB]);
  const beforeAuditCount = (await db.query(`SELECT count(*)::int AS n FROM public.business_audit_events
    WHERE entity_type='stock_movement' AND action='stock_adjusted' AND business_id=$1`, [businessA])).rows[0].n;

  await db.exec(locationSql);
  check('forward migration 038 applies without modifying migrations 001-037', true);
  await db.exec(reservationSql);
  check('forward migration 039 applies location-aware reservation and lock-order safeguards', true);
  await db.exec(stocktakeSerializationSql);
  await db.exec(variantInventorySql);
  check('forward migrations 040–041 apply after location and reservation foundations', true);
  const backfill = await db.query(`SELECT l.business_id,l.is_default,b.quantity_on_hand::text AS location_quantity,
      s.quantity_on_hand::text AS tenant_total,count(m.id)::int AS movement_count
    FROM public.business_stock_locations l
    JOIN public.business_stock_location_balances b ON b.business_id=l.business_id AND b.location_id=l.id
    JOIN public.business_stock_control s ON s.business_id=b.business_id AND s.inventory_item_id=b.inventory_item_id
    LEFT JOIN public.business_stock_movements m ON m.business_id=s.business_id AND m.inventory_item_id=s.inventory_item_id
    WHERE b.business_id=$1 AND b.inventory_item_id=$2
    GROUP BY l.business_id,l.is_default,b.quantity_on_hand,s.quantity_on_hand`, [businessA, itemA]);
  check('migration maps existing aggregate stock to one default location without movement or quantity changes',
    backfill.rows.length === 1 && backfill.rows[0].is_default
      && backfill.rows[0].location_quantity === '20.000' && backfill.rows[0].tenant_total === '20.000'
      && backfill.rows[0].movement_count === beforeMovementCounts.rows[0].n);
  check('migration creates no stock movement and records a system audit for the default location',
    (await db.query(`SELECT count(*)::int AS n FROM public.business_stock_movements
      WHERE business_id=$1 AND inventory_item_id=$2`, [businessA, itemA])).rows[0].n === beforeMovementCounts.rows[0].n
      && (await db.query(`SELECT count(*)::int AS n FROM public.business_audit_events
      WHERE business_id=$1 AND entity_type='stock_location' AND action='stock_location_default_created'`, [businessA])).rows[0].n === 1
      && beforeAuditCount === beforeMovementCounts.rows[0].n);
  check('each pre-existing tenant receives exactly one active default location',
    (await db.query(`SELECT count(*)::int AS n FROM public.business_stock_locations
      WHERE business_id IN ($1,$2) AND is_default`, [businessA, businessB])).rows[0].n === 2);
  await expectError('authenticated staff cannot directly insert a stock location', 'authenticated', staffA,
    `INSERT INTO public.business_stock_locations(business_id,name) VALUES($1,'Forbidden')`, '42501', [businessA]);
  await expectError('authenticated Owner cannot directly edit a location balance', 'authenticated', ownerA,
    `UPDATE public.business_stock_location_balances SET quantity_on_hand=99 WHERE business_id=$1 AND inventory_item_id=$2`, '42501', [businessA, itemA]);

  const defaults = await db.query(`SELECT business_id,id,name FROM public.business_stock_locations
    WHERE is_default ORDER BY business_id`);
  const defaultA = defaults.rows.find(row => row.business_id === businessA).id;
  const defaultB = defaults.rows.find(row => row.business_id === businessB).id;
  const createdLocation = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_manage_stock_location($1,NULL,$2,$3,$4,$5) AS result',
    [businessA, 'create', 'Workshop', 'Synthetic additional storage area', 'location-create-a']);
  const workshop = createdLocation.rows[0].result.location_id;
  const createdBLocation = await asUser('authenticated', ownerB,
    'SELECT public.aamaz_manage_stock_location($1,NULL,$2,$3,$4,$5) AS result',
    [businessB, 'create', 'Workshop', 'Independent tenant location', 'location-create-b']);
  check('tenants can independently use the same configured location name',
    createdBLocation.rows[0].result.location_id !== workshop && defaultA !== defaultB);
  const adminLocation = await asUser('authenticated', adminA,
    'SELECT public.aamaz_manage_stock_location($1,NULL,$2,$3,$4,$5) AS result',
    [businessA, 'create', 'Admin location', 'Created by a tenant administrator', 'admin-location-create']);
  const renamedLocation = await asUser('authenticated', adminA,
    'SELECT public.aamaz_manage_stock_location($1,$2,$3,$4,$5,$6) AS result',
    [businessA, workshop, 'rename', 'Workshop A', 'Tenant administrator renamed location', 'admin-location-rename']);
  const renameReplay = await asUser('authenticated', adminA,
    'SELECT public.aamaz_manage_stock_location($1,$2,$3,$4,$5,$6) AS result',
    [businessA, workshop, 'rename', 'Workshop A', 'Tenant administrator renamed location', 'admin-location-rename']);
  check('Owner/Admin can create and rename tenant locations with idempotent audited changes',
    adminLocation.rows[0].result.replayed === false && renamedLocation.rows[0].result.location_id === workshop
      && renameReplay.rows[0].result.replayed === true
      && (await db.query(`SELECT name FROM public.business_stock_locations WHERE business_id=$1 AND id=$2`, [businessA, workshop])).rows[0].name === 'Workshop A');
  check('creating a location creates only zero balances and does not change existing stock',
    (await db.query(`SELECT count(*)::int AS n,min(quantity_on_hand)::text AS q
      FROM public.business_stock_location_balances WHERE business_id=$1 AND location_id=$2`, [businessA, workshop])).rows[0].n >= 2
      && (await db.query(`SELECT min(quantity_on_hand)::text AS q FROM public.business_stock_location_balances
        WHERE business_id=$1 AND location_id=$2`, [businessA, workshop])).rows[0].q === '0.000'
      && (await db.query(`SELECT quantity_on_hand::text FROM public.business_stock_control
        WHERE business_id=$1 AND inventory_item_id=$2`, [businessA, itemA])).rows[0].quantity_on_hand === '20.000');

  const itemC = (await db.query(`SELECT inventory_item_id FROM public.business_products
    WHERE business_id=$1 AND id=$2`, [businessA, productC])).rows[0].inventory_item_id;
  await asUser('authenticated', ownerA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6)',
    [businessA, productC, 6, 'Synthetic location reservation setup', 'location-reservation-stock-in', null]);
  const toWorkshop = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_save_stock_transfer($1,NULL,$2,$3,$4::jsonb,$5,$6,$7) AS result',
    [businessA, defaultA, workshop, JSON.stringify([{ product_id: productC, quantity: '6' }]),
      'Hold all synthetic stock outside the order location', 'submit', 'location-reservation-to-workshop']);
  const toWorkshopId = toWorkshop.rows[0].result.transfer_id;
  await asUser('authenticated', adminA,
    'SELECT public.aamaz_review_stock_transfer($1,$2,$3,$4,$5)',
    [businessA, toWorkshopId, 'approve', null, 'location-reservation-to-workshop-post']);
  const customerC = '85000000-0000-0000-0000-000000000001';
  await db.exec(`INSERT INTO public.business_customers(id,business_id,customer_type,customer_name)
    VALUES ('${customerC}','${businessA}','Individual','Synthetic location reservation customer')`);
  const locationOrder = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_create_sales_order($1,$2,$3,$4::jsonb,$5) AS result',
    [businessA, customerC, 'manual', JSON.stringify([{ product_id: productC, quantity: '1' }]), 'location-reservation-order']);
  const locationOrderId = locationOrder.rows[0].result.order_id;
  await expectError('order reservation cannot use stock physically held at a different location', 'authenticated', ownerA,
    'SELECT public.aamaz_transition_sales_order($1,$2,$3,$4::jsonb,$5,$6)', '23514',
    [businessA, locationOrderId, 'reserve', '[]', null, 'location-reservation-order-denied']);
  const locationEvent = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_create_market_event($1,$2,$3::date,$4,$5) AS result',
    [businessA, 'Synthetic location reservation market', '2026-11-30', 'Synthetic venue', 'location-reservation-event']);
  const locationEventId = locationEvent.rows[0].result.event_id;
  await expectError('market reservation cannot use stock physically held at a different location', 'authenticated', ownerA,
    'SELECT public.aamaz_reserve_market_stock($1,$2,$3::jsonb,$4)', '23514',
    [businessA, locationEventId, JSON.stringify([{ product_id: productC, quantity: '1' }]), 'location-reservation-market-denied']);
  check('failed cross-location reservations leave stock, order and market records unchanged',
    (await db.query(`SELECT quantity_on_hand::text FROM public.business_stock_control
      WHERE business_id=$1 AND inventory_item_id=$2`, [businessA, itemC])).rows[0].quantity_on_hand === '6.000'
      && (await db.query(`SELECT quantity_on_hand::text FROM public.business_stock_location_balances
        WHERE business_id=$1 AND location_id=$2 AND inventory_item_id=$3`, [businessA, defaultA, itemC])).rows[0].quantity_on_hand === '0.000'
      && (await db.query(`SELECT quantity_on_hand::text FROM public.business_stock_location_balances
        WHERE business_id=$1 AND location_id=$2 AND inventory_item_id=$3`, [businessA, workshop, itemC])).rows[0].quantity_on_hand === '6.000'
      && (await db.query(`SELECT reserved_quantity::text FROM public.business_sales_order_lines
        WHERE business_id=$1 AND order_id=$2`, [businessA, locationOrderId])).rows[0].reserved_quantity === '0.000'
      && (await db.query(`SELECT count(*)::int AS n FROM public.business_market_event_allocations
        WHERE business_id=$1 AND event_id=$2`, [businessA, locationEventId])).rows[0].n === 0);
  const backToDefault = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_save_stock_transfer($1,NULL,$2,$3,$4::jsonb,$5,$6,$7) AS result',
    [businessA, workshop, defaultA, JSON.stringify([{ product_id: productC, quantity: '6' }]),
      'Return synthetic stock to the order location', 'submit', 'location-reservation-back-default']);
  await asUser('authenticated', adminA,
    'SELECT public.aamaz_review_stock_transfer($1,$2,$3,$4,$5)',
    [businessA, backToDefault.rows[0].result.transfer_id, 'approve', null, 'location-reservation-back-default-post']);
  const validOrderReserve = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_transition_sales_order($1,$2,$3,$4::jsonb,$5,$6) AS result',
    [businessA, locationOrderId, 'reserve', '[]', null, 'location-reservation-order-valid']);
  const validMarketReserve = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_reserve_market_stock($1,$2,$3::jsonb,$4) AS result',
    [businessA, locationEventId, JSON.stringify([{ product_id: productC, quantity: '5' }]), 'location-reservation-market-valid']);
  await expectError('order and market reservations share the same physical-location availability', 'authenticated', ownerA,
    'SELECT public.aamaz_reserve_market_stock($1,$2,$3::jsonb,$4)', '23514',
    [businessA, locationEventId, JSON.stringify([{ product_id: productC, quantity: '1' }]), 'location-reservation-market-overflow']);
  check('order and market reservations together never exceed one location balance',
    validOrderReserve.rows[0].result.status === 'reserved'
      && validMarketReserve.rows[0].result.replayed === false
      && (await db.query(`SELECT quantity_on_hand::text FROM public.business_stock_control
        WHERE business_id=$1 AND inventory_item_id=$2`, [businessA, itemC])).rows[0].quantity_on_hand === '6.000'
      && (await db.query(`SELECT quantity_on_hand::text FROM public.business_stock_location_balances
        WHERE business_id=$1 AND location_id=$2 AND inventory_item_id=$3`, [businessA, defaultA, itemC])).rows[0].quantity_on_hand === '6.000'
      && (await db.query(`SELECT coalesce(sum(reserved_quantity-fulfilled_quantity-released_quantity),0)::text AS q
        FROM public.business_sales_order_lines WHERE business_id=$1 AND inventory_item_id=$2`, [businessA, itemC])).rows[0].q === '1.000'
      && (await db.query(`SELECT coalesce(sum(reserved_quantity-sold_quantity-released_quantity),0)::text AS q
        FROM public.business_market_event_allocations WHERE business_id=$1 AND inventory_item_id=$2`, [businessA, itemC])).rows[0].q === '5.000');
  const reservedTransfer = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_save_stock_transfer($1,NULL,$2,$3,$4::jsonb,$5,$6,$7) AS result',
    [businessA, defaultA, workshop, JSON.stringify([{ product_id: productC, quantity: '1' }]),
      'Attempt to transfer reserved stock', 'submit', 'location-reservation-transfer-denied']);
  await expectError('transfer approval cannot remove stock committed to orders and market allocations', 'authenticated', adminA,
    'SELECT public.aamaz_review_stock_transfer($1,$2,$3,$4,$5)', '23514',
    [businessA, reservedTransfer.rows[0].result.transfer_id, 'approve', null, 'location-reservation-transfer-denied-post']);
  await expectError('Staff cannot create or rename locations', 'authenticated', staffA,
    'SELECT public.aamaz_manage_stock_location($1,NULL,$2,$3,$4,$5)', '42501',
    [businessA, 'create', 'Staff storage', 'Not authorized', 'staff-location-create']);
  await expectError('Manager cannot create locations', 'authenticated', managerA,
    'SELECT public.aamaz_manage_stock_location($1,NULL,$2,$3,$4,$5)', '42501',
    [businessA, 'create', 'Manager storage', 'Not authorized', 'manager-location-create']);
  await expectError('staff cannot rename a tenant location', 'authenticated', staffA,
    'SELECT public.aamaz_manage_stock_location($1,$2,$3,$4,$5,$6)', '42501',
    [businessA, workshop, 'rename', 'Unauthorized name', 'Not authorized', 'staff-location-rename']);
  await expectError('staff cannot deactivate a tenant location', 'authenticated', staffA,
    'SELECT public.aamaz_manage_stock_location($1,$2,$3,NULL,$4,$5)', '42501',
    [businessA, workshop, 'deactivate', 'Not authorized', 'staff-location-deactivate']);
  await expectError('cross-tenant Owner cannot create a location for another business', 'authenticated', ownerB,
    'SELECT public.aamaz_manage_stock_location($1,NULL,$2,$3,$4,$5)', '42501',
    [businessA, 'create', 'Injected', 'Cross-tenant attempt', 'cross-tenant-location']);
  await expectError('default location cannot be deactivated', 'authenticated', adminA,
    'SELECT public.aamaz_manage_stock_location($1,$2,$3,NULL,$4,$5)', '23514',
    [businessA, defaultA, 'deactivate', 'Synthetic safety test', 'deactivate-default']);

  await db.exec(`INSERT INTO public.business_member_permissions(
      business_id,membership_id,module_key,can_view,can_create,can_edit
    ) VALUES ('${businessA}','${memberStaffA}','inventory_products',true,true,true)`);
  await expectError('Staff product create/edit grants do not permit location creation', 'authenticated', staffA,
    'SELECT public.aamaz_manage_stock_location($1,NULL,$2,$3,$4,$5)', '42501',
    [businessA, 'create', 'Granted staff location', 'Product access is not location authority', 'staff-grant-location-create']);
  await expectError('Staff product edit grant does not permit location rename', 'authenticated', staffA,
    'SELECT public.aamaz_manage_stock_location($1,$2,$3,$4,$5,$6)', '42501',
    [businessA, workshop, 'rename', 'Unauthorized by product grant', 'Product access is not location authority', 'staff-grant-location-rename']);
  await expectError('Staff product edit grant does not permit location deactivation', 'authenticated', staffA,
    'SELECT public.aamaz_manage_stock_location($1,$2,$3,NULL,$4,$5)', '42501',
    [businessA, workshop, 'deactivate', 'Product access is not location authority', 'staff-grant-location-deactivate']);
  await expectError('staff without an action grant cannot request a transfer', 'authenticated', managerA,
    'SELECT public.aamaz_save_stock_transfer($1,NULL,$2,$3,$4::jsonb,$5,$6,$7)', '42501',
    [businessA, defaultA, workshop, JSON.stringify([{ product_id: productA, quantity: '6' }]),
      'Unpermitted request', 'submit', 'transfer-denied-staff']);
  await expectError('a tenant cannot submit a transfer using another tenant location', 'authenticated', ownerA,
    'SELECT public.aamaz_save_stock_transfer($1,NULL,$2,$3,$4::jsonb,$5,$6,$7)', 'P0002',
    [businessA, defaultA, defaultB, JSON.stringify([{ product_id: productA, quantity: '1' }]),
      'Cross-tenant location attempt', 'submit', 'transfer-cross-tenant-location']);
  await expectError('a transfer cannot repeat the same canonical item under two SKUs', 'authenticated', staffA,
    'SELECT public.aamaz_save_stock_transfer($1,NULL,$2,$3,$4::jsonb,$5,$6,$7)', '22023',
    [businessA, defaultA, workshop, JSON.stringify([
      { product_id: productA, quantity: '1' }, { product_id: productAliasA, quantity: '1' },
    ]), 'Duplicate physical identity attempt', 'submit', 'transfer-duplicate-item']);

  const unrelatedRecordsBeforeTransfer = (await db.query(`SELECT
    (SELECT count(*) FROM public.business_market_sales WHERE business_id=$1)
    + (SELECT count(*) FROM public.business_sales_orders WHERE business_id=$1)
    + (SELECT count(*) FROM public.business_journal_drafts WHERE business_id=$1) AS n`, [businessA])).rows[0].n;
  const request = await asUser('authenticated', staffA,
    'SELECT public.aamaz_save_stock_transfer($1,NULL,$2,$3,$4::jsonb,$5,$6,$7) AS result',
    [businessA, defaultA, workshop, JSON.stringify([{ product_id: productA, quantity: '6' }]),
      'Synthetic transfer request', 'submit', 'transfer-submit-001']);
  const transferId = request.rows[0].result.transfer_id;
  check('authorized staff can submit transfer requests without changing stock',
    request.rows[0].result.status === 'submitted'
      && (await db.query(`SELECT quantity_on_hand::text FROM public.business_stock_control
        WHERE business_id=$1 AND inventory_item_id=$2`, [businessA, itemA])).rows[0].quantity_on_hand === '20.000'
      && (await db.query(`SELECT status FROM public.business_stock_transfers WHERE id=$1`, [transferId])).rows[0].status === 'submitted');
  await expectError('staff cannot review or post a submitted transfer', 'authenticated', staffA,
    'SELECT public.aamaz_review_stock_transfer($1,$2,$3,$4,$5)', '42501',
    [businessA, transferId, 'approve', null, 'transfer-staff-approve']);
  const posted = await asUser('authenticated', adminA,
    'SELECT public.aamaz_review_stock_transfer($1,$2,$3,$4,$5) AS result',
    [businessA, transferId, 'approve', 'Synthetic approval', 'transfer-admin-approve-001']);
  const retry = await asUser('authenticated', adminA,
    'SELECT public.aamaz_review_stock_transfer($1,$2,$3,$4,$5) AS result',
    [businessA, transferId, 'approve', 'Synthetic approval', 'transfer-admin-approve-001']);
  const afterPost = await db.query(`SELECT b.location_id,b.quantity_on_hand::text AS quantity
    FROM public.business_stock_location_balances b WHERE b.business_id=$1 AND b.inventory_item_id=$2
    ORDER BY b.location_id`, [businessA, itemA]);
  const transferMovements = await db.query(`SELECT movement_type,location_id,quantity_delta::text AS delta,
      quantity_before::text AS before,quantity_after::text AS after,source_type
    FROM public.business_stock_movements WHERE business_id=$1 AND source_stock_transfer_id=$2 ORDER BY movement_type`, [businessA, transferId]);
  check('Owner/Admin approval atomically posts paired location movements and preserves tenant total',
    posted.rows[0].result.status === 'posted' && posted.rows[0].result.movement_ids.length === 2
      && afterPost.rows.find(row => row.location_id === defaultA).quantity === '14.000'
      && afterPost.rows.find(row => row.location_id === workshop).quantity === '6.000'
      && (await db.query(`SELECT quantity_on_hand::text FROM public.business_stock_control
        WHERE business_id=$1 AND inventory_item_id=$2`, [businessA, itemA])).rows[0].quantity_on_hand === '20.000'
      && transferMovements.rows.length === 2
      && transferMovements.rows.every(row => row.source_type === 'stock_transfer')
      && transferMovements.rows.find(row => row.movement_type === 'transfer_out').delta === '-6.000'
      && transferMovements.rows.find(row => row.movement_type === 'transfer_in').delta === '6.000');
  await expectError('location holding physical stock cannot be deactivated', 'authenticated', adminA,
    'SELECT public.aamaz_manage_stock_location($1,$2,$3,NULL,$4,$5)', '23514',
    [businessA, workshop, 'deactivate', 'Location still contains stock', 'deactivate-stocked-location']);
  check('approval retry is idempotent and movement audit is retained', retry.rows[0].result.replayed === true
      && (await db.query(`SELECT count(*)::int AS n FROM public.business_stock_movements
        WHERE business_id=$1 AND source_stock_transfer_id=$2`, [businessA, transferId])).rows[0].n === 2
      && (await db.query(`SELECT count(*)::int AS n FROM public.business_audit_events
        WHERE business_id=$1 AND entity_type='stock_transfer' AND entity_id=$2 AND action='stock_transfer_posted'`, [businessA, transferId])).rows[0].n === 1);
  check('transfer creates no sale, customer order or accounting draft',
    (await db.query(`SELECT (SELECT count(*) FROM public.business_market_sales WHERE business_id=$1)
      + (SELECT count(*) FROM public.business_sales_orders WHERE business_id=$1)
      + (SELECT count(*) FROM public.business_journal_drafts WHERE business_id=$1) AS n`, [businessA])).rows[0].n
      === unrelatedRecordsBeforeTransfer);

  const shortTransfer = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_save_stock_transfer($1,NULL,$2,$3,$4::jsonb,$5,$6,$7) AS result',
    [businessA, defaultA, workshop, JSON.stringify([{ product_id: productA, quantity: '15' }]),
      'Synthetic short transfer', 'submit', 'transfer-short-submit']);
  await expectError('insufficient source stock prevents posting', 'authenticated', adminA,
    'SELECT public.aamaz_review_stock_transfer($1,$2,$3,$4,$5)', '23514',
    [businessA, shortTransfer.rows[0].result.transfer_id, 'approve', null, 'transfer-short-approve']);
  check('failed posting leaves request submitted and both location balances unchanged',
    (await db.query(`SELECT status FROM public.business_stock_transfers WHERE id=$1`, [shortTransfer.rows[0].result.transfer_id])).rows[0].status === 'submitted'
      && (await db.query(`SELECT quantity_on_hand::text FROM public.business_stock_location_balances
        WHERE business_id=$1 AND location_id=$2 AND inventory_item_id=$3`, [businessA, defaultA, itemA])).rows[0].quantity_on_hand === '14.000'
      && (await db.query(`SELECT quantity_on_hand::text FROM public.business_stock_location_balances
        WHERE business_id=$1 AND location_id=$2 AND inventory_item_id=$3`, [businessA, workshop, itemA])).rows[0].quantity_on_hand === '6.000');

  const returnRequest = await asUser('authenticated', staffA,
    'SELECT public.aamaz_save_stock_transfer($1,NULL,$2,$3,$4::jsonb,$5,$6,$7) AS result',
    [businessA, defaultA, workshop, JSON.stringify([{ product_id: productA, quantity: '2' }]),
      'Needs a corrected quantity', 'submit', 'transfer-return-submit']);
  const returned = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_review_stock_transfer($1,$2,$3,$4,$5) AS result',
    [businessA, returnRequest.rows[0].result.transfer_id, 'return', 'Please confirm the count', 'transfer-return-review']);
  check('Owner/Admin can return a request for correction without a stock effect',
    returned.rows[0].result.status === 'returned'
      && (await db.query(`SELECT quantity_on_hand::text FROM public.business_stock_control
        WHERE business_id=$1 AND inventory_item_id=$2`, [businessA, itemA])).rows[0].quantity_on_hand === '20.000');
  const resubmitted = await asUser('authenticated', staffA,
    'SELECT public.aamaz_save_stock_transfer($1,$2,$3,$4,$5::jsonb,$6,$7,$8) AS result',
    [businessA, returnRequest.rows[0].result.transfer_id, defaultA, workshop,
      JSON.stringify([{ product_id: productA, quantity: '3' }]), 'Corrected count', 'submit', 'transfer-resubmit']);
  const rejected = await asUser('authenticated', adminA,
    'SELECT public.aamaz_review_stock_transfer($1,$2,$3,$4,$5) AS result',
    [businessA, returnRequest.rows[0].result.transfer_id, 'reject', 'Duplicate market request', 'transfer-reject']);
  check('returned draft can be amended and resubmitted, and rejection remains non-posting',
    resubmitted.rows[0].result.status === 'submitted' && rejected.rows[0].result.status === 'rejected'
      && (await db.query(`SELECT count(*)::int AS n FROM public.business_stock_movements
        WHERE business_id=$1 AND source_stock_transfer_id=$2`, [businessA, returnRequest.rows[0].result.transfer_id])).rows[0].n === 0);

  const correctionSource = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_save_stock_transfer($1,NULL,$2,$3,$4::jsonb,$5,$6,$7) AS result',
    [businessA, defaultA, workshop, JSON.stringify([{ product_id: productA, quantity: '4' }]),
      'Synthetic original transfer', 'submit', 'transfer-correction-source']);
  const originalTransferId = correctionSource.rows[0].result.transfer_id;
  await asUser('authenticated', adminA,
    'SELECT public.aamaz_review_stock_transfer($1,$2,$3,$4,$5)',
    [businessA, originalTransferId, 'approve', null, 'transfer-correction-source-post']);
  const correction = await asUser('authenticated', adminA,
    'SELECT public.aamaz_create_stock_transfer_correction($1,$2,$3,$4) AS result',
    [businessA, originalTransferId, 'Correct mistaken location move', 'transfer-correction-draft']);
  const correctionId = correction.rows[0].result.transfer_id;
  const correctionLines = await db.query(`SELECT product_id,quantity::text FROM public.business_stock_transfer_lines
    WHERE business_id=$1 AND transfer_id=$2`, [businessA, correctionId]);
  const correctionPosted = await asUser('authenticated', adminA,
    'SELECT public.aamaz_save_stock_transfer($1,$2,$3,$4,$5::jsonb,$6,$7,$8) AS result',
    [businessA, correctionId, workshop, defaultA,
      JSON.stringify(correctionLines.rows.map(row => ({ product_id: row.product_id, quantity: row.quantity }))),
      'Correct mistaken location move', 'submit', 'transfer-correction-submit']);
  await asUser('authenticated', adminA,
    'SELECT public.aamaz_review_stock_transfer($1,$2,$3,$4,$5)',
    [businessA, correctionId, 'approve', null, 'transfer-correction-post']);
  check('posted transfers are corrected only through a linked compensating transfer',
    correction.rows[0].result.status === 'draft' && correctionPosted.rows[0].result.status === 'submitted'
      && (await db.query(`SELECT correction_of_transfer_id,status FROM public.business_stock_transfers WHERE id=$1`, [correctionId])).rows[0].correction_of_transfer_id === originalTransferId
      && (await db.query(`SELECT quantity_on_hand::text FROM public.business_stock_control WHERE business_id=$1 AND inventory_item_id=$2`, [businessA, itemA])).rows[0].quantity_on_hand === '20.000');
  const rollbackTransfer = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_save_stock_transfer($1,NULL,$2,$3,$4::jsonb,$5,$6,$7) AS result',
    [businessA, defaultA, workshop, JSON.stringify([{ product_id: productA, quantity: '1' }]),
      'Synthetic transaction rollback transfer', 'submit', 'transfer-audit-rollback-submit']);
  await db.exec(`CREATE FUNCTION public.reject_stock_transfer_post_audit()
    RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF NEW.entity_type='stock_transfer' AND NEW.action='stock_transfer_posted' THEN
        RAISE EXCEPTION 'synthetic transfer audit failure' USING ERRCODE='23514';
      END IF;
      RETURN NEW;
    END; $$;
    CREATE TRIGGER reject_stock_transfer_post_audit BEFORE INSERT ON public.business_audit_events
      FOR EACH ROW EXECUTE FUNCTION public.reject_stock_transfer_post_audit();`);
  await expectError('transfer audit failure rolls back both location legs', 'authenticated', adminA,
    'SELECT public.aamaz_review_stock_transfer($1,$2,$3,$4,$5)', '23514',
    [businessA, rollbackTransfer.rows[0].result.transfer_id, 'approve', null, 'transfer-audit-rollback-post']);
  await db.exec(`DROP TRIGGER reject_stock_transfer_post_audit ON public.business_audit_events;
    DROP FUNCTION public.reject_stock_transfer_post_audit();`);
  check('failed transfer audit leaves no movement and the transfer remains submitted',
    (await db.query(`SELECT status FROM public.business_stock_transfers WHERE id=$1`, [rollbackTransfer.rows[0].result.transfer_id])).rows[0].status === 'submitted'
      && (await db.query(`SELECT count(*)::int AS n FROM public.business_stock_movements WHERE source_stock_transfer_id=$1`, [rollbackTransfer.rows[0].result.transfer_id])).rows[0].n === 0
      && (await db.query(`SELECT quantity_on_hand::text FROM public.business_stock_location_balances
        WHERE business_id=$1 AND location_id=$2 AND inventory_item_id=$3`, [businessA, defaultA, itemA])).rows[0].quantity_on_hand === '14.000');
  await expectError('posted transfer cannot be edited', 'authenticated', ownerA,
    'SELECT public.aamaz_save_stock_transfer($1,$2,$3,$4,$5::jsonb,$6,$7,$8)', '55000',
    [businessA, originalTransferId, defaultA, workshop,
      JSON.stringify([{ product_id: productA, quantity: '1' }]), 'Edit posted', 'save_draft', 'transfer-edit-posted']);
  await expectError('default location cannot be physically deleted', 'authenticated', ownerA,
    `DELETE FROM public.business_stock_locations WHERE business_id=$1 AND id=$2`, '42501', [businessA, defaultA]);
  await expectError('historical transfer location cannot be physically deleted', 'authenticated', adminA,
    `DELETE FROM public.business_stock_locations WHERE business_id=$1 AND id=$2`, '42501', [businessA, workshop]);
  const archivedEmptyLocation = await asUser('authenticated', adminA,
    'SELECT public.aamaz_manage_stock_location($1,$2,$3,NULL,$4,$5) AS result',
    [businessA, adminLocation.rows[0].result.location_id, 'deactivate', 'Empty location no longer used', 'admin-location-deactivate']);
  check('Owner/Admin can deactivate an empty location while its audit record is retained',
    archivedEmptyLocation.rows[0].result.replayed === false
      && (await db.query(`SELECT is_active FROM public.business_stock_locations WHERE id=$1`, [adminLocation.rows[0].result.location_id])).rows[0].is_active === false
      && (await db.query(`SELECT count(*)::int AS n FROM public.business_stock_location_events WHERE location_id=$1`, [adminLocation.rows[0].result.location_id])).rows[0].n >= 2);
  const hiddenTransfer = await asUser('authenticated', ownerB,
    `SELECT id FROM public.business_stock_transfers WHERE business_id=$1 AND id=$2`, [businessA, originalTransferId]);
  check('cross-tenant transfer record is hidden from another business', hiddenTransfer.rows.length === 0);
  const isolated = await asUser('authenticated', ownerA,
    `SELECT id FROM public.business_stock_locations WHERE business_id=$1`, [businessB]);
  check('tenant RLS hides the other business location list', isolated.rows.length === 0);
  check('both tenants retain independent physical item totals',
    (await db.query(`SELECT quantity_on_hand::text FROM public.business_stock_control WHERE business_id=$1 AND inventory_item_id=$2`, [businessA, itemA])).rows[0].quantity_on_hand === '20.000'
      && (await db.query(`SELECT quantity_on_hand::text FROM public.business_stock_location_balances WHERE business_id=$1 AND location_id=$2 AND inventory_item_id=$3`, [businessB, defaultB, itemB])).rows[0].quantity_on_hand === '9.000');

  await db.exec(`INSERT INTO public.businesses(id,legal_name,is_active) VALUES ('${businessNew}','Synthetic new tenant',true);
    INSERT INTO public.business_settings(business_id) VALUES ('${businessNew}');
    INSERT INTO public.business_memberships(business_id,user_id,role,is_active)
      VALUES ('${businessNew}','${ownerNew}','owner',true);`);
  check('new tenants automatically receive one empty default location',
    (await db.query(`SELECT count(*)::int AS n FROM public.business_stock_locations WHERE business_id=$1 AND is_default`, [businessNew])).rows[0].n === 1
      && (await db.query(`SELECT count(*)::int AS n FROM public.business_stock_location_balances WHERE business_id=$1`, [businessNew])).rows[0].n === 0);

  console.log(`SUMMARY ${passed} tenant location and transfer assertions passed; synthetic tenants only; PGlite is sequential and does not prove independent-session PostgreSQL concurrency.`);
} catch (error) {
  console.error(`STOCK LOCATIONS/TRANSFERS VALIDATION FAILED: ${error.message}\n${error.stack ?? ''}`);
  console.error(JSON.stringify({ position: error.position, detail: error.detail, context: error.context, routine: error.routine }));
  process.exitCode = 1;
} finally {
  await db.close();
}
