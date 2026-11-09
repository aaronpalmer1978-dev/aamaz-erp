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

const businessA = '51000000-0000-0000-0000-000000000001';
const businessB = '51000000-0000-0000-0000-000000000002';
const ownerA = '52000000-0000-0000-0000-000000000001';
const adminA = '52000000-0000-0000-0000-000000000002';
const ownerB = '52000000-0000-0000-0000-000000000003';
const memberOwnerA = '53000000-0000-0000-0000-000000000001';
const memberAdminA = '53000000-0000-0000-0000-000000000002';
const memberOwnerB = '53000000-0000-0000-0000-000000000003';
const productA = '54000000-0000-0000-0000-000000000001';
const productAliasA = '54000000-0000-0000-0000-000000000002';
const productB = '54000000-0000-0000-0000-000000000003';
const customerA = '55000000-0000-0000-0000-000000000001';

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
  check('forward migration 037 applies after all earlier migrations present in this checkout', true);

  await db.exec(`
    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
      ('${ownerA}','owner-a@test.invalid',now()),
      ('${adminA}','admin-a@test.invalid',now()),
      ('${ownerB}','owner-b@test.invalid',now());
    INSERT INTO public.businesses(id,legal_name,is_active) VALUES
      ('${businessA}','AAMAZ Creations (synthetic)',true),
      ('${businessB}','Smiddy''s 3d Prints (synthetic)',true);
    INSERT INTO public.business_settings(business_id) VALUES ('${businessA}'),('${businessB}');
    INSERT INTO public.business_memberships(id,business_id,user_id,role,is_active) VALUES
      ('${memberOwnerA}','${businessA}','${ownerA}','owner',true),
      ('${memberAdminA}','${businessA}','${adminA}','admin',true),
      ('${memberOwnerB}','${businessB}','${ownerB}','owner',true);
    INSERT INTO public.business_customers(business_id,id,customer_type,customer_name)
      VALUES ('${businessA}','${customerA}','Individual','Synthetic Buyer');
  `);
  const createdA = await db.query(`
    INSERT INTO public.business_products(business_id,id,sku,product_name,base_unit,track_stock)
    VALUES ('${businessA}','${productA}','SYN-SHARED-01','Synthetic parent SKU','each',true)
    RETURNING id,inventory_item_id
  `);
  const createdAlias = await db.query(`
    INSERT INTO public.business_products(business_id,id,sku,product_name,base_unit,track_stock)
    VALUES ('${businessA}','${productAliasA}','SYN-VAR-01','Synthetic VAR commercial identity','each',true)
    RETURNING id,inventory_item_id
  `);
  const createdB = await db.query(`
    INSERT INTO public.business_products(business_id,id,sku,product_name,base_unit,track_stock)
    VALUES ('${businessB}','${productB}','SYN-SHARED-01','Other tenant same visible SKU','each',true)
    RETURNING id,inventory_item_id
  `);
  const itemA = createdA.rows[0].inventory_item_id;
  const separateInitialItem = createdAlias.rows[0].inventory_item_id;
  const itemB = createdB.rows[0].inventory_item_id;
  check('new tracked products receive immutable tenant-owned UUIDs and explicit units',
    Boolean(itemA) && Boolean(separateInitialItem) && Boolean(itemB)
      && itemA !== separateInitialItem && itemA !== itemB);
  check('businesses may use the same visible SKU while retaining different physical IDs',
    (await db.query(`SELECT count(*)::int AS n FROM public.business_products WHERE sku='SYN-SHARED-01'`)).rows[0].n === 2
      && itemA !== itemB);

  const link = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_link_business_product_inventory_item($1,$2,$3,$4,$5) AS result',
    [businessA, productAliasA, itemA, 'Same physical spider; color is a stocktake attribute', 'physical-link-001']);
  const linkReplay = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_link_business_product_inventory_item($1,$2,$3,$4,$5) AS result',
    [businessA, productAliasA, itemA, 'Same physical spider; color is a stocktake attribute', 'physical-link-001']);
  const linkedProducts = await db.query(`SELECT id,inventory_item_id FROM public.business_products
    WHERE business_id=$1 AND id=ANY($2::uuid[]) ORDER BY id`, [businessA, [productA, productAliasA]]);
  check('explicit product mapping can safely link two commercial identities to one item',
    link.rows[0].result.replayed === false && linkedProducts.rows.length === 2
      && linkedProducts.rows.every(row => row.inventory_item_id === itemA));
  check('physical-item link retry returns the original operation without remapping',
    linkReplay.rows[0].result.replayed === true);
  await expectError('same link key cannot be reused with a changed reason', 'authenticated', ownerA,
    'SELECT public.aamaz_link_business_product_inventory_item($1,$2,$3,$4,$5)', '22023',
    [businessA, productAliasA, itemA, 'Different reason', 'physical-link-001']);
  await expectError('cross-tenant product-to-item mapping is denied', 'authenticated', ownerA,
    'SELECT public.aamaz_link_business_product_inventory_item($1,$2,$3,$4,$5)', 'P0002',
    [businessA, productA, itemB, 'Cross-tenant attempt', 'physical-link-cross-tenant']);
  const linkEvents = await db.query(`SELECT count(*)::int AS n FROM public.business_inventory_item_events
    WHERE business_id=$1 AND event_type='product_linked' AND product_id=$2`, [businessA, productAliasA]);
  check('product mapping change has an append-only event record', linkEvents.rows[0].n === 1);

  const isolatedRead = await asUser('authenticated', ownerA,
    `SELECT id FROM public.business_inventory_items WHERE business_id=$1`, [businessB]);
  check('tenant RLS hides the second business physical-item catalogue', isolatedRead.rows.length === 0);
  await expectError('authenticated users cannot mutate a physical identity directly', 'authenticated', ownerA,
    `UPDATE public.business_inventory_items SET base_unit='kg' WHERE id=$1`, '42501', [itemA]);
  await expectError('authenticated users cannot write a physical balance directly', 'authenticated', ownerA,
    `UPDATE public.business_stock_control SET quantity_on_hand=99 WHERE business_id=$1 AND inventory_item_id=$2`, '42501',
    [businessA, itemA]);

  await db.query(`UPDATE public.business_inventory_settings SET posting_enabled=true,market_pos_enabled=true
    WHERE business_id=ANY($1::uuid[])`, [[businessA, businessB]]);
  const addParent = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6) AS result',
    [businessA, productA, 10, 'Synthetic opening count', 'shared-adjust-001', null]);
  const addAlias = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6) AS result',
    [businessA, productAliasA, 5, 'Synthetic alias receipt', 'shared-adjust-002', null]);
  const replay = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6) AS result',
    [businessA, productAliasA, 5, 'Synthetic alias receipt', 'shared-adjust-002', null]);
  await expectError('changed replay payload is rejected for a shared item', 'authenticated', ownerA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6)', '22023',
    [businessA, productAliasA, 6, 'Synthetic alias receipt', 'shared-adjust-002', null]);
  const sharedBalance = await db.query(`SELECT count(*)::int AS rows,min(quantity_on_hand)::text AS q
    FROM public.business_stock_control WHERE business_id=$1 AND inventory_item_id=$2`, [businessA, itemA]);
  const movementSources = await db.query(`SELECT count(*)::int AS rows,sum(quantity_delta)::text AS total,
      count(DISTINCT product_id)::int AS products
    FROM public.business_stock_movements WHERE business_id=$1 AND inventory_item_id=$2`, [businessA, itemA]);
  check('multiple products resolve to exactly one shared balance and replay does not double count',
    addParent.rows[0].result.quantity_on_hand === 10 && addAlias.rows[0].result.quantity_on_hand === 15
      && replay.rows[0].result.replayed === true && sharedBalance.rows[0].rows === 1
      && sharedBalance.rows[0].q === '15.000' && movementSources.rows[0].products === 2
      && movementSources.rows[0].total === '15.000');
  await db.exec(`CREATE FUNCTION public.reject_inventory_movement_audit()
    RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF NEW.entity_type='stock_movement' AND NEW.action='stock_adjusted' THEN
        RAISE EXCEPTION 'synthetic stock audit failure' USING ERRCODE='23514';
      END IF;
      RETURN NEW;
    END; $$;
    CREATE TRIGGER reject_inventory_movement_audit BEFORE INSERT ON public.business_audit_events
      FOR EACH ROW EXECUTE FUNCTION public.reject_inventory_movement_audit();`);
  await expectError('stock audit failure aborts the physical movement transaction', 'authenticated', ownerA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6)', '23514',
    [businessA, productA, 2, 'Synthetic audit rollback', 'shared-audit-rollback', null]);
  await db.exec(`DROP TRIGGER reject_inventory_movement_audit ON public.business_audit_events;
    DROP FUNCTION public.reject_inventory_movement_audit();`);
  const auditRollback = await db.query(`SELECT s.quantity_on_hand::text AS quantity,
      count(m.id)::int AS movement_count
    FROM public.business_stock_control s
    LEFT JOIN public.business_stock_movements m
      ON m.business_id=s.business_id AND m.inventory_item_id=s.inventory_item_id
    WHERE s.business_id=$1 AND s.inventory_item_id=$2 GROUP BY s.quantity_on_hand`, [businessA, itemA]);
  check('audit failure leaves shared quantity and movement ledger unchanged',
    auditRollback.rows[0].quantity === '15.000' && auditRollback.rows[0].movement_count === 2);
  await expectError('shared-item decrease cannot create negative stock', 'authenticated', ownerA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6)', '23514',
    [businessA, productAliasA, -16, 'Shortage denial', 'shared-adjust-short', null]);
  const reversal = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6) AS result',
    [businessA, productA, -10, 'Correct synthetic opening count', 'shared-adjust-reversal', addParent.rows[0].result.movement.id]);
  const reversalReplay = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6) AS result',
    [businessA, productA, -10, 'Correct synthetic opening count', 'shared-adjust-reversal', addParent.rows[0].result.movement.id]);
  check('correction creates one linked compensating movement on the same physical item',
    reversal.rows[0].result.quantity_on_hand === 5
      && reversal.rows[0].result.movement.reverses_movement_id === addParent.rows[0].result.movement.id
      && reversalReplay.rows[0].result.replayed === true);
  await expectError('one source movement cannot receive a second correction', 'authenticated', ownerA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6)', '22023',
    [businessA, productA, -10, 'Duplicate correction', 'shared-adjust-reversal-second', addParent.rows[0].result.movement.id]);
  const otherTenantAdjustment = await asUser('authenticated', ownerB,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6) AS result',
    [businessB, productB, 7, 'Other tenant synthetic opening', 'tenant-b-adjust-001', null]);
  check('same-SKU tenant receives an independent balance',
    otherTenantAdjustment.rows[0].result.quantity_on_hand === 7
      && (await db.query(`SELECT count(*)::int AS n FROM public.business_stock_control
        WHERE business_id=$1 AND inventory_item_id=$2`, [businessB, itemB])).rows[0].n === 1);

  const makeOrder = async (productId, quantity, key) => (await asUser('authenticated', ownerA,
    'SELECT public.aamaz_create_sales_order($1,$2,$3,$4::jsonb,$5) AS result',
    [businessA, customerA, 'manual', JSON.stringify([{ product_id: productId, quantity }]), key])).rows[0].result.order_id;
  const orderOne = await makeOrder(productAliasA, '4', 'shared-order-001');
  const reserveOne = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_transition_sales_order($1,$2,$3,$4::jsonb,$5,$6) AS result',
    [businessA, orderOne, 'reserve', '[]', null, 'shared-order-reserve-001']);
  const orderTwo = await makeOrder(productA, '2', 'shared-order-002');
  await expectError('customer reservations aggregate across linked products', 'authenticated', ownerA,
    'SELECT public.aamaz_transition_sales_order($1,$2,$3,$4::jsonb,$5,$6)', '23514',
    [businessA, orderTwo, 'reserve', '[]', null, 'shared-order-reserve-short']);
  const orderLine = await db.query(`SELECT id FROM public.business_sales_order_lines
    WHERE business_id=$1 AND order_id=$2`, [businessA, orderOne]);
  const fulfil = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_transition_sales_order($1,$2,$3,$4::jsonb,$5,$6) AS result',
    [businessA, orderOne, 'fulfil', JSON.stringify([{ line_id: orderLine.rows[0].id, quantity: '4' }]), null, 'shared-order-fulfil-001']);
  check('order fulfilment through one SKU deducts the shared physical balance once',
    reserveOne.rows[0].result.status === 'reserved' && fulfil.rows[0].result.status === 'fulfilled'
      && (await db.query(`SELECT quantity_on_hand::text FROM public.business_stock_control
        WHERE business_id=$1 AND inventory_item_id=$2`, [businessA, itemA])).rows[0].quantity_on_hand === '1.000');

  const event = (await asUser('authenticated', ownerA,
    'SELECT public.aamaz_create_market_event($1,$2,$3::date,$4,$5) AS result',
    [businessA, 'Synthetic shared-stock market', '2026-11-22', 'Synthetic venue', 'shared-market-event-001'])).rows[0].result.event_id;
  await asUser('authenticated', ownerA,
    'SELECT public.aamaz_reserve_market_stock($1,$2,$3::jsonb,$4)',
    [businessA, event, JSON.stringify([{ product_id: productA, quantity: '1' }]), 'shared-market-reserve-001']);
  const sale = (await asUser('authenticated', ownerA,
    'SELECT public.aamaz_record_market_sale($1,$2,$3::jsonb,$4) AS result',
    [businessA, event, JSON.stringify([{ product_id: productA, quantity: '1' }]), 'shared-market-sale-001'])).rows[0].result.sale_id;
  await asUser('authenticated', ownerA,
    'SELECT public.aamaz_review_market_sale($1,$2,$3,$4,$5)',
    [businessA, sale, 'approve', null, 'shared-market-approve-001']);
  check('approved market sale under the parent identity deducts the shared item exactly once',
    (await db.query(`SELECT quantity_on_hand::text FROM public.business_stock_control
      WHERE business_id=$1 AND inventory_item_id=$2`, [businessA, itemA])).rows[0].quantity_on_hand === '0.000'
      && (await db.query(`SELECT count(*)::int AS n FROM public.business_stock_movements
        WHERE business_id=$1 AND inventory_item_id=$2 AND source_type='market_sale'`, [businessA, itemA])).rows[0].n === 1);

  const stocktake = (await asUser('authenticated', ownerA,
    'SELECT public.aamaz_create_stocktake($1,$2::uuid[],$3) AS result',
    [businessA, [productAliasA], 'shared-stocktake-001'])).rows[0].result.stocktake_id;
  const line = (await db.query(`SELECT id FROM public.business_stocktake_lines
    WHERE business_id=$1 AND stocktake_id=$2`, [businessA, stocktake])).rows[0];
  await asUser('authenticated', ownerA,
    'SELECT public.aamaz_save_stocktake_count($1,$2,$3,$4,$5)',
    [businessA, stocktake, line.id, 1, 'shared-stocktake-count-001']);
  await db.query(`INSERT INTO public.business_member_permissions(business_id,membership_id,module_key,can_view,can_approve)
    VALUES($1,$2,'inventory_products',true,true)`, [businessA, memberAdminA]);
  await asUser('authenticated', adminA,
    'SELECT public.aamaz_review_stocktake($1,$2,$3::uuid[],$4)',
    [businessA, stocktake, [line.id], 'shared-stocktake-review-001']);
  await asUser('authenticated', adminA,
    'SELECT public.aamaz_post_stocktake($1,$2,$3)',
    [businessA, stocktake, 'shared-stocktake-post-001']);
  const final = await db.query(`SELECT count(*)::int AS balances,min(quantity_on_hand)::text AS on_hand
    FROM public.business_stock_control WHERE business_id=$1 AND inventory_item_id=$2`, [businessA, itemA]);
  const ledger = await db.query(`SELECT sum(quantity_delta)::text AS total,count(*)::int AS movements,
      count(DISTINCT inventory_item_id)::int AS item_count
    FROM public.business_stock_movements WHERE business_id=$1 AND inventory_item_id=$2`, [businessA, itemA]);
  check('stocktake count and posting use the physical item snapshot rather than a product key',
    final.rows[0].balances === 1 && final.rows[0].on_hand === '1.000'
      && ledger.rows[0].total === '1.000' && ledger.rows[0].item_count === 1);
  check('all synthetic movement sources reconcile once to the shared item balance',
    ledger.rows[0].movements === 6 && ledger.rows[0].total === final.rows[0].on_hand);

  const preflightDb = new PGlite();
  try {
    await preflightDb.exec(`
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
    const legacyBusiness = '61000000-0000-0000-0000-000000000001';
    const legacyProduct = '62000000-0000-0000-0000-000000000001';
    for (const migration of migrations.filter(name => name !== '202611090037_shared_physical_inventory_identity.sql')) {
      await preflightDb.exec(await readFile(path.join(repo, 'supabase', 'migrations', migration), 'utf8'));
    }
    await preflightDb.exec(`
      INSERT INTO public.businesses(id,legal_name,is_active)
        VALUES ('${legacyBusiness}','Synthetic preflight business',true);
      INSERT INTO public.business_products(business_id,id,sku,product_name,base_unit,track_stock)
        VALUES ('${legacyBusiness}','${legacyProduct}','SYN-PREFLIGHT-01','Synthetic legacy item','each',true);
      INSERT INTO public.business_stock_control(business_id,product_id,quantity_on_hand,stock_unit)
        VALUES ('${legacyBusiness}','${legacyProduct}',5,'each');
      ALTER TABLE public.business_stock_control DISABLE TRIGGER USER;
      UPDATE public.business_stock_control SET stock_unit=NULL
        WHERE business_id='${legacyBusiness}' AND product_id='${legacyProduct}';
      ALTER TABLE public.business_stock_control ENABLE TRIGGER USER;
    `);
    const migrationSql = await readFile(path.join(repo, 'supabase', 'migrations', '202611090037_shared_physical_inventory_identity.sql'), 'utf8');
    let missingUnitError;
    try { await preflightDb.exec(migrationSql); }
    catch (error) {
      missingUnitError = error;
      await preflightDb.exec('ROLLBACK').catch(() => {});
    }
    check('migration 037 fails closed when legacy on-hand history has no unit',
      missingUnitError?.message.includes('unknown or inconsistent stock unit'));
    let schemaAfterMissingUnit;
    schemaAfterMissingUnit = await preflightDb.query(`
      SELECT to_regclass('public.business_inventory_items') AS item_table,
        EXISTS(SELECT 1 FROM information_schema.columns
          WHERE table_schema='public' AND table_name='business_products' AND column_name='inventory_item_id') AS product_column,
        s.quantity_on_hand::text AS quantity, s.stock_unit
      FROM public.business_stock_control s
      WHERE s.business_id=$1 AND s.product_id=$2`, [legacyBusiness, legacyProduct]);
    check('missing-unit preflight rollback leaves schema and legacy quantity untouched',
      schemaAfterMissingUnit.rows[0].item_table === null
        && schemaAfterMissingUnit.rows[0].product_column === false
        && schemaAfterMissingUnit.rows[0].quantity === '5.000'
        && schemaAfterMissingUnit.rows[0].stock_unit === null);

    await preflightDb.exec(`
      ALTER TABLE public.business_stock_control DISABLE TRIGGER USER;
      UPDATE public.business_stock_control SET stock_unit='box'
        WHERE business_id='${legacyBusiness}' AND product_id='${legacyProduct}';
      ALTER TABLE public.business_stock_control ENABLE TRIGGER USER;
    `);
    let inconsistentUnitError;
    try { await preflightDb.exec(migrationSql); }
    catch (error) {
      inconsistentUnitError = error;
      await preflightDb.exec('ROLLBACK').catch(() => {});
    }
    check('migration 037 fails closed when legacy stock unit differs from its product unit',
      inconsistentUnitError?.message.includes('unknown or inconsistent stock unit'));
    const schemaAfterMismatch = await preflightDb.query(`
      SELECT to_regclass('public.business_inventory_items') AS item_table,
        s.quantity_on_hand::text AS quantity, s.stock_unit
      FROM public.business_stock_control s
      WHERE s.business_id=$1 AND s.product_id=$2`, [legacyBusiness, legacyProduct]);
    check('inconsistent-unit preflight rollback leaves schema and legacy quantity untouched',
      schemaAfterMismatch.rows[0].item_table === null
        && schemaAfterMismatch.rows[0].quantity === '5.000'
        && schemaAfterMismatch.rows[0].stock_unit === 'box');
  } finally {
    await preflightDb.close();
  }

  console.log(`SUMMARY ${passed} shared physical inventory identity assertions passed; synthetic tenants only, PGlite sequential execution.`);
} catch (error) {
  console.error(`PHYSICAL INVENTORY IDENTITY VALIDATION FAILED: ${error.message}\n${error.stack ?? ''}`);
  console.error(JSON.stringify({ position: error.position, detail: error.detail, context: error.context, routine: error.routine }));
  process.exitCode = 1;
} finally {
  await db.close();
}
