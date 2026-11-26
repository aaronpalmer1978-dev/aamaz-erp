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
  console.log(`PASS ${name}`);
}

async function expectError(name, sql, code) {
  let actual;
  try {
    await db.query(sql);
  } catch (error) {
    actual = error.code;
  }
  check(name, actual === code, `expected ${code}, received ${actual ?? 'no error'}`);
}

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
  const trackingMigration = '202611070026_stock_tracking_barcode_scope.sql';
  const physicalInventoryMigration = '202611090037_shared_physical_inventory_identity.sql';
  const stockLocationsMigration = '202611100038_stock_locations_and_transfers.sql';
  const locationReservationsMigration = '202611100039_location_aware_stock_reservations.sql';
  const stocktakeSerializationMigration = '202611100040_stocktake_creation_serialization.sql';
  const variantInventoryMigration = '202611100041_variant_inventory_tracking.sql';
  const stocktakeTemplatesMigration = '202611100042_stocktake_templates_and_workflow.sql';
  const stocktakeWorkflowRpcsMigration = '202611100043_stocktake_workflow_rpcs.sql';
  const stocktakeStaleReviewMigration = '202611160044_stocktake_stale_review_return.sql';
  const trackingModeConversionMigration = '202611160045_tracking_mode_conversion.sql';
  const stocktakeCorrectionMigration = '202611160046_posted_stocktake_corrections.sql';
  const stocktakePostSerializationMigration = '202611160047_stocktake_post_idempotency_serialization.sql';
  const correctionLockOrderMigration = '202611160048_stocktake_correction_lock_order.sql';
  for (const migration of migrations.filter(name =>
    name !== trackingMigration && name !== physicalInventoryMigration
      && name !== stockLocationsMigration && name !== locationReservationsMigration
      && name !== stocktakeSerializationMigration && name !== variantInventoryMigration
      && name !== stocktakeTemplatesMigration && name !== stocktakeWorkflowRpcsMigration
      && name !== stocktakeStaleReviewMigration && name !== trackingModeConversionMigration
      && name !== stocktakeCorrectionMigration && name !== stocktakePostSerializationMigration
      && name !== correctionLockOrderMigration
      && name !== '202611260050_stocktake_create_owner_admin_gate.sql')) {
    await db.exec(await readFile(path.join(repo, 'supabase', 'migrations', migration), 'utf8'));
  }

  const business = '10000000-0000-0000-0000-000000000001';
  const legacyStock = '30000000-0000-0000-0000-000000000001';
  const nonStock = '30000000-0000-0000-0000-000000000002';
  const unconfigured = '30000000-0000-0000-0000-000000000003';
  await db.exec(`
    INSERT INTO public.businesses(id,legal_name,is_active)
      VALUES ('${business}','Synthetic Stock Tracking Business',true);
    INSERT INTO public.business_products(business_id,id,sku,product_name,base_unit) VALUES
      ('${business}','${legacyStock}','SYN-LEGACY-STOCK','Synthetic existing stock item','each'),
      ('${business}','${nonStock}','SYN-NONSTOCK','Synthetic non-stock service','each'),
      ('${business}','${unconfigured}','SYN-UNSET','Synthetic unconfigured item',NULL);
    INSERT INTO public.business_stock_control(business_id,product_id,quantity_on_hand)
      VALUES ('${business}','${legacyStock}',5);
  `);

  await db.exec(await readFile(path.join(repo, 'supabase', 'migrations', trackingMigration), 'utf8'));
  await db.exec(await readFile(path.join(repo, 'supabase', 'migrations', physicalInventoryMigration), 'utf8'));
  await db.exec(await readFile(path.join(repo, 'supabase', 'migrations', stockLocationsMigration), 'utf8'));
  await db.exec(await readFile(path.join(repo, 'supabase', 'migrations', locationReservationsMigration), 'utf8'));
  await db.exec(await readFile(path.join(repo, 'supabase', 'migrations', stocktakeSerializationMigration), 'utf8'));
  await db.exec(await readFile(path.join(repo, 'supabase', 'migrations', variantInventoryMigration), 'utf8'));
  check('stock tracking, physical identity, location and variant tracking migrations apply in dependency order', true);

  const defaults = await db.query(
    `SELECT track_stock FROM public.business_products WHERE business_id=$1 AND id=$2`,
    [business, legacyStock]);
  check('legacy products default to untracked without an inferred classification', defaults.rows[0].track_stock === false);
  const legacyIdentity = await db.query(`
    SELECT p.track_stock, p.inventory_item_id, s.inventory_item_id AS stock_item_id,
      s.quantity_on_hand, i.base_unit
    FROM public.business_products p
    JOIN public.business_stock_control s ON s.business_id=p.business_id AND s.product_id=p.id
    JOIN public.business_inventory_items i ON i.business_id=s.business_id AND i.id=s.inventory_item_id
    WHERE p.business_id=$1 AND p.id=$2`, [business, legacyStock]);
  check('legacy unclassified balance retains one physical identity and quantity without enabling stock tracking',
    legacyIdentity.rows.length === 1 && !legacyIdentity.rows[0].track_stock
      && legacyIdentity.rows[0].inventory_item_id === legacyIdentity.rows[0].stock_item_id
      && Number(legacyIdentity.rows[0].quantity_on_hand) === 5
      && legacyIdentity.rows[0].base_unit === 'each');
  await expectError('a product cannot become stock-tracked without a base unit',
    `UPDATE public.business_products SET track_stock=true WHERE id='${unconfigured}'`, '23514');

  await expectError('legacy stock is not adjusted until its product is explicitly classified',
    `UPDATE public.business_stock_control SET quantity_on_hand=6 WHERE product_id='${legacyStock}'`, '23514');
  await expectError('legacy stock movements remain blocked until explicit product classification',
    `INSERT INTO public.business_stock_movements(
      business_id,product_id,movement_type,quantity_delta,quantity_before,quantity_after,reason,idempotency_key
    ) VALUES ('${business}','${legacyStock}','adjustment_increase',1,5,6,'Synthetic test','legacy-untracked-movement')`, '23514');
  const activation = await db.query(`
    UPDATE public.business_products SET track_stock=true WHERE id=$1 RETURNING track_stock`, [legacyStock]);
  check('an owner can reconcile a legacy product classification without losing its stock history',
    activation.rows[0].track_stock === true);
  const audit = await db.query(`
    SELECT details->'before'->>'track_stock' AS before_value,
      details->'after'->>'track_stock' AS after_value
    FROM public.business_audit_events WHERE entity_id=$1 ORDER BY id DESC LIMIT 1`, [legacyStock]);
  check('stock classification changes retain before and after audit values',
    audit.rows[0].before_value === 'false' && audit.rows[0].after_value === 'true');

  await db.query(`UPDATE public.business_stock_control SET quantity_on_hand=6 WHERE product_id=$1`, [legacyStock]);
  await expectError('stock balances cannot be created for products not marked as tracked',
    `INSERT INTO public.business_stock_control(business_id,product_id,quantity_on_hand)
      VALUES ('${business}','${unconfigured}',0)`, '23514');
  await expectError('stock tracking cannot be disabled after a balance exists',
    `UPDATE public.business_products SET track_stock=false WHERE id='${legacyStock}'`, '23514');

  const labelItems = await db.query(`SELECT sku FROM public.business_products
    WHERE business_id=$1 AND is_active AND track_stock ORDER BY sku`, [business]);
  check('active stock barcode candidates exclude non-stock products',
    labelItems.rows.length === 1 && labelItems.rows[0].sku === 'SYN-LEGACY-STOCK');

  console.log(`Stock tracking database checks passed: ${passed}`);
} finally {
  await db.close();
}
