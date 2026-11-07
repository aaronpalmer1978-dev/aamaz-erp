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

const businessA = '10000000-0000-0000-0000-000000000001';
const businessB = '10000000-0000-0000-0000-000000000002';
const ownerA = '20000000-0000-0000-0000-000000000001';
const ownerB = '20000000-0000-0000-0000-000000000002';
const adminA = '20000000-0000-0000-0000-000000000003';
const receiverA = '20000000-0000-0000-0000-000000000004';
const creatorA = '20000000-0000-0000-0000-000000000005';
const supplierA = '30000000-0000-0000-0000-000000000001';
const supplierB = '30000000-0000-0000-0000-000000000002';
const productA = '40000000-0000-0000-0000-000000000001';
const productB = '40000000-0000-0000-0000-000000000002';
const itemA = '50000000-0000-0000-0000-000000000001';
const itemB = '50000000-0000-0000-0000-000000000002';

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
  const migrations = (await readdir(path.join(repo,'supabase','migrations')))
    .filter(name => name.endsWith('.sql')).sort();
  for (const migration of migrations) await db.exec(await readFile(path.join(repo,'supabase','migrations',migration),'utf8'));
  check('all migrations including purchase order and receipt workflow apply',true);

  await db.exec(`
    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
      ('${ownerA}','owner-a@test.invalid',now()),('${ownerB}','owner-b@test.invalid',now()),
      ('${adminA}','admin-a@test.invalid',now()),('${receiverA}','receiver-a@test.invalid',now()),
      ('${creatorA}','creator-a@test.invalid',now());
    INSERT INTO public.businesses(id,legal_name,is_active) VALUES
      ('${businessA}','Synthetic Purchasing A',true),('${businessB}','Synthetic Purchasing B',true);
    INSERT INTO public.business_memberships(business_id,user_id,role,is_active) VALUES
      ('${businessA}','${ownerA}','owner',true),('${businessA}','${adminA}','admin',true),
      ('${businessA}','${receiverA}','staff',true),('${businessA}','${creatorA}','staff',true),
      ('${businessB}','${ownerB}','owner',true);
    INSERT INTO public.business_member_permissions(
      business_id,membership_id,module_key,can_view,can_create,can_edit,can_delete,can_approve,can_receive
    ) SELECT '${businessA}',m.id,'purchasing',true,false,false,false,true,false
      FROM public.business_memberships m WHERE m.business_id='${businessA}' AND m.user_id='${adminA}';
    INSERT INTO public.business_member_permissions(
      business_id,membership_id,module_key,can_view,can_create,can_edit,can_delete,can_approve,can_receive
    ) SELECT '${businessA}',m.id,'purchasing',true,false,false,false,false,true
      FROM public.business_memberships m WHERE m.business_id='${businessA}' AND m.user_id='${receiverA}';
    INSERT INTO public.business_member_permissions(
      business_id,membership_id,module_key,can_view,can_create,can_edit,can_delete,can_approve,can_receive
    ) SELECT '${businessA}',m.id,'purchasing',true,true,false,false,false,false
      FROM public.business_memberships m WHERE m.business_id='${businessA}' AND m.user_id='${creatorA}';
    INSERT INTO public.business_products(business_id,id,sku,product_name,is_active,base_unit,track_stock) VALUES
      ('${businessA}','${productA}','SYN-PO-EACH','Synthetic parts',true,'each',true),
      ('${businessA}','${productB}','SYN-PO-G','Synthetic filament',true,'g',true);
    INSERT INTO public.business_suppliers(business_id,id,supplier_name,is_active) VALUES
      ('${businessA}','${supplierA}','Synthetic Supply A',true),
      ('${businessB}','${supplierB}','Synthetic Supply B',true);
    INSERT INTO public.business_supplier_products(
      business_id,id,supplier_id,product_id,purchase_unit,inventory_unit,units_per_purchase_unit
    ) VALUES
      ('${businessA}','${itemA}','${supplierA}','${productA}','box','each',6),
      ('${businessA}','${itemB}','${supplierA}','${productB}','spool','g',250);
  `);
  const posting = await db.query(`SELECT posting_enabled FROM public.business_inventory_settings WHERE business_id=$1`,[businessA]);
  check('inventory posting stays disabled by default',posting.rows[0].posting_enabled===false);

  const visibleItems = await asUser('authenticated',receiverA,
    `SELECT * FROM public.aamaz_list_purchasing_supplier_items($1)`,[businessA]);
  check('delegated receiver can list only purchasing item fields needed for receipt',
    visibleItems.rows.length===2 && !('notes' in visibleItems.rows[0]));
  await expectError('member without purchasing view cannot read supplier purchase options',
    'authenticated',ownerB,`SELECT * FROM public.aamaz_list_purchasing_supplier_items($1)`,'42501',[businessA]);

  const orderInput = JSON.stringify([
    {supplier_product_id:itemA,purchase_quantity:'2'},
    {supplier_product_id:itemB,purchase_quantity:'1.2'},
  ]);
  const create = await asUser('authenticated',ownerA,
    `SELECT public.aamaz_create_purchase_order($1,'PO-SYNTH-1',$2::jsonb) AS result`,[businessA,orderInput]);
  const first = create.rows[0].result;
  const orderId = first.purchase_order_id;
  check('Owner creates a draft PO with immutable supplier/product/unit snapshots',first.status==='draft' && first.replayed===false);
  const lines = await db.query(`SELECT id,product_id,ordered_inventory_quantity::text,received_purchase_quantity::text
    FROM public.business_purchase_order_lines WHERE business_id=$1 AND purchase_order_id=$2 ORDER BY line_number`,[businessA,orderId]);
  check('PO snapshots exact pack conversion quantities',
    lines.rows[0].ordered_inventory_quantity==='12.000000000000000'
      && lines.rows[1].ordered_inventory_quantity==='300.000000000000000');
  const noStock = await db.query(`SELECT count(*)::int AS n FROM public.business_stock_control WHERE business_id=$1`,[businessA]);
  check('creating PO changes no stock',noStock.rows[0].n===0);
  const replay = await asUser('authenticated',ownerA,
    `SELECT public.aamaz_create_purchase_order($1,'PO-SYNTH-1',$2::jsonb) AS result`,[businessA,orderInput]);
  check('identical PO retry returns its original ID without duplicate rows',
    replay.rows[0].result.purchase_order_id===orderId && replay.rows[0].result.replayed===true);
  await expectError('PO idempotency key rejects changed content','authenticated',ownerA,
    `SELECT public.aamaz_create_purchase_order($1,'PO-SYNTH-1',$2::jsonb)`,'22023',
    [businessA,JSON.stringify([{supplier_product_id:itemA,purchase_quantity:'1'}])]);
  await expectError('ungranted staff cannot create a PO','authenticated',receiverA,
    `SELECT public.aamaz_create_purchase_order($1,'PO-DENIED',$2::jsonb)`,'42501',
    [businessA,JSON.stringify([{supplier_product_id:itemA,purchase_quantity:'1'}])]);

  const delegated = await asUser('authenticated',creatorA,
    `SELECT public.aamaz_create_purchase_order($1,'PO-DELEGATED',$2::jsonb) AS result`,
    [businessA,JSON.stringify([{supplier_product_id:itemA,purchase_quantity:'1'}])]);
  check('Owner can delegate PO creation without changing the member role',
    delegated.rows[0].result.status==='draft');
  await expectError('Admin without explicit purchasing approval cannot approve','authenticated',ownerB,
    `SELECT public.aamaz_approve_purchase_order($1,$2,'APPROVE-DENIED')`,'42501',[businessA,orderId]);
  const approved = await asUser('authenticated',adminA,
    `SELECT public.aamaz_approve_purchase_order($1,$2,'APPROVE-1') AS result`,[businessA,orderId]);
  check('explicitly granted Admin approves the PO and is recorded',
    approved.rows[0].result.status==='approved' && approved.rows[0].result.replayed===false);
  await expectError('ungranted delegated creator cannot approve a PO','authenticated',creatorA,
    `SELECT public.aamaz_approve_purchase_order($1,$2,'APPROVE-DENIED-2')`,'42501',[businessA,orderId]);

  const lineA=lines.rows[0].id;
  const lineB=lines.rows[1].id;
  const partialInput=JSON.stringify([{purchase_order_line_id:lineA,purchase_quantity:'1'}]);
  await expectError('receipt posting is denied while the default-off inventory gate is closed',
    'authenticated',receiverA,
    `SELECT public.aamaz_receive_purchase_order($1,$2,'RECEIPT-GATE',$3::jsonb)`,
    '55000',[businessA,orderId,partialInput]);
  let balances=await db.query(`SELECT count(*)::int AS n FROM public.business_stock_control WHERE business_id=$1`,[businessA]);
  check('rejected gated receipt leaves stock unchanged',balances.rows[0].n===0);

  // This gate change exists only in this disposable PostgreSQL WASM test fixture.
  await db.query(`UPDATE public.business_inventory_settings SET posting_enabled=true WHERE business_id=$1`,[businessA]);
  const partial = await asUser('authenticated',receiverA,
    `SELECT public.aamaz_receive_purchase_order($1,$2,'RECEIPT-1',$3::jsonb) AS result`,
    [businessA,orderId,partialInput]);
  const partialResult=partial.rows[0].result;
  check('delegated receiver posts a partial receipt and PO remains open',
    partialResult.status==='partially_received' && partialResult.replayed===false);
  balances=await db.query(`SELECT quantity_on_hand::text,stock_unit FROM public.business_stock_control
    WHERE business_id=$1 AND product_id=$2`,[businessA,productA]);
  check('partial receipt converts one box to six each and adds stock once',
    balances.rows[0].quantity_on_hand==='6.000' && balances.rows[0].stock_unit==='each');
  const replayReceipt=await asUser('authenticated',receiverA,
    `SELECT public.aamaz_receive_purchase_order($1,$2,'RECEIPT-1',$3::jsonb) AS result`,
    [businessA,orderId,partialInput]);
  check('receipt retry is idempotent and does not double count stock',
    replayReceipt.rows[0].result.receipt_id===partialResult.receipt_id && replayReceipt.rows[0].result.replayed===true);
  await expectError('receipt idempotency key rejects changed content','authenticated',receiverA,
    `SELECT public.aamaz_receive_purchase_order($1,$2,'RECEIPT-1',$3::jsonb)`,'22023',
    [businessA,orderId,JSON.stringify([{purchase_order_line_id:lineA,purchase_quantity:'0.5'}])]);
  await expectError('PO cannot receive more than the outstanding purchase quantity','authenticated',receiverA,
    `SELECT public.aamaz_receive_purchase_order($1,$2,'RECEIPT-OVER',$3::jsonb)`,'23514',
    [businessA,orderId,JSON.stringify([{purchase_order_line_id:lineA,purchase_quantity:'1.5'}])]);

  const finishInput=JSON.stringify([
    {purchase_order_line_id:lineA,purchase_quantity:'1'},
    {purchase_order_line_id:lineB,purchase_quantity:'1.2'},
  ]);
  const finish=await asUser('authenticated',receiverA,
    `SELECT public.aamaz_receive_purchase_order($1,$2,'RECEIPT-2',$3::jsonb) AS result`,
    [businessA,orderId,finishInput]);
  check('second partial delivery completes all PO lines',finish.rows[0].result.status==='received');
  const totals=await db.query(`SELECT p.sku,s.quantity_on_hand::text,s.stock_unit,
      coalesce(sum(m.quantity_delta),0)::text AS movement_total,count(m.id)::int AS movement_count
    FROM public.business_stock_control s JOIN public.business_products p
      ON p.business_id=s.business_id AND p.id=s.product_id
    LEFT JOIN public.business_stock_movements m
      ON m.business_id=s.business_id AND m.product_id=s.product_id
    WHERE s.business_id=$1 GROUP BY p.sku,s.quantity_on_hand,s.stock_unit ORDER BY p.sku`,[businessA]);
  check('stock balances reconcile to append-only receipt movement totals and units',
    totals.rows.length===2 && totals.rows.every(row=>row.quantity_on_hand===row.movement_total)
      && totals.rows.some(row=>row.sku==='SYN-PO-EACH' && row.quantity_on_hand==='12.000' && row.movement_count===2)
      && totals.rows.some(row=>row.sku==='SYN-PO-G' && row.quantity_on_hand==='300.000' && row.stock_unit==='g'));
  const audit=await db.query(`SELECT count(*)::int AS n FROM public.business_audit_events
    WHERE business_id=$1 AND action IN ('purchase_order_created','purchase_order_approved','purchase_receipt_posted')`,[businessA]);
  check('order, approval, receipt headers and each stock movement are transactionally audited',audit.rows[0].n===8,
    `expected 8 events, received ${audit.rows[0].n}`);
  await expectError('authenticated client cannot insert PO rows directly','authenticated',ownerA,
    `INSERT INTO public.business_purchase_orders(business_id,supplier_id,supplier_name_snapshot,idempotency_key,request_payload)
      VALUES ($1,$2,'Forged Supplier','DIRECT-INSERT','[]'::jsonb)`,'42501',[businessA,supplierA]);
  await expectError('authenticated client cannot mutate receipt history','authenticated',ownerA,
    `DELETE FROM public.business_purchase_receipts WHERE business_id=$1`,'42501',[businessA]);
  const rls=await asUser('authenticated',ownerB,
    `SELECT count(*)::int AS n FROM public.business_purchase_orders WHERE business_id=$1`,[businessA]);
  check('purchase order RLS hides another business',rls.rows[0].n===0);
  await expectError('foreign business cannot approve a purchase order by guessed ID','authenticated',ownerB,
    `SELECT public.aamaz_approve_purchase_order($1,$2,'FOREIGN-APPROVE')`,'P0002',[businessB,orderId]);

  const rollbackOrder=await asUser('authenticated',ownerA,
    `SELECT public.aamaz_create_purchase_order($1,'PO-AUDIT-ROLLBACK',$2::jsonb) AS result`,
    [businessA,JSON.stringify([{supplier_product_id:itemA,purchase_quantity:'1'}])]);
  const rollbackOrderId=rollbackOrder.rows[0].result.purchase_order_id;
  await asUser('authenticated',ownerA,
    `SELECT public.aamaz_approve_purchase_order($1,$2,'APPROVE-AUDIT-ROLLBACK')`,[businessA,rollbackOrderId]);
  const rollbackLine=await db.query(`SELECT id FROM public.business_purchase_order_lines
    WHERE business_id=$1 AND purchase_order_id=$2`,[businessA,rollbackOrderId]);
  await db.exec(`
    CREATE FUNCTION public.test_reject_purchase_receipt_audit()
    RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF NEW.action='purchase_receipt_posted' THEN
        RAISE EXCEPTION 'synthetic audit failure' USING ERRCODE='23514';
      END IF;
      RETURN NEW;
    END $$;
    CREATE TRIGGER test_reject_purchase_receipt_audit
      BEFORE INSERT ON public.business_audit_events
      FOR EACH ROW EXECUTE FUNCTION public.test_reject_purchase_receipt_audit();
  `);
  await expectError('receipt audit failure rolls back stock, receipt and order quantities','authenticated',receiverA,
    `SELECT public.aamaz_receive_purchase_order($1,$2,'RECEIPT-AUDIT-ROLLBACK',$3::jsonb)`,'23514',
    [businessA,rollbackOrderId,JSON.stringify([{purchase_order_line_id:rollbackLine.rows[0].id,purchase_quantity:'1'}])]);
  await db.exec(`DROP TRIGGER test_reject_purchase_receipt_audit ON public.business_audit_events;
    DROP FUNCTION public.test_reject_purchase_receipt_audit()`);
  const rollbackState=await db.query(`SELECT o.status,l.received_purchase_quantity::text,
      (SELECT count(*)::int FROM public.business_purchase_receipts r
       WHERE r.business_id=o.business_id AND r.purchase_order_id=o.id) AS receipts,
      (SELECT quantity_on_hand::text FROM public.business_stock_control s
       WHERE s.business_id=l.business_id AND s.product_id=l.product_id) AS stock
    FROM public.business_purchase_orders o JOIN public.business_purchase_order_lines l
      ON l.business_id=o.business_id AND l.purchase_order_id=o.id
    WHERE o.business_id=$1 AND o.id=$2`,[businessA,rollbackOrderId]);
  check('failed receipt audit leaves no receipt and does not change PO or stock',
    rollbackState.rows[0].status==='approved' && rollbackState.rows[0].received_purchase_quantity==='0.000000'
      && rollbackState.rows[0].receipts===0 && rollbackState.rows[0].stock==='12.000');

  const noFinancial=await db.query(`SELECT column_name FROM information_schema.columns
    WHERE table_schema='public' AND table_name='business_purchase_orders'
      AND column_name IN ('unit_price','tax_code','gst_amount','accounts_payable_id','payment_id')`);
  check('PO schema stores no supplier prices, GST, payable or payment fields',noFinancial.rows.length===0);

  await db.close();
  console.log(`SUMMARY ${passed} purchase-order database assertions passed; PostgreSQL WASM, synthetic data only.`);
} catch (error) {
  console.error(error);
  await db.close();
  process.exitCode=1;
}
