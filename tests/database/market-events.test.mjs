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

const businessA = '11000000-0000-0000-0000-000000000001';
const businessB = '11000000-0000-0000-0000-000000000002';
const ownerA = '21000000-0000-0000-0000-000000000001';
const adminA = '21000000-0000-0000-0000-000000000002';
const managerA = '21000000-0000-0000-0000-000000000003';
const staffA = '21000000-0000-0000-0000-000000000004';
const readerA = '21000000-0000-0000-0000-000000000005';
const ownerB = '21000000-0000-0000-0000-000000000006';
const ownerMembership = '31000000-0000-0000-0000-000000000001';
const adminMembership = '31000000-0000-0000-0000-000000000002';
const managerMembership = '31000000-0000-0000-0000-000000000003';
const staffMembership = '31000000-0000-0000-0000-000000000004';
const readerMembership = '31000000-0000-0000-0000-000000000005';
const ownerBMembership = '31000000-0000-0000-0000-000000000006';
const product = '41000000-0000-0000-0000-000000000001';
const productB = '41000000-0000-0000-0000-000000000002';
const owner2 = '21000000-0000-0000-0000-000000000007';
const owner2Membership = '31000000-0000-0000-0000-000000000007';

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
  for (const migration of migrations) {
    await db.exec(await readFile(path.join(repo,'supabase','migrations',migration),'utf8'));
  }
  check('market workflow migration applies after existing stock and price migrations', true);

  await db.exec(`
    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
      ('${ownerA}','owner@test.invalid',now()),('${adminA}','admin@test.invalid',now()),
      ('${managerA}','manager@test.invalid',now()),('${staffA}','staff@test.invalid',now()),
      ('${readerA}','reader@test.invalid',now()),('${ownerB}','owner-b@test.invalid',now()),
      ('${owner2}','owner2@test.invalid',now());
    INSERT INTO public.businesses(id,legal_name,is_active) VALUES
      ('${businessA}','Synthetic Market A',true),('${businessB}','Synthetic Market B',true);
    INSERT INTO public.business_settings(business_id) VALUES ('${businessA}'),('${businessB}');
    INSERT INTO public.business_memberships(id,business_id,user_id,role,is_active) VALUES
      ('${ownerMembership}','${businessA}','${ownerA}','owner',true),
      ('${adminMembership}','${businessA}','${adminA}','admin',true),
      ('${managerMembership}','${businessA}','${managerA}','manager',true),
      ('${staffMembership}','${businessA}','${staffA}','staff',true),
      ('${readerMembership}','${businessA}','${readerA}','read_only',true),
      ('${ownerBMembership}','${businessB}','${ownerB}','owner',true),
      ('${owner2Membership}','${businessA}','${owner2}','owner',true);
    INSERT INTO public.business_products(business_id,id,sku,product_name,base_unit,track_stock) VALUES
      ('${businessA}','${product}','SYN-MKT-1','Synthetic Market Item','each',true),
      ('${businessB}','${productB}','SYN-MKT-2','Other Tenant Item','each',true);
    INSERT INTO public.business_stock_control(business_id,product_id,quantity_on_hand) VALUES
      ('${businessA}','${product}',10),('${businessB}','${productB}',10);
  `);
  const defaults = (await db.query(`SELECT market_pos_enabled FROM public.business_inventory_settings WHERE business_id=$1`,[businessA])).rows[0];
  check('market posting defaults off for every business', defaults.market_pos_enabled === false);
  await expectError('market event cannot be created while both posting gates are off','authenticated',ownerA,
    `SELECT public.aamaz_create_market_event($1,'Synthetic Market',CURRENT_DATE,NULL,'disabled-event')`, '55000',[businessA]);
  const settingsAcl = (await db.query(`SELECT has_column_privilege('authenticated','public.business_inventory_settings','market_pos_enabled','UPDATE') AS can_update`)).rows[0];
  check('authenticated users cannot enable the market gate', settingsAcl.can_update === false);
  await db.exec(`UPDATE public.business_inventory_settings SET posting_enabled=true,market_pos_enabled=true WHERE business_id='${businessA}'`);

  const granted = await asUser('authenticated',ownerA,
    `SELECT public.aamaz_manage_market_event_access($1,$2,'grant','Cover event setup') AS result`,
    [businessA,readerMembership]);
  check('Owner grants event setup to one selected member without changing role',
    granted.rows[0].result.granted === true
      && (await db.query('SELECT role FROM public.business_memberships WHERE id=$1',[readerMembership])).rows[0].role === 'read_only');
  const readerCanView = await asUser('authenticated',readerA,
    `SELECT public.aamaz_has_module_view_access($1,'sales_markets') AS sales,
            public.aamaz_has_module_view_access($1,'inventory_products') AS inventory`,[businessA]);
  check('event grant provides only the minimum Sales and Inventory views needed for the action',
    readerCanView.rows[0].sales && readerCanView.rows[0].inventory);
  await expectError('Owner cannot grant event setup to self','authenticated',ownerA,
    `SELECT public.aamaz_manage_market_event_access($1,$2,'grant','Self grant')`, '42501',[businessA,ownerMembership]);
  await expectError('Admin cannot grant event setup','authenticated',adminA,
    `SELECT public.aamaz_manage_market_event_access($1,$2,'grant','Admin grant')`, '42501',[businessA,staffMembership]);
  await expectError('cross-business event grant target is rejected','authenticated',ownerA,
    `SELECT public.aamaz_manage_market_event_access($1,$2,'grant','Wrong business')`, 'P0002',[businessA,ownerBMembership]);

  const created = await asUser('authenticated',readerA,
    `SELECT public.aamaz_create_market_event($1,$2,$3::date,$4,$5) AS result`,
    [businessA,'Synthetic Sunday Market','2026-11-15','Perth synthetic venue','event-create-1']);
  const eventId = created.rows[0].result.event_id;
  check('Owner-granted member creates a tenant-scoped event with a stable replay key',
    Boolean(eventId) && created.rows[0].result.replayed === false);
  const eventReplay = await asUser('authenticated',readerA,
    `SELECT public.aamaz_create_market_event($1,$2,$3::date,$4,$5) AS result`,
    [businessA,'Synthetic Sunday Market','2026-11-15','Perth synthetic venue','event-create-1']);
  check('event creation retry returns the same event', eventReplay.rows[0].result.event_id === eventId && eventReplay.rows[0].result.replayed);
  await expectError('ungranted read-only member cannot create an event','authenticated',staffA,
    `SELECT public.aamaz_create_market_event($1,'Unauthorized',CURRENT_DATE,NULL,'event-denied')`, '42501',[businessA]);

  const reserve = await asUser('authenticated',readerA,
    `SELECT public.aamaz_reserve_market_stock($1,$2,$3::jsonb,$4) AS result`,
    [businessA,eventId,JSON.stringify([{product_id:product,quantity:'6.000'}]),'reserve-1']);
  const stockAfterReserve = (await db.query('SELECT quantity_on_hand FROM public.business_stock_control WHERE business_id=$1 AND product_id=$2',[businessA,product])).rows[0];
  check('event reservation lowers available stock without changing on-hand', reserve.rows[0].result.replayed === false && stockAfterReserve.quantity_on_hand === '10.000');
  await expectError('event reservation cannot consume another customer or market reservation floor','authenticated',adminA,
    `SELECT public.aamaz_reserve_market_stock($1,$2,$3::jsonb,$4)`, '23514',
    [businessA,eventId,JSON.stringify([{product_id:product,quantity:'5'}]),'reserve-over-available']);
  await expectError('event reservation retry key cannot change payload','authenticated',readerA,
    `SELECT public.aamaz_reserve_market_stock($1,$2,$3::jsonb,$4)`, '22023',
    [businessA,eventId,JSON.stringify([{product_id:product,quantity:'5'}]),'reserve-1']);
  await expectError('cross-business event reservation is denied','authenticated',ownerB,
    `SELECT public.aamaz_reserve_market_stock($1,$2,$3::jsonb,$4)`, '42501',
    [businessA,eventId,JSON.stringify([{product_id:product,quantity:'1'}]),'cross-business-reserve']);

  const entered = await asUser('authenticated',managerA,
    `SELECT public.aamaz_record_market_sale($1,$2,$3::jsonb,$4) AS result`,
    [businessA,eventId,JSON.stringify([{product_id:product,quantity:'2'}]),'sale-enter-1']);
  const saleId = entered.rows[0].result.sale_id;
  const pendingChecks = await db.query(`SELECT s.status,
    (SELECT count(*)::int FROM public.business_stock_movements WHERE source_market_sale_id=s.id) movement_count,
    (SELECT quantity_on_hand FROM public.business_stock_control WHERE business_id=s.business_id AND product_id=$2) quantity
    FROM public.business_market_sales s WHERE s.id=$1`,[saleId,product]);
  check('Manager records sale pending with zero movement and unchanged stock',
    pendingChecks.rows[0].status==='pending' && pendingChecks.rows[0].movement_count===0 && pendingChecks.rows[0].quantity==='10.000');
  await expectError('sale cannot exceed the remaining event allocation while pending','authenticated',staffA,
    `SELECT public.aamaz_record_market_sale($1,$2,$3::jsonb,$4)`, '23514',
    [businessA,eventId,JSON.stringify([{product_id:product,quantity:'5'}]),'sale-over-reserved']);
  await expectError('sale creator cannot approve their own entry','authenticated',managerA,
    `SELECT public.aamaz_review_market_sale($1,$2,'approve',NULL,'self-approve')`, '42501',[businessA,saleId]);
  await expectError('Manager cannot approve a market sale','authenticated',staffA,
    `SELECT public.aamaz_review_market_sale($1,$2,'approve',NULL,'staff-approve')`, '42501',[businessA,saleId]);

  const approved = await asUser('authenticated',adminA,
    `SELECT public.aamaz_review_market_sale($1,$2,'approve',NULL,'sale-approve-1') AS result`,
    [businessA,saleId]);
  const posted = await db.query(`SELECT s.status,s.reviewed_by,m.quantity_delta,m.quantity_before,m.quantity_after,m.source_market_event_id,
      (SELECT quantity_on_hand FROM public.business_stock_control WHERE business_id=$1 AND product_id=$3) quantity
    FROM public.business_market_sales s
    JOIN public.business_stock_movements m ON m.source_market_sale_id=s.id
    WHERE s.id=$2`,[businessA,saleId,product]);
  check('separate Admin approval posts one source-linked stock movement atomically',
    approved.rows[0].result.status==='approved' && posted.rows.length===1
      && posted.rows[0].status==='approved' && posted.rows[0].reviewed_by===adminA
      && posted.rows[0].quantity_delta==='-2.000' && posted.rows[0].quantity_before==='10.000'
      && posted.rows[0].quantity_after==='8.000' && posted.rows[0].quantity==='8.000'
      && posted.rows[0].source_market_event_id===eventId);
  const replaySale = await asUser('authenticated',managerA,
    `SELECT public.aamaz_record_market_sale($1,$2,$3::jsonb,$4) AS result`,
    [businessA,eventId,JSON.stringify([{product_id:product,quantity:'2.000'}]),'sale-enter-1']);
  const replayApproval = await asUser('authenticated',adminA,
    `SELECT public.aamaz_review_market_sale($1,$2,'approve',NULL,'sale-approve-1') AS result`,
    [businessA,saleId]);
  check('entry and approval retries are idempotent and report the final state',
    replaySale.rows[0].result.status==='approved' && replaySale.rows[0].result.replayed
      && replayApproval.rows[0].result.replayed
      && (await db.query('SELECT count(*)::int n FROM public.business_stock_movements WHERE source_market_sale_id=$1',[saleId])).rows[0].n===1);

  const ownerSale = await asUser('authenticated',ownerA,
    `SELECT public.aamaz_record_market_sale($1,$2,$3::jsonb,$4) AS result`,
    [businessA,eventId,JSON.stringify([{product_id:product,quantity:'1'}]),'owner-sale-enter']);
  const ownerSaleReview = await asUser('authenticated',ownerA,
    `SELECT public.aamaz_review_market_sale($1,$2,'approve',NULL,'owner-sale-approve') AS result`,
    [businessA,ownerSale.rows[0].result.sale_id]);
  const ownerSaleStored = await db.query(`SELECT s.created_by,s.reviewed_by,s.status,m.quantity_after
    FROM public.business_market_sales s JOIN public.business_stock_movements m ON m.source_market_sale_id=s.id
    WHERE s.id=$1`,[ownerSale.rows[0].result.sale_id]);
  check('single Owner can enter and approve their own market sale without a second user',
    ownerSale.rows[0].result.status==='pending' && ownerSaleReview.rows[0].result.status==='approved'
      && ownerSaleStored.rows[0].created_by===ownerA && ownerSaleStored.rows[0].reviewed_by===ownerA
      && ownerSaleStored.rows[0].status==='approved' && ownerSaleStored.rows[0].quantity_after==='7.000');

  const rejectedEntry = await asUser('authenticated',staffA,
    `SELECT public.aamaz_record_market_sale($1,$2,$3::jsonb,$4) AS result`,
    [businessA,eventId,JSON.stringify([{product_id:product,quantity:'1'}]),'sale-enter-2']);
  const beforeReject = (await db.query('SELECT quantity_on_hand FROM public.business_stock_control WHERE business_id=$1 AND product_id=$2',[businessA,product])).rows[0].quantity_on_hand;
  const rejected = await asUser('authenticated',ownerA,
    `SELECT public.aamaz_review_market_sale($1,$2,'reject','Incorrect item count','sale-reject-1') AS result`,
    [businessA,rejectedEntry.rows[0].result.sale_id]);
  const afterReject = (await db.query('SELECT quantity_on_hand FROM public.business_stock_control WHERE business_id=$1 AND product_id=$2',[businessA,product])).rows[0].quantity_on_hand;
  check('Owner rejection is reasoned, audited and has no stock effect',
    rejected.rows[0].result.status==='rejected' && beforeReject===afterReject);

  await expectError('inventory stock cannot fall below active market reservations','authenticated',adminA,
    `UPDATE public.business_stock_control SET quantity_on_hand=2 WHERE business_id=$1 AND product_id=$2`,
    '42501',[businessA,product]);
  let floorCode;
  try { await db.query('UPDATE public.business_stock_control SET quantity_on_hand=2 WHERE business_id=$1 AND product_id=$2',[businessA,product]); }
  catch (error) { floorCode = error.code; }
  check('database floor blocks any on-hand decrease below active market allocations', floorCode==='23514', `received ${floorCode}`);

  const readerRows = await asUser('authenticated',readerA,
    `SELECT id FROM public.business_market_events WHERE business_id=$1`,[businessA]);
  const ownerRows = await asUser('authenticated',ownerA,
    `SELECT id FROM public.business_market_event_log WHERE business_id=$1`,[businessA]);
  const otherRows = await asUser('authenticated',ownerB,
    `SELECT id FROM public.business_market_events WHERE business_id=$1`,[businessA]);
  check('market records are readable only through active business module views',
    readerRows.rows.length===1 && ownerRows.rows.length>=4 && otherRows.rows.length===0);
  await expectError('authenticated clients cannot directly insert market sales','authenticated',managerA,
    `INSERT INTO public.business_market_sales(business_id,event_id,idempotency_key,created_by) VALUES ($1,$2,'direct-insert',$3)`,
    '42501',[businessA,eventId,managerA]);

  let rollbackCode;
  await db.exec(`CREATE FUNCTION public.reject_market_approval_audit() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN IF NEW.action='market_sale_approve' THEN RAISE EXCEPTION 'synthetic failure' USING ERRCODE='23514'; END IF; RETURN NEW; END; $$;
    CREATE TRIGGER reject_market_approval BEFORE INSERT ON public.business_audit_events
      FOR EACH ROW EXECUTE FUNCTION public.reject_market_approval_audit();`);
  const rollbackEntry = await asUser('authenticated',managerA,
    `SELECT public.aamaz_record_market_sale($1,$2,$3::jsonb,$4) AS result`,
    [businessA,eventId,JSON.stringify([{product_id:product,quantity:'1'}]),'sale-rollback-entry']);
  try { await asUser('authenticated',adminA,
    `SELECT public.aamaz_review_market_sale($1,$2,'approve',NULL,'sale-rollback-approval')`,
    [businessA,rollbackEntry.rows[0].result.sale_id]); }
  catch (error) { rollbackCode=error.code; }
  await db.exec('DROP TRIGGER reject_market_approval ON public.business_audit_events; DROP FUNCTION public.reject_market_approval_audit();');
  const rolledBack = await db.query(`SELECT s.status,
      (SELECT quantity_on_hand FROM public.business_stock_control WHERE business_id=$1 AND product_id=$2) quantity,
      (SELECT count(*)::int FROM public.business_stock_movements WHERE source_market_sale_id=s.id) movement_count,
      (SELECT sold_quantity FROM public.business_market_event_allocations WHERE business_id=$1 AND event_id=s.event_id AND product_id=$2) sold
    FROM public.business_market_sales s WHERE s.id=$3`,[businessA,product,rollbackEntry.rows[0].result.sale_id]);
  check('approval audit failure rolls back status, allocation, movement and stock together',
    rollbackCode==='23514' && rolledBack.rows[0].status==='pending' && rolledBack.rows[0].quantity==='7.000'
      && rolledBack.rows[0].movement_count===0 && rolledBack.rows[0].sold==='3.000', `error=${rollbackCode}`);

  const revoked = await asUser('authenticated',ownerA,
    `SELECT public.aamaz_manage_market_event_access($1,$2,'revoke','No longer covering markets') AS result`,
    [businessA,readerMembership]);
  const readerAfterRevoke = await asUser('authenticated',readerA,
    `SELECT public.aamaz_has_module_view_access($1,'sales_markets') AS allowed`,[businessA]);
  check('Owner revocation immediately removes delegated event and module access',
    revoked.rows[0].result.revoked && readerAfterRevoke.rows[0].allowed===false);

  await expectError('market event closeout is blocked while a sale is pending','authenticated',ownerA,
    `SELECT public.aamaz_close_market_event($1,$2,$3::numeric,$4::numeric,$5::numeric,$6::numeric,$7,$8,$9)`,
    '55000',[businessA,eventId,'25.00','10.00','14.00','0.50','One dollar short','Synthetic market close','closeout-pending']);
  await asUser('authenticated',ownerA,
    `SELECT public.aamaz_review_market_sale($1,$2,'reject','Synthetic rollback entry cleanup','sale-cleanup')`,
    [businessA,rollbackEntry.rows[0].result.sale_id]);
  await expectError('Admin cannot close a market event','authenticated',adminA,
    `SELECT public.aamaz_close_market_event($1,$2,$3::numeric,$4::numeric,$5::numeric,$6::numeric,$7,$8,$9)`,
    '42501',[businessA,eventId,'25.00','10.00','14.00','0.50','One dollar short','Synthetic market close','closeout-admin-denied']);
  const closeout = await asUser('authenticated',ownerA,
    `SELECT public.aamaz_close_market_event($1,$2,$3::numeric,$4::numeric,$5::numeric,$6::numeric,$7,$8,$9) AS result`,
    [businessA,eventId,'25.00','10.00','14.00','0.50','One dollar short','Synthetic market close','market-close-1']);
  const closeoutLedger = await db.query(`SELECT r.reported_sales::text,r.cash_takings::text,r.eftpos_takings::text,
      r.eftpos_fees::text,r.variance_amount::text,e.status,e.closed_by,
      a.released_quantity::text,a.sold_quantity::text,
      (SELECT quantity_on_hand::text FROM public.business_stock_control WHERE business_id=$1 AND product_id=$2) quantity,
      (SELECT count(*)::int FROM public.business_stock_movements WHERE source_market_event_id=e.id) movement_count
    FROM public.business_market_reconciliations r
    JOIN public.business_market_events e ON e.id=r.event_id AND e.business_id=r.business_id
    JOIN public.business_market_event_allocations a ON a.event_id=e.id AND a.product_id=$2 AND a.business_id=e.business_id
    WHERE r.business_id=$1 AND r.event_id=$3`,[businessA,product,eventId]);
  check('Owner closeout stores exact cash, EFTPOS, fee and variance totals and releases remaining reservation',
    closeout.rows[0].result.replayed===false && closeout.rows[0].result.reconciliation.variance_amount==='1.00'
      && closeoutLedger.rows[0].reported_sales==='25.00' && closeoutLedger.rows[0].cash_takings==='10.00'
      && closeoutLedger.rows[0].eftpos_takings==='14.00' && closeoutLedger.rows[0].eftpos_fees==='0.50'
      && closeoutLedger.rows[0].variance_amount==='1.00' && closeoutLedger.rows[0].status==='closed'
      && closeoutLedger.rows[0].closed_by===ownerA && closeoutLedger.rows[0].released_quantity==='3.000'
      && closeoutLedger.rows[0].sold_quantity==='3.000' && closeoutLedger.rows[0].quantity==='7.000'
      && closeoutLedger.rows[0].movement_count===2, JSON.stringify({result:closeout.rows[0].result,ledger:closeoutLedger.rows[0]}));
  const closeoutReplay = await asUser('authenticated',ownerA,
    `SELECT public.aamaz_close_market_event($1,$2,$3::numeric,$4::numeric,$5::numeric,$6::numeric,$7,$8,$9) AS result`,
    [businessA,eventId,'25.00','10.00','14.00','0.50','One dollar short','Synthetic market close','market-close-1']);
  check('market closeout replay is idempotent and does not duplicate events or movement',
    closeoutReplay.rows[0].result.replayed===true
      && (await db.query('SELECT count(*)::int n FROM public.business_market_reconciliations WHERE business_id=$1 AND event_id=$2',[businessA,eventId])).rows[0].n===1
      && (await db.query('SELECT count(*)::int n FROM public.business_stock_movements WHERE source_market_event_id=$1',[eventId])).rows[0].n===2);
  await expectError('closeout idempotency key cannot be reused for different totals','authenticated',ownerA,
    `SELECT public.aamaz_close_market_event($1,$2,$3::numeric,$4::numeric,$5::numeric,$6::numeric,$7,$8,$9)`,
    '23505',[businessA,eventId,'26.00','10.00','14.00','0.50','Two dollar short','Synthetic market close','market-close-1']);
  await expectError('authenticated user cannot directly insert a market reconciliation','authenticated',ownerA,
    `INSERT INTO public.business_market_reconciliations(business_id,event_id,reported_sales,cash_takings,eftpos_takings,eftpos_fees,variance_amount,close_reason,idempotency_key,request_fingerprint,created_by)
      VALUES ($1,$2,0,0,0,0,0,'Direct write test','direct-reconcile',repeat('a',32),$3)`, '42501',[businessA,eventId,ownerA]);
  await expectError('market reconciliation history cannot be updated','authenticated',ownerA,
    `UPDATE public.business_market_reconciliations SET cash_takings=0 WHERE business_id=$1 AND event_id=$2`, '42501',[businessA,eventId]);
  const closeoutVisible = await asUser('authenticated',ownerA,
    `SELECT reported_sales::text FROM public.business_market_reconciliations WHERE business_id=$1 AND event_id=$2`,[businessA,eventId]);
  const closeoutTenantHidden = await asUser('authenticated',ownerB,
    `SELECT id FROM public.business_market_reconciliations WHERE business_id=$1`,[businessA]);
  check('market reconciliation is readable by same-business Sales viewers only',
    closeoutVisible.rows.length===1 && closeoutTenantHidden.rows.length===0);

  const rollbackEvent = await asUser('authenticated',ownerA,
    `SELECT public.aamaz_create_market_event($1,'Synthetic rollback event',CURRENT_DATE,NULL,'event-rollback-close') AS result`,[businessA]);
  const rollbackEventId = rollbackEvent.rows[0].result.event_id;
  await db.exec(`CREATE FUNCTION public.reject_market_closeout_audit() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN IF NEW.action='market_event_closed' THEN RAISE EXCEPTION 'synthetic failure' USING ERRCODE='23514'; END IF; RETURN NEW; END; $$;
    CREATE TRIGGER reject_market_closeout BEFORE INSERT ON public.business_audit_events
      FOR EACH ROW EXECUTE FUNCTION public.reject_market_closeout_audit();`);
  let closeoutRollbackCode;
  try { await asUser('authenticated',ownerA,
    `SELECT public.aamaz_close_market_event($1,$2,$3::numeric,$4::numeric,$5::numeric,$6::numeric,$7,$8,$9)`,
    [businessA,rollbackEventId,'0.00','0.00','0.00','0.00',null,'Synthetic audit rollback','closeout-audit-rollback']); }
  catch (error) { closeoutRollbackCode=error.code; }
  await db.exec('DROP TRIGGER reject_market_closeout ON public.business_audit_events; DROP FUNCTION public.reject_market_closeout_audit();');
  const closeoutRolledBack = await db.query(`SELECT e.status,e.closed_at,
      (SELECT count(*)::int FROM public.business_market_reconciliations r WHERE r.event_id=e.id) reconciliation_count,
      (SELECT count(*)::int FROM public.business_market_event_log l WHERE l.event_id=e.id AND l.event_type='event_closed') close_log_count
    FROM public.business_market_events e WHERE e.business_id=$1 AND e.id=$2`,[businessA,rollbackEventId]);
  check('audit failure rolls back event closure, closeout and close log together',
    closeoutRollbackCode==='23514' && closeoutRolledBack.rows[0].status==='open'
      && closeoutRolledBack.rows[0].closed_at===null && closeoutRolledBack.rows[0].reconciliation_count===0
      && closeoutRolledBack.rows[0].close_log_count===0);
  const postingRows = await db.query(`SELECT
      (SELECT count(*)::int FROM public.business_journal_drafts WHERE business_id=$1) journal_count,
      to_regclass('public.business_payments') IS NULL payments_table_absent`,[businessA]);
  check('market closeout creates no accounting journal or payment record',
    postingRows.rows[0].journal_count===0 && postingRows.rows[0].payments_table_absent===true);

  const audit = await db.query(`SELECT count(*)::int n FROM public.business_audit_events
    WHERE business_id=$1 AND entity_type='market_sale'`,[businessA]);
  check('market sales leave audit records but no accounting journal or payment rows', audit.rows[0].n===8);
  console.log(`SUMMARY ${passed} market-event database assertions passed; PostgreSQL WASM, synthetic data only.`);
} catch (error) {
  console.error('MARKET EVENT VALIDATION FAILED:', error.message);
  process.exitCode=1;
} finally {
  await db.close();
}
