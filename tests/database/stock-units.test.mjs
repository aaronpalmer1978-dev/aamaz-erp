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
  for (const migration of migrations) {
    await db.exec(await readFile(path.join(repo, 'supabase', 'migrations', migration), 'utf8'));
  }
  check('stock-unit enforcement migration applies after all ERP migrations', true);

  const business = '10000000-0000-0000-0000-000000000001';
  const stockProduct = '30000000-0000-0000-0000-000000000001';
  const unitlessProduct = '30000000-0000-0000-0000-000000000002';
  const untrackedProduct = '30000000-0000-0000-0000-000000000003';
  const countProduct = '30000000-0000-0000-0000-000000000004';
  const countUnitlessProduct = '30000000-0000-0000-0000-000000000005';
  const customer = '40000000-0000-0000-0000-000000000001';
  await db.exec(`
    INSERT INTO public.businesses(id,legal_name,is_active)
      VALUES ('${business}','Synthetic Unit Business',true);
    INSERT INTO public.business_products(business_id,id,sku,product_name,base_unit,track_stock) VALUES
      ('${business}','${stockProduct}','SYN-STOCK-UNIT','Synthetic stock unit','kg',true),
      ('${business}','${unitlessProduct}','SYN-NO-UNIT','Synthetic unitless stock',NULL,false),
      ('${business}','${untrackedProduct}','SYN-UNTRACKED','Synthetic no balance','each',true),
      ('${business}','${countProduct}','SYN-COUNT-UNIT','Synthetic count unit','g',true),
      ('${business}','${countUnitlessProduct}','SYN-COUNT-UNSET','Synthetic unset count',NULL,false);
    INSERT INTO public.business_stock_control(business_id,product_id,quantity_on_hand)
      VALUES ('${business}','${stockProduct}',3);
    INSERT INTO public.business_customers(business_id,id,customer_type,customer_name)
      VALUES ('${business}','${customer}','Business','Synthetic Customer');
  `);

  const control = await db.query(
    'SELECT stock_unit,quantity_on_hand::text FROM public.business_stock_control WHERE product_id=$1',
    [stockProduct]);
  check('new Stock Control records snapshot the configured product unit',
    control.rows[0].stock_unit === 'kg' && control.rows[0].quantity_on_hand === '3.000');
  await expectError('stock cannot be recorded while the product base unit is unset',
    `INSERT INTO public.business_stock_control(business_id,product_id) VALUES ('${business}','${unitlessProduct}')`, '23514');
  await expectError('Stock Control rejects a unit that differs from the product base unit',
    `INSERT INTO public.business_stock_control(business_id,product_id,stock_unit)
      VALUES ('${business}','${untrackedProduct}','kg')`, '23514');
  await expectError('Stock Control unit snapshots cannot be rewritten',
    `UPDATE public.business_stock_control SET stock_unit='g' WHERE product_id='${stockProduct}'`, '42501');
  await expectError('product unit cannot change after a balance exists',
    `UPDATE public.business_products SET base_unit='g' WHERE id='${stockProduct}'`, '23514');

  const beforeUnitSetup = await db.query(
    `UPDATE public.business_products SET base_unit='each' WHERE id=$1 RETURNING base_unit`,
    [unitlessProduct]);
  check('an unused unitless product can receive its first confirmed unit',
    beforeUnitSetup.rows[0].base_unit === 'each');

  await expectError('movement cannot exist without an authoritative balance unit',
    `INSERT INTO public.business_stock_movements(
      business_id,product_id,movement_type,quantity_delta,quantity_before,quantity_after,
      reason,idempotency_key
    ) VALUES ('${business}','${untrackedProduct}','adjustment_increase',1,0,1,'Synthetic test','missing-control')`, '23503');

  const movement = await db.query(`
    INSERT INTO public.business_stock_movements(
      business_id,product_id,movement_type,quantity_delta,quantity_before,quantity_after,
      reason,idempotency_key
    ) VALUES ('${business}','${stockProduct}','adjustment_increase',3,0,3,'Synthetic unit test','unit-movement-001')
    RETURNING id,stock_unit
  `);
  check('new immutable stock movements snapshot their product unit',
    movement.rows[0].stock_unit === 'kg');
  await expectError('stock movement rejects a unit that differs from the product base unit',
    `INSERT INTO public.business_stock_movements(
      business_id,product_id,movement_type,quantity_delta,quantity_before,quantity_after,
      stock_unit,reason,idempotency_key
    ) VALUES ('${business}','${stockProduct}','adjustment_increase',1,3,4,'g','Mismatch test','unit-mismatch-movement')`, '23514');
  await db.query(`INSERT INTO public.business_audit_events(
      business_id,entity_type,entity_id,action,details
    ) VALUES ('${business}','stock_movement','${movement.rows[0].id}','stock_adjusted','{}'::jsonb)`);
  const audit = await db.query(
    `SELECT details->>'stock_unit' AS stock_unit FROM public.business_audit_events WHERE entity_id=$1`,
    [movement.rows[0].id]);
  check('stock movement audit details include the unit used by the ledger',
    audit.rows[0].stock_unit === 'kg');

  const order = await db.query(`
    INSERT INTO public.business_sales_orders(
      business_id,customer_id,channel,idempotency_key,request_payload
    ) VALUES ('${business}','${customer}','manual','unit-order-001','{}'::jsonb)
    RETURNING id
  `);
  const orderLine = await db.query(`
    INSERT INTO public.business_sales_order_lines(business_id,order_id,product_id,quantity)
    VALUES ('${business}','${order.rows[0].id}','${untrackedProduct}',2)
    RETURNING id,quantity_unit
  `);
  check('new sales order lines snapshot the configured inventory unit',
    orderLine.rows[0].quantity_unit === 'each');
  await expectError('sales order line rejects a mismatched quantity unit',
    `INSERT INTO public.business_sales_order_lines(business_id,order_id,product_id,quantity,quantity_unit)
      VALUES ('${business}','${order.rows[0].id}','${stockProduct}',1,'g')`, '23514');
  await expectError('sales order line unit snapshots cannot be rewritten',
    `UPDATE public.business_sales_order_lines SET quantity_unit='kg' WHERE id='${orderLine.rows[0].id}'`, '42501');
  await expectError('sales order product unit cannot change after order capture',
    `UPDATE public.business_products SET base_unit='kg' WHERE id='${untrackedProduct}'`, '23514');

  const reservationEvent = await db.query(`
    INSERT INTO public.business_sales_order_events(
      business_id,order_id,event_type,idempotency_key,details
    ) VALUES ('${business}','${order.rows[0].id}','reserved','unit-reserve-event-001','{}'::jsonb)
    RETURNING id
  `);
  await expectError('reservation event rejects a unit that differs from its order line',
    `INSERT INTO public.business_stock_reservation_events(
      business_id,order_id,order_line_id,event_id,product_id,event_type,quantity,quantity_unit
    ) VALUES ('${business}','${order.rows[0].id}','${orderLine.rows[0].id}',
      '${reservationEvent.rows[0].id}','${untrackedProduct}','reserved',2,'kg')`, '23514');
  const reservation = await db.query(`
    INSERT INTO public.business_stock_reservation_events(
      business_id,order_id,order_line_id,event_id,product_id,event_type,quantity
    ) VALUES ('${business}','${order.rows[0].id}','${orderLine.rows[0].id}',
      '${reservationEvent.rows[0].id}','${untrackedProduct}','reserved',2)
    RETURNING quantity_unit
  `);
  check('reservation events inherit their immutable sales order unit',
    reservation.rows[0].quantity_unit === 'each');

  const stocktake = await db.query(`
    INSERT INTO public.business_stocktakes(business_id,idempotency_key,request_payload)
    VALUES ('${business}','unit-stocktake-001','{}'::jsonb) RETURNING id
  `);
  const stocktakeLine = await db.query(`
    INSERT INTO public.business_stocktake_lines(business_id,stocktake_id,product_id,opening_quantity)
    VALUES ('${business}','${stocktake.rows[0].id}','${countProduct}',0)
    RETURNING stock_unit
  `);
  check('stocktake lines snapshot the unit used for physical counts',
    stocktakeLine.rows[0].stock_unit === 'g');
  await expectError('stocktake line rejects a mismatched count unit',
    `INSERT INTO public.business_stocktake_lines(business_id,stocktake_id,product_id,opening_quantity,stock_unit)
      VALUES ('${business}','${stocktake.rows[0].id}','${stockProduct}',0,'g')`, '23514');
  await expectError('product unit cannot change after a stocktake line exists',
    `UPDATE public.business_products SET base_unit='kg' WHERE id='${countProduct}'`, '23514');
  await expectError('stocktake line unit snapshots cannot be rewritten',
    `UPDATE public.business_stocktake_lines SET stock_unit='kg' WHERE product_id='${countProduct}'`, '42501');

  await expectError('physical counts are rejected until the item unit is configured',
    `INSERT INTO public.business_stocktake_lines(business_id,stocktake_id,product_id,opening_quantity)
      VALUES ('${business}','${stocktake.rows[0].id}','${countUnitlessProduct}',0)`, '23514');

  console.log(`SUMMARY ${passed} stock-unit database assertions passed; PostgreSQL WASM, synthetic data only.`);
} catch (error) {
  console.error(`STOCK UNIT VALIDATION FAILED: ${error.message}\n${error.stack ?? ''}`);
  console.error(JSON.stringify({position:error.position,detail:error.detail,context:error.context,routine:error.routine}));
  process.exitCode = 1;
} finally {
  await db.close();
}
